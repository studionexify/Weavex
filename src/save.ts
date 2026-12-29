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

// the installed app may write files itself, so there a .gcode keeps its own name
let desktop: any = null
if (boxed) claude.use('desktop').then((d: any) => { desktop = d }).catch(() => {})
async function toDownloads(name: string, text: string) {
  const [, stem, end] = name.match(/^(.*?)(\.\w+)$/)!; let file = name
  for (let i = 2; await desktop.fs.exists(`~/Downloads/${file}`); i++) file = `${stem}-${i}${end}`
  await desktop.fs.writeFile(`~/Downloads/${file}`, text, 'utf8'); return file
}

/** One file of text, never zipped. An artifact in a browser may not save .gcode or .dxf, so there the name ends in .txt. */
export async function saveText(name: string, text: string) {
  if (desktop?.fs) try { return await toDownloads(name, text) } catch { /* not allowed: the browser's way still works */ }
  return save(boxed ? `${name}.txt` : name, new Blob([text]))
}
/** What to do with a file that had to be saved as text. */
export const rename = (file: string) => file.endsWith('.txt') ? ' Remove .txt from the end of its name before you use it.' : ''
