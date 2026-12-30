import test from 'node:test'
import assert from 'node:assert/strict'
import { type Model, DEFORMS, KINDS, PAINTS, TEXTURES, freshModel } from '../src/stlnex/model.ts'
import { type Mesh, build } from '../src/stlnex/mesh.ts'
import { corners, printed, printedMesh } from '../src/stlnex/photo.ts'

let turn = 1; const rand = () => (turn = (turn * 48271) % 2147483647) / 2147483647 // the same every time

/** Every edge used once each way: the mesh is closed, with every face pointing out. */
function closed(m: Mesh) {
  const seen = new Map<string, number>()
  for (let q = 0; q < m.tri.length; q += 3) for (let e = 0; e < 3; e++) {
    const a = m.tri[q + e], b = m.tri[q + ((e + 1) % 3)], k = `${a},${b}`
    seen.set(k, (seen.get(k) ?? 0) + 1)
  }
  let bad = 0
  for (const [k, c] of seen) { const [a, b] = k.split(','); if (c !== 1 || seen.get(`${b},${a}`) !== 1) bad++ }
  return bad
}

/** The steepest face that looks down, in degrees from upright, leaving out faces on the bed. */
function steepest(m: Mesh) {
  let worst = 0
  for (let q = 0; q < m.tri.length; q += 3) {
    const [a, b, c] = [m.tri[q], m.tri[q + 1], m.tri[q + 2]].map(v => [m.pos[3 * v], m.pos[3 * v + 1], m.pos[3 * v + 2]])
    if (Math.max(a[2], b[2], c[2]) < 0.7) continue
    const u = b.map((x, i) => x - a[i]), v = c.map((x, i) => x - a[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n)
    if (l < 1e-9 || n[2] >= 0) continue
    worst = Math.max(worst, (Math.asin(-n[2] / l) * 180) / Math.PI)
  }
  return worst
}

/** What is wrong with a mesh: numbers that are none, loose bits, or a line through it that enters twice before it leaves. Empty when all is well. */
function broken(m: Mesh, rnd: () => number) {
  const { pos: P, tri: T } = m, V = P.length / 3, up = Int32Array.from({ length: V }, (_, i) => i), root = (x: number) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x }
  if (!P.every(Number.isFinite)) return 'not a number'
  for (let q = 0; q < T.length; q += 3) { const a = root(T[q]); up[root(T[q + 1])] = a; up[root(T[q + 2])] = root(a) }
  for (let i = 1; i < V; i++) if (root(i) !== root(0)) return 'loose bits'
  for (let k = 0; k < 20; k++) {
    const y = (rnd() - 0.5) * 0.96 * m.box[1], z = (0.002 + 0.996 * rnd()) * m.box[2], hits: [number, number][] = []
    for (let q = 0; q < T.length; q += 3) {
      const [a, b, c] = [3 * T[q], 3 * T[q + 1], 3 * T[q + 2]], ya = P[a + 1] - y, yb = P[b + 1] - y, yc = P[c + 1] - y, za = P[a + 2] - z, zb = P[b + 2] - z, zc = P[c + 2] - z
      const u = yb * zc - zb * yc, v = yc * za - zc * ya, w = ya * zb - za * yb, d = u + v + w
      if (d && ((u >= 0 && v >= 0 && w >= 0) || (u <= 0 && v <= 0 && w <= 0))) hits.push([(u * P[a] + v * P[b] + w * P[c]) / d, Math.sign(d)])
    }
    hits.sort((p, q) => p[0] - q[0]); let deep = 0
    for (let i = 0; i + 1 < hits.length; i++) { deep -= hits[i][1]; if ((deep < 0 || deep > 1) && hits[i + 1][0] - hits[i][0] > 0.02) return 'passes through itself' }
  }
  return ''
}

const small = (x: Partial<Model> = {}): Model => ({ ...freshModel(), height: 60, width: 60, ...x })

test('every deform and texture makes a closed solid wall', () => {
  for (const type of Object.keys(DEFORMS) as (keyof typeof DEFORMS)[]) {
    const m = build(small({ deform: { ...freshModel().deform, type, holes: true, amount: 4 } }), 2)
    assert.equal(closed(m), 0, type); assert.ok(m.volume > 0, type)
  }
  for (const type of Object.keys(TEXTURES) as (keyof typeof TEXTURES)[]) {
    const m = build(small({ texture: { ...freshModel().texture, type, size: 8, depth: 1, holes: true } }), 1)
    assert.equal(closed(m), 0, type); assert.ok(m.volume > 0, type)
  }
})

test('a vase-mode skin is one closed surface, and the logo goes under a wide enough foot', () => {
  const m = build(small({ wall: 'skin', width: 90, texture: { ...freshModel().texture, type: 'lace' } }), 2)
  assert.equal(closed(m), 0); assert.equal(m.holes, 0, 'a skin has no holes'); assert.ok(m.logo)
  assert.ok(build(small({ width: 90 }), 2).logo)
})

test('a lamp shade with lace holes is closed, upside down, and stands on its holder flange', () => {
  const m = build(small({ kind: 'shade', width: 120, pts: [1, 0.9, 0.7, 0.5, 0.42], socket: 40, texture: { ...freshModel().texture, type: 'lace', size: 10 }, zig: { count: 18, depth: 6 } }), 1)
  assert.equal(closed(m), 0); assert.ok(m.flipped); assert.ok(m.holes > 0)
})

test('no face looks down more steeply than 55 degrees from upright', () => {
  for (const type of ['scales', 'bubbles', 'rings', 'crumple'] as const) {
    const m = build(small({ deform: { ...freshModel().deform, type, amount: 8 } }), 1.5)
    assert.ok(steepest(m) <= 57, `${type} ${steepest(m)}`)
  }
})

test('files: an STL of every triangle, and a 3MF painted the way the slicers read it', async () => {
  const { stl, threeMF, paintCode } = await import('../src/stlnex/files.ts')
  const { unzipSync, strFromU8 } = await import('fflate')
  const m = build(small({ paint: { ...freshModel().paint, mode: 'bands', count: 4 } }), 2)
  assert.equal(stl(m, 'x').length, 84 + 50 * m.tri.length / 3)
  assert.deepEqual([0, 1, 2, 3].map(paintCode), ['4', '8', '0C', '1C'])
  const model = strFromU8(unzipSync(threeMF(m, 'x', freshModel().paint.colors))['3D/3dmodel.model'])
  assert.equal(model.match(/<triangle /g)!.length, m.tri.length / 3)
  assert.ok(model.includes('paint_color="8"') && model.includes('paint_color="4"'))
})

test('every ready design builds closed, standing up, within the bed', async () => {
  const { LOOKS } = await import('../src/stlnex/looks.ts')
  for (const l of LOOKS) {
    const m = build(l.model, 2.5, 60_000)
    assert.equal(closed(m), 0, l.label); assert.ok(m.volume > 0, l.label); assert.equal(broken(m, rand), '', l.label)
    assert.ok(m.box.every(x => x <= 256), `${l.label} ${m.box}`)
    assert.ok(steepest(m) <= 57 || m.holes > 0, `${l.label} ${steepest(m)}`)
  }
})

test('no setting breaks a design: random ones over the whole range of every slider', () => {
  const r = (a: number, b: number, whole = false) => { const x = a + (b - a) * rand(); return whole ? Math.round(x) : x }, pick = <T>(l: T[]) => l[Math.floor(rand() * l.length)], f = freshModel()
  for (let n = 0; n < 60; n++) {
    const height = r(30, 400), from = r(0, 0.6), m: Model = {
      ...f, kind: pick(KINDS).id, wall: rand() < 0.2 ? 'skin' : 'solid', thick: r(1.2, 6), height, width: r(30, 380), pts: Array.from({ length: 7 }, () => r(0.25, 1)), sides: rand() < 0.4 ? r(3, 12, true) : 0, soft: rand(), twist: r(-360, 360), organic: rand() < 0.3 ? rand() : 0,
      rim: { slant: rand() < 0.4 ? r(0, height * 0.4) : 0, waves: r(0, 12, true), wave: rand() < 0.3 ? r(0, 40) : 0 }, zig: { count: rand() < 0.5 ? r(0, 48, true) : 0, depth: r(2, 20) }, socket: r(0, 60),
      deform: { type: pick(Object.keys(DEFORMS) as (keyof typeof DEFORMS)[]), amount: r(-12, 16), count: r(2, 40, true), up: r(1, 30, true), turn: r(-2, 2), seed: r(1, 99, true), holes: rand() < 0.6 },
      texture: { type: pick(Object.keys(TEXTURES) as (keyof typeof TEXTURES)[]), size: r(3, 30), depth: r(0.2, 4), holes: rand() < 0.7, from, to: Math.min(1, from + r(0.05, 1)) },
      paint: { ...f.paint, mode: pick(Object.keys(PAINTS) as (keyof typeof PAINTS)[]), count: r(1, 40, true), amount: rand() },
    }
    const x = build(m, 2.5, 20_000); assert.equal(closed(x), 0, JSON.stringify(m)); assert.ok(x.volume > 0); assert.equal(broken(x, rand), '', JSON.stringify(m))
  }
})

test('a picture gets smooth normals that point out, a lamp shade the way it hangs, and a vase-mode skin open on top', () => {
  const m = build(small(), 2), c = corners(m)
  assert.equal(c.place.length, m.tri.length * 3); assert.equal(c.tone.length, m.tri.length); assert.ok(Math.abs(c.reach - m.box[0] / 2) < 0.5)
  for (const x of [m, build(small({ kind: 'shade' }), 2)]) { // the volume under the faces, taken with the normals, comes out positive only if they point out
    const { place: p, normal: n } = corners(x); let v = 0, low = Infinity, wrong = 0
    for (let q = 0; q < p.length; q += 9) {
      const u = [0, 1, 2].map(i => p[q + 3 + i] - p[q + i]), w = [0, 1, 2].map(i => p[q + 6 + i] - p[q + i]), f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
      if (Math.hypot(...f) > 1e-6 && f[0] * n[q] + f[1] * n[q + 1] + f[2] * n[q + 2] <= 0) wrong++
      v += p[q] * f[0] + p[q + 1] * f[1] + p[q + 2] * f[2]; low = Math.min(low, p[q + 2], p[q + 5], p[q + 8])
    }
    assert.equal(wrong, 0); assert.ok(v > 0); assert.ok(Math.abs(low) < 0.01)
  }
  const skin = small({ wall: 'skin' }), open = printedMesh(skin, 2, 50_000)
  assert.equal(printed(small()).wall, 'solid'); assert.ok(open.volume < build(skin, 2).volume * 0.3)
})
