import { zipSync, strToU8 } from 'fflate'
import { type Design } from './engine/design.ts'
import type { Stats } from './engine/path.ts'
import { spoolsIn } from './engine/job.ts'
import { PRINTERS } from './engine/printers.ts'
import { fileName } from './engine/project.ts'
import { rename, save, saveText } from './save.ts'
import type { Pack } from './stitcher/pack.ts'
import { threemf } from './threemf.ts'

export { rename }
export const saveProject = (d: Design, json: unknown) => save(`${fileName(d)}.weavex.json`, new Blob([JSON.stringify(json)]))

/** One file as it is, several together in one zip. */
export const saveFiles = (name: string, files: Record<string, string | Uint8Array>) => {
  const [[file, data], more] = Object.entries(files)
  return more ? saveZip(name, files) : typeof data === 'string' ? saveText(file, data) : save(file, new Blob([data as BlobPart]))
}
const saveZip = (name: string, files: Record<string, string | Uint8Array>) =>
  save(`${name}.zip`, new Blob([zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, typeof v === 'string' ? strToU8(v) : v])), { level: 6 }) as BlobPart]))

/** The zip for Nexify Stitcher. Its paths are squeezed already. */
export const savePack = (pack: Pack, files: Record<string, Uint8Array>, name: string) => save(`${name}-package.zip`, new Blob([zipSync({ 'design.json': strToU8(JSON.stringify(pack)), ...files }, { level: 0 }) as BlobPart]))

export const savePicture = (d: Design, picture: Blob, solid: boolean, shot = '') => save(`${fileName(d)}${shot && `-${shot}`}${solid ? '' : '-no-background'}.png`, picture)

export const to3mf = (d: Design, text: string, stats: Stats, picture: Uint8Array) =>
  threemf({ name: fileName(d), printer: PRINTERS[d.print.printer], tip: d.print.tip, spools: spoolsIn(d) }, text, stats, picture)
