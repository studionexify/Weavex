// Stlnex deforms and textures: how far the wall moves out at a point (mm), and whether it is open there. u runs around the piece in mm, v up it in mm.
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

/** Nearest and second nearest point of a jittered grid of `size` mm cells that wraps every `around` mm, and the nearest one's centre. */
function cells(u: number, v: number, size: number, around: number, seed: number) {
  const n = Math.max(3, Math.round(around / size)), su = around / n, ci = Math.floor(u / su), cj = Math.floor(v / size)
  let f1 = Infinity, f2 = Infinity, cx = 0, cy = 0
  for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
    const i = ci + di, j = cj + dj, k = ((i % n) + n) % n
    const x = (i + 0.15 + 0.7 * rand(k, j, seed)) * su, y = (j + 0.15 + 0.7 * rand(k, j, seed + 7)) * size, d = Math.hypot(u - x, v - y)
    if (d < f1) { f2 = f1; f1 = d; cx = x; cy = y } else if (d < f2) f2 = d
  }
  return { f1, f2, cx, cy }
}

/** Staggered rows of circles of radius r, a whole number around: distance to the centre of the circle a point is in, and its row and centre height. */
function nearestRow(u: number, v: number, r: number, around: number, rows: (j: number) => boolean) {
  const n = Math.max(3, Math.round(around / (2 * r))), w = around / n, j0 = Math.floor(v / r)
  let best = { d: Infinity, cy: 0, j: 0 }
  for (let j = j0 + 2; j >= j0 - 1; j--) {
    if (!rows(j)) continue
    const off = j % 2 ? w / 2 : 0, i = Math.round((u - off) / w), cx = i * w + off, d = Math.hypot(u - cx, v - j * r)
    if (d < r * 1.02) return { d, cy: j * r, j } // the highest row that covers the point lies on top
    if (d < best.d) best = { d, cy: j * r, j }
  }
  return best
}

export interface Field { d: number; /** Above 0 the wall is there, below 0 there is a hole. */ open: number }
const SOLID = 1e3

/** The deform at a point. `around` is the piece's circumference in mm here, t its height 0..1. */
export function deformAt(m: Model, a: number, v: number, t: number, around: number): Field {
  const D = m.deform, A = D.amount, u = (a / TAU) * around
  switch (D.type) {
    case 'none': return { d: 0, open: SOLID }
    case 'spiral': { const x = fr((D.count * a) / TAU + D.turn * t); return { d: A * (1 - Math.abs(2 * x - 1)) ** 1.6, open: SOLID } }
    case 'pleats': { const x = fr((D.count * a) / TAU + D.turn * t); return { d: A * (1 - Math.abs(2 * x - 1)), open: SOLID } }
    case 'waves': return { d: A * 0.5 * (1 + Math.sin(D.count * a + TAU * D.up * t + D.turn * TAU * t)), open: SOLID }
    case 'rings': return { d: A * 0.5 * (1 + Math.sin(TAU * D.up * t)), open: SOLID }
    case 'diamonds': { const x = fr((D.count * a) / TAU + D.turn * t), y = fr(D.up * t + (Math.floor((D.count * a) / TAU + D.turn * t) % 2) / 2); return { d: A * (1 - Math.max(Math.abs(2 * x - 1), Math.abs(2 * y - 1))), open: SOLID } }
    case 'facets': { // flat triangles between random points of a coarse grid
      const s = around / Math.max(3, D.count), x = u / s, y = v / (s * 0.866) + D.seed * 31, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, n = Math.max(3, D.count)
      const h = (p: number, q: number) => rand(((p % n) + n) % n, q, D.seed) * A
      return { d: f + g < 1 ? h(i, j) + (h(i + 1, j) - h(i, j)) * f + (h(i, j + 1) - h(i, j)) * g : h(i + 1, j + 1) + (h(i, j + 1) - h(i + 1, j + 1)) * (1 - f) + (h(i + 1, j) - h(i + 1, j + 1)) * (1 - g), open: SOLID }
    }
    case 'crumple': { // ridged noise: soft folds with sharp creases
      const k = Math.max(2, D.count), w = k, x = (a / TAU) * k, y = v / ((around / k) * 1.2)
      let s = 0; for (let o = 0, amp = 1, f = 1; o < 3; o++, amp *= 0.5, f *= 2) s += amp * (1 - Math.abs(noise(x * f, y * f, w * f, D.seed + o)))
      return { d: A * (s / 1.75 - 0.3), open: SOLID }
    }
    case 'bubbles': { const r = around / Math.max(3, D.count) / 2, c = nearestRow(u, v, r * 1.73, around, () => true); return { d: A * Math.sqrt(Math.max(0, 1 - (c.d / (r * 1.05)) ** 2)), open: SOLID } }
    case 'scales': { // the highest scale covering a point is on top; it stands out most at its lower edge
      const r = around / Math.max(3, D.count) / 2, c = nearestRow(u, v, r, around, () => true)
      return { d: c.d < r * 1.02 ? A * sm(0, 1, (c.cy - v) / r + 0.15) : 0, open: SOLID }
    }
    case 'cells': { // sunk cells with ridges between, and a hole in the middle of each
      const c = cells(u, v, around / Math.max(3, D.count), around, D.seed), edge = c.f2 - c.f1, hole = (around / Math.max(3, D.count)) * 0.12
      return { d: -A * sm(0, around / Math.max(3, D.count) * 0.35, edge) + A, open: D.holes ? c.f1 - hole : SOLID }
    }
    case 'lattice': { // two sets of helical bands, steeper than 45 degrees, with almond-shaped gaps
      const k = Math.max(2, D.count), lean = D.turn || 1.2, p = (a / TAU) * k, q = (v / around) * k * lean, b1 = Math.abs(2 * fr(p + q) - 1), b2 = Math.abs(2 * fr(p - q) - 1), band = Math.max(b1, b2)
      return { d: A * sm(0.55, 0.9, band), open: D.holes ? band - 0.62 : SOLID }
    }
    case 'pores': { // lumps of stone with holes where it is thinnest
      const k = Math.max(2, D.count), x = (a / TAU) * k, y = v / (around / k), n = noise(x, y, k, D.seed) * 0.7 + noise(2 * x, 2 * y, 2 * k, D.seed + 3) * 0.3
      return { d: A * (0.5 + 0.5 * n), open: D.holes ? n + 0.45 : SOLID }
    }
  }
}

/** The texture at a point: up to `depth` mm out, and holes for the open kinds. */
export function textureAt(m: Model, a: number, v: number, t: number, around: number, skin: boolean): Field {
  const T = m.texture, s = Math.max(1.5, T.size), u = (a / TAU) * around, n = Math.max(3, Math.round(around / s)), w = around / n, x = u / w, y = v / s
  if (T.type === 'none' || t < T.from || t > T.to) return { d: 0, open: SOLID }
  const cut = T.holes && !skin, hole = (open: number) => cut ? { d: 0, open } : { d: T.depth * sm(0, 0.15, -open / s) * -1 + T.depth, open: SOLID }
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy
  switch (T.type) {
    case 'knit': { const gx = Math.abs(fx - 0.5) * 2, h = Math.max(0, 1 - ((gx - 0.5) * 2.2) ** 2 - ((fy - 0.5 + (gx - 0.5) * 0.9) * 2.4) ** 2); return { d: T.depth * h, open: SOLID } }
    case 'herring': { const dir = ix % 2 ? 1 : -1, h = Math.abs(2 * fr(y * 2 + dir * fx) - 1); return { d: T.depth * sm(0.2, 0.8, h), open: SOLID } }
    case 'basket': { const over = (ix + iy) % 2 === 0, g = over ? Math.sin(Math.PI * fy) : Math.sin(Math.PI * fx); return { d: T.depth * g ** 0.6, open: SOLID } }
    case 'ribs': return { d: T.depth * (1 - Math.abs(2 * fx - 1)), open: SOLID }
    case 'grain': return { d: T.depth * (0.5 + 0.5 * noise(x * 2, y * 2, n * 2, 5)), open: SOLID }
    case 'fishscale': { const c = nearestRow(u, v, s / 2, around, () => true); return { d: c.d < s * 0.51 ? T.depth * sm(0, 1, (c.cy - v) / (s / 2) + 0.2) : 0, open: SOLID } }
    case 'dots': { const off = iy % 2 ? 0.5 : 0, gx = fr(x + off) - 0.5, gy = fy - 0.5; return hole(Math.hypot(gx * w, gy * s) - Math.min(1.6, s * 0.18)) }
    case 'diamondholes': { const off = iy % 2 ? 0.5 : 0, gx = Math.abs(fr(x + off) - 0.5), gy = Math.abs(fy - 0.5); return hole((gx + gy * 0.6 - 0.3) * s) } // tall diamonds: their tops lean under 40 degrees
    case 'honeycomb': { // hexagons standing on a point, so no edge of a hole is flat on top
      const off = iy % 2 ? 0.5 : 0, gx = Math.abs(fr(x + off) - 0.5) * w, gy = Math.abs(fy - 0.5) * s, r = Math.min(w, s) * 0.4
      return hole(Math.max(gx, gx * 0.5 + gy * 0.866) - r)
    }
    case 'lace': case 'stars': { // a rosette: a middle hole and petals round it, all small enough to bridge
      const off = iy % 2 ? 0.5 : 0, gx = (fr(x + off) - 0.5) * w, gy = (fy - 0.5) * s, r = Math.hypot(gx, gy), ang = Math.atan2(gy, gx)
      const petals = T.type === 'stars' ? Math.max(0, Math.cos(6 * ang)) ** 4 : 0.5 + 0.5 * Math.cos(6 * ang), core = s * 0.09, ring = s * 0.3
      const petal = T.type === 'stars' ? s * (0.1 + 0.28 * petals) - r : Math.min(s * 0.11 * petals - Math.abs(r - ring) * 0.9, r - core * 1.6)
      return hole(-Math.max(core - r, petal))
    }
  }
  return { d: 0, open: SOLID }
}
