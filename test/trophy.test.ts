import { test } from 'node:test'
import assert from 'node:assert/strict'
import { type Design, defaultDesign, freshTrophy, presetShape } from '../src/engine/design.ts'
import { facing, flatAt, outlines, plaqueOutline } from '../src/engine/shape.ts'
import { makePath } from '../src/engine/path.ts'
import { pieces, plaqueDxf, room, wallOf } from '../src/engine/trophy.ts'
import { fromJSON, toJSON } from '../src/engine/project.ts'

const trophy = (preset = 'monument', more: Partial<ReturnType<typeof freshTrophy>> = {}): Design => {
  const d = defaultDesign()
  return { ...d, section: 'trophy', shape: { ...presetShape(preset), height: 120, twist: 0, trophy: { ...freshTrophy(), at: 0.4, ...more } }, print: { ...d.print, loops: 3, floor: 6 }, stitch: { ...d.stitch, type: 'wave', out: 1.2 }, pattern: { ...d.pattern, type: 'all' }, color: { ...d.color, mode: 'solid' } }
}
/** Furthest out the outline reaches straight towards the plaque, at height t. */
const front = (d: Design, t: number, s = d.shape) => {
  const f = facing(d.shape), c = Math.cos(f), e = Math.sin(f)
  return Math.max(...[...outlines(s, t)].flatMap(o => Array.from({ length: o.length / 2 }, (_, i) => { const x = o[2 * i], y = o[2 * i + 1]; return Math.abs(-x * e + y * c) < 3 ? x * c + y * e : -Infinity })))
}

test('a flat plaque face is flat, and its pocket is as deep as the plaque is thick', () => {
  for (const thick of [1.5, 3, 4]) {
    const d = trophy('monument', { thick }), D = flatAt(d.shape), t = d.shape.trophy!.at
    assert.ok(Math.abs(front(d, t) - (D - thick)) < 0.05, `pocket ${front(d, t)} vs ${D - thick}`)
    // the face itself, just outside the pocket but inside the rim, stands at D
    const H = d.shape.height, edge = t + (d.shape.trophy!.h / 2 + thick / 0.85 + 1.5) / H
    assert.ok(Math.abs(front(d, edge) - D) < 0.05, `face ${front(d, edge)} vs ${D}`)
  }
})

test('a curved plaque pocket keeps the curve and goes in as deep as the plaque', () => {
  const d = trophy('cylinder', { flat: false, thick: 2 }), plain = trophy('cylinder', { plaque: false }), t = d.shape.trophy!.at
  assert.ok(Math.abs(front(plain, t) - front(d, t) - 2) < 0.05)
})

test('the plaque face never cuts more than a third of the way in, and its stitches stay off it', () => {
  const d = trophy('monument', { w: 400 })
  const far = front(d, 0.4, { ...d.shape, trophy: null })
  assert.ok(flatAt(d.shape) >= far * 0.66 - 0.01)
  assert.equal(makePath(trophy()).stats.warnings.filter(w => w.level === 'stop').length, 0)
})

test('a top that prints by itself slides over the body plug with the fit asked for', () => {
  const d = trophy('monument', { top: true, split: 0.75, fit: 0.2 }), two = pieces(d)!, w = two.body.shape.win!
  assert.equal(two.body.shape.height, 0.75 * 120 + w.plug)
  // the plug is round, and as far inside the top's inner wall as the fit
  const plugRing = outlines(two.body.shape, 1)[0], r = Math.hypot(plugRing[0], plugRing[1])
  assert.ok(Math.abs(r - w.rs) < 0.01)
  const topRing = outlines(two.top.shape, 1 - w.plug / two.top.shape.height)[0]
  let least = Infinity; for (let i = 0; i < topRing.length; i += 2) least = Math.min(least, Math.hypot(topRing[i], topRing[i + 1]))
  assert.ok(Math.abs(least - wallOf(d) - r - 0.2) < 0.3, `${least} ${r}`)
  // both print, the top without the logo on what will be the trophy's top face
  for (const p of [two.body, two.top]) assert.equal(makePath(p).stats.warnings.filter(w => w.level === 'stop').length, 0, p.name)
  assert.equal(makePath(two.top).stats.logo, 0)
  assert.ok(room(d) > 50)
})

test('the plaque drawing is one closed outline of the plaque size', () => {
  for (const form of ['rect', 'rounded', 'oval', 'arch', 'shield', 'cut'] as const) {
    const p = plaqueOutline(form, 60, 40), xs = p.map(q => q[0]), ys = p.map(q => q[1])
    assert.ok(Math.abs(Math.max(...xs) - Math.min(...xs) - 60) < 0.01 && Math.abs(Math.max(...ys) - Math.min(...ys) - 40) < 0.01, form)
    const dxf = plaqueDxf({ ...freshTrophy(), form, w: 60, h: 40 })
    assert.ok(dxf.includes('POLYLINE') && dxf.includes('\n70\n1\n') && dxf.trim().endsWith('EOF'))
  }
})

test('a trophy comes back from a saved file just as it was', () => {
  const d = trophy('crown', { form: 'shield', top: true, split: 0.6, turn: 40 })
  const back = fromJSON(JSON.parse(JSON.stringify(toJSON(d))))
  assert.deepEqual(back.shape.trophy, d.shape.trophy); assert.equal(back.section, 'trophy'); assert.equal(back.shape.win, null)
})
