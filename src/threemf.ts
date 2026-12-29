import { plain } from './engine/materials.ts'
import { strToU8, zipSync } from 'fflate'
import type { Job } from './engine/gcode.ts'
import { md5 } from './md5.ts'

/** The package Bambu printers read AMS colours from. Built from the BambuStudio format; not yet tried on a printer. */
export function threemf({ name, printer: pr, tip, spools: all }: Pick<Job, 'name' | 'printer' | 'tip' | 'spools'>, text: string, stats: { grams: number[]; seconds: number }, picture: Uint8Array) {
  const gcode = strToU8(text), total = stats.grams.reduce((a, b) => a + b, 0)
  const head = '<?xml version="1.0" encoding="UTF-8"?>\n'
  const spools = stats.grams.map((g, i) => ({ g, ...all[i] })).sort((a, b) => a.at - b.at)
  const filaments = spools.map(({ g, at, type, color, density }) => g > 0
    ? `    <filament id="${at + 1}" tray_info_idx="${{ PLA: 'GFL99', PETG: 'GFG99', 'PETG-CF': 'GFG98', TPU: 'GFU99' }[plain(type)]}" type="${plain(type)}" color="${color}" used_m="${(g / density / 2.4053).toFixed(2)}" used_g="${g.toFixed(2)}"/>\n` : '').join('')
  const files = {
    '[Content_Types].xml': head + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>\n <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>\n <Default Extension="png" ContentType="image/png"/>\n <Default Extension="gcode" ContentType="text/x.gcode"/>\n</Types>\n',
    '_rels/.rels': head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n <Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>\n <Relationship Target="/Metadata/plate_1.png" Id="rel-2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/thumbnail"/>\n</Relationships>\n',
    '3D/3dmodel.model': head + '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021">\n <metadata name="Application">Weavex</metadata>\n <metadata name="BambuStudio:3mfVersion">1</metadata>\n <resources/>\n <build/>\n</model>\n',
    'Metadata/model_settings.config': head + `<config>\n  <plate>\n    <metadata key="plater_id" value="1"/>\n    <metadata key="plater_name" value="${name}"/>\n    <metadata key="locked" value="false"/>\n    <metadata key="gcode_file" value="Metadata/plate_1.gcode"/>\n    <metadata key="thumbnail_file" value="Metadata/plate_1.png"/>\n  </plate>\n</config>\n`,
    'Metadata/_rels/model_settings.config.rels': head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n <Relationship Target="/Metadata/plate_1.gcode" Id="rel-1" Type="http://schemas.bambulab.com/package/2021/gcode"/>\n</Relationships>\n',
    'Metadata/slice_info.config': head + `<config>\n  <header>\n    <header_item key="X-BBL-Client-Type" value="slicer"/>\n    <header_item key="X-BBL-Client-Version" value=""/>\n  </header>\n  <plate>\n    <metadata key="index" value="1"/>\n    <metadata key="printer_model_id" value="${pr.modelId}"/>\n    <metadata key="nozzle_diameters" value="${tip}"/>\n    <metadata key="prediction" value="${Math.round(stats.seconds)}"/>\n    <metadata key="weight" value="${total.toFixed(2)}"/>\n    <metadata key="outside" value="false"/>\n    <metadata key="support_used" value="false"/>\n    <metadata key="label_object_enabled" value="false"/>\n${filaments}  </plate>\n</config>\n`,
    'Metadata/project_settings.config': JSON.stringify({ printer_model: pr.name.replace('Bambu', 'Bambu Lab'), nozzle_diameter: [String(tip)], curr_bed_type: pr.bedType, filament_colour: spools.map(s => s.color), filament_type: spools.map(s => plain(s.type)) }, null, 1),
    'Metadata/plate_1.gcode.md5': md5(gcode).toUpperCase(),
  }
  return zipSync({ ...Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])), 'Metadata/plate_1.png': picture, 'Metadata/plate_1.gcode': gcode }, { level: 6 })
}
