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
