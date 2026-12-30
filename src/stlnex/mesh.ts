// Stlnex: a design turned into a closed triangle mesh, ready for STL or 3MF. No face that looks down is flatter than 55 degrees from upright, so it prints without supports.
import { ShapeUtils, Vector2 } from 'three'
import { presetShape } from '../engine/design.ts'
import { profile } from '../engine/shape.ts'
import { around as logoLoops, HIGH, LOGO_MAX, LOGO_MIN, WIDE } from '../engine/logo.ts'
import type { Model } from './model.ts'
import { type Room, cells, deformAt, inset, noise, textureAt } from './fields.ts'

const TAU = Math.PI * 2, OVER = Math.tan((55 * Math.PI) / 180), LOGO_DEPTH = 0.6
const fr = (x: number) => x - Math.floor(x)

export interface Mesh {
  pos: Float32Array; tri: Uint32Array; /** Filament 0..3 of each triangle. */ slot: Uint8Array
  /** Width, depth and height in mm, as printed. */ box: [number, number, number]; volume: number
  /** Whether the logo went under it, and whether it is upside down to print. */ logo: boolean; flipped: boolean; holes: number
}

/** The outline radius at height t (0..1), before deforms. */
export const baseShape = (m: Model) => ({ ...presetShape('cylinder'), height: m.height, width: m.width, pts: m.pts })

/** A mesh of the design with cells of about `cell` mm. More cells than `most` make the cells larger. It is always one closed solid: no gaps, no loose bits, no faces inside each other. */
export function build(m: Model, cell = 1.6, most = 400_000): Mesh {
  const S = baseShape(m), H = m.height, shade = m.kind === 'shade', skin = m.wall === 'skin' && !shade, P = m.paint, thick = m.thick, floor = Math.max(1.6, thick)
  const LEVELS = 512, radius = Float64Array.from({ length: LEVELS + 1 }, (_, q) => Math.max(profile(S, q / LEVELS), 1)), rMax = Math.max(...radius), rMean = radius.reduce((a, b) => a + b) / (LEVELS + 1)
  const around = TAU * rMean, out = rMax * (m.sides >= 3 ? 1 / Math.cos(Math.PI / m.sides) : 1) + Math.max(0, m.deform.amount) + m.texture.depth
  // v for each height: the length of the wall so far, longer where the piece is narrow, so patterns keep their proportions
  const V_ = new Float64Array(LEVELS + 1); for (let q = 1; q <= LEVELS; q++) { const d = H / LEVELS; V_[q] = V_[q - 1] + (Math.hypot(d, radius[q] - radius[q - 1]) * rMean * 2) / (radius[q] + radius[q - 1]) }
  const read = (A: Float64Array, t: number) => { const x = Math.min(1, Math.max(0, t)) * LEVELS, q = Math.min(LEVELS - 1, Math.floor(x)); return A[q] + (A[q + 1] - A[q]) * (x - q) }

  while (((TAU * out) / cell) * (H / cell) > most) cell *= 1.05
  // points in the grid's columns fall on the points along the foot, and on corners and pleats where they stand upright
  const zig = shade ? m.zig.count : 0, wants = [m.sides >= 3 && !m.twist ? 2 * m.sides : 1, m.deform.type === 'pleats' && !m.deform.turn ? 2 * m.deform.count : 1]
  const gcd = (a: number, b: number): number => b ? gcd(b, a % b) : a, fit = (a: number, b: number) => (a * b) / gcd(a, b), M0 = Math.max(48, (TAU * out) / cell)
  let step = zig ? 2 * zig : 2; for (const w of wants) if (fit(step, w) <= M0 / 2) step = fit(step, w)
  const M = step * Math.round(M0 / step || 1), N = Math.max(8, Math.ceil(H / cell)), V = M * (N + 1), angle = (i: number) => (TAU * i) / M

  // the slanted or wavy edge is the open one: the rim, or for a lamp shade the end that prints last
  const edge = (a: number) => Math.min(H * 0.6, m.rim.slant * (1 + Math.cos(a)) / 2 + m.rim.wave * (0.5 + 0.5 * Math.sin(Math.round(m.rim.waves) * a)))
  const low = (a: number) => shade ? edge(a) + (zig ? m.zig.depth * (1 - Math.abs(2 * fr((zig * a) / TAU) - 1)) : 0) : 0, high = (a: number) => shade ? H : H - edge(a)
  const heightAt = (i: number, j: number) => { const a = angle(i), z = low(a); return z + ((high(a) - z) * j) / N }
  const cross = (a: number, t: number) => {
    if (m.sides < 3) return 1
    const seg = TAU / m.sides, x = fr((a - (m.twist * t * Math.PI) / 180) / seg) * seg - seg / 2; return 1 + (Math.cos(seg / 2) / Math.cos(x) - 1) * (1 - m.soft)
  }
  // holes keep clear of the floor or flange, and of the open edge
  const solidEnd = floor + 4, bare = 2.5, room: Room = {
    k: 1, foot: a => read(V_, (shade ? low(a) + bare : solidEnd) / H), top: a => read(V_, (shade ? H - solidEnd : high(a) - bare) / H),
    from: read(V_, Math.max(m.texture.from, 0)), to: read(V_, Math.min(m.texture.to, 1)),
  }
  const fields = (a: number, z: number) => { const t = z / H, v = read(V_, t); room.k = read(radius, t) / rMean; const d = deformAt(m, a, v, t, around, room), x = textureAt(m, a, v, t, around, skin, room); return { d: d.d, x: x.d, t, open: Math.max(Math.min(d.open, x.open), -inset(room, a, v)) } } // the foot and the rim keep a whole border, whatever runs into them

  // every grid point: height, radius of the core wall and of the outside with its texture, how much each part adds, and whether the wall is there
  const Z = new Float32Array(V), D1 = new Float32Array(V), D2 = new Float32Array(V), O = new Float32Array(V); let Rc = new Float32Array(V), Ro = new Float32Array(V), opens = false
  for (let j = 0; j <= N; j++) for (let i = 0; i < M; i++) {
    const a = angle(i), k = j * M + i, z = heightAt(i, j), { d, x, t, open } = fields(a, z), rb = read(radius, t) * cross(a, t)
    Z[k] = z; D1[k] = d; D2[k] = x; Rc[k] = Math.max(thick + 6, rb + d + (m.organic ? noise((a / TAU) * 5, z / 40, 5, 11) * m.organic * 0.12 * rb : 0)); Ro[k] = Rc[k] + x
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
  const lean = (i: number) => ((Z[N * M + i] - Z[i]) / N) * OVER
  for (const R of [Ro, Rc]) {
    for (let i = 0; i < M; i++) { const s = lean(i); for (let k = M + i; k < V; k += M) R[k] = Math.max(R[k], R[k - M] - s); for (let k = V - 2 * M + i; k >= 0; k -= M) R[k] = Math.max(R[k], R[k + M] - s) }
    smooth(R)
  }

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
  const hole = m.socket / 2, flange = shade && hole > 0 && mouth > hole + 2
  if (!skin) for (let i = 0; i < M; i++) { // the inside starts on top of the floor, or ends under the flange
    const base = Z[i], dz = (Z[N * M + i] - base) / N, squeeze = (z: number) => z < solidEnd ? floor + (z * (solidEnd - floor)) / solidEnd : z, col = Float32Array.from({ length: N + 1 }, (_, j) => Ri[j * M + i])
    for (let j = 0; j <= N; j++) {
      const k = j * M + i, z = shade ? flange ? H - squeeze(H - Z[k]) : Z[k] : squeeze(Z[k]), x = Math.min(N, Math.max(0, (z - base) / dz)), q = Math.min(N - 1, Math.floor(x))
      Zi[k] = z; Ri[k] = Math.min(col[q] + (col[q + 1] - col[q]) * (x - q), Rc[k] - thick * 0.9)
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
  const cut = (T: number[], f: ArrayLike<number>, exact: ((i: number, j: number) => number) | null) => {
    const made = new Map<number, number>(), above: number[] = [], below: number[] = [], line: number[] = []
    const point = (a: number, b: number) => {
      const key = pair(a, b), had = made.get(key); if (had !== undefined) return had
      if (a > b) [a, b] = [b, a]
      const ia = at[2 * a], ja = at[2 * a + 1], di = ((at[2 * b] - ia + 1.5 * M) % M) - M / 2, dj = at[2 * b + 1] - ja; let lo = 0, hi = 1, fl = f[a], fh = f[b], x = fl / (fl - fh)
      if (exact) for (let q = 0; q < 6; q++) { const y = exact(ia + di * x, ja + dj * x); if (y >= 0 === fl >= 0) { lo = x; fl = y } else { hi = x; fh = y } x = q % 2 ? (lo + hi) / 2 : lo + ((hi - lo) * fl) / (fl - fh || 1) }
      x = Math.min(0.95, Math.max(0.05, x)); const n = at.length / 2; at.push(ia + di * x, ja + dj * x)
      for (const A of skin ? [X] : [X, Y]) for (let e = 0; e < 3; e++) A.push(A[3 * a + e] + (A[3 * b + e] - A[3 * a + e]) * x)
      made.set(key, n); return n
    }
    for (let q = 0; q < T.length; q += 3) {
      const up = (f[T[q]] >= 0 ? 1 : 0) + (f[T[q + 1]] >= 0 ? 1 : 0) + (f[T[q + 2]] >= 0 ? 1 : 0)
      if (up === 3 || !up) { (up ? above : below).push(T[q], T[q + 1], T[q + 2]); continue }
      let a = T[q], b = T[q + 1], c = T[q + 2]; const lone = up === 1 // a is the point alone on its side
      if (f[b] >= 0 === lone) [a, b, c] = [b, c, a]; else if (f[c] >= 0 === lone) [a, b, c] = [c, a, b]
      const p = point(a, b), r = point(a, c), one = lone ? above : below, two = lone ? below : above
      one.push(a, p, r); two.push(p, b, c, p, c, r); lone ? line.push(p, r) : line.push(r, p)
    }
    return { above, below, line, made }
  }

  let holes = 0, rimsOfHoles: number[] = []
  if (opens) {
    // the foot and the rim stay joined: where a bar between holes is finer than the grid, the holes get a little smaller until it holds
    const up = new Int32Array(V), root = (k: number) => { while (up[k] !== k) k = up[k] = up[up[k]]; return k }, main = shade ? V - M : 0
    let less = 0
    for (;;) {
      for (let k = 0; k < V; k++) up[k] = k
      for (let q = 0; q < sheet.length; q += 3) for (let e = 0; e < 3; e++) { const a = sheet[q + e], b = sheet[q + (e + 1) % 3]; if (O[a] > 0 && O[b] > 0) { const x = root(a), y = root(b); if (x !== y) up[Math.max(x, y)] = Math.min(x, y) } }
      if (root(0) === root(V - M)) break
      less += 0.1 * cell; for (let k = 0; k < V; k++) O[k] = O[k] + 0.1 * cell || 1e-6
    }
    for (let k = 0; k < V; k++) if (O[k] > 0 && root(k) !== root(main)) O[k] = -1e-3 // a bit of wall that hangs on nothing is left out
    const c = cut(sheet, O, (i, j) => fields(angle(i), heightAt(i, j)).open + less)
    sheet = c.above; rimsOfHoles = c.line; holes = c.below.length / 3
  }

  // paint: above 0 the main filament, below 0 the second. Stripes come in pairs, so they meet themselves round the piece
  const c = Math.max(1, P.count), even = 2 * Math.ceil(c / 2), q_ = P.amount, period = Math.max(3, H / 36)
  const paint = (a: number, z: number, d1: number, d2: number): number => {
    const t = z / H
    switch (P.mode) {
      case 'bands': return Math.sin(Math.PI * t * c)
      case 'gradient': { const mid = ((Math.floor(z / period) + 0.5) * period) / H, share = Math.min(1, Math.max(0, (mid - 0.5) * (1 + 2 * q_) + 0.5)); return Math.abs(2 * fr(z / period) - 1) - share * 1.02 + 0.001 } // stripes that grow until they meet
      case 'relief': return q_ * Math.max(0.1, m.deform.amount) - d1
      case 'tips': return q_ * Math.max(0.1, m.texture.depth) - d2
      case 'stripes': return Math.sin((even * a) / 2)
      case 'spiral': return Math.sin(Math.PI * even * (a / TAU + t * (0.5 + 2 * q_)))
      case 'checks': return Math.sin((even * a) / 2) * Math.sin(Math.PI * t * even * Math.max(1, Math.round((H / around) * 2)))
      case 'speckle': { const s = cells((a / TAU) * around, read(V_, t), 6.5, around, 3); return s.f1 - (s.id < q_ * (1.15 - t * 0.7) ? 0.6 + (s.id / Math.max(0.05, q_)) * 1.1 : -1) }
    }
    return 1
  }
  const flat = !['solid', 'rims'].includes(P.mode) && P.a !== P.b, F: number[] = [], own = P.mode === 'relief' || P.mode === 'tips'
  const mix = (A: Float32Array, k: number) => { if (k < V) return A[k]; const i = at[2 * k], j = at[2 * k + 1], i0 = Math.floor(i), j0 = Math.min(N - 1, Math.floor(j)), f = i - i0, g = j - j0, p = j0 * M + ((i0 % M) + M) % M, q = j0 * M + (((i0 + 1) % M) + M) % M; return (A[p] * (1 - f) + A[q] * f) * (1 - g) + (A[p + M] * (1 - f) + A[q + M] * f) * g }
  if (flat) for (let k = 0; k < at.length / 2; k++) F.push(paint(angle(at[2 * k]), heightAt(at[2 * k], at[2 * k + 1]), mix(D1, k), mix(D2, k)))
  const parts = flat ? cut(sheet, F, own ? null : (i, j) => paint(angle(i), heightAt(i, j), 0, 0)) : { above: sheet, below: [] as number[], made: new Map<number, number>() }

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
  for (const [T, s] of [[parts.above, P.a], [parts.below, P.b]] as const) for (let q = 0; q < T.length; q += 3) { face(T[q], T[q + 1], T[q + 2], s); if (!skin) face(T[q] + inner, T[q + 2] + inner, T[q + 1] + inner, within(s)) }
  /** An edge of the sheet in the pieces that paint cut it into, each with its filament. */
  const along = (a: number, b: number): [number, number, number][] => {
    if (!flat) return [[a, b, P.a]]
    const p = parts.made.get(pair(a, b)), s = (k: number) => F[k] >= 0 ? P.a : P.b
    return p === undefined ? [[a, b, s(a)]] : [[a, p, s(a)], [p, b, s(b)]]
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
    if (!flange) close(rim)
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
