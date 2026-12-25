import { type Design, type Glass, clamp, defaultDesign, presetShape } from './design.ts'
import { PRINTERS } from './printers.ts'
import { outlines } from './shape.ts'

/** Widest straight container, in mm, that slides in from the top and stands on the floor, and the height (mm) where it is tightest. */
export function room(d: Design) {
  const S = d.shape, P = d.print, wall = P.lw / 2 + (P.loops - 1) * P.lw * 0.92, from = (Math.max(4, P.floor) * P.lh) / S.height
  let best = Infinity, at = 0
  for (let i = 0; i <= 48; i++) {
    const t = from + (1 - from) * (i / 48), loops = outlines(S, t, 120)
    let r = loops.length > 1 ? 0 : Infinity // between separate legs or necks there is no straight way through
    if (r) for (const o of loops) for (let k = 0; k < o.length; k += 2) r = Math.min(r, Math.hypot(o[k], o[k + 1]))
    if (r < best) { best = r; at = t * S.height }
  }
  return { width: Math.max(0, 2 * (best - wall)), at }
}

/** The biggest container for this piece, standing a little above the rim. */
export const fitGlass = (d: Design): Glass => ({ ...d.glass, on: true, width: clamp(Math.floor(room(d).width - 2 * d.glass.gap), 20, 300), height: Math.min(Math.round(d.shape.height + 4), PRINTERS[d.print.printer].bed[2] - 6) })

/** The container itself as a design: a plain straight tube, as wide on the outside as the glass it stands in for. */
export function liner(d: Design): Design {
  const b = defaultDesign(), g = d.glass
  return {
    ...b, name: `${d.name} container`, shape: { ...presetShape('cylinder'), height: g.height, width: g.width - d.print.lw },
    stitch: { ...b.stitch, type: 'plain', out: 0, count: 90, tall: 1, every: 1, drift: 0 }, pattern: { ...b.pattern, type: 'all', fade: 0 },
    color: { ...d.color, mode: 'solid', a: g.slot }, print: { ...d.print, loops: g.loops },
  }
}
