import { test } from 'node:test'
import assert from 'node:assert/strict'
import { type Design, type Lamp, defaultDesign, freshLamp, presetShape } from '../src/engine/design.ts'
import { crown, lampFit } from '../src/engine/lamp.ts'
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
