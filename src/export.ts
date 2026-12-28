import { zipSync, strToU8 } from 'fflate'
import { type Design } from './engine/design.ts'
import type { Stats } from './engine/path.ts'
import { PRINTERS, spool } from './engine/printers.ts'
import { fileName } from './engine/project.ts'
import { md5 } from './md5.ts'

type Saver = { save(q: { filename: string; data: Blob | string }): Promise<unknown> }
const claude = (window as any).claude
/** Inside an artifact only listed file types may be saved, and .gcode is not one, so it travels in a zip. */
export const boxed = !!claude?.use
const saver: Promise<Saver | null> = boxed ? claude.use('downloads').catch(() => null) : Promise.resolve(null)

/** Gives back the name of the file, or false if the save was declined. */
async function save(filename: string, data: Blob) {
  if (boxed) {
    const s = await saver
    if (!s) throw new Error('Saving files is not available in this view. Open the page on claude.ai in a browser.')
    try { await s.save({ filename, data }) } catch (e: any) {
      if (e?.code === 'declined') return false
      throw new Error(e?.code === 'rate_limited' ? 'A save is already waiting. Answer it, then try again.' : `The file could not be saved (${e?.code ?? 'unknown reason'}).`)
    }
    return filename
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  return filename
}

export const saveProject = (d: Design, json: unknown) => save(`${fileName(d)}.weavex.json`, new Blob([JSON.stringify(json)]))

export function saveGcode(d: Design, text: string) {
  const name = `${fileName(d)}.gcode`
  if (!boxed) return save(name, new Blob([text]))
  return save(name.replace('.gcode', '.zip'), new Blob([zipSync({ [name]: strToU8(text) }, { level: 6 }) as BlobPart]))
}

/** The plaque drawing. Inside an artifact it travels in a zip, like G-code. */
export function saveDxf(d: Design, text: string) {
  const name = `${fileName(d)}-plaque.dxf`
  return boxed ? save(name.replace('.dxf', '.zip'), new Blob([zipSync({ [name]: strToU8(text) }, { level: 6 }) as BlobPart])) : save(name, new Blob([text]))
}
/** Many files in one zip. */
export const saveZip = (name: string, files: Record<string, string>) =>
  save(`${name}.zip`, new Blob([zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])), { level: 6 }) as BlobPart]))

/** Many pictures in one zip, already compressed so stored as they are. */
export const savePictures = async (name: string, pictures: { name: string; picture: Blob }[]) =>
  save(`${name}.zip`, new Blob([zipSync(Object.fromEntries(await Promise.all(pictures.map(async p => [`${p.name}.png`, new Uint8Array(await p.picture.arrayBuffer())]))), { level: 0 }) as BlobPart]))
export const savePicture = (d: Design, picture: Blob, solid: boolean) => save(`${fileName(d)}${solid ? '' : '-no-background'}.png`, picture)

/** The package Bambu printers read AMS colours from. Built from the BambuStudio format; not yet tried on a printer. */
export function save3mf(d: Design, text: string, stats: Stats, picture: Uint8Array) {
  const pr = PRINTERS[d.print.printer], gcode = strToU8(text), total = stats.grams.reduce((a, b) => a + b, 0)
  const head = '<?xml version="1.0" encoding="UTF-8"?>\n'
  const spools = stats.grams.map((g, i) => ({ g, color: d.color.palette[i].toUpperCase(), ...spool(d.print, i) })).sort((a, b) => a.at - b.at)
  const filaments = spools.map(({ g, at, type, color, density }) => g > 0
    ? `    <filament id="${at + 1}" tray_info_idx="${{ PLA: 'GFL99', PETG: 'GFG99', TPU: 'GFU99' }[type]}" type="${type}" color="${color}" used_m="${(g / density / 2.4053).toFixed(2)}" used_g="${g.toFixed(2)}"/>\n` : '').join('')
  const files = {
    '[Content_Types].xml': head + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>\n <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>\n <Default Extension="png" ContentType="image/png"/>\n <Default Extension="gcode" ContentType="text/x.gcode"/>\n</Types>\n',
    '_rels/.rels': head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n <Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>\n <Relationship Target="/Metadata/plate_1.png" Id="rel-2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/thumbnail"/>\n</Relationships>\n',
    '3D/3dmodel.model': head + '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021">\n <metadata name="Application">Weavex</metadata>\n <metadata name="BambuStudio:3mfVersion">1</metadata>\n <resources/>\n <build/>\n</model>\n',
    'Metadata/model_settings.config': head + `<config>\n  <plate>\n    <metadata key="plater_id" value="1"/>\n    <metadata key="plater_name" value="${fileName(d)}"/>\n    <metadata key="locked" value="false"/>\n    <metadata key="gcode_file" value="Metadata/plate_1.gcode"/>\n    <metadata key="thumbnail_file" value="Metadata/plate_1.png"/>\n  </plate>\n</config>\n`,
    'Metadata/_rels/model_settings.config.rels': head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n <Relationship Target="/Metadata/plate_1.gcode" Id="rel-1" Type="http://schemas.bambulab.com/package/2021/gcode"/>\n</Relationships>\n',
    'Metadata/slice_info.config': head + `<config>\n  <header>\n    <header_item key="X-BBL-Client-Type" value="slicer"/>\n    <header_item key="X-BBL-Client-Version" value=""/>\n  </header>\n  <plate>\n    <metadata key="index" value="1"/>\n    <metadata key="printer_model_id" value="${pr.modelId}"/>\n    <metadata key="nozzle_diameters" value="${d.print.tip}"/>\n    <metadata key="prediction" value="${Math.round(stats.seconds)}"/>\n    <metadata key="weight" value="${total.toFixed(2)}"/>\n    <metadata key="outside" value="false"/>\n    <metadata key="support_used" value="false"/>\n    <metadata key="label_object_enabled" value="false"/>\n${filaments}  </plate>\n</config>\n`,
    'Metadata/project_settings.config': JSON.stringify({ printer_model: pr.name.replace('Bambu', 'Bambu Lab'), nozzle_diameter: [String(d.print.tip)], curr_bed_type: pr.bedType, filament_colour: spools.map(s => s.color), filament_type: spools.map(s => s.type) }, null, 1),
    'Metadata/plate_1.gcode.md5': md5(gcode).toUpperCase(),
  }
  const zip = zipSync({ ...Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])), 'Metadata/plate_1.png': picture, 'Metadata/plate_1.gcode': gcode }, { level: 6 })
  return save(`${fileName(d)}.gcode.3mf`, new Blob([zip as BlobPart]))
}
