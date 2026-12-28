import type { Design, Shape } from './design.ts'
import { type Stats, makePart, makePath } from './path.ts'
import { type Piece, type Shown, thin } from './thin.ts'
import { type Lines, real } from './settle.ts'
import type { Machine } from './gcode.ts'
import { makeGcode } from './job.ts'
import { type Order, build } from './versions.ts'

/** `form` stays the same number as long as the shape does. */
export type Ask = { kind: 'path'; id: number; design: Design; form: number; share: number; shares: number; skip: number; tol: number } | { kind: 'real'; id: number; path: Shown; print: Design['print']; most: number } | { kind: 'gcode'; id: number; design: Design; machine: Machine } | { kind: 'version'; id: number; order: Order }
export type Answer =
  | { kind: 'path'; id: number; part: Piece }
  | { kind: 'real'; id: number; fine: Lines; draft: Lines }
  | { kind: 'gcode'; id: number; text: string; stats: Stats }
  | { kind: 'version'; id: number; made: ReturnType<typeof build> }
  | { kind: 'error'; id: number; message: string }

let form = -1, shape: Shape
self.onmessage = (e: MessageEvent<Ask>) => {
  const q = e.data, send = (a: Answer, move: Transferable[] = []) => (self as any).postMessage(a, move)
  try {
    if (q.kind === 'path') {
      // the same object again, so what was worked out about this shape is not worked out twice
      if (q.form === form) q.design.shape = shape; else { form = q.form; shape = q.design.shape }
      const part = thin(makePart(q.design, q.share, q.shares, q.skip), q.tol)
      send({ kind: 'path', id: q.id, part }, [part.pos.buffer, part.meta.buffer])
    } else if (q.kind === 'real') {
      const { fine, draft } = real(q.path, q.print, q.most)
      send({ kind: 'real', id: q.id, fine, draft }, [fine, draft].flatMap(l => [l.pos.buffer, l.meta.buffer] as ArrayBuffer[]))
    } else if (q.kind === 'version') {
      const made = build(q.order); send({ kind: 'version', id: q.id, made }, [made.bytes.buffer as ArrayBuffer])
    } else { const path = makePath(q.design); send({ kind: 'gcode', id: q.id, text: makeGcode(q.design, path, q.machine), stats: path.stats }) }
  } catch (err) { send({ kind: 'error', id: q.id, message: err instanceof Error ? err.message : String(err) }) }
}
