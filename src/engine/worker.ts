import type { Design } from './design.ts'
import { type Stats, type Toolpath, makePath } from './path.ts'
import { type Machine, makeGcode } from './gcode.ts'

export type Ask = { kind: 'path'; id: number; design: Design } | { kind: 'gcode'; id: number; design: Design; machine: Machine }
export type Answer =
  | { kind: 'path'; id: number; path: Toolpath }
  | { kind: 'gcode'; id: number; text: string; stats: Stats }
  | { kind: 'error'; id: number; message: string }

self.onmessage = (e: MessageEvent<Ask>) => {
  const q = e.data, send = (a: Answer, move: Transferable[] = []) => (self as any).postMessage(a, move)
  try {
    const path = makePath(q.design)
    if (q.kind === 'path') send({ kind: 'path', id: q.id, path }, [path.pos.buffer, path.meta.buffer, path.flow.buffer, path.layerStart.buffer, path.layerSlot.buffer])
    else send({ kind: 'gcode', id: q.id, text: makeGcode(q.design, path, q.machine), stats: path.stats })
  } catch (err) { send({ kind: 'error', id: q.id, message: err instanceof Error ? err.message : String(err) }) }
}
