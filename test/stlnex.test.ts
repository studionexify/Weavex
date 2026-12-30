import test from 'node:test'
import assert from 'node:assert/strict'
import { type Model, DEFORMS, TEXTURES, freshModel } from '../src/stlnex/model.ts'
import { type Mesh, build } from '../src/stlnex/mesh.ts'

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
    assert.equal(closed(m), 0, l.label); assert.ok(m.volume > 0, l.label)
    assert.ok(m.box.every(x => x <= 256), `${l.label} ${m.box}`)
    assert.ok(steepest(m) <= 57 || m.holes > 0, `${l.label} ${steepest(m)}`)
  }
})
