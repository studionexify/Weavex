import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaultDesign, freshCandle, presetShape } from '../src/engine/design.ts'
import { knotAt, knotsOf, profile } from '../src/engine/shape.ts'
import { fitTo } from '../src/engine/candle.ts'
import { makePath } from '../src/engine/path.ts'
import { fromJSON, toJSON } from '../src/engine/project.ts'
import { LOOK_GROUPS, openLook } from '../src/ui/looks.ts'

const k = [{ z: 0, r: 0.6, line: true }, { z: 0.3, r: 1, line: false }, { z: 0.6, r: 0.5, line: false }, { z: 1, r: 0.7, line: false }]

test('the drawn outline passes through every point, runs straight where asked and never swings past a point', () => {
  for (const p of k) assert.ok(Math.abs(knotAt(k, p.z) - p.r) < 1e-9)
  assert.ok(Math.abs(knotAt(k, 0.15) - 0.8) < 1e-9)
  for (let t = 0.3; t <= 0.6; t += 0.01) { const r = knotAt(k, t); assert.ok(r <= 1 + 1e-9 && r >= 0.5 - 1e-9, `${t}: ${r}`) }
})

test('a drawn outline is the shape, and comes back from a saved file just as it was', () => {
  const d = defaultDesign(), s = { ...d.shape, knots: k }
  assert.ok(Math.abs(profile(s, 0.3) - s.width / 2) < 1e-6)
  assert.deepEqual(fromJSON(toJSON({ ...d, shape: s })).shape.knots, k)
  // any base shape reads off as points that trace it
  const v = presetShape('classic'), pts = knotsOf(v)
  for (const p of pts) assert.ok(Math.abs((p.r * v.width) / 2 - profile(v, p.z)) < 0.1)
})

test('every new candle holder takes a tealight or a pillar, flame and all', () => {
  const g = LOOK_GROUPS.find(g => g.label === 'Candle holders')!
  for (const l of g.items.filter(l => ['tier', 'bubbles', 'donuts', 'ruffle', 'squat', 'facet'].includes(l.shape.preset))) for (const ins of ['tealight', 'pillar'] as const) {
    const o = openLook(l, defaultDesign()), c = freshCandle(ins, true), d = fitTo({ ...o, print: { ...o.print, material: 'PETG' }, candle: c }, c)
    assert.deepEqual(makePath(d).stats.warnings.filter(w => w.level === 'stop').map(w => w.text), [], `${l.label} ${ins}`)
  }
})

test('folk pictures on a piece are kept in order with it, and go with its picture', () => {
  const b = defaultDesign(), cast = ['deer', 'bird', 'deer'], d = { ...b, pattern: { ...b.pattern, type: 'image' as const, cast, image: { w: 2, h: 2, data: new Uint8Array(4) } } }
  assert.deepEqual(fromJSON(toJSON(d)).pattern.cast, cast)
  assert.deepEqual(fromJSON(toJSON({ ...d, pattern: { ...d.pattern, image: null } })).pattern.cast, [])
})
