import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { SHAPES, type Design, type PrinterId, defaultDesign, presetShape } from '../src/engine/design.ts'
import { steepest } from '../src/engine/shape.ts'
import { makePath, TRAVEL } from '../src/engine/path.ts'
import { makeGcode } from '../src/engine/gcode.ts'
import { PRINTERS, heat } from '../src/engine/printers.ts'
import { md5 } from '../src/md5.ts'
import { fromJSON, toJSON } from '../src/engine/project.ts'
import { surprise } from '../src/engine/surprise.ts'
import { createHash } from 'node:crypto'
import { evaluate, render } from '../src/engine/template.ts'

const machine = (id: PrinterId) => {
  const f = (k: string) => readFileSync(new URL(`../src/machines/${id}.${k}.gcode`, import.meta.url), 'utf8')
  return { start: f('start'), change: f('change'), end: f('end') }
}
const small = (f: (d: Design) => void = () => {}) => { const d = defaultDesign(); d.shape.height = 40; f(d); return d }

test('template: conditions, indexes and unknown names', () => {
  const v = { current: 1, a: [5, 7], t: 'PLA', n: 0.4 }
  assert.equal(render('{if t=="PLA" && (n != 0.2)}X{a[0]*2-1}{else}Y{endif} S[a]', v), 'X9 S7')
  assert.equal(render('{if n>1}A{if zzz}{endif}{elsif(n<1)}B{else}C{endif}', v), 'B')
  assert.throws(() => evaluate('missing+1', v), /missing/)
})

test('every starting shape and split prints without support', () => {
  for (const id in SHAPES) assert.ok(steepest(presetShape(id)).angle < 62, id)
  for (const n of [2, 3, 5, 6]) {
    assert.ok(steepest({ ...presetShape('cylinder'), necks: n }).angle < 46)
    assert.ok(steepest({ ...presetShape('cylinder'), legs: n }).angle < 46)
  }
})

for (const id of Object.keys(PRINTERS) as PrinterId[]) test(`${id}: G-code stays on the bed and feeds the planned filament`, () => {
  const d = small(d => { d.print.printer = id; if (!PRINTERS[id].multi) d.color.mode = 'solid'; d.shape.necks = 3; d.stitch.lift = 2 })
  const path = makePath(d), g = makeGcode(d, path, machine(id)), pr = PRINTERS[id]
  assert.doesNotMatch(g, /NaN|undefined|Infinity/)
  assert.doesNotMatch(g.replace(/^;.*$/gm, ''), /[{}[\]]/)
  const body = g.slice(g.indexOf(';LAYER:1\n'))
  let changes = 0
  for (const line of body.split('\n')) {
    if (/^T\d\b/.test(line)) changes++
    const m = /^G1 X([\d.-]+) Y([\d.-]+).* E([\d.]+)/.exec(line)
    if (m) assert.ok(+m[1] >= pr.origin[0] && +m[1] <= pr.origin[0] + pr.bed[0] && +m[2] >= pr.origin[1] && +m[2] <= pr.origin[1] + pr.bed[1], line)
  }
  if (pr.multi) assert.equal(changes, path.stats.changes)
  const fed = [...body.matchAll(/^G1 X.* E([\d.]+)/gm)].reduce((s, m) => s + +m[1], 0)
  const grams = fed * Math.PI * 0.875 ** 2 * 1.24 / 1000, want = path.stats.grams.reduce((a, b) => a + b)
  assert.ok(Math.abs(grams - want) / want < 0.02, `${grams} g fed, ${want} g planned`)
})

test('the nozzle never dips below what the last layer left behind', () => {
  const d = small(d => { d.color.mode = 'solid'; d.stitch.lift = 5; d.pattern.type = 'all' })
  const { flow, meta } = makePath(d)
  for (let i = 0; i < flow.length; i++) if (meta[4 * i + 2] !== TRAVEL) assert.ok(flow[i] >= 0.04 && flow[i] <= 1.61)
})

test('two-tone: where one colour is pushed out, the other sits back', () => {
  const d = small(d => { d.pattern.type = 'all' })
  const { meta, layerStart, layerSlot } = makePath(d)
  const most = (j: number) => { let m = 0; for (let i = layerStart[j]; i < layerStart[j + 1]; i++) m = Math.max(m, meta[4 * i + 3]); return m }
  const j = 40; assert.equal(layerSlot[j], 0); assert.ok(most(j) > 60000); assert.equal(most(j + 1), 0)
})

test('a piece that does not fit is refused', () => {
  const d = small(d => { d.shape.width = 300 })
  assert.throws(() => makeGcode(d, makePath(d), machine('u1')), /too big/)
})

test('md5 matches the standard one', () => {
  for (const n of [0, 55, 56, 64, 1000]) { const b = new Uint8Array(n).map((_, i) => i * 7); assert.equal(md5(b), createHash('md5').update(b).digest('hex')) }
})

test('a saved project opens the same, and a bad one is refused or repaired', () => {
  const d = defaultDesign(); d.pattern.paint = new Uint8Array(65536).map((_, i) => i % 3); d.bands = [{ id: 0, from: 0.2, to: 0.4, type: 'loop', size: 1.5, slot: 2 }]
  assert.deepEqual(fromJSON(JSON.parse(JSON.stringify(toJSON(d)))), d)
  assert.throws(() => fromJSON({ hello: 1 }), /not a Weavex/)
  const bad = fromJSON({ ...toJSON(d), shape: { ...d.shape, height: 1e9, necks: 'x' } })
  assert.equal(bad.shape.height, 476); assert.equal(bad.shape.necks, 1)
})

test('surprise designs repeat by number and are printable shapes', () => {
  const now = defaultDesign()
  assert.deepEqual(surprise(4821, now), surprise(4821, now))
  for (let i = 1; i <= 40; i++) assert.ok(steepest(surprise(i * 731, now).shape).angle < 62, `design ${i * 731}`)
})

test('every wall ring closes, so there is no slit at the seam', () => {
  for (const necks of [1, 3]) {
    const d = small(d => { d.shape.necks = necks; d.stitch.count = 30 })
    const { pos, meta, count } = makePath(d)
    let start = 0
    for (let i = 0; i < count; i++) if (meta[4 * i + 2] === TRAVEL || i === count - 1) {
      const long = i - start > 40, gap = Math.hypot(pos[3 * i] - pos[3 * start], pos[3 * i + 1] - pos[3 * start + 1])
      const floor = pos[3 * start + 2] <= d.print.floor * d.print.lh + 1e-3
      if (long && !floor) assert.ok(gap < 0.3, `gap ${gap} at ${pos[3 * start + 2]}`)
      start = i + 1
    }
  }
})

for (const id of Object.keys(PRINTERS) as PrinterId[]) test(`${id}: starts exactly like the cube from the owner's slicer`, () => {
  const d = small(d => { d.print.printer = id; d.color.mode = 'solid'; d.color.a = 0; Object.assign(d.print, heat(id, 'PLA'), { speed: 1000 }) }) // the cube also ran at the filament's full flow
  const g = makeGcode(d, makePath(d), machine(id))
  // the levelled area and layer count belong to the piece
  const plain = (s: string) => s.replace(/;.*/, '').trim().replace(/TOTAL_LAYER=\d+/, 'TOTAL_LAYER').replace(/^(G29 A1?) .*/, '$1').replace(/\s+/g, ' ')
  const lines = (s: string) => s.split('\n').map(plain).filter(Boolean)
  const want = lines(readFileSync(new URL(`cubes/${id}.start.txt`, import.meta.url), 'utf8')).filter(l => !['G21', 'M981 S1 P20000'].includes(l))
  const got = lines(g.slice(g.indexOf('; CONFIG_BLOCK_END'), g.indexOf(';LAYER:1\n')))
  const end = want.lastIndexOf('G90') // after this the slicer starts its own print moves
  assert.ok(end > 15)
  assert.deepEqual(got.slice(0, end), want.slice(0, end))
})
