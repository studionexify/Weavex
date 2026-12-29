import { type Pack, type Path, type Version, readPack, readPath } from './pack.ts'
import { PRINTERS } from './printers.ts'
import { type Choice, type Suited, measure, nameOf, plan, stitch, suit } from './stitch.ts'
import { threemf } from '../threemf.ts'

export type Ask = { id: number } & (
  | { kind: 'open'; zip: Uint8Array }
  | { kind: 'path'; file: string; at: number[]; multi: boolean }
  | { kind: 'save'; version: Version; choice: Omit<Choice, 'printer'> & { printer: string }; picture: Uint8Array | null })
export type Answer = { id: number } & ({ kind: 'open'; pack: Pack } | { kind: 'path'; now: Suited; /** Colour changes if every colour had its own place, and the colours it prints with. */ full: number; colours: number[] } | { kind: 'save'; name: string; data: Uint8Array | string } | { kind: 'error'; message: string })

let zip: Uint8Array, pack: Pack, raw: { file: string; path: Path; full: number } | null = null
function load(file: string, at: number[], multi: boolean) {
  if (raw?.file !== file) { const path = readPath(zip, file); let full = 0; for (let j = 1; j < path.layerSlot.length; j++) if (path.layerSlot[j] !== path.layerSlot[j - 1]) full++; raw = { file, path, full } }
  return measure(suit(raw.path, at, multi))
}
self.onmessage = (e: MessageEvent<Ask>) => {
  const q = e.data, send = (a: Answer, move: Transferable[] = []) => (self as any).postMessage(a, move)
  try {
    if (q.kind === 'open') { const p = readPack(q.zip); zip = q.zip; pack = p; raw = null; send({ kind: 'open', id: q.id, pack }) }
    else if (q.kind === 'path') { const now = load(q.file, q.at, q.multi), { pos, meta, flow } = now.path; send({ kind: 'path', id: q.id, now, full: raw!.full, colours: [...new Set(raw!.path.layerSlot)].sort() }, [pos.buffer, meta.buffer, flow.buffer] as ArrayBuffer[]) }
    else {
      const printer = PRINTERS.find(p => p.id === q.choice.printer)!, choice = { ...q.choice, printer }, s = load(q.version.file, choice.at, printer.multi), p = plan(pack, q.version, s, choice), text = stitch(p), name = nameOf(pack, q.version, choice, s.used)
      send({ kind: 'save', id: q.id, name, data: printer.flavor === 'bambu' ? threemf(p.job, text, { grams: p.grams, seconds: p.path.stats.seconds }, q.picture!) : text })
    }
  } catch (err) { send({ kind: 'error', id: q.id, message: err instanceof Error ? err.message : String(err) }) }
}
