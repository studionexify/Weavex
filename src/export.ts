import { zipSync, strToU8 } from 'fflate'
import { type Design } from './engine/design.ts'
import type { Stats } from './engine/path.ts'
import { spoolsIn } from './engine/job.ts'
import { PRINTERS } from './engine/printers.ts'
import { fileName } from './engine/project.ts'
import { boxed, save, saveText } from './save.ts'
import type { Pack } from './stitcher/pack.ts'
import { threemf } from './threemf.ts'

export { boxed }
export const saveProject = (d: Design, json: unknown) => save(`${fileName(d)}.weavex.json`, new Blob([JSON.stringify(json)]))

export const saveGcode = (d: Design, text: string) => saveText(`${fileName(d)}.gcode`, text)
/** The plaque drawing. */
export const saveDxf = (d: Design, text: string) => saveText(`${fileName(d)}-plaque.dxf`, text)
/** Many files in one zip. */
export const saveZip = (name: string, files: Record<string, string>) =>
  save(`${name}.zip`, new Blob([zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])), { level: 6 }) as BlobPart]))

/** The zip for Nexify Stitcher. Its paths are squeezed already. */
export const savePack = (pack: Pack, files: Record<string, Uint8Array>, name: string) => save(`${name}-package.zip`, new Blob([zipSync({ 'design.json': strToU8(JSON.stringify(pack)), ...files }, { level: 0 }) as BlobPart]))

/** Many pictures in one zip, already compressed so stored as they are. */
export const savePictures = async (name: string, pictures: { name: string; picture: Blob }[]) =>
  save(`${name}.zip`, new Blob([zipSync(Object.fromEntries(await Promise.all(pictures.map(async p => [`${p.name}.png`, new Uint8Array(await p.picture.arrayBuffer())]))), { level: 0 }) as BlobPart]))
export const savePicture = (d: Design, picture: Blob, solid: boolean) => save(`${fileName(d)}${solid ? '' : '-no-background'}.png`, picture)

export const save3mf = (d: Design, text: string, stats: Stats, picture: Uint8Array) =>
  save(`${fileName(d)}.gcode.3mf`, new Blob([threemf({ name: fileName(d), printer: PRINTERS[d.print.printer], tip: d.print.tip, spools: spoolsIn(d) }, text, stats, picture) as BlobPart]))
