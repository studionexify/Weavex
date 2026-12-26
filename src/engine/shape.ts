import { type Shape, clamp, hash, lerp, smooth } from './design.ts'
import { relief } from './relief.ts'

const TAU = Math.PI * 2
/** Steepest rise of a split: 0.85 mm sideways per mm of height, about 40 degrees. */
const SPLIT_SLOPE = 0.85

/** Smooth curve through evenly spaced points (Catmull-Rom). */
function curve(p: number[], t: number) {
  const n = p.length - 1, x = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(x)), f = x - i
  const b = p[i], c = p[i + 1], a = p[i - 1] ?? 2 * b - c, d = p[i + 2] ?? 2 * c - b
  return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))
}
const bump = (x: number, w: number) => Math.exp(-(x * x) / (w * w))

/** Radius in mm at height t (0..1), before the cross-section is applied. */
export function profile(s: Shape, t: number) {
  let k = curve(s.pts, t) * (1 + (s.foot - 1) * (1 - t) ** 2 + (s.top - 1) * t * t)
  k += s.belly * bump(t - s.bellyPos, 0.25) - s.neck * bump(t - s.neckPos, 0.16) + s.flare * smooth(0.72, 1, t) ** 1.5
  if (s.bulges) k += s.bulgeDepth * (0.5 - 0.5 * Math.cos(TAU * s.bulges * t)) - s.bulgeDepth / 2
  return Math.max(6, (k * s.width) / 2)
}

/** How much of something is there at height t: f = 1 only at the top, -1 only at the foot, 0 everywhere. */
const only = (f: number, t: number) => (f > 0 ? lerp(1, smooth(0, 1, t), f) : lerp(1, 1 - smooth(0, 1, t), -f))

/** Multiplier on the radius around the piece. */
function section(s: Shape, a: number, t: number) {
  let k = 1
  if (s.sides >= 3) {
    const w = TAU / s.sides, m = (((a % w) + w) % w) - w / 2
    k = lerp(1, lerp(Math.cos(w / 2) / Math.cos(m), 1, s.soft) * lerp(1.12, 1, s.soft), only(s.sideFade, t))
  }
  if (s.lobes >= 2) {
    const round = Math.cos(s.lobes * a), point = 1 - (4 / Math.PI) * Math.asin(Math.min(1, Math.abs(Math.sin((s.lobes * a) / 2))))
    k *= 1 + s.lobeDepth * only(s.lobeFade, t) * lerp(round, point, s.lobeSharp)
  }
  if (s.ribs) k *= 1 - ((s.ribDepth * 2) / s.width) * (0.5 - 0.5 * Math.cos(s.ribs * (a - (s.ribTurn * t * Math.PI) / 180)))
  if (s.organic) {
    const h = (i: number) => hash(i, 1, s.seed) * TAU
    k *= 1 + s.organic * (0.5 * Math.sin(2 * a + 3 * t + h(1)) + 0.3 * Math.sin(3 * a - 5 * t + h(2)) + 0.25 * Math.sin(5 * a + 7 * t + h(3)))
  }
  if (s.asym) k *= 1 + s.asym * Math.cos(a - 0.7)
  return k
}

/**
 * Closed outlines (x,y pairs) at height t. Splits use Cassini ovals: one curve family that runs
 * from a circle through a clover to n separate ovals, so necks and legs separate smoothly.
 */
export function outlines(s: Shape, t: number, least = 180): Float32Array[] {
  const puffs = s.puff !== 'none' && s.puffOut !== 0
  const detail = Math.max(least, s.ribs * 10, s.lobes * 12, puffs ? Math.min(360, least * 2) : 0)
  const z = t * s.height, r0 = profile(s, t)
  const turn = ((s.twist * t + s.swing * Math.sin(TAU * s.swingCount * t)) * Math.PI) / 180
  const cx = s.lean * z + s.bend * t * t * s.width + s.sway * s.width * Math.sin(TAU * t) * smooth(0, 0.3, t)
  let n = 1, gap = 0, o = r0 // gap > 0: inner edge of separate ovals; gap < 0: depth left in the valley
  const legZ = s.legAt * s.height, neckZ = s.neckAt * s.height
  const useLegs = s.legs > 1 && (s.necks < 2 || z < (legZ + neckZ) / 2)
  if (useLegs || s.necks > 1) {
    n = useLegs ? s.legs : s.necks
    const d = useLegs ? legZ - z : z - neckZ
    o += (useLegs ? s.legSpread : s.neckSpread) * s.width * 0.5 * smooth(0, 1, d / (0.35 * s.height))
    const thick = useLegs ? s.legThick : s.neckThick
    gap = Math.min(d * SPLIT_SLOPE, o * (1 - thick))
  }
  /** Even steps, crowded into the creases where necks or legs part, which would otherwise be cut short. */
  const crowd = (w: number) => w + 0.42 * Math.sin(2 * w)
  const put = (out: Float32Array, i: number, a: number, r: number) => {
    // raised forms fade towards the middle, so necks and legs do not run into each other
    const q = r * section(s, a, t) + (puffs ? relief(s, a, t) * Math.min(1, r / o) ** 2 : 0), b = a + turn
    const x = q * Math.cos(a) * (1 + s.oval), y = q * Math.sin(a) * (1 - s.oval)
    const c = Math.cos(b - a), e = Math.sin(b - a)
    out[2 * i] = cx + x * c - y * e
    out[2 * i + 1] = x * e + y * c
  }
  if (n === 1 || gap <= 0) {
    const count = n > 1 ? detail * 2 : detail, out = new Float32Array(count * 2)
    // between legs and necks the body must be whole by the middle, where one kind of crease gives way to the other
    const whole = s.legs > 1 && s.necks > 1 ? Math.min(o, Math.max(1, ((neckZ - legZ) / 2) * SPLIT_SLOPE)) : o
    const v = n > 1 ? clamp(-gap / whole, 0, 1) ** n : 1 // radii are relative to o, so powers stay tame
    const an = (1 - v) / 2, bn = (1 + v) / 2
    for (let i = 0; i < count; i++) {
      const a = n > 1 ? crowd((i / count) * TAU * n) / n : (i / count) * TAU
      const q = n > 1 ? an * Math.cos(n * a) + Math.sqrt(Math.max(0, bn * bn - (an * Math.sin(n * a)) ** 2)) : 1
      put(out, i, a, o * Math.max(q, 1e-9) ** (1 / n))
    }
    return [out]
  }
  const g = (gap / o) ** n, an = (1 + g) / 2, bn = (1 - g) / 2, m = Math.max(96, Math.round((detail * 2) / n))
  return Array.from({ length: n }, (_, k) => {
    const out = new Float32Array(m * 2)
    for (let i = 0; i < m; i++) {
      const w = crowd((i / m) * TAU), psi = Math.asin((bn / an) * Math.sin(w))
      const q = an * Math.cos(psi) + bn * Math.cos(w)
      put(out, i, psi / n + (k * TAU) / n, o * Math.max(q, 1e-9) ** (1 / n))
    }
    return out
  })
}

/** Place around the whole piece (0..1) for a place around one of its n outlines. A neck grows out of one lobe of the body, so counting both ways from its outer face runs straight on from below. */
export const placeAround = (k: number, s: number, n: number) => { const u = (k + s - Math.floor(s + 0.5)) / n; return u - Math.floor(u) }

/** From a point to an outline, or only to the part of it `reach` numbers either side of number `from`. Looks no further once it is within `enough`. */
export function distance(px: number, py: number, o: Float32Array, from = 0, reach = o.length / 2, enough = 0) {
  let best = Infinity
  const n = o.length, r = 2 * Math.floor(reach / 2), near = enough * enough
  for (let k = 0; k <= 2 * r && best > near; k += 2) { // outwards from there, one side and then the other
    const i = (from + (k % 4 ? (k + 2) / 2 : -k / 2) + 2 * n) % n, j = (i + n - 2) % n
    const ax = o[j], ay = o[j + 1], dx = o[i] - ax, dy = o[i + 1] - ay
    const u = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1)
    const ex = px - ax - u * dx, ey = py - ay - u * dy, d = ex * ex + ey * ey
    if (d < best) best = d
  }
  return Math.sqrt(best)
}

/** Steepest wall in degrees from vertical, and the height (0..1) where it happens. */
export function steepest(s: Shape, step = 1) {
  let worst = 0, at = 0, prev = outlines(s, 0, 96)
  for (let z = step; z <= s.height; z += step) {
    const now = outlines(s, z / s.height, 96)
    for (const o of now) for (let i = 0; i < o.length; i += 6) {
      let d = Infinity
      for (const p of prev) d = Math.min(d, distance(o[i], o[i + 1], p))
      if (d > worst) { worst = d; at = z / s.height }
    }
    prev = now
  }
  return { angle: (Math.atan(worst / step) * 180) / Math.PI, at }
}
