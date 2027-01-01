import test from 'node:test'
import assert from 'node:assert/strict'
import { type Design, defaultDesign, takesTurns } from '../src/engine/design.ts'
import { TRAVEL, makePath } from '../src/engine/path.ts'
import { fromJSON, toJSON } from '../src/engine/project.ts'
import { surprise } from '../src/engine/surprise.ts'
import { LOOK_GROUPS, about, idea, openLook } from '../src/ui/looks.ts'
import { search } from '../src/ui/search.ts'

/** Lays a path down on a grid, layer by layer, and measures the longest piece of line, mm, with nothing under it. */
function hanging(d: Design) {
  const { pos, meta, flow, layerStart, stats } = makePath(d), cell = 0.2, half = stats.reach + 4, W = Math.ceil((2 * half) / cell), at = (x: number) => Math.round((x + half) / cell)
  // a long stitch may reach a full line further out than the one below: held at its ends, it printed well that way on the extremes print of January 2027, 69° steep
  const long = !takesTurns(d.color.mode) && d.stitch.out * Math.max(1, ...d.bands.map(b => b.size)) > 3
  const laid = new Int32Array(W * W).fill(-9), r = (long ? 1.05 : 0.8) * d.print.lw, R = Math.ceil(r / cell); let worst = 0, where = 0
  // besides the layer below, a line may rest against a foot laid earlier in its own layer, as under the stitches of a wall with no loop inside: a pass made more than a tenth of the layer before
  const first = new Int32Array(W * W).fill(-1), footed = (c: number, i: number, j: number) => first[c] >= layerStart[j] && first[c] < i - (layerStart[j + 1] - layerStart[j]) / 10
  const mark = (into: Int32Array, a: number, b: number, v: number, keep: boolean) => { for (let y = -R; y <= R; y++) for (let u = -R; u <= R; u++) if ((u * u + y * y) * cell * cell <= r * r) { const c = (b + y) * W + a + u; if (!keep || into[c] < v0) into[c] = v } }
  let v0 = 0
  for (const v of pos) assert.ok(Number.isFinite(v)); for (const v of flow) assert.ok(v > 0)
  for (let j = 0; j < stats.layers - 1; j++) for (const lay of [false, true]) {
    let run = 0
    for (let i = layerStart[j]; i < layerStart[j + 1] - 1; i++) {
      if (meta[4 * i + 2] === TRAVEL || meta[4 * i + 1] === 65535) { run = 0; continue }
      const x = pos[3 * i], y = pos[3 * i + 1], X = pos[3 * i + 3] - x, Y = pos[3 * i + 4] - y, l = Math.hypot(X, Y), n = Math.max(1, Math.ceil(l / 0.2))
      for (let q = 0; q < n; q++) {
        const a = at(x + (X * (q + 0.5)) / n), b = at(y + (Y * (q + 0.5)) / n)
        if (lay) mark(laid, a, b, j, false)
        else { if (j > 3 && laid[b * W + a] < j - 1 && !footed(b * W + a, i, j)) { run += l / n; if (run > worst) { worst = run; where = j } } else run = 0; v0 = layerStart[j]; mark(first, a, b, i, true) }
      }
    }
  }
  return { worst, where, blocked: stats.warnings.some(w => w.level === 'stop') }
}

const ready = LOOK_GROUPS.flatMap(g => g.items), short = (d: Design) => { d.shape.height = Math.min(60, d.shape.height); return d }
// one in ten of them, and the ones that failed before
const chosen = ready.filter((l, i) => i % 10 === 0 || ['Leopard', 'Sage scatter', 'Dunes', 'Red horns', 'Young forest', 'Dripping glaze', 'Melted wax'].includes(l.label))

// 16 mm: the extremes test print of January 2027 measures 15.7 mm this way, and printed well
test('ready designs: every line rests on the layer below, or is a short loop held at its ends', () => {
  for (const l of chosen) { const { worst, where, blocked } = hanging(short(openLook({ ...l, cast: undefined } as typeof l, defaultDesign()))); assert.ok(blocked || worst < 16, `${l.label}: ${worst.toFixed(1)} mm in the air at layer ${where}`) }
})
test('surprise designs: the same', () => {
  for (const n of [5, 15, 34, 38, 72, 108, 149, 192, 193, 237, 245, 288, 305, 338, 395]) { const d = short(surprise(n, defaultDesign())), { worst, where, blocked } = hanging(d); assert.ok(blocked || worst < 16, `${n}: ${worst.toFixed(1)} mm in the air at layer ${where}`); assert.ok(!(takesTurns(d.color.mode) && d.stitch.fork)) }
})
test('no two ready designs are built on the same idea, or share a name', () => {
  const by = new Map<string, string>(); for (const l of ready) { const k = idea(l); assert.ok(!by.has(k), `${l.label} and ${by.get(k)}: ${k}`); by.set(k, l.label) }
  assert.equal(new Set(ready.map(l => l.label)).size, ready.length)
})
test('the search finds designs by name, by group and by what is on them, names first', () => {
  const all = LOOK_GROUPS.flatMap(g => g.items.map(l => ({ name: l.label, more: `${g.label} ${about(l)}` }))), names = (ask: string) => search(ask, all).map(x => x.name)
  assert.equal(names('whale')[0], 'Whale song'); assert.ok(names('MOIRE').includes('Moiré lamp')); assert.ok(names('fir tree').includes('Village')); assert.ok(names('leaves').includes('Oak') === false && names('leaves').includes('Orchard'))
  assert.ok(names('red horns').includes('Red horns')); assert.deepEqual(names('zzz'), []); assert.deepEqual(names('  '), [])
})
test('a ready design comes back from a saved file just as it was', () => {
  for (const l of ready) { const d = openLook({ ...l, cast: undefined } as typeof l, defaultDesign()); assert.deepEqual(fromJSON(toJSON(d)), d, l.label) }
})

test('ready designs in one colour are one unbroken line from the floor to the rim', () => {
  let seen = 0
  for (const l of LOOK_GROUPS.flatMap(g => g.items)) {
    const d = openLook({ ...l, cast: undefined }, defaultDesign())
    if (d.color.mode !== 'solid' || d.shape.necks > 1 || d.shape.legs > 1 || d.bands.length) continue
    d.shape.height = Math.min(d.shape.height, 60); d.print.loops = 1; seen++
    const { pos, meta, layerStart, stats } = makePath(d), foot = layerStart[Math.max(4, d.print.floor) + 3], far = d.stitch.out * (1 + Math.abs(d.stitch.grow)) + 3
    for (let i = foot + 1; i < layerStart[stats.layers - 1]; i++) {
      assert.notEqual(meta[4 * i - 2], TRAVEL, `${l.label} stops at ${pos[3 * i + 2]} mm`)
      const step = Math.hypot(pos[3 * i] - pos[3 * i - 3], pos[3 * i + 1] - pos[3 * i - 2]); assert.ok(step < far, `${l.label} jumps ${step} mm at ${pos[3 * i + 2]} mm`)
    }
  }
  assert.ok(seen > 60)
})
