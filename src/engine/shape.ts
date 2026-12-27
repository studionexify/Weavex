import { type FromType, type Knot, type PlaqueForm, type Shape, clamp, hash, lerp, smooth } from './design.ts'
import { isRaised, relief } from './relief.ts'

const TAU = Math.PI * 2
/** Steepest rise of a split: 0.85 mm sideways per mm of height, about 40 degrees. */
const SPLIT_SLOPE = 0.85

/** Smooth curve through evenly spaced points (Catmull-Rom). */
function curve(p: number[], t: number) {
  const n = p.length - 1, x = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(x)), f = x - i
  const b = p[i], c = p[i + 1], a = p[i - 1] ?? 2 * b - c, d = p[i + 2] ?? 2 * c - b
  return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))
}
/** The drawn outline at height t: straight where a run is a line, else a smooth curve that never swings past its two ends (Fritsch-Carlson), so a step stays a step. */
export function knotAt(k: Knot[], t: number) {
  t = clamp(t, 0, 1)
  let i = 0; while (i < k.length - 2 && k[i + 1].z < t) i++
  const a = k[i], b = k[i + 1], h = b.z - a.z || 1e-6, f = clamp((t - a.z) / h, 0, 1), slope = (b.r - a.r) / h
  if (a.line) return a.r + (b.r - a.r) * f
  const tangent = (j: number) => {
    const p = k[j - 1], q = k[j], n = k[j + 1]
    // next to a straight run the curve takes on its slope, so the two meet without a kink
    if (p?.line && n) return (q.r - p.r) / (q.z - p.z || 1e-6)
    if (q.line && n) return (n.r - q.r) / (n.z - q.z || 1e-6)
    if (!p || !n) return p ? (q.r - p.r) / (q.z - p.z || 1e-6) : (n.r - q.r) / (n.z - q.z || 1e-6)
    const s0 = (q.r - p.r) / (q.z - p.z || 1e-6), s1 = (n.r - q.r) / (n.z - q.z || 1e-6)
    return s0 * s1 <= 0 ? 0 : (2 * s0 * s1) / (s0 + s1)
  }
  let m0 = tangent(i), m1 = tangent(i + 1)
  if (slope === 0) { m0 = 0; m1 = 0 } else { const x = m0 / slope, y = m1 / slope; if (x < 0) m0 = 0; if (y < 0) m1 = 0; const r = Math.hypot(x, y); if (r > 3) { m0 *= 3 / r; m1 *= 3 / r } }
  const f2 = f * f, f3 = f2 * f
  return (2 * f3 - 3 * f2 + 1) * a.r + (f3 - 2 * f2 + f) * h * m0 + (-2 * f3 + 3 * f2) * b.r + (f3 - f2) * h * m1
}
/** The outline of any shape as points to draw: its own, or one read off its curve settings. */
export function knotsOf(s: Shape): Knot[] {
  if (s.knots) return s.knots
  const n = Math.max(6, s.pts.length - 1), out: Knot[] = []
  for (let i = 0; i <= n; i++) out.push({ z: i / n, r: Math.round(((2 * profile({ ...s, win: null }, i / n)) / s.width) * 1000) / 1000, line: false })
  return out
}

const bump = (x: number, w: number) => Math.exp(-(x * x) / (w * w))

/** For height t of this piece: height 0..1 of the whole piece it is cut from, and mm up the whole piece. */
export function frame(s: Shape, t: number) {
  const w = s.win
  if (!w) return { T: t, z: t * s.height, H: s.height }
  const z = w.flip ? w.to * w.whole - t * s.height : w.from * w.whole + t * s.height
  return { T: Math.min(1, z / w.whole), z, H: w.whole }
}
const wholes = new WeakMap<Shape, Shape>()
/** The whole piece a cut one comes from. */
export function wholeOf(s: Shape) {
  if (!s.win) return s
  let w = wholes.get(s); if (!w) wholes.set(s, w = { ...s, win: null, height: s.win.whole })
  return w
}

/** Radius in mm at height t (0..1), before the cross-section is applied. */
export function profile(s: Shape, t: number) {
  t = frame(s, t).T
  if (s.knots) return Math.max(s.trophy ? 12 : 6, (knotAt(s.knots, t) * s.width) / 2)
  let k = curve(s.pts, t) * (1 + (s.foot - 1) * (1 - t) ** 2 + (s.top - 1) * t * t)
  k += s.belly * bump(t - s.bellyPos, 0.25) - s.neck * bump(t - s.neckPos, 0.16) + s.flare * smooth(0.72, 1, t) ** 1.5
  if (s.bulges) k += s.bulgeDepth * (0.5 - 0.5 * Math.cos(TAU * s.bulges * t)) - s.bulgeDepth / 2
  // a trophy never narrows to a weak point
  return Math.max(s.trophy ? 12 : 6, (k * s.width) / 2)
}

/** How much of something is there at height t: f = 1 only at the top, -1 only at the foot, 0 everywhere. */
const only = (f: number, t: number) => (f > 0 ? lerp(1, smooth(0, 1, t), f) : lerp(1, 1 - smooth(0, 1, t), -f))

const hyp = Math.hypot, rim: Partial<Record<FromType, Float32Array>> = {}, RIM = 720
/** Outlines as what lies inside them, about 1 out from the middle. */
const INSIDE: Record<FromType, (x: number, y: number) => boolean> = {
  round: () => false,
  heart: (x, y) => { const c = x * x * 1.05 + (y + 0.12) ** 2 - 0.72; return c ** 3 < 0.62 * x * x * (y + 0.12) ** 3 },
  drop: (x, y) => hyp(x, y + 0.3) < 0.7 || (y > -0.05 && Math.abs(x) < (1 - y) * 0.62),
  leaf: (x, y) => hyp(Math.abs(x) + 0.55, y) < 1.14,
  cross: (x, y) => (Math.abs(x) < 0.42 && Math.abs(y) < 0.98) || (Math.abs(y) < 0.42 && Math.abs(x) < 0.98),
  cloud: (x, y) => [[0.52, 0.1, 0.46], [0.18, 0.48, 0.46], [-0.4, 0.38, 0.45], [-0.6, -0.12, 0.4], [-0.2, -0.45, 0.46], [0.36, -0.4, 0.46]].some(([a, b, r]) => hyp(x - a, y - b) < r) || hyp(x, y) < 0.4,
  gear: (x, y) => hyp(x, y) < 0.9 + 0.1 * Math.tanh(3 * Math.cos(10 * Math.atan2(y, x))),
  bean: (x, y) => (x / 1) ** 2 + ((y - 0.32 * x * x + 0.08) / 0.62) ** 2 < 1,
  house: (x, y) => Math.abs(x) < 0.72 && y > -0.72 && y + 0.75 * Math.abs(x) < 0.92,
}
/** The same as how far out it reaches at each angle, with its corners rounded for the nozzle. */
function rimOf(f: FromType) {
  let r = rim[f]
  if (!r) {
    r = rim[f] = Float32Array.from({ length: RIM }, (_, i) => { const a = (i / RIM) * TAU, c = Math.cos(a), s = Math.sin(a); let lo = 0, hi = 1.5; for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; if (INSIDE[f](m * c, m * s)) lo = m; else hi = m } return lo })
    for (let k = 0; k < 40; k++) { const w = r.slice(); for (let i = 0; i < RIM; i++) r[i] = (w[(i + RIM - 2) % RIM] + 2 * w[i] + w[(i + 2) % RIM]) / 4 }
  }
  return r
}

/** Multiplier on the radius around the piece. */
function section(s: Shape, a: number, t: number) {
  let k = 1
  if (s.from !== 'round') { const r = rimOf(s.from), x = (a / TAU - Math.floor(a / TAU)) * RIM, i = Math.floor(x) % RIM; k = lerp(1, lerp(r[i], r[(i + 1) % RIM], x - Math.floor(x)), only(s.sideFade, t)) }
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
const turnAt = (s: Shape, T: number) => ((s.twist * T + s.swing * Math.sin(TAU * s.swingCount * T)) * Math.PI) / 180
/** The middle of the outline at height T of the whole piece and z mm up it: lean, bend and sway move it. */
export const middle = (s: Shape, T: number, z: number) => s.lean * z + s.bend * T * T * s.width + s.sway * s.width * Math.sin(TAU * T) * smooth(0, 0.3, T)

export function outlines(s: Shape, t: number, least = 180, bare = false): Float32Array[] {
  const all = shaped(s, t, least)
  if (bare || !(s.trophy?.plaque || s.win)) return all
  const { T, z } = frame(s, t), cx = middle(s, T, z)
  for (const o of all) { face(s, o, z, cx); plug(s, o, z, cx); if (s.win?.flip) for (let i = 1; i < o.length; i += 2) o[i] = -o[i] }
  return all
}

function shaped(s: Shape, t: number, least: number): Float32Array[] {
  const puffs = isRaised(s)
  const detail = Math.max(least, s.ribs * 10, s.lobes * 12, s.from === 'round' ? 0 : 240, puffs ? Math.min(360, least * 2) : 0, s.trophy?.plaque ? 360 : 0)
  const r0 = profile(s, t), { T, z, H } = frame(s, t)
  const turn = turnAt(s, T), cx = middle(s, T, z)
  let n = 1, gap = 0, o = r0 // gap > 0: inner edge of separate ovals; gap < 0: depth left in the valley
  const legZ = s.legAt * H, neckZ = s.neckAt * H
  const useLegs = s.legs > 1 && (s.necks < 2 || z < (legZ + neckZ) / 2)
  if (useLegs || s.necks > 1) {
    n = useLegs ? s.legs : s.necks
    const d = useLegs ? legZ - z : z - neckZ
    o += (useLegs ? s.legSpread : s.neckSpread) * s.width * 0.5 * smooth(0, 1, d / (0.35 * H))
    const thick = useLegs ? s.legThick : s.neckThick
    gap = Math.min(d * SPLIT_SLOPE, o * (1 - thick))
  }
  /** Even steps, crowded into the creases where necks or legs part, which would otherwise be cut short. */
  const crowd = (w: number) => w + 0.42 * Math.sin(2 * w)
  const put = (out: Float32Array, i: number, a: number, r: number) => {
    // raised forms fade towards the middle, so necks and legs do not run into each other
    const q = r * section(s, a, T) + (puffs ? relief(s, a, t) * Math.min(1, r / o) ** 2 * plain(s, a, t) : 0), b = a + turn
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

/** How far a flat face may lean back out above and below the plaque, mm per mm: about 40 degrees, so every layer rests on the one below. */
const SLOPE = 0.85
/** Plain wall round the plaque, mm, past the slope of its pocket. */
const edgeOf = (thick: number) => thick / SLOPE + 3

/** The plaque outline, centred, x across and y up, in mm. Rounded where a nozzle can follow it. */
export function plaqueOutline(form: PlaqueForm, w: number, h: number): [number, number][] {
  const a = w / 2, b = h / 2, arc = (cx: number, cy: number, rx: number, ry: number, from: number, to: number, n = 16) =>
    Array.from({ length: n + 1 }, (_, i) => { const t = from + ((to - from) * i) / n; return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)] as [number, number] })
  const P = Math.PI
  switch (form) {
    case 'rect': return [[-a, -b], [a, -b], [a, b], [-a, b]]
    case 'oval': return arc(0, 0, a, b, 0, 2 * P, 72).slice(0, -1)
    case 'arch': { const r = Math.min(a, b); return [[-a, -b], [a, -b], ...arc(0, b - r, a, r, 0, P, 32)] }
    case 'shield': { const r = Math.min(a, b) * 0.25; return [...arc(0, 0, a, b, P, 2 * P, 32), [a, b - r], ...arc(a - r, b - r, r, r, 0, P / 2, 6).slice(1), ...arc(-a + r, b - r, r, r, P / 2, P, 6)] }
    case 'cut': { const c = Math.min(a, b) * 0.35; return [[-a + c, -b], [a - c, -b], [a, -b + c], [a, b - c], [a - c, b], [-a + c, b], [-a, b - c], [-a, -b + c]] }
    default: { const r = Math.min(a, b) * 0.3; return [...arc(a - r, -b + r, r, r, -P / 2, 0, 8), ...arc(a - r, b - r, r, r, 0, P / 2, 8), ...arc(-a + r, b - r, r, r, P / 2, P, 8), ...arc(-a + r, -b + r, r, r, P, 1.5 * P, 8)] }
  }
}
const plaques = new Map<string, [number, number][]>()
/** How far inside the plaque outline, mm; below 0 outside. */
function inPlaque(form: PlaqueForm, w: number, h: number, x: number, y: number) {
  const key = `${form} ${w} ${h}`; let p = plaques.get(key)
  if (!p) { if (plaques.size > 50) plaques.clear(); plaques.set(key, p = plaqueOutline(form, w, h)) }
  let d = Infinity, inside = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, ay] = p[j], [bx, by] = p[i], ex = bx - ax, ey = by - ay, u = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1), 0, 1)
    d = Math.min(d, (x - ax - u * ex) ** 2 + (y - ay - u * ey) ** 2)
    if (by > y !== ay > y && x < ((ax - bx) * (y - by)) / (ay - by) + bx) inside = !inside
  }
  return inside ? Math.sqrt(d) : -Math.sqrt(d)
}

/** Where the plaque faces, radians: its turn counts from the middle of a flat side, as the form has turned at the plaque's height. */
export function facing(s: Shape) {
  // 0 faces the viewer, as elements do, on the side, arm or petal nearest to it
  const front = -0.184 * TAU, n = s.sides >= 3 ? s.sides : s.from === 'cross' ? 4 : s.lobes >= 2 ? s.lobes : 0, w = TAU / Math.max(1, n)
  const own = turnAt(s, s.trophy!.at) + (s.sides >= 3 ? Math.PI / s.sides : 0)
  return (s.trophy!.turn * Math.PI) / 180 + (n ? own + w * Math.round((front - own) / w) : front)
}

const flats = new WeakMap<Shape, number>()
/** How far out the flat face stands, mm from the middle: as far as it can while staying wide enough for the plaque and its rim at every height. */
export function flatAt(s: Shape) {
  s = wholeOf(s)
  let D = flats.get(s)
  if (D !== undefined) return D
  flats.set(s, Infinity) // raised forms ask while it is worked out
  const P = s.trophy!, f = facing(s), c = Math.cos(f), e = Math.sin(f), band = P.h / 2 + edgeOf(P.thick), want = P.w + 2 * edgeOf(P.thick)
  D = Infinity
  for (let q = 0; q <= 8; q++) {
    const z = P.at * s.height - band + (q / 8) * 2 * band, t = clamp(z / s.height, 0, 1), cx = middle(s, t, t * s.height)
    const pts: [number, number][] = []
    for (const o of shaped(s, t, 360)) for (let i = 0; i < o.length; i += 2) { const x = o[i] - cx, y = o[i + 1]; pts.push([x * c + y * e, -x * e + y * c]) }
    const far = Math.max(...pts.map(p => p[0])), wide = (at: number) => { let lo = Infinity, hi = -Infinity; for (const [d, u] of pts) if (d >= at) { lo = Math.min(lo, u); hi = Math.max(hi, u) } return hi - lo }
    let lo = 0, hi = far
    for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (wide(m) >= want) lo = m; else hi = m }
    // never cut deeper than a third of the way in, so a plaque too wide for the piece cannot weaken it
    D = Math.min(D, Math.max(lo, far * 0.66))
  }
  flats.set(s, D)
  return D
}

/** Cuts the flat face and the plaque pocket into one outline at mm z up the whole piece. */
function face(s: Shape, o: Float32Array, z: number, cx: number) {
  const P = s.trophy
  if (!P?.plaque) return
  const H = s.win?.whole ?? s.height, v = z - P.at * H, band = P.h / 2 + edgeOf(P.thick)
  if (Math.abs(v) > band + s.width / SLOPE) return
  const f = facing(s), c = Math.cos(f), e = Math.sin(f), D = P.flat ? flatAt(s) : Infinity, reach = P.thick / SLOPE
  for (let i = 0; i < o.length; i += 2) {
    let x = o[i] - cx, y = o[i + 1], d = x * c + y * e
    if (d <= 0) continue
    const u = -x * e + y * c, L = D + Math.max(0, Math.abs(v) - band) * SLOPE
    if (d > L) { x += (L - d) * c; y += (L - d) * e; d = L }
    const across = P.flat ? u : Math.atan2(u, d) * Math.hypot(u, d)
    if (Math.abs(across) < P.w / 2 + reach && Math.abs(v) < P.h / 2 + reach) {
      // the pocket is full depth right to the plaque edge, then slopes up, so the plaque sits flush
      const k = clamp((inPlaque(P.form, P.w, P.h, across, v) + reach) / reach, 0, 1) * P.thick
      if (k > 0) { if (P.flat) { x -= k * c; y -= k * e } else { const r = Math.hypot(x, y), m = (r - k) / r; x *= m; y *= m } }
    }
    o[i] = x + cx; o[i + 1] = y
  }
}

/** The top of a piece whose top prints by itself narrows to a round plug, which the top slides over. */
function plug(s: Shape, o: Float32Array, z: number, cx: number) {
  const w = s.win
  if (!w || w.flip || !w.plug) return
  const k = clamp((z - (w.to * w.whole - w.ramp)) / w.ramp, 0, 1)
  if (!k) return
  for (let i = 0; i < o.length; i += 2) {
    const x = o[i] - cx, y = o[i + 1], a = Math.atan2(y, x)
    o[i] = cx + lerp(x, w.rs * Math.cos(a), k); o[i + 1] = lerp(y, w.rs * Math.sin(a), k)
  }
}

/** 0 where the wall must stay plain at angle a and height t: the flat face and the plug. 1 elsewhere. */
export function plain(s: Shape, a: number, t: number) {
  const P = s.trophy, w = s.win
  if (!P?.plaque && !w) return 1
  const { T, z, H } = frame(s, t)
  if (w && !w.flip && w.plug && z > w.to * w.whole - w.ramp - 1) return 0
  if (!P?.plaque) return 1
  const v = Math.abs(z - P.at * H) - P.h / 2 - edgeOf(P.thick)
  if (v > 2) return 1
  const r = profile(wholeOf(s), T), side = P.flat ? Math.acos(clamp(flatAt(s) / (r * 1.15), -1, 1)) : Math.asin(clamp((P.w / 2 + edgeOf(P.thick)) / r, 0, 1))
  let da = a + turnAt(s, T) - facing(s)
  da -= TAU * Math.round(da / TAU)
  return smooth(side, side + 4 / r, Math.abs(da))
}
