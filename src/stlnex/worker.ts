// Stlnex: the fine model for the working view, made away from the page so nothing stops while it is built.
import { build } from './mesh.ts'
import type { Model } from './model.ts'
import { onPlinth } from './plinth.ts'

export type Ask = { id: number; model: Model; cell: number; most: number }
self.onmessage = (e: MessageEvent<Ask>) => {
  const { id, model, cell, most } = e.data
  try {
    const m = onPlinth(model, build(model, cell, most), Math.max(0.8, cell))
    ;(self as any).postMessage({ id, mesh: m }, [m.pos.buffer, m.tri.buffer, m.slot.buffer])
  } catch (err) { (self as any).postMessage({ id, error: err instanceof Error ? err.message : String(err) }) }
}
