// Stlnex: a design turned into a closed triangle mesh, ready for STL or 3MF. No face that looks down is flatter than 55 degrees from upright, so it prints without supports.
import { ShapeUtils, Vector2 } from 'three'
import { presetShape } from '../engine/design.ts'
import { knotAt, profile } from '../engine/shape.ts'
import { around as logoLoops, HIGH, LOGO_MAX, LOGO_MIN, WIDE } from '../engine/logo.ts'
import { type Model, type PaintMode, type Section, type Texture, type Deform } from './model.ts'
import { type Field, type Room, cells, deformAt, inset, noise, placeAt, textureAt } from './fields.ts'

const TAU = Math.PI * 2, OVER = Math.tan((55 * Math.PI) / 180), LOGO_DEPTH = 0.6
/** Steepest way the middle line may lean, mm per mm of height, and the widest flat top of a hole in mm that prints as a bridge. */
const LEAN = Math.tan((28 * Math.PI) / 180), BRIDGE = 14, ROOF = Math.tan((50 * Math.PI) / 180)
const fr = (x: number) => x - Math.floor(x)

export interface Mesh {
  pos: Float32Array; tri: Uint32Array; /** Filament 0..3 of each triangle. */ slot: Uint8Array
  /** Width, depth and height in mm, as printed. */ box: [number, number, number]; volume: number
  /** Whether the logo went under it, and whether it is upside down to print. */ logo: boolean; flipped: boolean; holes: number
}

/** The outline radius at height t (0..1), before deforms. */
export const baseShape = (m: Model) => ({ ...presetShape('cylinder'), height: m.height, width: m.width, pts: m.pts, knots: m.knots })
/** Square mm of all faces. A vase-mode print is this times its line width; the lid it leaves open stands in for the floor's further layers. */
export function surface({ pos: P, tri: T }: Mesh) {
  let s = 0
  for (let q = 0; q < T.length; q += 3) { const [a, b, c] = [3 * T[q], 3 * T[q + 1], 3 * T[q + 2]], x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], u = P[c] - P[a], v = P[c + 1] - P[a + 1], w = P[c + 2] - P[a + 2]; s += Math.hypot(y * w - z * v, z * u - x * w, x * v - y * u) / 2 }
  return s
}
/** The outline at height t, as a fraction of the width. */
export const outlineAt = (m: Model, t: number) => (2 * profile(baseShape(m), t)) / m.width
/** A graph's value at height t. */
export const curveAt = (c: number[], t: number) => knotAt(c.map((r, i) => ({ z: i / (c.length - 1), r, line: false })), t)
/** The drawn cross-section at x, 0..1 through one repeat. */
export function ringAt(c: number[], x: number) {
  const n = c.length, p = fr(x) * n, i = Math.floor(p), f = p - i, [a, b, d, e] = [-1, 0, 1, 2].map(k => c[(i + k + n) % n])
  return Math.max(0.3, b + 0.5 * f * (d - a + f * (2 * a - 5 * b + 4 * d - e + f * (3 * (b - d) + e - a))))
}

const peaks = new Map<string, number>()
/** A cross-section from numbers, at an angle and height t: 1 at its widest, never under 0.2. */
export function shapeAt(S: Section, a: number, t = 0) {
  if (S.type === 'none') return 1
  const k = S.top ? t : 0, depth = S.depth + (S.depth2 - S.depth) * k, pinch = S.pinch + (S.pinch2 - S.pinch) * k, skew = S.skew + (S.skew2 - S.skew) * k, aspect = S.aspect + (S.aspect2 - S.aspect) * k
  const b = a + (skew / S.n) * Math.sin(S.n * a), oval = 1 / Math.hypot(Math.cos(a), Math.sin(a) / aspect) // the lean never turns a repeat back on itself, as |skew| < 1
  let r = 1
  if (S.type === 'points') r = 1 - depth * Math.abs(Math.sin((S.n * b) / 2)) ** (4 ** pinch)
  else if (S.type === 'blades') { const w = 0.06 + 0.17 * (pinch + 1), d = Math.abs(fr((S.n * b) / TAU + 0.5) - 0.5); r = 1 - depth * (1 - sm_(w * 0.35, w, d)) }
  else {
    const g = (x: number) => (Math.abs(Math.cos((S.n * x) / 4)) ** S.n2 + Math.abs(Math.sin((S.n * x) / 4)) ** S.n3) ** (-1 / S.n1), key = `${S.n},${S.n1},${S.n2},${S.n3}`
    let top = peaks.get(key); if (top === undefined) { top = 0; for (let q = 0; q < 720; q++) top = Math.max(top, g((q / 720) * TAU)); if (peaks.size > 200) peaks.clear(); peaks.set(key, top) }
    r = 1 + (Math.min(1, g(b) / top) - 1) * Math.min(1, depth / 0.85)
  }
  return Math.max(0.2, r * oval)
}
const sm_ = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

/** The cross-section at an angle and height, as a share of the outline: the drawn one and the one from numbers, on top of the sides. */
export function sectionAt(m: Model, a: number, t = 0) {
  const s = ringAt(m.ring, (a * m.repeat) / TAU) * shapeAt(m.section, a, t); if (m.sides < 3) return s
  const seg = TAU / m.sides, x = fr(a / seg) * seg - seg / 2; return s * (1 + (Math.cos(seg / 2) / Math.cos(x) - 1) * (1 - m.soft))
}

/** A mesh of the design with cells of about `cell` mm. More cells than `most` make the cells larger. It is always one closed solid: no gaps, no loose bits, no faces inside each other. */
export function build(m: Model, cell = 1.6, most = 400_000): Mesh {
  if ([...m.deforms, ...m.textures].some(l => l.off)) m = { ...m, deforms: m.deforms.filter(l => !l.off), textures: m.textures.filter(l => !l.off) } // a hidden layer is left out of the view and the files alike
  const S = baseShape(m), H = m.height, shade = m.kind === 'shade', skin = m.wall === 'skin' && !shade, covered = m.cover && !shade && !skin, P = m.paint, thick = m.thick, floor = Math.max(1.6, thick)
  const LEVELS = 512, radius = Float64Array.from({ length: LEVELS + 1 }, (_, q) => Math.max(profile(S, q / LEVELS), 1)), rMax = Math.max(...radius), rMean = radius.reduce((a, b) => a + b) / (LEVELS + 1)
  const around = TAU * rMean, out = rMax * (m.sides >= 3 ? 1 / Math.cos(Math.PI / m.sides) : 1) * Math.max(1, ...m.ring) + m.deforms.reduce((s, d) => s + Math.abs(d.amount), 0) + m.textures.reduce((s, d) => s + d.depth, 0)
  // v for each height: the length of the wall so far, longer where the piece is narrow, so patterns keep their proportions
  const V_ = new Float64Array(LEVELS + 1); for (let q = 1; q <= LEVELS; q++) { const d = H / LEVELS; V_[q] = V_[q - 1] + (Math.hypot(d, radius[q] - radius[q - 1]) * rMean * 2) / (radius[q] + radius[q - 1]) }
  const read = (A: Float64Array, t: number) => { const x = Math.min(1, Math.max(0, t)) * LEVELS, q = Math.min(LEVELS - 1, Math.floor(x)); return A[q] + (A[q + 1] - A[q]) * (x - q) }

  while (((TAU * out) / cell) * (H / cell) > most) cell *= 1.05
  // points in the grid's columns fall on the points along the foot, and on corners and pleats where they stand upright
  const zig = shade ? m.zig.count : 0, wants = [m.sides >= 3 && !m.twist ? 2 * m.sides : 1, ...m.deforms.map(d => d.type === 'pleats' && !d.turn && !m.swirl && !m.flow.amount ? 2 * d.count : 1)]
  const gcd = (a: number, b: number): number => b ? gcd(b, a % b) : a, fit = (a: number, b: number) => (a * b) / gcd(a, b), M0 = Math.max(48, (TAU * out) / cell)
  let step = zig ? 2 * zig : 2; for (const w of wants) if (fit(step, w) <= M0 / 2) step = fit(step, w)
  const M = step * Math.round(M0 / step || 1), N = Math.max(8, Math.ceil(H / cell)), V = M * (N + 1), angle = (i: number) => (TAU * i) / M

  // the slanted or wavy edge is the open one: the rim, or for a lamp shade the end that prints last
  const edge = (a: number) => Math.min(H * 0.6, m.rim.slant * (1 + Math.cos(a)) / 2 + m.rim.wave * (0.5 + 0.5 * Math.sin(Math.round(m.rim.waves) * a)))
  const low = (a: number) => shade ? edge(a) + (zig ? m.zig.depth * (1 - Math.abs(2 * fr((zig * a) / TAU) - 1)) : 0) : 0, high = (a: number) => shade ? H : H - edge(a)
  const heightAt = (i: number, j: number) => { const a = angle(i), z = low(a); return z + ((high(a) - z) * j) / N }
  const table = (c: number[]) => Float64Array.from({ length: LEVELS + 1 }, (_, q) => curveAt(c, q / LEVELS)), turning = table(m.turning), morph = table(m.morph), plain = m.sides < 3 && m.ring.every(x => x === 1) && m.section.type === 'none'
  const cross = (a: number, t: number) => {
    if (plain) return 1
    return 1 + (sectionAt(m, a - (m.twist * read(turning, t) * Math.PI) / 180, t) - 1) * read(morph, t)
  }
  // the pattern turns and waves with height
  const off = Float64Array.from({ length: LEVELS + 1 }, (_, q) => (-Math.PI / 180) * (m.swirl * turning[q] + m.flow.amount * Math.sin((TAU * m.flow.count * q) / LEVELS))), turned = off.some(x => x !== 0)
  // the middle line starts upright over the end on the bed, and never leans too far to print
  const mid = Array.from({ length: LEVELS + 1 }, (_, q) => { const x = curveAt(m.bend.path, q / LEVELS) * m.width, f = TAU * m.bend.turn * (q / LEVELS); return [x * Math.cos(f), x * Math.sin(f)] }), path = mid.map(() => [0, 0]), bent = m.bend.path.some(x => x !== m.bend.path[0]) || (m.bend.turn !== 0 && m.bend.path[0] !== 0)
  let most_ = 0
  if (bent) for (let q = 1; q <= LEVELS; q++) { const i = shade ? LEVELS - q : q, h = shade ? i + 1 : i - 1, x = mid[i][0] - mid[h][0], y = mid[i][1] - mid[h][1], l = Math.hypot(x, y) || 1, s = Math.min(l, (LEAN * H) / LEVELS); path[i] = [path[h][0] + (x / l) * s, path[h][1] + (y / l) * s]; most_ = Math.max(most_, (s * LEVELS) / H) }
  // where the lean was held back it turned at once: rounded off, which never makes it lean more
  if (bent) for (let pass = 0; pass < 3; pass++) { const was = path.map(p => p.slice()), R_ = 28; for (let q = 0; q <= LEVELS; q++) for (const e of [0, 1]) { let s = 0; for (let k = -R_; k <= R_; k++) s += was[Math.min(LEVELS, Math.max(0, q + k))][e]; path[q][e] = s / (2 * R_ + 1) } }
  const over = OVER - most_
  // holes keep clear of the floor or flange, and of the open edge
  const solidEnd = floor + 4, bare = 2.5, room: Room = {
    k: 1, off: 0, thin: 1, foot: a => read(V_, (shade ? low(a) + bare : solidEnd) / H), top: a => read(V_, (shade ? H - solidEnd : covered ? high(a) - floor - (0.9 * radius[LEVELS]) / ROOF : high(a) - bare) / H),
    from: 0, to: 0,
  }
  const strong = new Map([...m.deforms, ...m.textures].map(l => [l, table(l.curve)])), ends = m.textures.map(T => [read(V_, Math.max(T.from, 0)), read(V_, Math.min(T.to, 1))])
  const fields = (a: number, z: number) => {
    const t = z / H, v = read(V_, t); room.k = read(radius, t) / rMean; room.off = 0; room.thin = 1
    if (turned) { room.off = read(off, t); const s = ((read(off, t + 0.004) - read(off, t - 0.004)) / 0.008) * ((rMean * room.k) / H); room.thin = 1 / Math.hypot(1, s) }
    const A = a + room.off; let open = 1e3
    /** Puts a layer on what is there already. */
    const lay = (now: number, L: Deform | Texture, f: Field, tall: number) => {
      const place = L.where.type === 'all' && !L.where.flip ? 1 : placeAt(L.where, A, v, t, around), k = Math.min(1, Math.max(0, read(strong.get(L)!, t)))
      if (f.open < 1e3) open = Math.min(open, Math.max(f.open + (1 - k) * 1.05 * (f.deep ?? 1), (0.5 - place) * 20))
      const w = place * k, x = f.d * w
      return L.blend === 'over' ? Math.max(now, x) : L.blend === 'cut' ? now - x : L.blend === 'times' ? now * (1 - w + (tall ? x / tall : 0)) : now + x
    }
    let d = 0, x = 0
    for (const D of m.deforms) d = lay(d, D, deformAt(D, A, v, t, around, room), D.amount)
    m.textures.forEach((T, i) => { [room.from, room.to] = ends[i]; x = lay(x, T, textureAt(T, A, v, t, around, skin, room), T.depth) })
    return { d, x, t, open: Math.max(open, -inset(room, A, v)) } // the foot and the rim keep a whole border, whatever runs into them
  }

  // every grid point: height, radius of the core wall and of the outside with its texture, how much each part adds, and whether the wall is there
  const Z = new Float32Array(V), D1 = new Float32Array(V), D2 = new Float32Array(V), O = new Float32Array(V); let Rc = new Float32Array(V), Ro = new Float32Array(V), opens = false
  for (let j = 0; j <= N; j++) for (let i = 0; i < M; i++) {
    const a = angle(i), k = j * M + i, z = heightAt(i, j), { d, x, t, open } = fields(a, z), rb = read(radius, t) * cross(a, t)
    Z[k] = z; D1[k] = d; D2[k] = x; Rc[k] = Math.max(thick + 6, rb + d + (m.organic ? noise((a / TAU) * 5, z / 40, 5, 11) * m.organic * 0.12 * rb : 0)); Ro[k] = Math.max(thick + 6, Rc[k] + x)
    O[k] = skin ? 1 : open || 1e-6; if (O[k] < 0) opens = true
  }
  /** Takes the stair steps out of what is finer than the grid. */
  const smooth = (A: Float32Array) => {
    const B = new Float32Array(V)
    for (let j = 0; j <= N; j++) for (let i = 0; i < M; i++) { const r = j * M; B[r + i] = (A[r + i] * 2 + A[r + (i + 1) % M] + A[r + (i + M - 1) % M]) / 4 }
    for (let i = 0; i < M; i++) for (let j = 0; j <= N; j++) { const k = j * M + i; A[k] = j && j < N ? (B[k] * 2 + B[k - M] + B[k + M]) / 4 : B[k] }
    return A
  }
  // no face may lean out or in further than OVER per mm of height, so nothing needs a support. Filled in, never cut away: a ledge gets a 55 degree slope of plastic under it
  const lean = (i: number) => ((Z[N * M + i] - Z[i]) / N) * over
  for (const R of [Ro, Rc]) {
    for (let i = 0; i < M; i++) { const s = lean(i); for (let k = M + i; k < V; k += M) R[k] = Math.max(R[k], R[k - M] - s); for (let k = V - 2 * M + i; k >= 0; k -= M) R[k] = Math.max(R[k], R[k + M] - s) }
    smooth(R)
  }

  for (let k = 0; k < V; k++) Rc[k] = Math.min(Rc[k], Ro[k]) // where a texture is carved in, the wall is behind it

  // the inside keeps the full wall thickness square to the surface, also on steep folds, by staying clear of every point of the outside within reach
  const Ri = new Float32Array(V), Zi = new Float32Array(V)
  if (!skin) {
    const A = new Float32Array(V), near = (d: number) => (d * d) / (2 * thick)
    for (let j = 0; j <= N; j++) { let mean = 0; for (let i = 0; i < M; i++) mean += Rc[j * M + i] / M; const dx = (TAU * mean) / M, K = Math.min(M >> 2, Math.ceil(thick / dx))
      for (let i = 0; i < M; i++) { let r = Infinity; for (let q = -K; q <= K; q++) r = Math.min(r, Rc[j * M + (i + q + M) % M] + near(q * dx)); A[j * M + i] = r } }
    for (let i = 0; i < M; i++) { const dz = (Z[N * M + i] - Z[i]) / N, K = Math.ceil(thick / dz), s = lean(i)
      for (let j = 0; j <= N; j++) { let r = Infinity; for (let q = Math.max(-K, -j); q <= Math.min(K, N - j); q++) r = Math.min(r, A[(j + q) * M + i] + near(q * dz)); Ri[j * M + i] = Math.max(3, r - thick) }
      for (let k = M + i; k < V; k += M) Ri[k] = Math.min(Ri[k], Ri[k - M] + s); for (let k = V - 2 * M + i; k >= 0; k -= M) Ri[k] = Math.min(Ri[k], Ri[k + M] + s) }
  }
  let mouth = Infinity; for (let k = 0; k < V; k++) if (Z[k] > H - solidEnd - 2 * cell) mouth = Math.min(mouth, Ri[k])
  const hole = m.lamp.kind === 'pendant' ? m.socket / 2 : 0, flange = shade && hole > 0 && mouth > hole + 2
  if (!skin) for (let i = 0; i < M; i++) { // the inside starts on top of the floor, or ends under the flange
    const base = Z[i], dz = (Z[N * M + i] - base) / N, squeeze = (z: number) => z < solidEnd ? floor + (z * (solidEnd - floor)) / solidEnd : z, col = Float32Array.from({ length: N + 1 }, (_, j) => Ri[j * M + i])
    for (let j = 0; j <= N; j++) {
      const k = j * M + i, z = shade ? flange ? H - squeeze(H - Z[k]) : Z[k] : squeeze(Z[k]), x = Math.min(N, Math.max(0, (z - base) / dz)), q = Math.min(N - 1, Math.floor(x))
      Zi[k] = z; Ri[k] = Math.min(col[q] + (col[q + 1] - col[q]) * (x - q), Rc[k] - thick * 0.9)
    }
    if (covered) { // the inside ends in a point under the lid: no flatter than 50 degrees, so the lid needs no support
      const top = Z[N * M + i], squeezeTop = (d: number) => d < solidEnd ? floor + (d * (solidEnd - floor)) / solidEnd : d
      for (let j = 0; j <= N; j++) { const k = j * M + i; Zi[k] = top - squeezeTop(top - Zi[k]); Ri[k] = Math.min(Ri[k], Math.max(0.4, (top - floor - Zi[k]) * ROOF)) }
    }
  }

  // the wall as one sheet of triangles round the piece; each point of it has a place outside and one inside
  const X: number[] = new Array(3 * V), Y: number[] = new Array(skin ? 0 : 3 * V), at: number[] = new Array(2 * V)
  for (let k = 0; k < V; k++) { const i = k % M, c = Math.cos(angle(i)), s = Math.sin(angle(i)); at[2 * k] = i; at[2 * k + 1] = (k - i) / M; X[3 * k] = Ro[k] * c; X[3 * k + 1] = Ro[k] * s; X[3 * k + 2] = Z[k]; if (!skin) { Y[3 * k] = Ri[k] * c; Y[3 * k + 1] = Ri[k] * s; Y[3 * k + 2] = Zi[k] } }
  let sheet: number[] = []
  for (let j = 0; j < N; j++) for (let i = 0; i < M; i++) {
    const a = j * M + i, b = j * M + (i + 1) % M, c = b + M, d = a + M
    if (Math.abs(Ro[a] - Ro[c]) <= Math.abs(Ro[b] - Ro[d])) sheet.push(a, b, c, a, c, d); else sheet.push(a, b, d, b, c, d) // folded along a ridge, not across it
  }
  const pair = (a: number, b: number) => a < b ? a * 2 ** 26 + b : b * 2 ** 26 + a
  /** Cuts the sheet along the line where a field passes 0, exactly: `f` has its value at every point, `exact` anywhere. Gives the parts above and below, and the points made on the cut. */
  const cut = (T: number[], f: ArrayLike<number>, exact: ((i: number, j: number) => number) | null, not?: Uint8Array | null) => {
    const made = new Map<number, number>(), above: number[] = [], below: number[] = [], line: number[] = [], aboveFrom: number[] = [], belowFrom: number[] = []
    const point = (a: number, b: number) => {
      const key = pair(a, b), had = made.get(key); if (had !== undefined) return had
      if (a > b) [a, b] = [b, a]
      const ia = at[2 * a], ja = at[2 * a + 1], di = ((at[2 * b] - ia + 1.5 * M) % M) - M / 2, dj = at[2 * b + 1] - ja; let lo = 0, hi = 1, fl = f[a], fh = f[b], x = fl / (fl - fh)
      if (exact && !(not && (not[a] || not[b]))) for (let q = 0; q < 6; q++) { const y = exact(ia + di * x, ja + dj * x); if (y >= 0 === fl >= 0) { lo = x; fl = y } else { hi = x; fh = y } x = q % 2 ? (lo + hi) / 2 : lo + ((hi - lo) * fl) / (fl - fh || 1) }
      x = Math.min(0.95, Math.max(0.05, x)); const n = at.length / 2; at.push(ia + di * x, ja + dj * x)
      for (const A of skin ? [X] : [X, Y]) for (let e = 0; e < 3; e++) A.push(A[3 * a + e] + (A[3 * b + e] - A[3 * a + e]) * x)
      made.set(key, n); return n
    }
    for (let q = 0; q < T.length; q += 3) {
      const up = (f[T[q]] >= 0 ? 1 : 0) + (f[T[q + 1]] >= 0 ? 1 : 0) + (f[T[q + 2]] >= 0 ? 1 : 0)
      if (up === 3 || !up) { (up ? above : below).push(T[q], T[q + 1], T[q + 2]); (up ? aboveFrom : belowFrom).push(q); continue }
      let a = T[q], b = T[q + 1], c = T[q + 2]; const lone = up === 1 // a is the point alone on its side
      if (f[b] >= 0 === lone) [a, b, c] = [b, c, a]; else if (f[c] >= 0 === lone) [a, b, c] = [c, a, b]
      const p = point(a, b), r = point(a, c), one = lone ? above : below, two = lone ? below : above
      one.push(a, p, r); two.push(p, b, c, p, c, r); lone ? line.push(p, r) : line.push(r, p)
      ;(lone ? aboveFrom : belowFrom).push(q); (lone ? belowFrom : aboveFrom).push(q, q)
    }
    return { above, below, line, made, aboveFrom, belowFrom }
  }

  /** Wide holes, built up the way they print: over more than a bridge, the wall comes in from both sides, no flatter than any other overhang, so nothing starts in mid-air. A hole that would run into the rim that way gets smaller until it does not. */
  function gable() {
    const first = O.slice(), drawn = O.slice(), row = (q: number) => (shade ? N - q : q) * M, last = N - Math.max(2, Math.ceil((4 * N) / H)); let any = false
    for (let pass = 0; ; pass++) {
      const seeds: number[] = []; let grown = new Uint8Array(M)
      for (let q = 0; q < N; q++) {
        const a = row(q), b = row(q + 1), next = new Uint8Array(M); let start = 0; while (start < M && O[a + start] < 0) start++
        if (start < M) for (let n = 1; n < M; n++) {
          if (O[a + ((start + n) % M)] >= 0) continue
          let l = 1, was = false; while (O[a + ((start + n + l) % M)] < 0) l++
          const c = (k: number) => (start + n + k + M) % M, dx = (TAU * Rc[a + c(l >> 1)]) / M, dz = (OVER * Math.abs(Z[b + c(0)] - Z[a + c(0)])) / dx, end = (o: number, i: number) => o / (o - i)
          for (let k = 0; k < l; k++) was ||= !!grown[c(k)]
          const from = -1 + end(O[a + c(-1)], O[a + c(0)]) + dz, to = l - end(O[a + c(l)], O[a + c(l - 1)]) - dz
          if (l * dx > (was ? 1.5 : BRIDGE) && to > from) for (let k = -1; k <= l; k++) {
            const g = -Math.min(k - from, to - k) * dx * 0.7; if (g >= O[b + c(k)]) { if (g < 0) next[c(k)] = 1; continue }
            if (q + 1 > last && g < 0 && O[b + c(k)] >= 0) { seeds.push(a + c(Math.min(l - 1, Math.max(0, k)))); continue }
            if (g < 0) next[c(k)] = 1
            O[b + c(k)] = g || 1e-6; any = true
          }
          n += l
        }
        grown = next
      }
      if (!seeds.length) return any || pass ? Uint8Array.from(O, (x, k) => x === drawn[k] ? 0 : 1) : null
      const seen = new Uint8Array(V), list: number[] = []
      for (const s of seeds) if (!seen[s]) { // the hole these belong to, with what it grew
        list.length = 0; list.push(s); seen[s] = 1
        for (let e = 0; e < list.length; e++) { const k = list[e], j = (k / M) | 0, i = k % M; for (const x of [j * M + ((i + 1) % M), j * M + ((i + M - 1) % M), k + M, k - M]) if (x >= 0 && x < V && !seen[x] && O[x] < 0) { seen[x] = 1; list.push(x) } }
        const from = s % M, side = (k: number) => ((k - from + 1.5 * M) % M) - M / 2; let l = 0, h = 0; for (const k of list) { l = Math.min(l, side(k)); h = Math.max(h, side(k)) }
        const mid = (l + h) / 2, half = ((h - l) / 2 + 1) * 0.85 // narrower from both sides, with clean straight edges
        for (const k of list) first[k] = pass > 24 || half < 1 ? 1 : Math.max(first[k], (Math.abs(side(k) - mid) - half) * ((TAU * Rc[k]) / M) * 0.7) || 1e-6
      }
      O.set(first)
    }
  }

  let holes = 0, rimsOfHoles: number[] = []
  if (opens) {
    const gabled = gable()
    // the foot and the rim stay joined: where a bar between holes is finer than the grid, the holes get a little smaller until it holds
    const up = new Int32Array(V), root = (k: number) => { while (up[k] !== k) k = up[k] = up[up[k]]; return k }, main = shade ? V - M : 0
    let less = 0, more = 0.1 * cell
    for (;;) {
      for (let k = 0; k < V; k++) up[k] = k
      for (let q = 0; q < sheet.length; q += 3) for (let e = 0; e < 3; e++) { const a = sheet[q + e], b = sheet[q + (e + 1) % 3]; if (O[a] > 0 && O[b] > 0) { const x = root(a), y = root(b); if (x !== y) up[Math.max(x, y)] = Math.min(x, y) } }
      if (root(0) === root(V - M)) break
      less += more; for (let k = 0; k < V; k++) O[k] = O[k] + more || 1e-6; more *= 1.2
    }
    for (let k = 0; k < V; k++) if (O[k] > 0 && root(k) !== root(main)) O[k] = -1e-3 // a bit of wall that hangs on nothing is left out
    const c = cut(sheet, O, (i, j) => fields(angle(i), heightAt(i, j)).open + less, gabled)
    sheet = c.above; rimsOfHoles = c.line; holes = c.below.length / 3
  }

  // paint: above 0 the main filament, below 0 the second. Stripes come in pairs, so they meet themselves round the piece
  const period = Math.max(3, H / 36), twistAt = (t: number) => (m.twist * read(turning, t) * Math.PI) / 180
  const tall = m.deforms.reduce((s, d) => s + (d.blend === 'add' ? Math.max(0, d.amount) : 0), 0), high_ = m.textures.reduce((s, d) => s + (d.blend === 'add' ? d.depth : 0), 0)
  const pattern = (mode: PaintMode, count: number, q_: number) => {
  const c = Math.max(1, count), even = 2 * Math.ceil(c / 2), rows = Math.max(1, Math.round((even * H) / around)), share = (t: number) => Math.min(1, Math.max(0, (t - 0.5) * (1 + 2 * q_) + 0.5))
  /** Diamonds round the piece: a whole number of them, so they meet themselves. */
  const rhomb = (a: number, t: number) => { const X = (even * a) / TAU, Y = t * rows; return [X + Y, X - Y] }
  return (a: number, z: number, d1: number, d2: number): number => {
    const t = z / H
    switch (mode) {
      case 'twisted': return Math.sin((even * (a - twistAt(t))) / 2)
      case 'diamonds': { const [p, q] = rhomb(a, t), rowT = Math.min(1, Math.max(0, (Math.floor(p) - Math.floor(q)) / (2 * rows))); return Math.max(Math.abs(fr(p) - 0.5), Math.abs(fr(q) - 0.5)) - 0.5 * share(rowT) * 1.02 + 0.004 }
      case 'dither': { const Y = t * rows, j = Math.floor(Y), X = (even * a) / TAU + (j & 1) / 2, rowT = (j + 0.5) / rows; return Math.hypot(fr(X) - 0.5, fr(Y) - 0.5) - 0.72 * Math.sqrt(share(rowT)) + 0.004 }
      case 'marble': { const k = 4, x = (a / TAU) * k, y = read(V_, t) / (around / k), n = noise(x, y, k, 31) * 0.7 + noise(2 * x, 2 * y, 2 * k, 32) * 0.3; return Math.abs(Math.sin(Math.PI * (t * c * 0.5 + 1.6 * n))) - 0.08 - 0.3 * q_ }
      case 'zigzag': { const teeth = 2 * Math.max(2, Math.round((around * c) / H / 2)); return Math.sin(Math.PI * (c * t + (0.2 + 0.8 * q_) * Math.abs(2 * fr((teeth * a) / TAU) - 1))) }
      case 'waves': { const teeth = Math.max(1, Math.round((around * c) / H / 2)); return Math.sin(Math.PI * (c * t + (0.1 + 0.6 * q_) * Math.sin(teeth * a))) }
      case 'dots': { const Y = t * rows, j = Math.floor(Y), X = (even * a) / TAU + (j & 1) / 2; return Math.hypot(fr(X) - 0.5, fr(Y) - 0.5) - (0.12 + 0.3 * q_) }
      case 'crease': case 'creasedots': { // second colour on one side of the form's crease (its angle 0); on the other, an upright grid whose shapes shrink round the piece away from the crease, following its twist
        const X = (even * a) / TAU, Y = t * rows, reach = 0.15 + 0.35 * q_, fade = (x: number, y: number) => Math.min(1, Math.max(0, 1 - fr(((TAU * x) / even - twistAt(y / rows)) / TAU) / reach))
        if (fr((a - twistAt(t)) / TAU) >= 0.5) return -1
        if (mode === 'creasedots') { const j = Math.floor(Y), Z = X + (j & 1) / 2; return Math.hypot(fr(Z) - 0.5, fr(Y) - 0.5) - 0.72 * Math.sqrt(fade(Math.floor(Z) + 0.5 - (j & 1) / 2, j + 0.5)) + 0.004 }
        const p = X + Y, q = X - Y, fp = Math.floor(p), fq = Math.floor(q); return Math.max(Math.abs(fr(p) - 0.5), Math.abs(fr(q) - 0.5)) - 0.5 * fade((fp + fq + 1) / 2, (fp - fq) / 2) * 1.02 + 0.004
      }
      case 'harlequin': { const [p, q] = rhomb(a, t); return Math.sin(Math.PI * p) * Math.sin(Math.PI * q) }
      case 'bands': return Math.sin(Math.PI * t * c)
      case 'gradient': { const mid = ((Math.floor(z / period) + 0.5) * period) / H, share = Math.min(1, Math.max(0, (mid - 0.5) * (1 + 2 * q_) + 0.5)); return Math.abs(2 * fr(z / period) - 1) - share * 1.02 + 0.001 } // stripes that grow until they meet
      case 'relief': return q_ * Math.max(0.1, tall) - d1
      case 'tips': return q_ * Math.max(0.1, high_) - d2
      case 'stripes': return Math.sin((even * a) / 2)
      case 'spiral': return Math.sin(Math.PI * even * (a / TAU + t * (0.5 + 2 * q_)))
      case 'checks': return Math.sin((even * a) / 2) * Math.sin(Math.PI * t * even * Math.max(1, Math.round((H / around) * 2)))
      case 'speckle': { const s = cells((a / TAU) * around, read(V_, t), 6.5, around, 3); return s.f1 - (s.id < q_ * (1.15 - t * 0.7) ? 0.6 + (s.id / Math.max(0.05, q_)) * 1.1 : -1) }
      case 'area': return 0.5 - placeAt(P.where, a + read(off, t), read(V_, t), t, around)
    }
    return 1
  }
  }
  const paint = pattern(P.mode, P.count, P.amount)
  const flat = !['solid', 'rims'].includes(P.mode) && P.a !== P.b, F: number[] = [], own = P.mode === 'relief' || P.mode === 'tips'
  const mix = (A: Float32Array, k: number) => { if (k < V) return A[k]; const i = at[2 * k], j = at[2 * k + 1], i0 = Math.floor(i), j0 = Math.min(N - 1, Math.floor(j)), f = i - i0, g = j - j0, p = j0 * M + ((i0 % M) + M) % M, q = j0 * M + (((i0 + 1) % M) + M) % M; return (A[p] * (1 - f) + A[q] * f) * (1 - g) + (A[p + M] * (1 - f) + A[q + M] * f) * g }
  if (flat) for (let k = 0; k < at.length / 2; k++) F.push(paint(angle(at[2 * k]), heightAt(at[2 * k], at[2 * k + 1]), mix(D1, k), mix(D2, k)))
  const parts = flat ? cut(sheet, F, own ? null : (i, j) => paint(angle(i), heightAt(i, j), 0, 0)) : { above: sheet, below: [] as number[], made: new Map<number, number>() }
  // a second pattern over the first, cut into both at once so the two never part
  const ac = P.accent, accent = ac.mode !== 'solid', G: number[] = []; let made2 = new Map<number, number>()
  let painted: [number[], number][] = [[parts.above, P.a], [parts.below, P.b]]
  if (accent) {
    const g = pattern(ac.mode, ac.count, ac.amount), ownG = ac.mode === 'relief' || ac.mode === 'tips'
    for (let k = 0; k < at.length / 2; k++) G.push(g(angle(at[2 * k]), heightAt(at[2 * k], at[2 * k + 1]), mix(D1, k), mix(D2, k)))
    const first = parts.above.length, c2 = cut([...parts.above, ...parts.below], G, ownG ? null : (i, j) => g(angle(i), heightAt(i, j), 0, 0))
    const split = (T: number[], from: number[], main: boolean) => T.filter((_, q) => (from[Math.floor(q / 3)] < first) === main)
    made2 = c2.made; painted = [[split(c2.above, c2.aboveFrom, true), P.a], [split(c2.above, c2.aboveFrom, false), P.b], [c2.below, ac.c]]
  }

  // from here on, outside points keep their number and inside points follow them
  const inner = X.length / 3, pos = skin ? X : X.concat(Y), tri: number[] = [], slot: number[] = [], within = (s: number) => P.inside >= 0 ? P.inside : s
  const add = (x: number, y: number, z: number) => { pos.push(x, y, z); return pos.length / 3 - 1 }
  const face = (a: number, b: number, c: number, s: number) => { tri.push(a, b, c); slot.push(s) }
  /** A triangle facing roughly along w, whichever way its points come. */
  const facing = (a: number, b: number, c: number, s: number, wx: number, wy: number, wz: number) => {
    const ax = pos[3 * a], ay = pos[3 * a + 1], az = pos[3 * a + 2], ux = pos[3 * b] - ax, uy = pos[3 * b + 1] - ay, uz = pos[3 * b + 2] - az, vx = pos[3 * c] - ax, vy = pos[3 * c + 1] - ay, vz = pos[3 * c + 2] - az
    const d = (uy * vz - uz * vy) * wx + (uz * vx - ux * vz) * wy + (ux * vy - uy * vx) * wz
    d < 0 ? face(a, c, b, s) : face(a, b, c, s)
  }
  for (const [T, s] of painted) for (let q = 0; q < T.length; q += 3) { face(T[q], T[q + 1], T[q + 2], s); if (!skin) face(T[q] + inner, T[q + 2] + inner, T[q + 1] + inner, within(s)) }
  /** An edge of the sheet in the pieces that paint cut it into, each with its filament. */
  const along = (a: number, b: number): [number, number, number][] => {
    const s = (k: number) => !flat || F[k] >= 0 ? P.a : P.b, p = flat ? parts.made.get(pair(a, b)) : undefined
    const first: [number, number, number][] = p === undefined ? [[a, b, s(a)]] : [[a, p, s(a)], [p, b, s(b)]]
    if (!accent) return first
    // and again where the second pattern cut it; each piece takes its colour from an end that was there before
    return first.flatMap(([x, y, c]) => { const q = made2.get(pair(x, y)), of = (k: number): [number, number, number] => [k === y ? q! : x, k === y ? y : q!, G[k] < 0 ? ac.c : c]; return q === undefined ? [[x, y, G[x] < 0 ? ac.c : c]] : [of(x), of(y)] })
  }
  /** Joins the outside to the inside along edges of the sheet. */
  const close = (list: [number, number, number][]) => { for (const [a, b, s] of list) { const t = P.mode === 'rims' ? P.b : s; face(b, a, a + inner, t); face(b, a + inner, b + inner, t) } }
  for (let q = 0; q < rimsOfHoles.length; q += 2) close(along(rimsOfHoles[q], rimsOfHoles[q + 1]))
  const foot: [number, number, number][] = [], rim: [number, number, number][] = []
  for (let i = 0; i < M; i++) foot.push(...along(i, (i + 1) % M))
  for (let i = M; i > 0; i--) rim.push(...along(N * M + i % M, N * M + i - 1))

  const flipped = shade
  let logo = false
  /** The face under a piece, with the logo sunk into it when there is room. */
  const under = (s: number) => {
    let rmin = Infinity; for (const [a] of foot) rmin = Math.min(rmin, Math.hypot(pos[3 * a], pos[3 * a + 1]))
    const w = Math.min(LOGO_MAX, 2 * (rmin - 3) / Math.hypot(1, HIGH / WIDE) * 0.9), loops = w >= LOGO_MIN && !flipped ? logoLoops(w, 0) : []
    logo = loops.length > 0
    // the triangulator drops points in a straight line or on top of each other, which would leave gaps, so they go first
    const shapes = loops.map(l => { let p: Vector2[] = []; for (let q = 0; q < l.length; q += 2) p.push(new Vector2(l[q], l[q + 1]))
      for (let again = true; again && p.length > 3;) { again = false; p = p.filter((v, q) => { const a = p[(q + p.length - 1) % p.length], b = p[(q + 1) % p.length]; const keep = v.distanceTo(a) > 1e-4 && Math.abs((v.x - a.x) * (b.y - a.y) - (v.y - a.y) * (b.x - a.x)) > 1e-7; if (!keep) again = true; return keep }) }
      return p }).filter(p => p.length > 3)
    const area = (p: Vector2[]) => p.reduce((s, v, q) => { const u = p[(q + 1) % p.length]; return s + v.x * u.y - u.x * v.y }, 0) / 2
    const inside = (p: Vector2, l: Vector2[]) => { let c = false; for (let q = 0, r = l.length - 1; q < l.length; r = q++) if ((l[q].y > p.y) !== (l[r].y > p.y) && p.x < ((l[r].x - l[q].x) * (p.y - l[q].y)) / (l[r].y - l[q].y) + l[q].x) c = !c; return c }
    const depth = shapes.map((l, q) => shapes.filter((x, r) => r !== q && inside(l[0], x)).length)
    const parent = shapes.map((l, q) => { let best = -1; shapes.forEach((x, r) => { if (r !== q && depth[r] === depth[q] - 1 && inside(l[0], x)) best = r }); return best })
    const region = (contour: number[], holesOf: number[][]) => {
      const all = [contour, ...holesOf], flat = all.flat(), tris = ShapeUtils.triangulateShape(contour.map(v => new Vector2(pos[3 * v], pos[3 * v + 1])), holesOf.map(h => h.map(v => new Vector2(pos[3 * v], pos[3 * v + 1]))))
      for (const [p, q, r] of tris) facing(flat[p], flat[q], flat[r], s, 0, 0, -1)
    }
    const lo = shapes.map(l => l.map(p => add(p.x, p.y, 0))), hi = shapes.map(l => l.map(p => add(p.x, p.y, LOGO_DEPTH)))
    if (!logo) { const c = add(0, 0, 0); for (const [a, b] of foot) face(b, a, c, s); return }
    // a plain ring first, to a circle the logo fits in
    const r = (w * Math.hypot(1, HIGH / WIDE)) / 2 + 1, ring = foot.map(([a]) => { const l = r / Math.hypot(pos[3 * a], pos[3 * a + 1]); return add(pos[3 * a] * l, pos[3 * a + 1] * l, 0) })
    foot.forEach(([a, b], q) => { const c = ring[q], d = ring[(q + 1) % ring.length]; face(b, a, c, s); face(b, c, d, s) })
    region(ring, shapes.map((_, q) => q).filter(q => depth[q] === 0).map(q => lo[q]))
    shapes.forEach((l, q) => {
      const kids = shapes.map((_, r) => r).filter(r => parent[r] === q), pocket = depth[q] % 2 === 0
      region(pocket ? hi[q] : lo[q], kids.map(r => pocket ? hi[r] : lo[r]))
      const ccw = area(l) > 0
      for (let e = 0; e < l.length; e++) {
        const f = (e + 1) % l.length, dx = l[f].x - l[e].x, dy = l[f].y - l[e].y, inX = ccw ? -dy : dy, inY = ccw ? dx : -dx, wx = pocket ? inX : -inX, wy = pocket ? inY : -inY
        facing(lo[q][e], lo[q][f], hi[q][f], s, wx, wy, 0); facing(lo[q][e], hi[q][f], hi[q][e], s, wx, wy, 0)
      }
    })
  }

  const centre = (list: [number, number, number][], z: number, off: number, turn: boolean, s: (own: number) => number) => { const c = add(0, 0, z); for (const [a, b, own] of list) turn ? face(a + off, b + off, c, s(own)) : face(b + off, a + off, c, s(own)) }
  if (skin) { // closed: a face underneath and a lid the slicer leaves open
    under(P.a); let z = 0; for (const [a] of rim) z = Math.max(z, pos[3 * a + 2]) // from the highest point down, so a slanted lid stays clear of the wall
    centre(rim, z, 0, false, () => P.a)
  } else {
    if (shade) close(foot); else { under(P.a); centre(foot, floor, inner, true, () => within(P.a)) }
    if (covered) { let z = 0, zi = 0; for (const [a] of rim) { z = Math.max(z, pos[3 * a + 2]); zi = Math.max(zi, pos[3 * (a + inner) + 2] + 0.6) } centre(rim, z, 0, false, own => own); centre(rim, zi, inner, true, () => within(P.a)) }
    else if (!flange) close(rim)
    else { // a lamp shade prints upside down: its flange for the lamp holder lies on the bed
      const ring = (z: number) => rim.map(([a]) => { const l = hole / Math.hypot(pos[3 * a], pos[3 * a + 1]); return add(pos[3 * a] * l, pos[3 * a + 1] * l, z) }), hi = ring(H), lo = ring(H - floor)
      rim.forEach(([a, b, s], q) => { const e = (q + 1) % rim.length, t = within(P.a)
        face(b, a, hi[q], s); face(b, hi[q], hi[e], s); face(a + inner, b + inner, lo[e], t); face(a + inner, lo[e], lo[q], t); face(hi[e], hi[q], lo[q], t); face(hi[e], lo[q], lo[e], t) })
    }
  }

  // keep only the points in use, and turn a lamp shade over so it prints from its holder end
  const used = new Int32Array(pos.length / 3).fill(-1), P2: number[] = []
  for (let q = 0; q < tri.length; q++) { const v = tri[q]; if (used[v] < 0) { used[v] = P2.length / 3; P2.push(pos[3 * v], pos[3 * v + 1], pos[3 * v + 2]) } tri[q] = used[v] }
  let zmax = 0; for (let q = 2; q < P2.length; q += 3) zmax = Math.max(zmax, P2[q])
  if (bent) { // cut into thin level slabs (on a level rim the rows are that already), and every slab slides sideways as one: straight stays straight in it, so nothing can meet that did not before
    const even = !m.rim.slant && !m.rim.wave && !(shade && m.zig.count), slab = (H / N) * (even ? 1 : Math.max(1, Math.round((1.2 * N) / H))), slabs = Math.ceil(H / slab - 1e-6), level = (k: number) => Math.min(H, k * slab), near = 1e-4
    const whole = tri.slice(), paints = slot.slice(), made = new Map<number, number>(); tri.length = slot.length = 0
    /** The lowest level that lies between the two ends of an edge, or -1. */
    const between = (a: number, b: number) => { const lo = Math.min(P2[3 * a + 2], P2[3 * b + 2]), hi = Math.max(P2[3 * a + 2], P2[3 * b + 2]); let k = Math.max(0, Math.floor(lo / slab)); while (k <= slabs && level(k) <= lo + near) k++; return k <= slabs && level(k) < hi - near ? k : -1 }
    const point = (a: number, b: number, k: number) => {
      const key = pair(a, b), had = made.get(key); if (had !== undefined) return had
      if (a > b) [a, b] = [b, a]
      const z = level(k), x = (z - P2[3 * a + 2]) / (P2[3 * b + 2] - P2[3 * a + 2]), n = P2.length / 3; P2.push(P2[3 * a] + (P2[3 * b] - P2[3 * a]) * x, P2[3 * a + 1] + (P2[3 * b + 1] - P2[3 * a + 1]) * x, z); made.set(key, n); return n
    }
    const todo: number[] = []
    for (let q = 0; q < whole.length; q += 3) {
      todo.push(whole[q], whole[q + 1], whole[q + 2])
      while (todo.length) {
        let c = todo.pop()!, b = todo.pop()!, a = todo.pop()!; const ks = [between(a, b), between(b, c), between(c, a)], k = Math.min(...ks.map(x => x < 0 ? Infinity : x))
        if (k === Infinity) { tri.push(a, b, c); slot.push(paints[q / 3]); continue }
        // the lowest level first, so that both triangles at an edge cut it in the same places
        if (ks.filter(x => x === k).length === 1) { while (between(a, b) !== k) [a, b, c] = [b, c, a]; const p = point(a, b, k); todo.push(a, p, c, p, b, c) }
        else { while (between(b, c) === k) [a, b, c] = [b, c, a]; const p = point(a, b, k), r = point(c, a, k); todo.push(a, p, r, p, b, c, p, c, r) }
      }
    }
    const way = Array.from({ length: slabs + 1 }, (_, k) => { const f = (level(k) / H) * LEVELS, i = Math.min(LEVELS - 1, Math.floor(f)); return [0, 1].map(e => path[i][e] + (path[i + 1][e] - path[i][e]) * (f - i)) })
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    for (let q = 0; q < P2.length; q += 3) { const z = Math.min(H, Math.max(0, P2[q + 2])), i = Math.min(slabs - 1, Math.floor(z / slab)), f = (z - level(i)) / (level(i + 1) - level(i)); P2[q] += way[i][0] + (way[i + 1][0] - way[i][0]) * f; P2[q + 1] += way[i][1] + (way[i + 1][1] - way[i][1]) * f; x0 = Math.min(x0, P2[q]); x1 = Math.max(x1, P2[q]); y0 = Math.min(y0, P2[q + 1]); y1 = Math.max(y1, P2[q + 1]) }
    for (let q = 0; q < P2.length; q += 3) { P2[q] -= (x0 + x1) / 2; P2[q + 1] -= (y0 + y1) / 2 }
  }
  if (flipped) { for (let q = 2; q < P2.length; q += 3) P2[q] = zmax - P2[q]; for (let q = 0; q < tri.length; q += 3) { const t = tri[q + 1]; tri[q + 1] = tri[q + 2]; tri[q + 2] = t } }
  const posA = Float32Array.from(P2), triA = Uint32Array.from(tri)
  let xmax = 0, ymax = 0, vol = 0
  for (let q = 0; q < posA.length; q += 3) { xmax = Math.max(xmax, Math.abs(posA[q])); ymax = Math.max(ymax, Math.abs(posA[q + 1])) }
  for (let q = 0; q < triA.length; q += 3) {
    const a = 3 * triA[q], b = 3 * triA[q + 1], c = 3 * triA[q + 2]
    vol += (posA[a] * (posA[b + 1] * posA[c + 2] - posA[b + 2] * posA[c + 1]) - posA[a + 1] * (posA[b] * posA[c + 2] - posA[b + 2] * posA[c]) + posA[a + 2] * (posA[b] * posA[c + 1] - posA[b + 1] * posA[c])) / 6
  }
  return { pos: posA, tri: triA, slot: Uint8Array.from(slot), box: [2 * xmax, 2 * ymax, zmax], volume: vol, logo, flipped, holes }
}
