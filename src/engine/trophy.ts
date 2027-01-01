import { type Design, type Trophy, clamp } from './design.ts'
import { middle, outlines, plaqueOutline } from './shape.ts'

/** Wall thickness of the loops, mm, as the path lays them. */
export const wallOf = (d: Design) => d.print.lw * (1 + (d.print.loops - 1) * 0.92)
/** How long the plug is that the top slides over, mm. */
const PLUG = 14

/** Nearest and furthest the outline comes from the middle at height t, mm. */
function reach(d: Design, t: number) {
  const s = d.shape, cx = middle(s, t, t * s.height)
  let lo = Infinity, hi = 0
  for (const o of outlines(s, t, 180, true)) for (let i = 0; i < o.length; i += 2) { const r = Math.hypot(o[i] - cx, o[i + 1]); lo = Math.min(lo, r); hi = Math.max(hi, r) }
  return [lo, hi]
}

/**
 * A trophy whose top prints by itself: the body, standing on its floor with the logo, ends in a round plug,
 * and the top prints upside down, its top face on the bed, and slides over the plug down to a snug seat.
 */
export function pieces(d: Design): { body: Design; top: Design } | null {
  const T = d.shape.trophy
  if (!T?.top) return null
  const H = d.shape.height, cut = clamp(T.split, 0.3, 0.95) * H
  const name = (x: string) => `${d.name} ${x}`
  return {
    body: { ...d, name: name('body'), shape: plugged(d, 0, cut, T.fit) },
    top: { ...d, name: name('top'), shape: { ...d.shape, height: H - cut, win: { from: cut / H, to: 1, whole: H, flip: true, plug: 0, rs: 0, ramp: 0 } }, print: { ...d.print, floor: Math.max(d.print.floor, 6) } },
  }
}

/**
 * The piece from height `from` (0..1) up to the cut at `cut` mm, ending in a round plain plug that the next piece slides over.
 * The plug is inside the narrowest the next piece gets over its length, less that piece's wall and the fit. With `above`, the
 * wall narrows to the plug above the cut, so the next piece's foot sits right at the cut, as a lamp's parts stack.
 */
export function plugged(d: Design, from: number, cut: number, fit: number, above = false): Design['shape'] {
  const H = d.shape.height, plug = Math.min(PLUG, (H - cut) * 0.6)
  let least = Infinity
  for (let z = cut; z <= Math.min(H, cut + plug + (above ? 8 : 0)); z += 2) least = Math.min(least, reach(d, z / H)[0])
  const rs = least - wallOf(d) - fit, out = reach(d, cut / H)[1], ramp = Math.max(2, (out - rs) * 1.25) // about 40 degrees, so twisted forms stay printable too
  const end = above ? cut + ramp : cut
  return { ...d.shape, height: end + plug - from * H, win: { from, to: end / H, whole: H, flip: false, plug, rs, ramp } }
}

/** Room inside for weight, ml: up to the cut when the top prints by itself, else up to the rim. */
export function room(d: Design) {
  const s = d.shape, top = s.trophy?.top ? clamp(s.trophy.split, 0.3, 0.95) : 1, wall = wallOf(d), floor = Math.max(4, d.print.floor) * d.print.lh, n = 40
  let ml = 0
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) / n) * top
    for (const o of outlines(s, t, 96, true)) {
      let a = 0, len = 0
      for (let k = 0, m = o.length; k < m; k += 2) { const j = (k + 2) % m; a += o[k] * o[j + 1] - o[j] * o[k + 1]; len += Math.hypot(o[j] - o[k], o[j + 1] - o[k + 1]) }
      ml += Math.max(0, Math.abs(a) / 2 - len * wall) * ((s.height * top) / n) / 1000
    }
  }
  return Math.max(0, ml - (floor * Math.PI * (s.width / 2) ** 2) / 1000)
}
/** Grams of each filling for a given room. Dry sand settles at about 1.6 g/ml, steel shot about 4.5. */
export const FILL = [['Dry sand', 1.6], ['Steel shot', 4.5], ['Modelling clay', 1.8]] as const

/** The plaque as a DXF drawing for the laser cutter or engraver, in mm, as one closed outline. */
export function plaqueDxf(T: Trophy) {
  const p = plaqueOutline(T.form, T.w, T.h), f = (x: number) => (Math.round(x * 1000) / 1000).toString()
  const head = ['0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES', '0', 'POLYLINE', '8', 'PLAQUE', '66', '1', '70', '1']
  const pts = p.flatMap(([x, y]) => ['0', 'VERTEX', '8', 'PLAQUE', '10', f(x + T.w / 2), '20', f(y + T.h / 2), '30', '0'])
  return [...head, ...pts, '0', 'SEQEND', '0', 'ENDSEC', '0', 'EOF', ''].join('\n')
}
