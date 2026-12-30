// Stlnex: a design turned into a closed triangle mesh, ready for STL or 3MF. No face that looks down is flatter than 55 degrees from upright, so it prints without supports.
import { ShapeUtils, Vector2 } from 'three'
import { presetShape } from '../engine/design.ts'
import { profile } from '../engine/shape.ts'
import { around as logoLoops, HIGH, LOGO_MAX, LOGO_MIN, WIDE } from '../engine/logo.ts'
import { type Model, OPENS } from './model.ts'
import { deformAt, noise, rand, textureAt } from './fields.ts'

const TAU = Math.PI * 2, OVER = Math.tan((55 * Math.PI) / 180), OVERLAP = 0.6, LOGO_DEPTH = 0.6
const fr = (x: number) => x - Math.floor(x)

export interface Mesh {
  pos: Float32Array; tri: Uint32Array; /** Filament 0..3 of each triangle. */ slot: Uint8Array
  /** Width, depth and height in mm, as printed. */ box: [number, number, number]; volume: number
  /** Whether the logo went under it, and whether it is upside down to print. */ logo: boolean; flipped: boolean; holes: number
}

/** The outline radius at height t (0..1), before deforms. */
export const baseShape = (m: Model) => ({ ...presetShape('cylinder'), height: m.height, width: m.width, pts: m.pts })

/** A mesh of the design with cells of about `cell` mm. More cells than `most` make the cells larger. */
export function build(m: Model, cell = 1.6, most = 400_000): Mesh {
  const S = baseShape(m), H = m.height, skin = m.wall === 'skin' && m.kind !== 'shade', P = m.paint
  let rMax = 0, rSum = 0
  for (let k = 0; k <= 40; k++) { const r = profile(S, k / 40); rMax = Math.max(rMax, r); rSum += r }
  const rMean = rSum / 41, around = TAU * rMean, out = rMax * (m.sides >= 3 ? 1 / Math.cos(Math.PI / m.sides) : 1) + Math.max(0, m.deform.amount) + m.texture.depth
  while (((TAU * out) / cell) * (H / cell) > most) cell *= 1.15
  const M = Math.max(48, 2 * Math.round((TAU * out) / cell / 2)), N = Math.max(8, Math.ceil(H / cell)), W = M + 1, V = W * (N + 1)
  const opens = !skin && ((OPENS.includes(m.deform.type) && m.deform.holes) || (m.texture.holes && m.texture.type !== 'none' && ['lace', 'stars', 'diamondholes', 'honeycomb', 'dots'].includes(m.texture.type)) || m.zig.count > 0)
  const topOf = (a: number) => H - m.rim.slant * (1 + Math.cos(a)) / 2 - m.rim.wave * (0.5 + 0.5 * Math.sin(m.rim.waves * a))
  const cross = (a: number, t: number) => {
    let f = 1
    if (m.sides >= 3) { const seg = TAU / m.sides, x = fr((a - (m.twist * t * Math.PI) / 180) / seg) * seg - seg / 2; f = 1 + (Math.cos(seg / 2) / Math.cos(x) - 1) * (1 - m.soft) }
    return f
  }
  // every grid point: radius of the core wall, of the outside with its texture, how much each part adds, and whether the wall is there
  const Z = new Float32Array(V), Rc = new Float32Array(V), Ro = new Float32Array(V), D1 = new Float32Array(V), D2 = new Float32Array(V), O = new Float32Array(V).fill(1)
  for (let i = 0; i <= M; i++) {
    const a = (TAU * i) / M, top = topOf(a)
    for (let j = 0; j <= N; j++) {
      const k = j * W + i, z = (top * j) / N, t = z / H, rb = profile(S, t) * cross(a, t)
      const org = m.organic ? noise((a / TAU) * 5, z / 40, 5, 11) * m.organic * 0.12 * rb : 0
      const d = deformAt(m, a, z, t, around), x = textureAt(m, a, z, t, around, skin)
      Z[k] = z; D1[k] = d.d; D2[k] = x.d; Rc[k] = rb + org + d.d; Ro[k] = Rc[k] + x.d
      if (opens) O[k] = Math.min(d.open, x.open, m.zig.count ? z - m.zig.depth * (1 - Math.abs(2 * fr((m.zig.count * a) / TAU) - 1)) : 1e3)
    }
  }
  // no face may lean out or in further than OVER per mm of height, so nothing needs a support
  for (let i = 0; i <= M; i++) {
    const k0 = Z[N * W + i] / N * OVER
    // filled in, never cut away: a ledge gets a 55 degree slope of plastic under it
    for (let j = 1; j <= N; j++) { const k = j * W + i, b = k - W; Ro[k] = Math.max(Ro[k], Ro[b] - k0); Rc[k] = Math.max(Rc[k], Rc[b] - k0) }
    for (let j = N - 1; j >= 0; j--) { const k = j * W + i, b = k + W; Ro[k] = Math.max(Ro[k], Ro[b] - k0); Rc[k] = Math.max(Rc[k], Rc[b] - k0) }
  }
  const Ri = new Float32Array(V)
  for (let i = 0; i <= M; i++) for (let j = 0; j <= N; j++) {
    const k = j * W + i, a = j ? k - W : k, b = j < N ? k + W : k, dz = Math.max(1e-3, Z[b] - Z[a]), s = Math.min(OVER, Math.abs(Rc[b] - Rc[a]) / dz)
    Ri[k] = Math.max(3, Rc[k] - m.thick * Math.sqrt(1 + s * s))
  }
  // the inside keeps to the same slope limit, taking plastic away never: the wall only gets thicker
  for (let i = 0; i <= M; i++) {
    const k0 = Z[N * W + i] / N * OVER
    for (let j = 1; j <= N; j++) { const k = j * W + i; Ri[k] = Math.min(Ri[k], Ri[k - W] + k0) }
    for (let j = N - 1; j >= 0; j--) { const k = j * W + i; Ri[k] = Math.min(Ri[k], Ri[k + W] + k0) }
  }

  const kept = new Uint8Array(M * N)
  for (let j = 0; j < N; j++) for (let i = 0; i < M; i++) { const k = j * W + i; kept[j * M + i] = !opens || O[k] + O[k + 1] + O[k + W] + O[k + W + 1] > 0 ? 1 : 0 }
  // two cells that meet only at a corner would share an edge four times, so one cell beside them is filled
  for (let again = opens; again;) {
    again = false
    for (let j = 0; j + 1 < N; j++) for (let i = 0; i < M; i++) {
      const r = (i + 1) % M, A = kept[j * M + i], B = kept[j * M + r], C = kept[(j + 1) * M + i], D = kept[(j + 1) * M + r]
      if (A === D && B === C && A !== B) { if (A) kept[j * M + r] = 1; else kept[j * M + i] = 1; again = true }
    }
  }
  const has = (i: number, j: number) => j >= 0 && j < N && kept[j * M + (((i % M) + M) % M)] === 1

  // points on the edge of a hole slide to where the wall really ends, so holes come out smooth instead of stepped
  const at = new Float32Array(V * 2)
  for (let j = 0; j <= N; j++) for (let i = 0; i <= M; i++) {
    const k = j * W + i; at[2 * k] = i; at[2 * k + 1] = j
    if (!opens) continue
    const near = [has(i - 1, j - 1), has(i, j - 1), has(i - 1, j), has(i, j)], n = near.filter(Boolean).length
    if (n === 0 || n === 4) continue
    let su = 0, sv = 0, c = 0
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ii = i + di, jj = j + dj; if (jj < 0 || jj > N) continue
      const q = jj * W + (((ii % M) + M) % M), p = O[k], r = O[q]
      if ((p > 0) !== (r > 0)) { const f = Math.min(0.95, Math.max(0.05, p / (p - r))); su += i + di * f; sv += j + dj * f; c++ }
    }
    if (c) { at[2 * k] = su / c; at[2 * k + 1] = sv / c }
  }
  const lerpAt = (A: Float32Array, fi: number, fj: number) => {
    const i = Math.min(M - 1, Math.max(0, Math.floor(fi))), j = Math.min(N - 1, Math.max(0, Math.floor(fj))), f = fi - i, g = fj - j, k = j * W + i
    return (A[k] * (1 - f) + A[k + 1] * f) * (1 - g) + (A[k + W] * (1 - f) + A[k + W + 1] * f) * g
  }

  const pos: number[] = [], tri: number[] = [], slot: number[] = []
  const add = (x: number, y: number, z: number) => { pos.push(x, y, z); return pos.length / 3 - 1 }
  const face = (a: number, b: number, c: number, s: number) => { tri.push(a, b, c); slot.push(s) }
  /** A triangle facing roughly along w, whichever way its points come. */
  const facing = (a: number, b: number, c: number, s: number, wx: number, wy: number, wz: number) => {
    const ax = pos[3 * a], ay = pos[3 * a + 1], az = pos[3 * a + 2], ux = pos[3 * b] - ax, uy = pos[3 * b + 1] - ay, uz = pos[3 * b + 2] - az, vx = pos[3 * c] - ax, vy = pos[3 * c + 1] - ay, vz = pos[3 * c + 2] - az
    const d = (uy * vz - uz * vy) * wx + (uz * vx - ux * vz) * wy + (ux * vy - uy * vx) * wz
    d < 0 ? face(a, c, b, s) : face(a, b, c, s)
  }
  const ringIndex = (R: Float32Array) => {
    const idx = new Int32Array(V).fill(-1)
    return (i: number, j: number) => {
      const k = j * W + (i % M); if (idx[k] >= 0) return idx[k]
      const fi = at[2 * k] < 0 ? at[2 * k] + M : at[2 * k], fj = at[2 * k + 1], a = (TAU * fi) / M, r = lerpAt(R, fi, fj), z = lerpAt(Z, fi, fj)
      return idx[k] = add(r * Math.cos(a), r * Math.sin(a), z)
    }
  }
  const o = ringIndex(Ro), n = skin ? o : ringIndex(Ri)

  // paint: which filament a bit of the piece takes
  const paint = (i: number, j: number, part: 'out' | 'in' | 'edge') => {
    if (part === 'in' && P.inside >= 0) return P.inside
    if (P.mode === 'rims') return part === 'edge' ? P.b : P.a
    const k = j * W + i, t = Z[k] / H, a = (TAU * i) / M, c = Math.max(1, P.count), q = P.amount
    const pick = (b: boolean) => b ? P.b : P.a
    switch (P.mode) {
      case 'solid': return P.a
      case 'bands': return pick(Math.floor(t * c) % 2 === 1)
      case 'gradient': return pick(rand(i, j, 9) < Math.min(1, Math.max(0, (t - 0.5) * (1 + 2 * q) + 0.5)))
      case 'relief': return pick(D1[k] > q * Math.max(0.1, m.deform.amount))
      case 'tips': return pick(D2[k] > q * Math.max(0.1, m.texture.depth))
      case 'stripes': return pick(Math.floor((c * a) / TAU) % 2 === 1)
      case 'spiral': return pick(Math.floor(c * (a / TAU + t * (0.5 + 2 * q))) % 2 === 1)
      case 'checks': return pick((Math.floor((c * a) / TAU) + Math.floor(t * c * (H / around) * 2)) % 2 === 1)
      case 'speckle': return pick(rand(i, j, 3) < q * 0.25 * (1 - t * 0.6))
    }
    return P.a
  }

  let holes = 0
  for (let j = 0; j < N; j++) for (let i = 0; i < M; i++) {
    if (!has(i, j)) { holes++; continue }
    const s = paint(i, j, 'out'), a = o(i, j), b = o(i + 1, j), c = o(i + 1, j + 1), d = o(i, j + 1)
    face(a, b, c, s); face(a, c, d, s)
    if (skin) continue
    const si = paint(i, j, 'in'), A = n(i, j), B = n(i + 1, j), C = n(i + 1, j + 1), D = n(i, j + 1)
    face(A, C, B, si); face(A, D, C, si)
    const se = paint(i, j, 'edge')
    // windings fixed by how the grid runs, so an edge squeezed to nothing at a hole still closes
    if (!has(i, j - 1)) { face(a, B, b, se); face(a, A, B, se) }
    if (!has(i, j + 1)) { face(d, c, C, se); face(d, C, D, se) }
    if (!has(i - 1, j)) { face(a, d, D, se); face(a, D, A, se) }
    if (!has(i + 1, j)) { face(b, C, c, se); face(b, B, C, se) }
  }

  const flipped = m.kind === 'shade'
  let logo = false
  /** The face under a piece, on these ring points at z = 0, with the logo sunk into it when there is room. */
  const under = (ring: number[], s: number) => {
    const pts = ring.map(v => new Vector2(pos[3 * v], pos[3 * v + 1]))
    let rmin = Infinity; for (const p of pts) rmin = Math.min(rmin, p.length())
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

  if (skin) { // closed: a face underneath and a lid the slicer leaves open
    const bottom: number[] = [], rim: number[] = []
    for (let i = 0; i < M; i++) { bottom.push(o(i, 0)); rim.push(o(i, N)) }
    under(bottom, P.a)
    let zc = 0; for (const v of rim) zc += pos[3 * v + 2]
    const c = add(0, 0, zc / M); for (let i = 0; i < M; i++) facing(rim[i], rim[(i + 1) % M], c, P.a, 0, 0, 1)
  } else if (m.kind !== 'shade') { // a floor that reaches into the wall; slicers join the two
    const T = Math.max(1.6, m.thick), lo: number[] = [], hi: number[] = []
    for (let i = 0; i < M; i++) { const a = (TAU * i) / M, r = Ri[i] + OVERLAP; lo.push(add(r * Math.cos(a), r * Math.sin(a), 0)); hi.push(add(r * Math.cos(a), r * Math.sin(a), T)) }
    under(lo, P.a)
    const top = ShapeUtils.triangulateShape(hi.map(v => new Vector2(pos[3 * v], pos[3 * v + 1])), [])
    for (const [p, q, r] of top) facing(hi[p], hi[q], hi[r], P.inside >= 0 ? P.inside : P.a, 0, 0, 1)
    for (let i = 0; i < M; i++) { const f = (i + 1) % M, a = (TAU * (i + 0.5)) / M; facing(lo[i], lo[f], hi[f], P.a, Math.cos(a), Math.sin(a), 0); facing(lo[i], hi[f], hi[i], P.a, Math.cos(a), Math.sin(a), 0) }
  } else if (m.socket > 0) { // a lamp shade prints upside down: its flange for the lamp holder lies on the bed
    const T = Math.max(1.6, m.thick), lo: number[] = [], hi: number[] = [], ilo: number[] = [], ihi: number[] = [], hole = m.socket / 2
    for (let i = 0; i < M; i++) {
      const a = (TAU * i) / M, k = N * W + i, r = Ri[k] + OVERLAP, z = Z[k], c = Math.cos(a), s = Math.sin(a)
      if (r < hole + 2) continue
      lo.push(add(r * c, r * s, z - T)); hi.push(add(r * c, r * s, z)); ilo.push(add(hole * c, hole * s, z - T)); ihi.push(add(hole * c, hole * s, z))
    }
    const L = lo.length, inner = P.inside >= 0 ? P.inside : P.a
    for (let i = 0; L === M && i < M; i++) {
      const f = (i + 1) % M, a = (TAU * (i + 0.5)) / M, c = Math.cos(a), s = Math.sin(a)
      facing(lo[i], lo[f], ilo[f], inner, 0, 0, -1); facing(lo[i], ilo[f], ilo[i], inner, 0, 0, -1)
      facing(hi[i], hi[f], ihi[f], P.a, 0, 0, 1); facing(hi[i], ihi[f], ihi[i], P.a, 0, 0, 1)
      facing(lo[i], lo[f], hi[f], P.a, c, s, 0); facing(lo[i], hi[f], hi[i], P.a, c, s, 0)
      facing(ilo[i], ilo[f], ihi[f], inner, -c, -s, 0); facing(ilo[i], ihi[f], ihi[i], inner, -c, -s, 0)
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
