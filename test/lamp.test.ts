import { test } from 'node:test'
import assert from 'node:assert/strict'
import { type Design, type Lamp, defaultDesign, freshLamp, presetShape } from '../src/engine/design.ts'
import { LAMP_KINDS, ROD, crown, lampFit } from '../src/engine/lamp.ts'
import { TRAVEL, makePath, offset } from '../src/engine/path.ts'
import { fromJSON, toJSON } from '../src/engine/project.ts'

const pendant = (preset: string, more: Partial<Lamp> = {}): Design => { const b = defaultDesign(); return { ...b, section: 'lamp', shape: presetShape(preset), lamp: { ...freshLamp(), ...more }, print: { ...b.print, loops: 2 } } }
const stops = (d: Design) => makePath(d).stats.warnings.filter(w => w.level === 'stop').map(w => w.text)
const inside = (q: Float32Array, x: number, y: number) => { let c = false; for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) if ((q[i + 1] > y) !== (q[j + 1] > y) && x < q[j] + ((y - q[j + 1]) / (q[i + 1] - q[j + 1])) * (q[i] - q[j])) c = !c; return c }

test('every ready pendant hangs on its crown plate, keeps the bulb clear and prints whole', () => {
  for (const p of ['hood', 'tulipshade', 'drum', 'globe']) for (const mount of ['ring', 'nipple', 'snap'] as const) {
    const d = pendant(p, { mount }), f = lampFit(d, d.lamp!)
    assert.ok(f.ok, `${p} ${mount}: ${f.say}`)
    assert.deepEqual(stops(crown(d, d.lamp!)), [], `${p} ${mount}`)
  }
  for (const p of ['hood', 'drum']) assert.deepEqual(stops(pendant(p)), [], p)
})

test('an open shade has no floor, and its crown plate carries the logo', () => {
  const d = pendant('hood'), t = makePath(d), first = t.layerStart[1] - t.layerStart[0]
  assert.equal(t.stats.logo, 0)
  assert.ok(first < 4000, `first layer is only the wall: ${first}`)
  assert.ok(makePath(crown(d, d.lamp!)).stats.logo >= 30)
})

test('the solid slicer never lays plastic in a hole, and a snap cup grips the holder', () => {
  for (const spider of [false, true]) {
    const d = pendant('drum', { mount: 'snap', spider }), c = crown(d, d.lamp!), t = makePath(c), [plate, cup] = c.shape.solid!.stages
    for (let i = 0; i < t.count; i++) {
      if (t.meta[4 * i + 2] === TRAVEL) continue
      const x = t.pos[3 * i], y = t.pos[3 * i + 1], z = t.pos[3 * i + 2], st = z - c.print.lh / 2 < plate.to ? plate : cup
      for (const h of st.holes) assert.ok(!inside(offset(h, -0.05), x, y), `point in a hole at ${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(2)}`)
      assert.ok(inside(offset(st.outer, 0.05), x, y), 'point outside the part')
    }
    const grip = Math.hypot(cup.holes[0][0], cup.holes[0][1]) * 2
    assert.ok(grip < d.lamp!.body && grip > d.lamp!.body - 0.5, `grip ${grip}`)
  }
})

test('a shade with no narrowing top, or a bulb too close, is refused', () => {
  const d = pendant('drum'), flat = { ...d, shape: { ...d.shape, pts: [1, 1, 1, 1, 1, 1, 1] } }
  assert.equal(lampFit(flat, d.lamp!).ok, false)
  assert.equal(lampFit(d, { ...d.lamp!, bulbD: 210 }).ok, false)
})

test('a lamp comes back from a saved file just as it was', () => {
  const d = pendant('globe', { mount: 'nipple', spider: true })
  const back = fromJSON(toJSON(d))
  assert.deepEqual(back.lamp, d.lamp)
  assert.equal(back.shape.open, true)
})

const standing = (preset: string, kind: Lamp['kind'], more: Partial<Lamp> = {}): Design => { const k = LAMP_KINDS.find(k => k.id === kind)!; return pendant(preset, { kind, join: k.join, rod: ROD[k.join], ...more }) }
/** Every printed point, with the stage it belongs to, as the slicer laid it. */
const laid = (c: Design, f: (x: number, y: number, z: number) => void) => { const t = makePath(c); for (let i = 0; i < t.count; i++) if (t.meta[4 * i + 2] !== TRAVEL) f(t.pos[3 * i], t.pos[3 * i + 1], t.pos[3 * i + 2]) }

test('table, floor, sconce and lantern shades stand on a foot plate that fits their foot and the metal', () => {
  for (const p of ['drum', 'floorshade', 'barrel', 'hood']) for (const { id } of LAMP_KINDS.slice(1)) for (const spider of [false, true]) {
    const d = standing(p, id, { spider }), f = lampFit(d, d.lamp!), c = crown(d, d.lamp!)
    assert.ok(f.ok, `${p} ${id}: ${f.say}`)
    assert.deepEqual(makePath(c).stats.warnings.filter(w => w.level === 'stop').map(w => w.text), [], `${p} ${id}`)
    assert.ok(makePath(c).stats.logo >= 30, `${p} ${id} logo`)
  }
})

test('the foot plate holds the metal: a tube hole, a gripping socket with a grub screw, screw holes, and a cone that seats in the ring frame', () => {
  const tube = crown(standing('drum', 'table'), standing('drum', 'table').lamp!).shape.solid!.stages[0]
  assert.ok(Math.abs(Math.hypot(tube.holes[0][0], tube.holes[0][1]) * 2 - 10.2) < 0.05, 'M10 tube hole')
  const d = standing('floorshade', 'floor'), st = crown(d, d.lamp!).shape.solid!.stages
  assert.ok(st.some(s => !s.holes.length && s.from > d.lamp!.thick), 'the grub screw slot opens the socket wall')
  const top = Math.max(...st.map(s => s.to)), plate = d.lamp!.thick
  assert.ok(top >= plate + 22 - 0.01, `socket stands 22 mm: ${top}`)
  let gripped = Infinity
  laid(crown(d, d.lamp!), (x, y, z) => { if (z > plate + 1) gripped = Math.min(gripped, Math.hypot(x, y)) })
  assert.ok(gripped > 8.1 && gripped < 8.6, `the rod clears the socket wall: ${gripped}`)
  const s = standing('hood', 'sconce'), holes = crown(s, s.lamp!).shape.solid!.stages[0].holes
  assert.equal(holes.length, 3, 'a cable hole and two screw holes')
  const l = standing('barrel', 'lantern'), ls = crown(l, l.lamp!).shape.solid!.stages, lh = l.print.lh
  const r0 = Math.hypot(ls[0].outer[0], ls[0].outer[1]), r1 = Math.hypot(ls[1].outer[0], ls[1].outer[1])
  assert.ok(r1 - r0 <= lh + 0.01, 'the cone steps out no more than 45 degrees')
  assert.ok(r0 < l.lamp!.ring / 2 - l.lamp!.wire / 2, 'the cone starts inside the ring')
})

test('a standing lamp refuses a bulb that shows over the rim, a ring frame smaller than the shade, and screws off the plate', () => {
  assert.equal(lampFit(standing('drum', 'table', { bulbL: 170 }), { ...standing('drum', 'table', { bulbL: 170 }).lamp! }).ok, false)
  const l = standing('barrel', 'lantern', { ring: 120 }); assert.equal(lampFit(l, l.lamp!).ok, false)
  const s = standing('hood', 'sconce', { spacing: 190 }); assert.equal(lampFit(s, s.lamp!).ok, false)
  const back = fromJSON(toJSON(standing('floorshade', 'floor', { rod: 19, rise: 30 })))
  assert.deepEqual(back.lamp, standing('floorshade', 'floor', { rod: 19, rise: 30 }).lamp)
})

test('a tall shade prints in parts: each fits the printer, slides over a plug on the one below, and the pattern runs on across the joint', async () => {
  const { lampParts, partsNeeded } = await import('../src/engine/lamp.ts')
  for (const loops of [1, 2]) {
  const d = standing('floorshade', 'floor', { parts: 2 }), tall = { ...d, shape: { ...d.shape, height: 420 }, print: { ...d.print, loops } }
  assert.equal(partsNeeded(tall), 2)
  assert.ok(lampFit(tall, tall.lamp!).ok, String(lampFit(tall, tall.lamp!).say))
  assert.equal(lampFit(tall, { ...tall.lamp!, parts: 1 }).ok, false)
  const [low, high] = lampParts(tall, tall.lamp!)!
  for (const p of [low, high]) assert.deepEqual(makePath(p).stats.warnings.filter(w => w.level === 'stop').map(w => w.text), [], p.name)
  const w = low.shape.win!
  assert.equal(high.shape.win!.from, 0.5)
  assert.ok(w.to * 420 > 210 && w.to * 420 < 216, 'the lower part narrows to its plug just above the cut, so the upper one sits at it')
  // the purge tower stands far off; only the wall near the plug counts
  const upperInside = makePath(high), lowerPlug = makePath(low)
  let plugOut = 0, footIn = Infinity
  for (let i = 0; i < lowerPlug.count; i++) if (lowerPlug.meta[4 * i + 2] !== TRAVEL && lowerPlug.pos[3 * i + 2] > w.to * 420 + 1 && Math.hypot(lowerPlug.pos[3 * i], lowerPlug.pos[3 * i + 1]) < w.rs + 3) plugOut = Math.max(plugOut, Math.hypot(lowerPlug.pos[3 * i], lowerPlug.pos[3 * i + 1]))
  for (let i = 0; i < upperInside.count; i++) if (upperInside.meta[4 * i + 2] !== TRAVEL && upperInside.pos[3 * i + 2] < w.plug && Math.hypot(upperInside.pos[3 * i], upperInside.pos[3 * i + 1]) > w.rs / 2) footIn = Math.min(footIn, Math.hypot(upperInside.pos[3 * i], upperInside.pos[3 * i + 1]))
  const gap = footIn - tall.print.lw / 2 - (plugOut + tall.print.lw / 2)
  assert.ok(gap > 0.05 && gap < 0.6, `${loops} loops: the plug slides into the foot with ${gap.toFixed(2)} mm to spare`)
  }
})

test('the fit test proves the metal fits in under 30 minutes, with the logo under it', async () => {
  const { fitTest } = await import('../src/engine/lamp.ts')
  const d = standing('floorshade', 'floor'), t = makePath(fitTest(d, d.lamp!))
  assert.ok(t.stats.seconds < 30 * 60, `${t.stats.seconds / 60} min`)
  assert.ok(t.stats.logo >= 30)
  const holes = fitTest(d, d.lamp!).shape.solid!.stages[0].holes
  assert.equal(holes.length, 4, 'rod, tube and two screw holes')
})

test('Stlnex lamps: the foot plate, fit test, parts and sleeves are closed solids, and the parts add up to the shade', async () => {
  const { build } = await import('../src/stlnex/mesh.ts'), { LOOKS } = await import('../src/stlnex/looks.ts'), { footPlateMesh, fitTestMesh, shadeFromMesh, shadeParts } = await import('../src/stlnex/fitted.ts'), { standFit } = await import('../src/engine/lamp.ts')
  const open = (m: { tri: Uint32Array }) => { const e = new Map<string, number>(); for (let q = 0; q < m.tri.length; q += 3) for (let k = 0; k < 3; k++) { const key = `${m.tri[q + k]} ${m.tri[q + (k + 1) % 3]}`; e.set(key, (e.get(key) ?? 0) + 1) } let bad = 0; for (const [k, n] of e) { const [a, b] = k.split(' '); if (n !== 1 || e.get(`${b} ${a}`) !== 1) bad++ } return bad }
  for (const name of ['Walnut desk lamp', 'Sand column', 'Terracotta sconce', 'Night lantern']) {
    const l = LOOKS.find(x => x.label === name)!.model, mesh = build(l, 2, 80_000), shade = shadeFromMesh(name, mesh), fit = standFit(shade, l.lamp)
    assert.ok(fit.ok, `${name}: ${fit.say}`)
    const plate = footPlateMesh(shade, l.lamp)
    assert.equal(open(plate), 0, `${name} plate`); assert.ok(plate.logo, `${name} logo`)
    const cut = shadeParts(shade, mesh, l.lamp.parts)
    assert.equal(cut.parts.length, l.lamp.parts); assert.equal(cut.sleeves.length, l.lamp.parts - 1)
    for (const p of [...cut.parts, ...cut.sleeves]) assert.equal(open(p), 0, name)
    const sum = cut.parts.reduce((s, p) => s + p.volume, 0)
    assert.ok(Math.abs(sum - mesh.volume) < mesh.volume * 0.002, `${name}: ${sum} of ${mesh.volume}`)
    for (const p of cut.parts) assert.ok(p.box[2] <= 256, `${name} part ${p.box}`)
  }
  const l = LOOKS.find(x => x.label === 'Sand column')!.model, mesh = build(l, 2, 80_000), shade = shadeFromMesh('x', mesh)
  assert.equal(open(fitTestMesh(shade, l.lamp)), 0)
  const [sleeve] = shadeParts(shade, mesh, 2).sleeves, r = Math.max(...Array.from({ length: sleeve.pos.length / 3 }, (_, i) => Math.hypot(sleeve.pos[3 * i], sleeve.pos[3 * i + 1])))
  const room = shade.inner(mesh.box[2] / 2 - 12, mesh.box[2] / 2 + 12)
  assert.ok(r > room && r < room + 0.6, `the sleeve springs out ${(r - room).toFixed(2)} mm against the inside`)
})
