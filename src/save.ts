import { strToU8, zipSync } from 'fflate'

type Saver = { save(q: { filename: string; data: Blob | string }): Promise<unknown> }
const claude = (window as any).claude
export const boxed = !!claude?.use
const saver: Promise<Saver | null> = boxed ? claude.use('downloads').catch(() => null) : Promise.resolve(null)

/** Gives back the name of the file, or false if the save was declined. */
export async function save(filename: string, data: Blob) {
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

/** One file of text. An artifact may not save .gcode or .dxf, so there it travels in a zip. */
export const saveText = (name: string, text: string) => boxed ? save(name.replace(/\.\w+$/, '.zip'), new Blob([zipSync({ [name]: strToU8(text) }, { level: 6 }) as BlobPart])) : save(name, new Blob([text]))
/** What to do with a file that had to travel in a zip. */
export const unzip = (file: string) => file.endsWith('.zip') ? ' Unzip it before you use it.' : ''
