import { type Candle, type Design, type Glass, FLAME_GAP, FLAME_SAFE, INSERTS, clamp, defaultDesign } from './design.ts'
import { labelOf } from './materials.ts'
import { PRINTERS, spool, usedBy } from './printers.ts'
import { outlines } from './shape.ts'
import { room, tube } from './glass.ts'
import { plan } from './support.ts'

/** A taper stands on the floor and is gripped by the neck: this much wider than the candle at most. */
export const GRIP = [0.2, 1.4] as const
/** Seat ring: its height, and the play it leaves round the glass and inside the weave. */
const SEAT = { height: 10, play: 0.6, edge: 0.8 }

const wallOf = (d: Design) => d.print.lw / 2 + (d.print.loops - 1) * d.print.lw * 0.92

/** The glass or candle as the container inside: a burning one keeps its distance from the weave. */
export function glassOf(d: Design, c: Candle): Glass {
  const taper = c.insert === 'taper'
  return { ...d.glass, on: true, sides: 0, foot: 1, width: c.width, gap: taper ? 0 : c.flame ? FLAME_GAP : 1.5, height: taper ? Math.round(d.shape.height + 4) : c.height }
}

export type Verdict = { ok: boolean; say: string }
/** Whether the piece holds its glass or candle safely, from the free width inside (mm) that the toolpath measured. */
export function verdict(d: Design, c: Candle, free: number | null): Verdict {
  const soft = c.flame && usedBy(d).map(i => spool(d.print, i).type).find(t => !FLAME_SAFE.includes(t)); if (soft) return { ok: false, say: `A real flame needs PETG. ${labelOf(soft)} softens near the heat.` }
  if (c.flame && !c.seat && c.insert !== 'taper') return { ok: false, say: 'A burning glass needs its seat ring, so it cannot slide against the weave.' }
  if (free === null) return { ok: true, say: 'Measuring the space inside…' }
  const w = c.width, f = Math.floor(free * 10) / 10
  if (c.insert === 'taper') {
    if (f < w + GRIP[0]) return { ok: false, say: `The neck is too narrow: ${f} mm inside, a ${w} mm taper needs ${w + GRIP[0]} mm.` }
    if (f > w + GRIP[1]) return { ok: false, say: `The neck is too loose: ${f} mm inside holds a taper of ${Math.ceil(f - GRIP[1])} mm or more.` }
    return { ok: true, say: `Holds a ${w} mm taper upright.` }
  }
  if (f < w) return { ok: false, say: `Too narrow: room for ${Math.max(0, f)} mm${c.flame ? ` with ${FLAME_GAP} mm of air round the flame` : ''}.` }
  return { ok: true, say: c.flame ? `Fits, with ${FLAME_GAP} mm of air round the glass and an open top.` : 'Fits.' }
}

/** Side of the square cell each glass of a cluster takes: the glass, its air, and its seat ring's wall. */
const cell = (g: Glass) => g.width + 2 * g.gap - 1
/** A cluster holds a glass in each lobe. Their seat rings touch each other and the lobes, so none can slide towards the weave. The widest glass that fits (mm), and where each stands. */
export function cups(d: Design, g: Glass): { width: number; spots: [number, number][] } | null {
  const S = d.shape, P = d.print, H = S.height, n = d.candle?.cups ?? 1
  if (n < 2 || S.lobes !== n) return null
  const base = Math.max(4, P.floor) * P.lh, { at: section } = plan(d, true), wall = wallOf(d)
  // lobes peak at 2πk/n; a cluster has no twist, so the glasses stand straight under them
  const far = cell(g) / (2 * Math.sin(Math.PI / n))
  const spots = Array.from({ length: n }, (_, k): [number, number] => [far * Math.cos((2 * Math.PI * k) / n), far * Math.sin((2 * Math.PI * k) / n)])
  let room = Infinity
  for (let i = 0; i <= 48; i++) {
    const o = outlines(S, section((base + (H - base) * (i / 48)) / H), 180)[0]
    for (const [x, y] of spots) for (let k = 0; k < o.length; k += 2) room = Math.min(room, Math.hypot(o[k] - x, o[k + 1] - y) - wall - g.gap)
  }
  return { width: Math.max(0, Math.min(2 * room, g.width + 2 * g.gap)), spots }
}
/** The width free for the glass or candle, one or several. */
export const freeOf = (d: Design, g: Glass) => ((d.candle?.cups ?? 1) > 1 ? cups(d, g)?.width ?? 0 : room(d, g, true).width)

/** The piece made wider or narrower until it holds the glass or candle: snug for a taper, with a little play for a glass. */
export function fitTo(d: Design, c: Candle): Design {
  const want = c.insert === 'taper' ? c.width + (GRIP[0] + GRIP[1]) / 2 : c.width + 1, most = PRINTERS[d.print.printer].bed[0] - 10
  let next = d
  for (let i = 0; i < 6; i++) {
    const g = glassOf(next, c), free = freeOf(next, g), edge = wallOf(next) + g.gap
    if (free > 0 && Math.abs(free - want) < 0.15) break
    // the free width grows with the piece's width, less the wall and the air on both sides
    const width = clamp(free > 0 ? ((next.shape.width / 2) * (want / 2 + edge)) / (free / 2 + edge) * 2 : next.shape.width * 1.25, 20, most)
    next = { ...next, shape: { ...next.shape, width: Math.round(width * 10) / 10 } }
  }
  return { ...next, glass: glassOf(next, c) }
}

/** The seat ring: a short cup the glass stands in, wide enough to touch the weave all round at the floor so the glass stays centred, and narrow enough to pass the opening. */
export function seat(d: Design, c: Candle): Design | null {
  if (c.insert === 'taper' || !c.seat) return null
  const P = d.print, base = Math.max(4, P.floor) * P.lh, wall = wallOf(d), g = glassOf(d, c)
  let outer: number
  if (c.cups > 1) outer = cell(g) - SEAT.play // rings of a cluster lean on each other
  else {
    const ring = outlines(d.shape, base / d.shape.height)
    if (ring.length !== 1) return null
    let low = Infinity
    for (let k = 0, o = ring[0]; k < o.length; k += 2) low = Math.min(low, Math.hypot(o[k], o[k + 1]))
    outer = Math.min(2 * (low - wall), room(d, { ...g, gap: 0 }, true).width) - 2 * SEAT.edge
  }
  const inner = c.width + SEAT.play
  if (outer - inner < 2 * P.lw * 2) return null
  const b = defaultDesign(), loops = clamp(Math.floor((outer - inner) / 2 / (P.lw * 0.92)), 2, 24) // never thicker than the gap, so the glass always goes in
  return {
    ...b, name: c.cups > 1 ? `${d.name} seat (print ${c.cups})` : `${d.name} seat`, section: d.section,
    shape: tube({ width: outer, height: SEAT.height, foot: 1, sides: 0 }),
    stitch: { ...b.stitch, type: 'plain', out: 0, count: 180, tall: 1, every: 1, drift: 0 }, pattern: { ...b.pattern, type: 'all', fade: 0 },
    color: { ...d.color, mode: 'solid' }, print: { ...P, loops },
  }
}

export const insertLabel = (c: Candle) => INSERTS[c.insert].label
