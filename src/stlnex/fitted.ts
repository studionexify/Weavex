// Stlnex: a lamp's fitted parts as meshes. The same foot plate and fit test Gcodnex slices, a tall shade cut into parts, and the split sleeves that join them.
import { ShapeUtils, Vector2 } from 'three'
import { type Lamp, type Stage, defaultDesign } from '../engine/design.ts'
import { LOGO_MAX, LOGO_MIN, around } from '../engine/logo.ts'
import { type Shade, fitTest, footPlate, partsFor } from '../engine/lamp.ts'
import { logoMargin, solidLogo } from '../engine/path.ts'
import type { Mesh } from './mesh.ts'

const LOGO_DEPTH = 0.6, TAU = Math.PI * 2
/** A split sleeve: its wall, how tall it is, how much wider than the room it springs out, and the gap that lets it close, mm. */
const SLEEVE = { wall: 2.4, tall: 24, spring: 0.4, gap: 4 }

const area = (o: Float32Array) => { let a = 0; for (let i = 0, j = o.length - 2; i < o.length; j = i, i += 2) a += o[j] * o[i + 1] - o[i] * o[j + 1]; return a / 2 }
const within = (x: number, y: number, q: Float32Array) => { let c = false; for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) if ((q[i + 1] > y) !== (q[j + 1] > y) && x < q[j] + ((y - q[j + 1]) / (q[i + 1] - q[j + 1])) * (q[i] - q[j])) c = !c; return c }

class Build {
  pos: number[] = []; tri: number[] = []
  add(x: number, y: number, z: number) { this.pos.push(x, y, z); return this.pos.length / 3 - 1 }
  /**
   * Closed prisms from z0 to z1 of outlines nested any depth: material inside each loop at an even depth, none inside one at an odd depth.
   * Each loop runs with its material on the left, so the walls face out of it.
   */
  prism(loops: Float32Array[], z0: number, z1: number) {
    loops = loops.map(tidy)
    const depth = loops.map((l, i) => loops.filter((o, j) => j !== i && within(l[0], l[1], o)).length)
    const ordered = loops.map((l, i) => ((area(l) > 0) === (depth[i] % 2 === 0) ? l : reverse(l)))
    const lo: number[][] = [], hi: number[][] = []
    ordered.forEach(l => {
      const a: number[] = [], b: number[] = []
      for (let i = 0; i < l.length; i += 2) { a.push(this.add(l[i], l[i + 1], z0)); b.push(this.add(l[i], l[i + 1], z1)) }
      lo.push(a); hi.push(b)
      for (let i = 0; i < a.length; i++) { const j = (i + 1) % a.length; this.tri.push(a[i], a[j], b[j], a[i], b[j], b[i]) }
    })
    ordered.forEach((l, i) => {
      if (depth[i] % 2) return
      const kids = ordered.map((_, j) => j).filter(j => depth[j] === depth[i] + 1 && within(ordered[j][0], ordered[j][1], l))
      const v2 = (o: Float32Array) => { const p: Vector2[] = []; for (let q = 0; q < o.length; q += 2) p.push(new Vector2(o[q], o[q + 1])); return p }
      const flat = [i, ...kids].flatMap(j => lo[j].map((_, q) => q).map(q => [j, q] as const))
      for (const [p, q, r] of ShapeUtils.triangulateShape(v2(l), kids.map(j => v2(ordered[j])))) {
        const A = flat[p], B = flat[q], C = flat[r], P = ordered[A[0]], Q = ordered[B[0]], R = ordered[C[0]]
        const up = (Q[2 * B[1]] - P[2 * A[1]]) * (R[2 * C[1] + 1] - P[2 * A[1] + 1]) - (Q[2 * B[1] + 1] - P[2 * A[1] + 1]) * (R[2 * C[1]] - P[2 * A[1]]) > 0
        const [u, v, w] = up ? [A, B, C] : [A, C, B]
        this.tri.push(hi[u[0]][u[1]], hi[v[0]][v[1]], hi[w[0]][w[1]], lo[u[0]][u[1]], lo[w[0]][w[1]], lo[v[0]][v[1]])
      }
    })
  }
  mesh(slot: number): Mesh {
    const pos = Float32Array.from(this.pos), tri = Uint32Array.from(this.tri), box: [number, number, number] = [0, 0, 0]
    let vol = 0
    for (let i = 0; i < pos.length; i += 3) { box[0] = Math.max(box[0], 2 * Math.abs(pos[i])); box[1] = Math.max(box[1], 2 * Math.abs(pos[i + 1])); box[2] = Math.max(box[2], pos[i + 2]) }
    for (let q = 0; q < tri.length; q += 3) { const [a, b, c] = [3 * tri[q], 3 * tri[q + 1], 3 * tri[q + 2]]; vol += (pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) - pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c]) + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c])) / 6 }
    return { pos, tri, slot: new Uint8Array(tri.length / 3).fill(slot), box, volume: Math.abs(vol), logo: false, flipped: false, holes: 0 }
  }
}
/** The loop without points on top of each other or in a straight line, which the triangulator would drop and leave gaps. */
function tidy(o: Float32Array) {
  let p: number[][] = []; for (let i = 0; i < o.length; i += 2) p.push([o[i], o[i + 1]])
  for (let again = true; again && p.length > 3;) { again = false; p = p.filter((v, q) => { const a = p[(q + p.length - 1) % p.length], b = p[(q + 1) % p.length], keep = Math.hypot(v[0] - a[0], v[1] - a[1]) > 1e-3 && Math.abs((v[0] - a[0]) * (b[1] - a[1]) - (v[1] - a[1]) * (b[0] - a[0])) > 1e-6; if (!keep) again = true; return keep }) }
  return Float32Array.from(p.flat())
}
const reverse = (o: Float32Array) => { const r = new Float32Array(o.length); for (let i = 0; i < o.length; i += 2) { r[o.length - 2 - i] = o[i]; r[o.length - 1 - i] = o[i + 1] } return r }

/** A solid part's stages as one mesh of stacked prisms, the Nexify logo sunk 0.6 mm into the underside where it fits. */
export function stagesMesh(stages: Stage[], slot = 0, mark = true): Mesh {
  const b = new Build(), [base] = stages, print = defaultDesign().print, spot = solidLogo([base.outer, ...base.holes], logoMargin(print))
  const width = Math.min(LOGO_MAX, spot.width), logo = mark && width >= LOGO_MIN ? around(width, 0).map(l => { const c = Math.cos(spot.angle), s = Math.sin(spot.angle), o = new Float32Array(l.length); for (let i = 0; i < l.length; i += 2) { o[i] = spot.x + l[i] * c - l[i + 1] * s; o[i + 1] = spot.y + l[i] * s + l[i + 1] * c } return o }) : []
  stages.forEach((st, i) => {
    const pieces = [st, ...(st.islands ?? [])], loops = pieces.flatMap(p => [p.outer, ...p.holes])
    if (!i && logo.length && st.to - st.from > LOGO_DEPTH + 0.2) { b.prism([...loops, ...logo], st.from, st.from + LOGO_DEPTH); b.prism(loops, st.from + LOGO_DEPTH, st.to) }
    else b.prism(loops, st.from, st.to)
  })
  const m = b.mesh(slot); m.logo = logo.length > 0; return m
}

/** What the foot plate needs to know of a Stlnex shade, read off its mesh, which prints upside down: least room inside between two heights, and how far out the foot reaches. */
export function shadeFromMesh(name: string, mesh: Mesh): Shade {
  const H = mesh.box[2], rows = Math.ceil(H) + 1, least = new Float32Array(rows).fill(Infinity), p = mesh.pos
  let outer = 0
  for (let i = 0; i < p.length; i += 3) {
    const z = mesh.flipped ? H - p[i + 2] : p[i + 2], r = Math.hypot(p[i], p[i + 1]), k = Math.min(rows - 1, Math.max(0, Math.round(z)))
    least[k] = Math.min(least[k], r); if (z < 1.5) outer = Math.max(outer, r)
  }
  const d = defaultDesign()
  return {
    name, height: H, outer, top: Infinity, print: d.print, color: d.color,
    inner: (z0, z1) => { let r = Infinity; for (let k = Math.max(0, Math.floor(z0)); k <= Math.min(rows - 1, Math.ceil(z1)); k++) r = Math.min(r, least[k]); return r },
  }
}

/**
 * The piece of a closed mesh between two levels, each cut face closed flat, standing on the bed. The mesh's own slots paint it;
 * the cut faces take the filament of the wall they cut.
 */
export function between(m: Mesh, lo: number, hi: number): Mesh {
  const p = m.pos, pos: number[] = [], tri: number[] = [], slot: number[] = [], made = new Map<string, number>(), seg: [number, number, number, number][] = []
  const keep = new Map<number, number>(), vert = (i: number) => { let v = keep.get(i); if (v === undefined) { keep.set(i, v = pos.length / 3); pos.push(p[3 * i], p[3 * i + 1], p[3 * i + 2]) } return v }
  /** A point of a clipped triangle: an old vertex (i is its index in the mesh), or where an edge crosses level `on` (0 low, 1 high). */
  type Pt = { v: number; z: number; on: number; i?: number }
  for (let q = 0; q < m.tri.length; q += 3) {
    let poly: Pt[] = [0, 1, 2].map(k => { const i = m.tri[q + k]; return { v: vert(i), z: p[3 * i + 2], on: -1, i } })
    if (poly.every(x => x.z <= lo) || poly.every(x => x.z >= hi)) continue
    for (const [z, on] of [[lo, 0], [hi, 1]] as const) {
      const out: Pt[] = [], inside = (x: Pt) => (on ? x.z <= z : x.z >= z)
      for (let k = 0; k < poly.length; k++) {
        const a = poly[k], b = poly[(k + 1) % poly.length]
        if (inside(a)) out.push(a)
        if (inside(a) === inside(b)) continue
        // keyed by what the edge runs between, so the triangles on both sides of it share the point
        const ea = a.i ?? a.v + 1e9, eb = b.i ?? b.v + 1e9, key = `${Math.min(ea, eb)} ${Math.max(ea, eb)} ${on}`
        let v = made.get(key)
        if (v === undefined) { const [u, w] = ea < eb ? [a, b] : [b, a], t = (z - u.z) / (w.z - u.z), A = 3 * u.v, B = 3 * w.v; made.set(key, v = pos.length / 3); pos.push(pos[A] + (pos[B] - pos[A]) * t, pos[A + 1] + (pos[B + 1] - pos[A + 1]) * t, z) }
        out.push({ v, z, on })
      }
      poly = out
      if (poly.length < 3) break
    }
    if (poly.length < 3) continue
    for (let k = 1; k + 1 < poly.length; k++) { tri.push(poly[0].v, poly[k].v, poly[k + 1].v); slot.push(m.slot[q / 3]) }
    for (let k = 0; k < poly.length; k++) { const a = poly[k], b = poly[(k + 1) % poly.length]; if (a.on >= 0 && a.on === b.on) seg.push([b.v, a.v, a.on, m.slot[q / 3]]) }
  }
  for (const level of [0, 1]) {
    const next = new Map<number, [number, number]>(); for (const [a, b, l, s] of seg) if (l === level) next.set(a, [b, s])
    const loops: number[][] = [], paint: number[] = [], seen = new Set<number>()
    for (const start of next.keys()) {
      if (seen.has(start)) continue
      const loop: number[] = []; let v = start, s = 0
      while (!seen.has(v) && next.has(v)) { seen.add(v); loop.push(v); [v, s] = next.get(v)! }
      if (v === start && loop.length > 2) { loops.push(loop); paint.push(s) }
    }
    const flat = loops.map(l => Float32Array.from(l.flatMap(v => [pos[3 * v], pos[3 * v + 1]]))), depth = flat.map((l, i) => flat.filter((o, j) => j !== i && within(l[0], l[1], o)).length)
    const v2 = (l: number[]) => l.map(v => new Vector2(pos[3 * v], pos[3 * v + 1]))
    loops.forEach((l, i) => {
      if (depth[i] % 2) return
      const kids = loops.map((_, j) => j).filter(j => depth[j] === depth[i] + 1 && within(flat[j][0], flat[j][1], flat[i])), all = [l, ...kids.map(j => loops[j])].flat()
      for (const [a, b, c] of ShapeUtils.triangulateShape(v2(l), kids.map(j => v2(loops[j])))) {
        const A = all[a], B = all[b], C = all[c], up = (pos[3 * B] - pos[3 * A]) * (pos[3 * C + 1] - pos[3 * A + 1]) - (pos[3 * B + 1] - pos[3 * A + 1]) * (pos[3 * C] - pos[3 * A]) > 0
        // the lower face looks down, the upper one up
        tri.push(...((up === (level === 1)) ? [A, B, C] : [A, C, B])); slot.push(paint[i])
      }
    })
  }
  // only the points the faces use: those left below or above the cut, where a triangle began, do not count
  const P = Float32Array.from(pos); let zmin = Infinity; for (const v of tri) zmin = Math.min(zmin, P[3 * v + 2])
  const used = new Int32Array(P.length / 3).fill(-1), out: number[] = []
  const T = Uint32Array.from(tri.map(v => { if (used[v] < 0) { used[v] = out.length / 3; out.push(P[3 * v], P[3 * v + 1], P[3 * v + 2] - zmin) } return used[v] }))
  const O = Float32Array.from(out), box: [number, number, number] = [0, 0, 0]; let vol = 0
  for (let i = 0; i < O.length; i += 3) { box[0] = Math.max(box[0], 2 * Math.abs(O[i])); box[1] = Math.max(box[1], 2 * Math.abs(O[i + 1])); box[2] = Math.max(box[2], O[i + 2]) }
  for (let q = 0; q < T.length; q += 3) { const [a, b, c] = [3 * T[q], 3 * T[q + 1], 3 * T[q + 2]]; vol += (O[a] * (O[b + 1] * O[c + 2] - O[b + 2] * O[c + 1]) - O[a + 1] * (O[b] * O[c + 2] - O[b + 2] * O[c]) + O[a + 2] * (O[b] * O[c + 1] - O[b + 1] * O[c])) / 6 }
  return { ...m, pos: O, tri: T, slot: Uint8Array.from(slot), box, volume: Math.abs(vol), logo: false }
}

/** A level away from every point of the mesh, so no cut runs through one. */
function clear(m: Mesh, z: number) {
  for (let tries = 0; tries < 50; tries++) { let hit = false; for (let i = 2; i < m.pos.length; i += 3) if (Math.abs(m.pos[i] - z) < 1e-4) { hit = true; break } if (!hit) return z; z += 0.0137 }
  return z
}

/** A tall shade's parts from the foot up, and a split sleeve for each joint: a ring with a gap that springs out against both parts' inside, so they come apart again. */
export function shadeParts(shade: Shade, mesh: Mesh, parts: number) {
  const n = Math.max(1, Math.min(4, Math.round(parts))), H = mesh.box[2]
  if (n < 2) return { parts: [mesh], sleeves: [] as Mesh[] }
  const cuts = Array.from({ length: n - 1 }, (_, i) => ((i + 1) * H) / n), print = (z: number) => clear(mesh, mesh.flipped ? H - z : z)
  const levels = [0, ...cuts, H].map((z, i, all) => (i === 0 || i === all.length - 1 ? (mesh.flipped ? H - z : z) : print(z)))
  // the ends reach past the mesh, so only the joints are cut
  const pieces = levels.slice(0, -1).map((z, i) => { const a = Math.min(z, levels[i + 1]), b = Math.max(z, levels[i + 1]); return between(mesh, a <= 1e-6 ? -1 : a, b >= H - 1e-6 ? H + 1 : b) })
  const sleeves = cuts.map(z => {
    const R = shade.inner(z - SLEEVE.tall / 2, z + SLEEVE.tall / 2) + SLEEVE.spring, r = R - SLEEVE.wall, g = SLEEVE.gap / 2
    const ring = (rad: number, from: number, to: number) => Array.from({ length: 97 }, (_, i) => from + ((to - from) * i) / 96).flatMap(a => [rad * Math.cos(a), rad * Math.sin(a)])
    const A = Math.asin(g / R), a = Math.asin(g / r), outline = Float32Array.from([...ring(R, A, TAU - A), ...ring(r, TAU - a, a)])
    return stagesMesh([{ from: 0, to: SLEEVE.tall, outer: outline, holes: [] }], 0, false)
  })
  return { parts: pieces, sleeves }
}

/** The foot plate and the fit test for a Stlnex shade, as meshes. */
export const footPlateMesh = (shade: Shade, l: Lamp) => stagesMesh(footPlate(shade, l).shape.solid!.stages)
export const fitTestMesh = (shade: Shade, l: Lamp) => stagesMesh(fitTest(shade, l).shape.solid!.stages)
export { partsFor }
