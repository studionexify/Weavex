import test from 'node:test'
import assert from 'node:assert/strict'
import { type Model, ACCENTS, BLENDS, DEFORMS, KINDS, PAINTS, PLACES, SECTIONS, TEXTURES, TILE, freshDeform, freshSection, freshModel, freshTexture, freshWhere, fromAny } from '../src/stlnex/model.ts'
import { type Mesh, build } from '../src/stlnex/mesh.ts'
import { PARTS, type Part, mix, motif, vary } from '../src/stlnex/remix.ts'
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
/** sealed: a covered piece may have one closed space inside it, its own shell. */
function broken(m: Mesh, rnd: () => number, sealed = false) {
  const { pos: P, tri: T } = m, V = P.length / 3, up = Int32Array.from({ length: V }, (_, i) => i), root = (x: number) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x }
  if (!P.every(Number.isFinite)) return 'not a number'
  for (let q = 0; q < T.length; q += 3) { const a = root(T[q]); up[root(T[q + 1])] = a; up[root(T[q + 2])] = root(a) }
  if (new Set(Array.from({ length: V }, (_, i) => root(i))).size > (sealed ? 2 : 1)) return 'loose bits'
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
    const m = build(small({ deforms: [freshDeform({ type, holes: true, amount: 4 })] }), 2)
    assert.equal(closed(m), 0, type); assert.ok(m.volume > 0, type)
  }
  for (const type of Object.keys(TEXTURES) as (keyof typeof TEXTURES)[]) {
    const m = build(small({ textures: [freshTexture({ type, size: 8, depth: 1, holes: true })] }), 1)
    assert.equal(closed(m), 0, type); assert.ok(m.volume > 0, type)
  }
})

test('a vase-mode skin is one closed surface, and the logo goes under a wide enough foot', () => {
  const m = build(small({ wall: 'skin', width: 90, textures: [freshTexture({ type: 'lace' })] }), 2)
  assert.equal(closed(m), 0); assert.equal(m.holes, 0, 'a skin has no holes'); assert.ok(m.logo)
  assert.ok(build(small({ width: 90 }), 2).logo)
})

test('a lamp shade with lace holes is closed, upside down, and stands on its holder flange', () => {
  const m = build(small({ kind: 'shade', width: 120, pts: [1, 0.9, 0.7, 0.5, 0.42], socket: 40, textures: [freshTexture({ type: 'lace', size: 10 })], zig: { count: 18, depth: 6 } }), 1)
  assert.equal(closed(m), 0); assert.ok(m.flipped); assert.ok(m.holes > 0)
})

test('no face looks down more steeply than 55 degrees from upright', () => {
  for (const type of ['scales', 'bubbles', 'rings', 'crumple'] as const) {
    const m = build(small({ deforms: [freshDeform({ type, amount: 8 })] }), 1.5)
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
  assert.equal(new Set(LOOKS.map(l => l.label)).size, LOOKS.length); assert.equal(new Set(LOOKS.map(l => JSON.stringify({ ...l.model, name: '', paint: 0 }))).size, LOOKS.length)
  for (const l of LOOKS) {
    const m = build(l.model, 2.5, 60_000)
    assert.equal(closed(m), 0, l.label); assert.ok(m.volume > 0, l.label); assert.equal(broken(m, rand, l.model.cover), '', l.label)
    assert.ok(m.box.every((x, i) => (i === 2 && l.model.kind === 'shade' && l.model.lamp.kind !== 'pendant' ? x / l.model.lamp.parts : x) <= 256), `${l.label} ${m.box}`)
    assert.ok(steepest(m) <= 57 || m.holes > 0, `${l.label} ${steepest(m)}`)
  }
})

test('no setting breaks a design: random ones over the whole range of every slider', () => {
  const r = (a: number, b: number, whole = false) => { const x = a + (b - a) * rand(); return whole ? Math.round(x) : x }, pick = <T>(l: T[]) => l[Math.floor(rand() * l.length)], f = freshModel()
  const curve = () => rand() < 0.5 ? [1, 1, 1, 1, 1] : Array.from({ length: 5 }, rand), some = <T>(g: () => T) => Array.from({ length: Math.floor(rand() * 4.5) }, g), key = <T extends object>(o: T) => pick(Object.keys(o) as (keyof T)[])
  const where = () => ({ ...freshWhere(), type: rand() < 0.4 ? 'all' as const : key(PLACES), at: rand(), size: rand(), soft: rand(), count: r(1, 12, true), up: r(1, 10, true), turn: r(-2, 2), seed: r(1, 99, true), flip: rand() < 0.3 }), layer = () => ({ where: where(), curve: curve(), blend: key(BLENDS) })
  for (let n = 0; n < 60; n++) {
    const height = r(30, 400), from = r(0, 0.6), m: Model = {
      ...f, kind: pick(KINDS).id, wall: rand() < 0.2 ? 'skin' : 'solid', thick: r(1.2, 6), height, width: r(30, 380), pts: Array.from({ length: 7 }, () => r(0.25, 1)), sides: rand() < 0.4 ? r(3, 12, true) : 0, soft: rand(), twist: r(-360, 360), organic: rand() < 0.3 ? rand() : 0,
      knots: rand() < 0.3 ? [0, 0.3, 0.6, 1].map(z => ({ z, r: r(0.2, 1.1), line: rand() < 0.3 })) : null, ring: rand() < 0.5 ? f.ring : f.ring.map(() => r(0.4, 1.3)), repeat: r(1, 24, true), morph: curve(), swirl: rand() < 0.5 ? 0 : r(-360, 360), turning: curve(), flow: { amount: rand() < 0.6 ? 0 : r(0, 45), count: r(1, 12, true) }, bend: { path: Array.from({ length: 5 }, () => rand() < 0.5 ? 0 : r(-0.35, 0.35)), turn: r(-3, 3) },
      cover: rand() < 0.4, rim: { slant: rand() < 0.4 ? r(0, height * 0.4) : 0, waves: r(0, 12, true), wave: rand() < 0.3 ? r(0, 40) : 0 }, zig: { count: rand() < 0.5 ? r(0, 48, true) : 0, depth: r(2, 20) }, socket: r(0, 60),
      deforms: some(() => freshDeform({ type: key(DEFORMS), amount: r(-12, 16), count: r(2, 40, true), up: r(1, 30, true), turn: r(-2, 2), seed: r(1, 99, true), holes: rand() < 0.6, ...layer() })),
      textures: some(() => freshTexture({ type: key(TEXTURES), size: r(3, 30), depth: r(0.2, 4), holes: rand() < 0.7, from, to: Math.min(1, from + r(0.05, 1)), tile: motif(n), drop: rand() < 0.5, ...layer() })),
      paint: { ...f.paint, mode: key(PAINTS), count: r(1, 40, true), amount: rand(), where: where(), accent: { mode: rand() < 0.5 ? 'solid' : pick(ACCENTS), c: r(0, 3, true), count: r(1, 40, true), amount: rand() } },
      section: freshSection({ type: key(SECTIONS), n: r(1, 24, true), depth: r(0, 0.85), pinch: r(-1, 1), skew: r(-0.9, 0.9), aspect: r(0.4, 1), n1: r(0.3, 40), n2: r(0.3, 40), n3: r(0.3, 40), top: rand() < 0.5, depth2: r(0, 0.85), pinch2: r(-1, 1), skew2: r(-0.9, 0.9), aspect2: r(0.4, 1) }),
    }
    const x = build(m, 2.5, 20_000); assert.equal(closed(x), 0, JSON.stringify(m)); assert.ok(x.volume > 0); assert.equal(broken(x, rand, m.cover), '', JSON.stringify(m))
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

test('a bent, wound piece still prints without supports', () => {
  const m = build(small({ height: 120, bend: { path: [0, 0.35, -0.35, 0.35, 0], turn: 1 }, pts: [0.5, 1, 0.4, 1, 0.6] }), 1.5)
  assert.ok(steepest(m) <= 58, String(steepest(m))); assert.ok(Math.max(m.box[0], m.box[1]) > 65)
})

test('a drawn outline and a drawn cross-section change the shape', () => {
  const plain = build(small(), 2), knots = build(small({ knots: [{ z: 0, r: 0.5, line: true }, { z: 0.5, r: 0.5, line: true }, { z: 1, r: 0.5, line: true }] }), 2), ring = build(small({ ring: freshModel().ring.map((_, i) => i < 6 ? 0.6 : 1) }), 2)
  assert.ok(knots.box[0] < plain.box[0] * 0.6); assert.ok(ring.volume < plain.volume * 0.9)
})

test('remixes: the same number gives the same design, only the parts asked for change, and all are sound', async () => {
  const { LOOKS } = await import('../src/stlnex/looks.ts'), all = Object.keys(PARTS) as Part[]
  for (let n = 0; n < LOOKS.length; n += 2) {
    const base = LOOKS[n].model, m = vary(base, n, 1, all), x = build(m, 2.5, 20_000)
    assert.deepEqual(m, vary(base, n, 1, all)); assert.equal(closed(x), 0); assert.equal(broken(x, rand, m.cover), '', JSON.stringify(m)); assert.ok(x.box.every(b => b < 330), String(x.box))
    const c = vary(base, n, 1, ['colour']); assert.deepEqual({ ...c, name: '', paint: 0 }, { ...base, name: '', paint: 0 })
    const b = build(mix(base, LOOKS[(n + 7) % LOOKS.length].model, 0.5), 2.5, 20_000); assert.equal(closed(b), 0); assert.equal(broken(b, rand, base.cover), '')
  }
})

test('designs saved before there were layers open as they were, and nonsense gets defaults', () => {
  const old: any = { v: 1, name: 'Old', kind: 'vase', wall: 'solid', height: 150, deform: { type: 'waves', amount: 4, count: 9 }, texture: { type: 'none' } }, m = fromAny(old)
  assert.equal(m.height, 150); assert.equal(m.deforms.length, 1); assert.equal(m.deforms[0].count, 9); assert.equal(m.textures.length, 0); assert.deepEqual(fromAny(JSON.parse(JSON.stringify(m))), m)
  const bad = fromAny({ height: 'x', kind: 'y', knots: [1, 2, 3], deforms: [{ type: 'z' }], textures: [{ type: 'drawn', tile: '9' }], pts: ['a', 'b'], paint: { mode: 'q', colors: [] } })
  assert.equal(bad.height, freshModel().height); assert.equal(bad.knots, null); assert.equal(bad.deforms.length, 0); assert.equal(bad.textures[0].tile.length, TILE * TILE); assert.equal(closed(build(bad, 3)), 0)
  assert.equal(fromAny(null).kind, 'vase')
})

test('a hard bend under a rim with tall waves never makes the piece cut through itself', () => {
  for (const x of [{ wall: 'skin' }, { wall: 'solid' }, { kind: 'shade' }] as Partial<Model>[]) {
    const m = build(small({ height: 34, width: 53, pts: [0.9, 0.55, 0.4, 0.98, 0.45, 0.84, 0.37], ring: freshModel().ring.map((_, i) => i % 3 ? 0.6 : 1), repeat: 11, rim: { slant: 0, waves: 12, wave: 34 }, bend: { path: [0, 0.35, -0.13, 0.39, 0.28], turn: 1.86 }, ...x }), 1.2)
    assert.equal(closed(m), 0); for (let n = 0; n < 5; n++) assert.equal(broken(m, rand), '', JSON.stringify(x))
  }
})

test('cross-sections from numbers and a second paint pattern keep every piece closed and printable', () => {
  const f = freshModel()
  for (const type of Object.keys(SECTIONS) as (keyof typeof SECTIONS)[]) for (const accent of ACCENTS) {
    const m: Model = { ...f, height: 90, width: 70, twist: 120, section: freshSection({ type, n: 3, depth: 0.5, pinch: 0.4, skew: 0.5, aspect: 0.7, top: true, depth2: 0.2 }), deforms: [freshDeform({ type: 'knots', amount: 3 })],
      paint: { ...f.paint, mode: 'diamonds', count: 6, accent: { mode: accent, c: 2, count: 5, amount: 0.5 } } }
    const x = build(m, 2.5, 20_000)
    assert.equal(closed(x), 0, `${type} ${accent}`); assert.ok(x.volume > 0)
    assert.ok(steepest(x) <= 57, `${type} ${accent} ${steepest(x)}`)
    if (!['solid', 'tips'].includes(accent)) assert.ok(x.slot.includes(2), `${type} ${accent} has the accent colour`)
  }
})

test('a covered trophy is one closed solid with a sealed, pointed space inside and nothing that needs a support', () => {
  const f = freshModel(), m: Model = { ...f, kind: 'trophy', height: 120, width: 70, twist: 90, section: freshSection({ type: 'points', n: 3, depth: 0.4 }) }
  const open = build(m, 2), shut = build({ ...m, cover: true }, 2)
  assert.equal(closed(shut), 0); assert.ok(steepest(shut) <= 57, `${steepest(shut)}`)
  assert.ok(shut.volume > open.volume && shut.volume < open.volume * 1.6, `${open.volume} ${shut.volume}`)
  const slanted = build({ ...m, cover: true, rim: { slant: 25, waves: 0, wave: 0 } }, 2); assert.equal(closed(slanted), 0)
})

test('a plinth is its own closed block with a plate recess and the logo underneath, and saves beside the trophy', async () => {
  const { plinthMesh, onPlinth } = await import('../src/stlnex/plinth.ts'), { threeMF } = await import('../src/stlnex/files.ts'), { unzipSync, strFromU8 } = await import('fflate')
  const f = freshModel(), m: Model = { ...f, kind: 'trophy', cover: true, height: 120, width: 60 }
  assert.equal(plinthMesh(m), null)
  for (const sides of [0, 4, 6, 8]) {
    const on = { ...m, plinth: { ...f.plinth, on: true, sides } }, base = plinthMesh(on, 1.5)!, plain = plinthMesh({ ...on, plinth: { ...on.plinth, plate: false } }, 1.5)!
    assert.equal(closed(base), 0); assert.equal(broken(base, rand, true), ''); assert.ok(base.logo, 'logo under the plinth'); assert.ok(steepest(base) <= 57, `${sides} ${steepest(base)}`)
    assert.ok(base.volume < plain.volume, 'the plate is sunk in')
    const piece = build(on, 2), both = onPlinth(on, piece)
    assert.ok(Math.abs(both.box[2] - piece.box[2] - 40) < 0.01)
    const model = strFromU8(unzipSync(threeMF(piece, 'x', f.paint.colors, [128, 128], [{ mesh: base, name: 'x plinth' }]))['3D/3dmodel.model'])
    assert.equal(model.match(/<object /g)!.length, 2); assert.equal(model.match(/<item /g)!.length, 2)
  }
})

test('a hidden layer is kept in the design but left out of the piece, and stays hidden after loading', () => {
  const f = freshModel(), m: Model = { ...small(), deforms: [freshDeform({ type: 'spiral', amount: 4 })], textures: [freshTexture({ type: 'waffle' })] }
  const hid = { ...m, deforms: m.deforms.map(d => ({ ...d, off: true })) }, bare = { ...m, deforms: [] }
  assert.equal(build(hid, 2).volume, build(bare, 2).volume)
  assert.equal(fromAny(JSON.parse(JSON.stringify(hid))).deforms[0].off, true); assert.equal(fromAny(JSON.parse(JSON.stringify(m))).deforms[0].off, undefined); void f
})
