import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaultDesign } from '../src/engine/design.ts'
import { changed, restored, same } from '../src/ui/restore.ts'

test('a step shows as changed only when it differs from the design as opened, and restoring puts back that step alone', () => {
  const o = defaultDesign(), d = { ...o, stitch: { ...o.stitch, count: o.stitch.count + 10 }, shape: { ...o.shape, height: o.shape.height + 20, puffOut: 3 }, color: { ...o.color } }
  assert.equal(changed('stitch', d, o), true); assert.equal(changed('shape', d, o), true); assert.equal(changed('pattern', d, o), true)
  assert.equal(changed('colour', d, o), false, 'a copy that is the same is not a change'); assert.equal(changed('print', d, o), false)
  const s = restored('shape', d, o)
  assert.equal(s.shape.height, o.shape.height); assert.equal(s.shape.puffOut, 3, 'the raised pattern belongs to the Pattern step'); assert.equal(s.stitch.count, d.stitch.count)
  const p = restored('pattern', s, o)
  assert.equal(p.shape.puffOut, o.shape.puffOut); assert.equal(changed('pattern', p, o), false); assert.equal(changed('shape', p, o), false)
  assert.equal(same({ a: new Uint8Array(3) }, { a: new Uint8Array(3) }), false, 'pictures compare by identity')
})
