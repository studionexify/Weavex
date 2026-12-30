// Test engine only: non-planar layers, proven on a test print before any ready design may use them.
import type { Design } from './design.ts'
import type { Part } from './path.ts'
import { beadArea } from './bead.ts'

/** Layers that lean a little more on every lap from `from` mm up, thicker on one side and thinner on the other, so the rim comes out slanted with no stop in the line.
 *  most: how much thicker and thinner a layer gets at the end of the ramp, 0..1; ramp: mm over which it gets there. */
export interface Tilt { from: number; ramp: number; most: number }

/** How much a layer at planar height z is stretched on its high side, and how far that side has risen in all. */
export function lean({ from, ramp, most }: Tilt, z: number) {
  const t = Math.max(0, z - from)
  return t < ramp ? { a: (most * t) / ramp, rise: (most * t * t) / (2 * ramp) } : { a: most, rise: most * (ramp / 2 + t - ramp) }
}

/** Moves every point of the piece itself up or down by its lean, with as much plastic as its taller or shorter layer needs. */
export function tilted(d: Design, p: Part): Part {
  const t = d.tilt; if (!t) return p
  const { lh, lw } = d.print, reach = d.shape.width, full = beadArea(lw, lh), n = p.flow.length
  for (let i = 0; i < n; i++) {
    const x = p.pos[3 * i], y = p.pos[3 * i + 1], z = p.pos[3 * i + 2], r = Math.hypot(x, y)
    if (r > reach || z <= t.from) continue // a purge tower or anything beside the piece stays flat
    const c = r > 1e-6 ? x / r : 0, { a, rise } = lean(t, z)
    p.pos[3 * i + 2] = z + c * rise
    p.flow[i] *= beadArea(lw, lh * (1 + a * c)) / full
  }
  return p
}
