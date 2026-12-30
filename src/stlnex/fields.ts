// Stlnex deforms and textures: how far the wall moves out at a point (mm), and whether it is open there. u runs around the piece in mm, v up it in mm, both measured where the piece is as wide as on average;
// build() stretches v so that a pattern keeps its proportions and only grows and shrinks with the piece. Every field meets itself after one turn and has no jumps, so nothing is torn or jagged.
import type { Model } from './model.ts'

const TAU = Math.PI * 2
const fr = (x: number) => x - Math.floor(x)
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** Random 0..1 for a lattice point. */
export const rand = (i: number, j: number, k = 0) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }

/** Smooth value noise, -1..1, that wraps around every `wrap` cells in u. */
export function noise(u: number, v: number, wrap: number, seed = 0) {
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, w = (n: number) => ((n % wrap) + wrap) % wrap
  const s = (x: number) => x * x * (3 - 2 * x), A = s(a), B = s(b)
  const r = (x: number, y: number) => rand(w(x), y, seed) * 2 - 1
  return (r(i, j) * (1 - A) + r(i + 1, j) * A) * (1 - B) + (r(i, j + 1) * (1 - A) + r(i + 1, j + 1) * A) * B
}

/** Nearest and second nearest point of a jittered grid of `size` mm cells that wraps every `around` mm, and the nearest one's centre and cell. */
export function cells(u: number, v: number, size: number, around: number, seed: number) {
  const n = Math.max(3, Math.round(around / size)), su = around / n, ci = Math.floor(u / su), cj = Math.floor(v / size)
  let f1 = Infinity, f2 = Infinity, cx = 0, cy = 0, id = 0
  for (let di = -2; di <= 2; di++) for (let dj = -2; dj <= 2; dj++) {
    const i = ci + di, j = cj + dj, k = ((i % n) + n) % n
    const x = (i + 0.15 + 0.7 * rand(k, j, seed)) * su, y = (j + 0.15 + 0.7 * rand(k, j, seed + 7)) * size, d = Math.hypot(u - x, v - y)
    if (d < f1) { f2 = f1; f1 = d; cx = x; cy = y; id = rand(k, j, seed + 13) } else if (d < f2) f2 = d
  }
  return { f1, f2, cx, cy, id }
}

/** Scales in staggered rows of circles of radius r, a whole number around, each row lying on the one above it; every scale stands out most at its lower edge, which slopes over `soft` mm. 0..1. */
function scales(u: number, v: number, r: number, around: number, soft: number, lift: number) {
  const n = Math.max(3, Math.round(around / (2 * r))), w = around / n, j0 = Math.floor(v / r); let h = 0
  for (let j = j0 - 1; j <= j0 + 2; j++) { // the highest row that covers the point lies on top
    const off = j & 1 ? w / 2 : 0, d = Math.hypot(((u - off) / w - Math.round((u - off) / w)) * 2 * r, v - j * r), on = sm(r * 1.03, r * 1.03 - soft, d)
    h += (sm(0, 1, (j * r - v) / r + lift) - h) * on
  }
  return h
}

export interface Field { d: number; /** Above 0 the wall is there, below 0 there is a hole. */ open: number }
const SOLID = 1e3

/** Where holes and textures may go: k is how wide the piece is here against its average, foot and top the lowest and highest v for a hole at an angle, from and to the texture's own ends. */
export interface Room { k: number; foot: (a: number) => number; top: (a: number) => number; from: number; to: number }
const ANY: Room = { k: 1, foot: () => -1e9, top: () => 1e9, from: 0, to: 0 }
/** mm to the nearest end of where holes may go. */
export const inset = (R: Room, a: number, v: number) => Math.min(v - R.foot(a), R.top(a) - v) * R.k

/** The deform at a point. `around` is the piece's average circumference in mm, t its height 0..1. */
export function deformAt(m: Model, a: number, v: number, t: number, around: number, R = ANY): Field {
  const D = m.deform, A = D.amount, u = (a / TAU) * around, size = around / Math.max(3, D.count)
  /** 0..1 from one ridge to the next, 1 on the ridge, which is as round as a nozzle leaves it. */
  const ridge = (x: number) => { const y = Math.abs(2 * fr(x) - 1); return Math.max(0, 1 - (Math.sqrt(y * y + 0.0025) - 0.05) / 0.9512) }
  switch (D.type) {
    case 'none': return { d: 0, open: SOLID }
    case 'spiral': return { d: A * ridge((D.count * a) / TAU + D.turn * t) ** 1.6, open: SOLID }
    case 'pleats': return { d: A * ridge((D.count * a) / TAU + D.turn * t), open: SOLID }
    case 'waves': return { d: A * 0.5 * (1 + Math.sin(D.count * a + TAU * D.up * t + D.turn * TAU * t)), open: SOLID }
    case 'rings': return { d: A * 0.5 * (1 + Math.sin(TAU * D.up * t)), open: SOLID }
    case 'diamonds': { const c = 2 * Math.round(D.count / 2), p = (c * a) / TAU + D.turn * t, x = fr(p), y = fr(D.up * t + (Math.floor(p) & 1) / 2); return { d: A * (1 - Math.max(Math.abs(2 * x - 1), Math.abs(2 * y - 1))), open: SOLID } }
    case 'facets': { // flat triangles between random points of a coarse grid
      const x = u / size, y = v / (size * 0.866) + D.seed * 31, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, n = Math.max(3, D.count)
      const h = (p: number, q: number) => rand(((p % n) + n) % n, q, D.seed) * A
      return { d: f + g < 1 ? h(i, j) + (h(i + 1, j) - h(i, j)) * f + (h(i, j + 1) - h(i, j)) * g : h(i + 1, j + 1) + (h(i, j + 1) - h(i + 1, j + 1)) * (1 - f) + (h(i + 1, j) - h(i + 1, j + 1)) * (1 - g), open: SOLID }
    }
    case 'crumple': { // ridged noise: soft folds with sharp creases
      const k = Math.max(2, D.count), x = (a / TAU) * k, y = v / ((around / k) * 1.2)
      let s = 0; for (let o = 0, amp = 1, f = 1; o < 3; o++, amp *= 0.5, f *= 2) s += amp * (1 - Math.abs(noise(x * f, y * f, k * f, D.seed + o)))
      return { d: A * (s / 1.75 - 0.3), open: SOLID }
    }
    case 'bubbles': { // packed like foam: each row sits in the gaps of the last
      const row = size * 0.866, j0 = Math.round(v / row); let s = 0 // a soft maximum, so the creases between bubbles are round too
      for (let j = j0 - 1; j <= j0 + 1; j++) for (const i of [0, 1]) { const x = fr(u / size - (j & 1) / 2) - i, d = Math.hypot(x * size, v - j * row) / (size * 0.58); s += Math.exp(16 * (1 - d * d)) }
      return { d: A * Math.sqrt(Math.max(0, Math.log(s) / 16) + 0.02), open: SOLID }
    }
    case 'scales': return { d: A * scales(u, v, size / 2, around, Math.max(1.5, size * 0.08), 0.15), open: SOLID }
    case 'cells': { // sunk cells with ridges between, and a hole in the middle of each
      const c = cells(u, v, size, around, D.seed), hole = size * 0.12, fits = D.holes && inset(R, (c.cx / around) * TAU, c.cy) > hole * R.k
      return { d: A - A * sm(0, size * 0.35, c.f2 - c.f1), open: fits ? c.f1 - hole : SOLID }
    }
    case 'lattice': { // two sets of helical bands, steeper than 45 degrees, with almond-shaped gaps that close in points before the foot and the rim
      const k = Math.max(2, D.count), lean = D.turn || 1.2, p = (a / TAU) * k, q = (v / around) * k * lean, b1 = Math.abs(2 * fr(p + q) - 1), b2 = Math.abs(2 * fr(p - q) - 1), band = Math.max(b1, b2)
      return { d: A * sm(0.55, 0.9, band), open: D.holes ? band - 0.62 + 0.8 * sm(14, 0, inset(R, a, v)) : SOLID }
    }
    case 'pores': { // lumps of stone with holes where it is thinnest
      const k = Math.max(2, D.count), x = (a / TAU) * k, y = v / (around / k), n = noise(x, y, k, D.seed) * 0.7 + noise(2 * x, 2 * y, 2 * k, D.seed + 3) * 0.3
      return { d: A * (0.5 + 0.5 * n), open: D.holes ? n + 0.4 + 1.2 * sm(10, 0, inset(R, a, v)) : SOLID }
    }
  }
}

/** Rows as high as their columns are wide times this. */
const PITCH: Partial<Record<Model['texture']['type'], number>> = { honeycomb: 0.866, lace: 0.866, stars: 0.866, dots: 0.866, diamondholes: 0.8 }
/** Smallest repeat in mm that still leaves holes and the walls between them wide enough to print. */
const LEAST: Partial<Record<Model['texture']['type'], number>> = { honeycomb: 4.5, lace: 9, stars: 9, dots: 4, diamondholes: 5 }

/** The texture at a point: up to `depth` mm out, and holes for the open kinds. */
export function textureAt(m: Model, a: number, v: number, t: number, around: number, skin: boolean, R = ANY): Field {
  const T = m.texture, least = LEAST[T.type] ?? 1.5, s = Math.max(least, T.size)
  if (T.type === 'none') return { d: 0, open: SOLID }
  // a whole number of repeats both ways, even where neighbours take turns, so the pattern closes round the piece and ends on whole rows
  const pair = T.type === 'herring' || T.type === 'basket', n = pair ? 2 * Math.max(2, Math.round(around / s / 2)) : Math.max(3, Math.round(around / s)), w = around / n, u = (a / TAU) * around
  const high = w * (PITCH[T.type] ?? 1), long = R.to - R.from, rows = Math.max(1, Math.round(long / high)), p = long > 0 ? long / rows : high, x = u / w, y = (v - R.from) / p
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy
  if (long > 0 && (y < 0 || y > rows)) return { d: 0, open: SOLID }
  // a relief fades out over 1.5 mm where it stops partway up
  const fade = long > 0 ? (T.from > 0 ? sm(0, 1.5, y * p) : 1) * (T.to < 1 ? sm(0, 1.5, (rows - y) * p) : 1) : 1, up = (h: number) => ({ d: T.depth * h * fade, open: SOLID })
  if (PITCH[T.type]) {
    const off = iy & 1 ? 0.5 : 0, gx = fr(x + off) - 0.5, X = gx * w, Y = (fy - 0.5) * p, mid = R.from + (iy + 0.5) * p, small = w * R.k < least * 0.8 ? 1 : 0
    // holes shrink a little where the piece is narrow, so the wall between them keeps at least 1.2 mm
    const slim = (strut: number) => Math.max(0, (1.2 / R.k - strut) / 2)
    let open = SOLID, tall = 0
    if (T.type === 'dots') { tall = Math.min(1.6, w * 0.2); open = Math.hypot(X, Y) - tall }
    else if (T.type === 'diamondholes') { const g = slim(w * 0.33); tall = 0.46 * w; open = (Math.abs(X) * 1.7 + Math.abs(Y) - 0.51 * w) / 1.97 + g } // tall diamonds: their tops lean about 30 degrees
    else if (T.type === 'honeycomb') { const g = slim(w * 0.18); tall = w * 0.48; open = Math.max(Math.abs(X), Math.abs(X) * 0.5 + Math.abs(Y) * 0.866) - w * 0.41 + g } // hexagons standing on a point, so no edge of a hole is flat on top
    else { // a rosette: a middle hole and six petals round it, all small enough to bridge
      const star = T.type === 'stars', g = slim(w * (star ? 0.1 : 0.115)), ring = w * (star ? 0.27 : 0.28), long_ = w * (star ? 0.145 : 0.1) - g, wide = w * (star ? 0.05 : 0.082) - g * 0.6; tall = ring + long_
      open = Math.hypot(X, Y) - w * (star ? 0.06 : 0.075) + g
      const b = Math.round((Math.atan2(Y, X) - Math.PI / 6) / (Math.PI / 3)) * (Math.PI / 3) + Math.PI / 6, c = Math.cos(b), z = Math.sin(b), lx = X * c + Y * z - ring, ly = -X * z + Y * c
      open = Math.min(open, (Math.hypot(lx / long_, ly / wide) - 1) * Math.min(long_, wide))
    }
    if (skin || !T.holes) return up(sm(0, Math.max(0.8, s * 0.12), open))
    // only whole holes: one that would run into the foot, the rim or the flange is left out
    return { d: 0, open: small || inset(R, a - (X / around) * TAU, mid) < tall * R.k ? SOLID : open }
  }
  switch (T.type) {
    case 'knit': { // V stitches; each reaches a little into the rows above and below
      const gx = Math.abs(fx - 0.5) * 2 - 0.5; let h = 0
      for (let j = -1; j <= 1; j++) h = Math.max(h, 1 - (gx * 2.2) ** 2 - ((fy - 0.5 + j + gx * 0.9) * 2.4) ** 2)
      return up(h)
    }
    case 'herring': { const h = Math.abs(2 * fr(y * 2 + (ix & 1 ? 1 : -1) * fx) - 1); return up(sm(0.2, 0.8, h)) }
    case 'basket': { const over = (ix + iy) & 1, g = over ? fx : fy, e = over ? fy : fx; return up(Math.max(0, Math.sin(Math.PI * g)) * sm(0, 0.1, Math.min(e, 1 - e))) }
    case 'ribs': return up(1 - Math.abs(2 * fx - 1))
    case 'grain': return up(0.5 + 0.5 * noise(x * 2, y * 2, n * 2, 5))
    case 'fishscale': return up(scales(u, v, w / 2, around, Math.max(0.8, w * 0.1), 0.2))
  }
  return { d: 0, open: SOLID }
}
