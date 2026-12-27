import { type PuffType, type Shape, clamp, hash, smooth } from './design.ts'
import { soft } from './fields.ts'
import { press } from './parts.ts'
import { frame, profile, wholeOf } from './shape.ts'

/** Whether anything at all stands out from the wall, or is pressed into it. */
export const isRaised = (s: Shape) => (s.puff !== 'none' && s.puffOut !== 0) || s.parts.length > 0

const TAU = Math.PI * 2, frac = (x: number) => x - Math.floor(x), odd = (i: number) => ((i % 2) + 2) % 2
const dome = (d2: number) => (d2 < 1 ? Math.sqrt(1 - d2) : 0)
const spot = (x: number, y: number, r: number) => Math.exp(-(x * x + y * y) / (r * r))

/** One-off motifs in a box from -1 to 1, y up. Below 0 goes into the wall. */
function skull(x: number, y: number) {
  const ax = Math.abs(x), jaw = y < -0.2 ? 1 - 0.32 * smooth(-0.2, -0.55, y) : 1
  let k = 0.7 * dome((x / (0.9 * jaw)) ** 2 + ((y - 0.02) / 0.98) ** 4)
  k -= 1.05 * smooth(1.15, 0.55, Math.hypot((ax - 0.37) / 0.27, (y - 0.12 + ax * 0.12) / 0.25))
  k -= 0.8 * smooth(1.15, 0.5, Math.hypot(x / (0.15 + 0.2 * Math.max(0, -0.12 - y)), (y + 0.3) / 0.17))
  k += 0.2 * spot(ax - 0.62, y + 0.2, 0.17) + 0.14 * spot(ax - 0.36, y - 0.46, 0.2)
  if (y < -0.52 && y > -0.92 && ax < 0.5) k -= 0.35 * Math.abs(Math.cos(x * 10.5)) ** 6 + 0.35 * spot(0, y + 0.72, 0.05)
  return k
}
function face(x: number, y: number) {
  const ax = Math.abs(x)
  let k = 0.42 * dome((x / 0.84) ** 2 + y ** 2)
  k -= 0.5 * spot((ax - 0.34) / 1.3, y - 0.16, 0.2); k += 0.42 * spot((ax - 0.34) / 1.3, y - 0.13, 0.11) + 0.4 * spot((ax - 0.36) / 2.4, y - 0.42, 0.11)
  k += 0.85 * smooth(0.45, -0.2, y) * smooth(-0.36, -0.2, y) * Math.exp(-((x / 0.15) ** 2)) + 0.3 * spot(ax - 0.17, y + 0.2, 0.09)
  k += 0.42 * spot(x / 2.4, y + 0.46, 0.09) + 0.45 * spot(x / 2, y + 0.63, 0.1) - 0.3 * spot(x / 3, y + 0.545, 0.045) + 0.2 * spot(x / 1.6, y + 0.88, 0.14)
  return k
}
const SINGLE: PuffType[] = ['skull', 'face', 'picture']
/** Forms that appear once, or a few times, at one height. */
export const isSingle = (p: PuffType) => SINGLE.includes(p)

/** Height 0..1 of a repeated form. X counts tiles around (n in all), Y counts rows up. */
function tiled(s: Shape, X: number, Y: number, n: number): number {
  const size = s.puffSize, vary = (i: number, r: number) => 1 - s.puffMix * 0.6 * hash(((i % n) + n) % n, r, s.seed)
  /** Highest of the forms close by; every other row sits half a tile along. */
  const near = (f: (x: number, y: number, r: number, i: number) => number, shift = 0.5, march = false) => {
    let k = 0
    for (let r = Math.floor(Y) - 1; r <= Math.floor(Y) + 1; r++) {
      const x = X - (march ? r : odd(r)) * shift, i0 = Math.floor(x)
      for (let i = i0 - 1; i <= i0 + 1; i++) k = Math.max(k, vary(i, r) * f(x - i - 0.5, Y - r - 0.5, r, i))
    }
    return k
  }
  const u = frac(X) - 0.5, v = frac(Y) - 0.5
  switch (s.puff) {
    case 'pillows': return near((x, y) => dome((x / (0.6 * size)) ** 2 + ((y - x * 0.22) / (0.66 * size)) ** 2))
    case 'bubbles': return near((x, y) => dome((x / (0.6 * size)) ** 2 + (y / (0.68 * size)) ** 2))
    case 'belts': { // a full ring, then a row of bubbles
      const y = frac(Y / 2) * 2 - 1, ring = dome(((Math.abs(y) - 1) / 0.62) ** 2)
      return Math.max(0.8 * ring, vary(Math.floor(X), Math.floor(Y / 2)) * dome((u / (0.5 * size)) ** 2 + (y / (0.6 * size)) ** 2))
    }
    case 'drops': return near((x, y, r) => { // points down, then up, by turns
      const q = clamp((odd(r) ? 0.5 - y / 1.36 : 0.5 + y / 1.36), 0, 1), w = 0.56 * size * q ** 1.25 * Math.sqrt(1 - q ** 5)
      return w > 0.001 ? (w / (0.38 * size)) * dome((x / w) ** 2) : 0
    })
    case 'capsules': {
      const i = Math.floor(X), c = ((i % n) + n) % n, y = Y / 2.4 + (n % 2 ? hash(c, 3, s.seed) : odd(c) * 0.5) + s.puffMix * hash(c, 4, s.seed)
      const f = frac(y) * 2.4, long = f < 1.55, half = long ? 0.775 : 0.425, z = Math.abs(f - (long ? 0.775 : 1.975)), R = 0.425
      return dome((u / (0.58 * size)) ** 2 + (Math.max(0, z - (half - R)) / R) ** 2)
    }
    case 'quilt': return (Math.abs(Math.sin(Math.PI * (X + Y / 2)) * Math.sin(Math.PI * (X - Y / 2)))) ** (0.9 - 0.4 * size)
    case 'rope': return Math.abs(Math.sin(Math.PI * (X + Y / 2))) ** (1.2 - 0.5 * size)
    case 'petals': return near((x, y) => { const q = clamp(y / 1.4 + 0.5, 0, 1), w = 0.62 * size * Math.sqrt(1 - q ** 4) * (0.5 + 0.5 * q); return w > 0.001 ? q * dome((x / w) ** 2) ** 0.5 : 0 })
    case 'weave': {
      const across = odd(Math.floor(X) + Math.floor(Y)), a = across ? v : u, b = across ? u : v
      return dome((a / (0.52 * size)) ** 2) ** 0.8 * (0.45 + 0.55 * Math.cos(Math.PI * b))
    }
    case 'folds': return 0.5 + 0.5 * Math.cos(TAU * (X + 0.3 * size * Math.sin(Math.PI * Y)))
    case 'dimples': return 1 - near((x, y) => dome((x * x + y * y) / (0.52 * size) ** 2))
    case 'studs': return near((x, y) => Math.max(0, 1 - (Math.abs(x) + Math.abs(y)) / (0.72 * size)), 0.5)
    case 'rings': return dome((v / (0.56 * size)) ** 2)
    case 'pebbles': {
      let a = 9, b = 9
      for (let r = Math.floor(Y) - 1; r <= Math.floor(Y) + 1; r++) for (let i = Math.floor(X) - 1; i <= Math.floor(X) + 1; i++) {
        const c = ((i % n) + n) % n, d = Math.hypot(X - i - 0.15 - 0.7 * hash(c, r, s.seed), Y - r - 0.15 - 0.7 * hash(c, r, s.seed + 9))
        if (d < a) { b = a; a = d } else if (d < b) b = d
      }
      return clamp((b - a) * (0.7 + size), 0, 1) ** 0.6
    }
    case 'hexes': return near((x, y) => 1 - clamp(Math.max(Math.abs(x), Math.abs(x) / 2 + Math.abs(y) * 0.75) / (0.5 * size), 0, 1) ** 5)
    case 'bricks': return near((x, y) => (1 - clamp(Math.abs(x) / (0.49 * size), 0, 1) ** 8) * (1 - clamp(Math.abs(y) / (0.48 * size), 0, 1) ** 4))
    case 'stars': return near((x, y) => clamp(1.15 - (2.2 / size) * Math.hypot(x, y) * (1 - 0.4 * Math.sin(5 * Math.atan2(y, x))), 0, 1))
    case 'leaves': return near((x, y, r) => { const lean = odd(r) ? 0.35 : -0.35, q = clamp(y / 1.3 + 0.5, 0, 1), w = 0.46 * size * Math.sin(Math.PI * q ** 0.8), e = Math.abs(x - y * lean); return w > 0.001 ? clamp(1 - e / w, 0, 1) ** 0.6 * (1 - 0.45 * spot(e, 0, 0.06)) : 0 })
    case 'shells': return near((x, y) => { const r = Math.hypot(x, y + 0.5), a = Math.atan2(x, y + 0.5); return dome((r / (1.02 * size) * 2 - 1) ** 2) * clamp(1.6 * (1 - Math.abs(a) / 0.85), 0, 1) * (0.72 + 0.28 * Math.cos(a * 16)) })
    case 'waves': return 0.5 + 0.5 * Math.cos(TAU * (Y + 0.28 * size * Math.sin(TAU * X)))
    case 'arches': { const r = Math.hypot(X - odd(Math.floor(Y)) / 2 - Math.floor(X - odd(Math.floor(Y)) / 2) - 0.5, frac(Y) * 0.6); return Math.abs(Math.cos(Math.PI * 3 * r)) ** (1.4 - 0.6 * size) }
    case 'spikes': return near((x, y) => clamp(1 - Math.hypot(x, y) / (0.52 * size), 0, 1))
    case 'ripples': return near((x, y) => { const r = Math.hypot(x, y); return (0.5 + 0.5 * Math.cos(TAU * 4 * r)) * clamp(1.6 - (2.2 * r) / size, 0, 1) })
    case 'columns': return near((x, y) => dome((x / (0.5 * size)) ** 2 + (Math.max(0, Math.abs(y) - 0.3) / 0.3) ** 2))
    case 'crystal': { let a = 9; for (let r = Math.floor(Y) - 1; r <= Math.floor(Y) + 1; r++) for (let i = Math.floor(X) - 1; i <= Math.floor(X) + 1; i++) { const c = ((i % n) + n) % n; a = Math.min(a, Math.abs(X - i - 0.15 - 0.7 * hash(c, r, s.seed)) + Math.abs(Y - r - 0.15 - 0.7 * hash(c, r, s.seed + 9))) } return clamp(1 - a / size, 0, 1) }
    case 'lattice': return Math.max(Math.abs(Math.cos(Math.PI * (X + Y / 2))), Math.abs(Math.cos(Math.PI * (X - Y / 2)))) ** (8 - 4 * size)
    case 'blooms': return near((x, y) => { const r = Math.hypot(x, y), w = 0.5 * size * (0.7 + 0.3 * Math.cos(6 * Math.atan2(y, x))); return Math.max(dome((r / w) ** 2) * (0.55 + 0.45 * clamp(r / 0.2, 0, 1)), dome((r / 0.1) ** 2)) })
    case 'drape': { const up = Y / Math.max(1, s.puffUp); return Math.abs(Math.cos(Math.PI * (X + n * 0.2 * size * (1 - up) ** 2.2))) ** 0.8 } // swirls at the foot, hangs straight at the top
    case 'grain': { // upright lines that bend round knots, like wood or a map
      const a = (TAU * X) / n, h = s.seed
      return 0.5 + 0.5 * Math.cos(TAU * (X + 0.55 * size * (Math.sin(2 * a + 1.8 * Math.sin(Y * 0.9 + h)) + 0.8 * Math.sin(3 * a - 1.5 * Y + h * 2) + 0.45 * Math.sin(5 * a + 2.3 * Y + h * 3))))
    }
    case 'pearls': return near((x, y) => dome((x * x + y * y) / (0.56 * size) ** 2), 1 / 3, true)
    case 'lozenge': return near((x, y) => clamp(1 - (2 * Math.abs(x) + Math.abs(y)) / size, 0, 1) ** 0.6)
    case 'fins': return clamp(1 - Math.abs(u) * (2.8 / size), 0, 1) * (0.55 + 0.45 * Math.cos(TAU * (Y / 2 + (((Math.floor(X) % n) + n) % n) / n)))
    case 'plait': { let k = 0; for (let i = 0; i < 3; i++) { const p = TAU * (Y / 2 + i / 3); k = Math.max(k, dome(((u - 0.27 * Math.sin(p)) / (0.24 * size)) ** 2) * (0.72 + 0.28 * Math.cos(2 * p))) } return k }
    case 'cushions': return (Math.abs(Math.sin(Math.PI * X)) * Math.abs(Math.sin(Math.PI * Y))) ** (1 - 0.5 * size)
    case 'ruffles': return frac(Y + 0.22 * size * Math.sin(TAU * X)) ** 1.2
    // fat leaves that lean over and lap across each other, two rows deep
    case 'twistleaf': return near((x, y) => { const v = y / 1.12, w = 0.6 * size * Math.max(0, 1 - Math.abs(v) ** 1.7) ** 0.9; return w > 0.01 ? dome(((x - 0.42 * Math.sin((Math.PI / 2) * v)) / w) ** 2) ** 0.8 * (1 - 0.35 * v * v) : 0 })
    case 'curls': { // thin fins that swing to and fro, each swelling where its neighbours draw in
      const p = X + 0.3 * size * Math.sin(TAU * Y / 2), i = Math.floor(p), f = Math.abs(p - i - 0.5) * 2
      return (1 - f) ** 0.8 * (0.42 + 0.58 * (0.5 + 0.5 * Math.cos(TAU * (Y / 2 + (((i % n) + n) % n) * (n % 2 ? (n - 1) / 2 / n : 0.5) + 0.25))))
    }
    case 'pits': { const m = 2 * Math.max(Math.abs(u), Math.abs(v)), p = 0.42 * Math.min(1.6, size); return m > p ? (1 - m) / (1 - p) : 1 - 0.85 * smooth(p, p * 0.45, m) }
    case 'sparkle': return near((x, y) => clamp(1 - (Math.abs(x) / 0.62) ** 0.62 - (Math.abs(y) / (0.95 * size)) ** 0.62, 0, 1) ** 0.75)
    case 'discs': { // flat discs on top of one another, at three heights
      let k = 0
      for (let r = Math.floor(Y) - 2; r <= Math.floor(Y) + 1; r++) for (let i = Math.floor(X) - 1; i <= Math.floor(X) + 1; i++) {
        const c = ((i % n) + n) % n, h = (1 + Math.floor(3 * hash(c, r, s.seed + 2))) / 3, d = Math.hypot(X - i - hash(c, r, s.seed), (Y - r - 0.5 - hash(c, r, s.seed + 9)) * 0.9)
        k = Math.max(k, h * smooth(0, 0.1, (0.55 + 0.35 * hash(c, r, s.seed + 5)) * size - d))
      }
      return k
    }
    case 'panels': return smooth(0.02, 0.1, 0.4 * Math.min(1.2, size) - Math.abs(u))
    case 'melt': return smooth(0.42, 0.6 + 0.1 * (1.6 - size), 0.72 * soft(X, Y * 0.9, n, s.seed) + 0.28 * soft(2 * X, Y * 2, 2 * n, s.seed + 1))
    case 'eggcrate': return 0.5 + 0.5 * Math.cos(TAU * X) * Math.cos(TAU * Y / 2) * Math.min(1, 0.4 + 0.6 * size)
    case 'lumps': { const q = 0.62 * soft(X, Y, n, s.seed) + 0.38 * soft(2 * X + 0.5, 1.8 * Y, 2 * n, s.seed + 3); return clamp((q - 0.22) * 1.6 * size, 0, 1) }
    case 'swirls': return near((x, y) => { const r = Math.hypot(x, y); return (0.5 + 0.5 * Math.cos(Math.atan2(y, x) - 17 * r)) * clamp((0.56 * size - r) / 0.12, 0, 1) })
    case 'origami': return Math.abs(2 * frac(X + 0.45 * size * Math.abs(2 * frac(Y / 2) - 1)) - 1)
    case 'drips': { // glaze that ran down from the rim
      const i = Math.floor(X), c = ((i % n) + n) % n, end = 0.12 + 0.72 * hash(c, 1, s.seed), t = Y / Math.max(1, s.puffUp), w = 0.5 * size * (0.55 + 0.35 * hash(c, 2, s.seed)), y = (t - end) * 7
      return y > 0 ? Math.max(dome((u / w) ** 2) * 0.78, y < 1.2 ? dome((u / (w * 1.15)) ** 2 + (y / 1.1 - 0.5) ** 2 * 1.4) : 0, smooth(0.86, 0.94, t) * 0.8) : y > -0.5 ? dome((u / (w * 1.15)) ** 2 + ((y + 0.02) / 1.1 - 0.5) ** 2 * 1.4) : 0
    }
    case 'bark': { const w = X + 0.7 * soft(X / 2, Y * 0.8, Math.max(1, Math.round(n / 2)), s.seed), a = Math.abs(2 * frac(w) - 1), b = soft(X, Y * 1.6, n, s.seed + 4); return clamp(a ** 0.7 * (0.55 + 0.6 * b) * (0.6 + 0.4 * size), 0, 1) }
    case 'chain': { const y = frac(Y) - 0.5, ring = dome(((Math.hypot(u / 0.34, y / 0.42) - 0.78) / (0.4 * size)) ** 2), y2 = Math.abs(frac(Y + 0.5) - 0.5); return Math.max(ring, 0.8 * dome((u / 0.12) ** 2 + (Math.max(0, y2 - 0.16) / 0.1) ** 2)) }
    case 'donuts': return near((x, y) => dome(((Math.hypot(x, y) - 0.32 * size) / 0.19) ** 2))
    case 'ziggurat': { const m = 2 * Math.max(Math.abs(u), Math.abs(v)); return Math.min(4, Math.floor((1 - m) * 4.6 * Math.min(1.4, size) + 0.35)) / 4 }
    case 'facets': { // three-sided pyramids that fill the wall
      const p = X + Y / 2, q = X - Y / 2, a = frac(p), b = frac(q), c = frac(Y), m = Math.min(a, 1 - a, b, 1 - b, Math.max(c, 1 - c) - 0.18)
      return clamp((2.6 * m) / size, 0, 1)
    }
    case 'hearts': return near((x, y) => { const a = x * 2.5 / size, z = y * 2.5 / size + 0.1, c = a * a + z * z - 1, f = c * c * c - a * a * z * z * z; return clamp(-f, 0, 1) ** 0.4 })
  }
  return 0
}

/** Outward push, -1..1, at angle a and height t, before it is made printable. */
export function form(s: Shape, a: number, t: number): number {
  const n = Math.max(1, Math.round(s.puffAround))
  let k: number
  if (isSingle(s.puff)) {
    // the first one faces the viewer
    const turn = frac((a / TAU + 0.184) * n + 0.5) - 0.5, r = profile(s, s.puffAt)
    const m = s.puffPic, flat = s.puff === 'picture' && m ? Math.min(1, m.h / m.w) : 1, box = s.puffSize * Math.min((s.height * 0.32) / flat, (TAU * r * (flat < 0.6 ? 0.3 : 0.44)) / n), x = (turn * TAU * r) / n / box, y = ((t - s.puffAt) * s.height) / box
    if (s.puff === 'picture') {
      if (!m) return 0
      const k = 1 / Math.max(m.w, m.h), px = (x / 2 / k + m.w / 2) - 0.5, py = (m.h / 2 - y / 2 / k) - 0.5, i = Math.floor(px), j = Math.floor(py)
      const dark = (i: number, j: number) => (i < 0 || j < 0 || i >= m.w || j >= m.h ? 0 : 1 - m.data[j * m.w + i] / 255), f = px - i, g = py - j
      return (dark(i, j) * (1 - f) + dark(i + 1, j) * f) * (1 - g) + (dark(i, j + 1) * (1 - f) + dark(i + 1, j + 1) * f) * g
    }
    return Math.abs(x) < 1.6 && Math.abs(y) < 1.6 ? (s.puff === 'skull' ? skull(x, y) : face(x, y)) : 0
  }
  const e = s.puffEdge, z = e ? (t - e) / (1 - 2 * e) : t
  k = tiled(s, (a / TAU + s.puffTurn * t) * n, clamp(z, 0, 1) * s.puffUp, n) ** (1.8 - 1.4 * s.puffFull)
  const f = s.puffFade
  return k * (e ? smooth(0, e * 0.35, t - e * 0.7) * smooth(0, e * 0.35, 1 - t - e * 0.7) : 1) * (f > 0 ? 1 - f * (1 - smooth(0, 1, t)) : 1 + f * smooth(0, 1, t))
}

const AROUND = 288
/** Steepest wall the raised forms may add up to: about 48 degrees, in or out. */
const SLOPE = 1.1
interface Map2 { rows: number; h: Float32Array; /** Furthest out, mm. */ peak: number; /** A calmer copy that cords can bend round, and its steepest slope across. */ calm?: Float32Array; steep: number }
const maps = new WeakMap<Shape, Map2>()

/** All pushes in mm, with every slope eased until each layer can rest on the one below. */
function build(s: Shape): Map2 {
  const rows = clamp(Math.round(s.height / 0.8), 24, 500), dz = s.height / rows, h = new Float32Array(AROUND * (rows + 1))
  if (s.puff !== 'none' && s.puffOut) for (let j = 0; j <= rows; j++) for (let i = 0; i < AROUND; i++) h[j * AROUND + i] = s.puffOut * form(s, (i / AROUND) * TAU, j / rows)
  const wall = Float32Array.from({ length: rows + 1 }, (_, j) => profile(s, j / rows)), over = s.parts.length ? press(s, AROUND, rows, wall) : null
  // nothing goes so far in that the piece closes
  if (over) for (let i = 0; i < h.length; i++) h[i] = Math.max(h[i] + over[0][i] + over[1][i], -0.5 * wall[Math.floor(i / AROUND)])
  // the wall's own lean uses up part of the slope
  const lean = Array.from({ length: rows + 1 }, (_, j) => (j ? wall[j] - wall[j - 1] : 0)), least = 0.12 * dz
  for (let j = 1; j <= rows; j++) { const up = Math.max(least, SLOPE * dz - lean[j]); for (let i = 0; i < AROUND; i++) h[j * AROUND + i] = Math.min(h[j * AROUND + i], h[(j - 1) * AROUND + i] + up) }
  for (let j = rows; j >= 1; j--) { const down = Math.max(least, SLOPE * dz + lean[j]); for (let i = 0; i < AROUND; i++) h[(j - 1) * AROUND + i] = Math.min(h[(j - 1) * AROUND + i], h[j * AROUND + i] + down) }
  // Rounds edges to what these columns can hold, or an edge that leans would climb in steps. Every slope stays as gentle as it was.
  for (let j = 0; j <= rows; j++) for (let pass = 0; pass < 2; pass++) {
    const row = h.subarray(j * AROUND, (j + 1) * AROUND), first = row[0]; let was = row[AROUND - 1]
    for (let i = 0; i < AROUND; i++) { const now = row[i]; row[i] = (was + 2 * now + (i + 1 < AROUND ? row[i + 1] : first)) / 4; was = now }
  }
  let peak = 0.01; for (const x of h) if (x > peak) peak = x
  return { rows, h, peak, steep: 0 }
}
// a piece cut from a taller one reads the whole piece's map
const mapOf = (s: Shape) => { s = wholeOf(s); let m = maps.get(s); if (!m) maps.set(s, m = build(s)); return m }

/** How much of the way out the wall stands here, 0..1. */
export const outness = (s: Shape, a: number, t: number) => clamp(relief(s, a, t) / (0.8 * mapOf(s).peak), 0, 1)

/** How far a cord moves sideways, mm, to run round what is raised here. Never so much that two cords would meet or slide off the layer below. */
export function hugged(s: Shape, a: number, t: number) {
  const m = mapOf(s); t = frame(s, t).T; s = wholeOf(s)
  if (!m.calm) {
    const c = m.calm = m.h.slice(), row = new Float32Array(AROUND)
    for (let j = 0; j <= m.rows; j++) for (let pass = 0; pass < 3; pass++) {
      row.set(c.subarray(j * AROUND, (j + 1) * AROUND)); let sum = 0
      for (let i = -5; i <= 5; i++) sum += row[(i + AROUND) % AROUND]
      for (let i = 0; i < AROUND; i++) { c[j * AROUND + i] = sum / 11; sum += row[(i + 6) % AROUND] - row[(i - 5 + AROUND) % AROUND] }
    }
    const dz = s.height / m.rows
    for (let j = 0; j <= m.rows; j++) { const per = (profile(s, j / m.rows) * TAU) / AROUND; for (let i = 0; i < AROUND; i++) { const x = c[j * AROUND + i]; m.steep = Math.max(m.steep, Math.abs(c[j * AROUND + ((i + 1) % AROUND)] - x) / per / 0.7, j ? Math.abs(x - c[(j - 1) * AROUND + i]) / dz / 1.2 : 0) } }
  }
  return read(m, m.calm, a, t) / Math.max(1, m.steep)
}

/** Push in mm at angle a and height t. A shape must not be changed in place once this has been called for it. */
export function relief(s: Shape, a: number, t: number) {
  const m = mapOf(s)
  return read(m, m.h, a, frame(s, t).T)
}
function read(m: Map2, h: Float32Array, a: number, t: number) {
  const x = frac(a / TAU) * AROUND, y = clamp(t, 0, 1) * m.rows, i = Math.floor(x) % AROUND, j = Math.min(m.rows - 1, Math.floor(y)), f = x - Math.floor(x), g = y - j, q = (i + 1) % AROUND
  return (h[j * AROUND + i] * (1 - f) + h[j * AROUND + q] * f) * (1 - g) + (h[(j + 1) * AROUND + i] * (1 - f) + h[(j + 1) * AROUND + q] * f) * g
}
