import { type Design, type Glass, type Shape, clamp, defaultDesign, lerp, presetShape } from './design.ts'
import { PRINTERS } from './printers.ts'
import { outlines } from './shape.ts'
import { plan } from './support.ts'

const SOFT = 0.35
/** The container as a shape. Width is measured across the flat sides. */
export function tube(g: Pick<Glass, 'width' | 'height' | 'foot' | 'sides'>, less = 0): Shape {
  const flat = g.sides ? lerp(Math.cos(Math.PI / g.sides), 1, SOFT) * lerp(1.12, 1, SOFT) : 1
  return { ...presetShape('cylinder'), height: g.height, width: (g.width - less) / flat, sides: g.sides, soft: SOFT, pts: Array.from({ length: 7 }, (_, i) => (lerp(g.foot, 1, i / 6) * g.width - less) / (g.width - less)) }
}

/** Widest container of this form, in mm, that slides in from the top, stands on the floor and keeps its free space, and the height (mm) where it is tightest. */
export function room(d: Design, g = d.glass, rough = false) {
  const S = d.shape, P = d.print, wall = P.lw / 2 + (P.loops - 1) * P.lw * 0.92 + g.gap, base = Math.max(4, P.floor) * P.lh, { at: section } = plan(d, rough)
  const N = 360, ring = outlines(tube({ ...g, width: 200, foot: 1 }), 0, N)[0], reach = Array.from({ length: N }, (_, i) => Math.hypot(ring[2 * i], ring[2 * i + 1]) / 100)
  let best = Infinity, at = 0
  for (let i = 0; i <= 48; i++) {
    const z = base + (S.height - base) * (i / 48), loops = outlines(S, section(z / S.height), 120), wide = lerp(g.foot, 1, Math.min(1, (z - base) / g.height))
    let r = loops.length > 1 ? 0 : Infinity // between separate legs or necks there is no straight way through
    if (r) for (let k = 0, o = loops[0]; k < o.length; k += 2) r = Math.min(r, (Math.hypot(o[k], o[k + 1]) - wall) / (wide * reach[(Math.round((Math.atan2(o[k + 1], o[k]) / Math.PI / 2) * N) + N) % N]))
    if (r < best) { best = r; at = z }
  }
  return { width: Math.max(0, 2 * best), at }
}

/** The biggest container for this piece, standing a little above the rim. Straight, or as full as it can be with a narrower base. */
export function fitGlass(d: Design, full = false): Glass {
  const height = Math.min(Math.round(d.shape.height + 4), PRINTERS[d.print.printer].bed[2] - 6)
  const fits = (full ? [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4] : [1]).map(foot => { const g = { ...d.glass, on: true, height, foot }; return { ...g, width: clamp(Math.floor(room(d, g).width), 20, 300) } })
  // a base under 41 mm cannot carry the logo
  const holds = (g: Glass) => g.width ** 2 * (1 + g.foot + g.foot ** 2) * (g.width * g.foot < 41 ? 0.2 : 1)
  return fits.reduce((a, b) => (holds(b) > holds(a) ? b : a))
}

/** The container itself as a design: a plain tube, as wide on the outside as the glass it stands in for. */
export function liner(d: Design): Design {
  const b = defaultDesign(), g = d.glass
  return {
    ...b, name: `${d.name} container`, shape: tube(g, d.print.lw),
    stitch: { ...b.stitch, type: 'plain', out: 0, count: 180, tall: 1, every: 1, drift: 0 }, pattern: { ...b.pattern, type: 'all', fade: 0 },
    color: { ...d.color, mode: 'solid', a: g.slot }, print: { ...d.print, loops: g.loops },
  }
}
