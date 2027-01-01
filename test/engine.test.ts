import { cooled } from '../src/engine/bead.ts'
import { test } from 'node:test'
import { LOOK_GROUPS, openLook } from '../src/ui/looks.ts'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { MOTIONS, MOTION_GROUPS, RISES, PUFFS, PUFF_GROUPS, SHAPES, SHAPE_GROUPS, type Design, type PatternType, type PrinterId, type Shape, PATTERNS, STITCHES, defaultDesign, presetShape } from '../src/engine/design.ts'
import { PARTS, PART_GROUPS, type PartKind, newPart, refit, touched } from '../src/engine/parts.ts'
import { relief } from '../src/engine/relief.ts'
import { distance, outlines, steepest, profile } from '../src/engine/shape.ts'
import { TILES } from '../src/engine/fields.ts'
import { beadArea, join, logoSpot, makePart, makePath, pace, stitchPoints, TRAVEL } from '../src/engine/path.ts'
import { ZONES, extremePiece, testPiece } from '../src/engine/testpiece.ts'
import { makeGcode } from '../src/engine/job.ts'
import { KINDS, MATERIALS, plain as plainName } from '../src/engine/materials.ts'
import { PRINTERS, heat, dyed, inStep, line, match, places, setup, wear } from '../src/engine/printers.ts'
import { fitGlass, liner, tube } from '../src/engine/glass.ts'
import { steadied, swayAt } from '../src/engine/motion.ts'
import { isTile, mended, patternAt } from '../src/engine/pattern.ts'
import { md5 } from '../src/md5.ts'
import { fileName, freeName, fromJSON, toJSON } from '../src/engine/project.ts'
import { fewer } from '../src/engine/fewer.ts'
import { gather, thin } from '../src/engine/thin.ts'
import { settle } from '../src/engine/settle.ts'
import { plan } from '../src/engine/support.ts'
import { flushed, primeOf, towerShape } from '../src/engine/purge.ts'
import { surprise } from '../src/engine/surprise.ts'
import { LIGHTS, QUALITY, freshLook, rays } from '../src/studio.ts'
import { createHash } from 'node:crypto'
import { evaluate, render } from '../src/engine/template.ts'

const machine = (id: PrinterId) => {
  const f = (k: string) => readFileSync(new URL(`../src/machines/${id}.${k}.gcode`, import.meta.url), 'utf8')
  return { start: f('start'), change: f('change'), end: f('end') }
}
/** The place in a ring where it closes: its start, if it ends a hair before it. -1 if it never does. */
const meets = (pos: Float32Array, a: number, b: number) => { const gap = Math.hypot(pos[3 * a] - pos[3 * b], pos[3 * a + 1] - pos[3 * b + 1]); return gap > 0.01 && gap < 0.2 ? a : -1 }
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
  for (let i = 0; i < flow.length; i++) if (meta[4 * i + 2] !== TRAVEL) assert.ok(flow[i] >= 0.029 && flow[i] <= 1.61)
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
      const long = i - start > 40, closed = meets(pos, start, i) >= start
      const floor = pos[3 * start + 2] <= d.print.floor * d.print.lh + 1e-3
      if (long && !floor) assert.ok(closed, `open at ${pos[3 * start + 2]}`)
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
  const got = lines(g.slice(g.indexOf('; HEADER_BLOCK_END'), g.indexOf(';LAYER:1\n')))
  const end = want.lastIndexOf('G90') // after this the slicer starts its own print moves
  assert.ok(end > 15)
  assert.deepEqual(got.slice(0, end), want.slice(0, end))
})

test('Klipper printers find a slicer they know at the start, and the facts of the print at the very end', () => {
  for (const id of ['u1', 'n4m'] as const) {
    const d = small(d => { Object.assign(d.print, setup(d.print, id, 'PLA')); if (id === 'u1') { d.color.mode = 'stripes'; d.color.stripes = [{ slot: 0, h: 8 }, { slot: 1, h: 100 }] } else d.color.mode = 'solid' })
    const p = makePath(d), g = makeGcode(d, p, machine(id)), tail = g.slice(g.lastIndexOf('EXECUTABLE_BLOCK_END'))
    assert.match(g.slice(0, 500), id === 'u1' ? /Snapmaker\sOrca\s(.*)\son/ : /OrcaSlicer\s(.*)\son/) // the U1 firmware's own test
    const mm = /filament used \[mm\] = (.*)/.exec(tail)![1].split(', ').map(Number), g_ = /filament used \[g\] = (.*)/.exec(tail)![1].split(', ').map(Number)
    assert.equal(mm.length, 4); assert.equal(mm.filter(v => v > 0).length, id === 'u1' ? 2 : 1)
    assert.ok(Math.abs(g_.reduce((a, b) => a + b) / p.stats.grams.reduce((a, b) => a + b) - 1) < 0.03, `${g_} for ${p.stats.grams}`)
    assert.ok(tail.includes(`; total layers count = ${p.stats.layers}\n`) && !/undefined|NaN/.test(tail))
  }
})
test('every printer keeps its normal speed: it belongs to the machine, and small rings slow down only to cool', () => {
  const d = defaultDesign(); assert.equal(fromJSON({ ...toJSON(d), print: { ...d.print, speed: 45 } }).print.speed, 200); assert.equal(setup(d.print, 'n4m', 'PLA').speed, 120)
  assert.equal(fromJSON({ ...toJSON(d), print: { ...d.print, machines: { 'u1.speed': 60 } } }).print.speed, 60)
  assert.equal(cooled(75, 1000), 75); assert.equal(cooled(75, 480), 60); assert.equal(cooled(75, 100), 45); assert.equal(cooled(20, 100), 20)
  assert.ok(makePath(d).stats.speed > 70)
})
test('colour rings start and end as full, level lines, and the nozzle never rests on the wall', () => {
  const nordic = LOOK_GROUPS.flatMap(g => g.items).find(l => l.label === 'Nordic')!, d = openLook(nordic, defaultDesign()); d.shape.height = 60; d.print.printer = 'u1'
  const path = makePath(d), { pos, meta, flow, layerStart, stats } = path
  for (let j = 6; j < stats.layers; j++) for (let i = layerStart[j]; i < layerStart[j + 1]; i++) {
    if (meta[4 * i + 1] === 65535) continue
    if (j > 6 && meta[4 * i + 2] !== TRAVEL) assert.ok(flow[i] > 0.7, `hungry line in layer ${j}: ${flow[i]}`)
    if (j > 6) assert.ok(Math.abs(pos[3 * i + 2] - path.layerTop[j]) < 1e-3, `layer ${j} dips`)
  }
  const g = makeGcode(d, path, machine('u1')).split(';LAYER:20\n')[1].split(';LAYER:60\n')[0].split('\n'); let long = 0, loaded = true, x = 0, y = 0
  g.forEach((l, i) => {
    if (/^G1 E-[2-9]/.test(l)) { long++; assert.match(g[i - 1], /^G1 Z/) } // lifted before the long pull
    const m = /^G1 X([\d.]+) Y([\d.]+)/.exec(l), e = Number(/ E(-?[\d.]+)/.exec(l)?.[1] ?? 0)
    if (e < 0) loaded = false; else if (e > 0) { assert.ok(m ? loaded : true, 'prints without reloading'); loaded = true }
    if (m) { if (!e && Math.hypot(+m[1] - x, +m[2] - y) > 2) assert.ok(!loaded, `drools on the way: ${l}`); x = +m[1]; y = +m[2] }
  })
  assert.ok(long > 35, `${long}`)
})
test('with a loop inside, no ring starts or stops on the outside of the wall, in one colour or more', () => {
  const runs = (f: (d: Design) => void) => {
    const d = small(d => { Object.assign(d, { shape: { ...presetShape('cylinder'), height: 40, width: 60 } }); d.color.mode = 'solid'; d.trial = true; Object.assign(d.print, { printer: 'u1', loops: 2 }); f(d) }), p = makePath(d), at = (i: number) => Math.hypot(p.pos[3 * i], p.pos[3 * i + 1])
    const all: { j: number; a: number; b: number }[] = []; let from = p.layerStart[8], j = 8
    for (let i = from; i < p.layerStart[p.stats.layers - 8]; i++) { while (p.layerStart[j + 1] <= i) j++; if (p.meta[4 * i + 2] === TRAVEL) { if (p.meta[4 * i + 1] !== 65535) all.push({ j, a: at(from), b: at(i) }); from = i + 1 } }
    return { all, p }
  }
  assert.equal(runs(d => { d.stitch.out = 0 }).all.length, 0) // on a plain wall in one colour each layer runs on into the next: one line without a stop
  for (const change of [() => {}, (d: Design) => { d.color.mode = 'stripes'; d.color.stripes = [{ slot: 0, h: 3 }, { slot: 1, h: 1 }] }, (d: Design) => { d.color.mode = 'duet' }]) {
    const { all, p } = runs(change); assert.equal(new Set(all.map(r => r.j)).size, all.length); if (p.stats.changes) assert.ok(all.length > p.stats.layers - 20) // one line for each layer
    for (const { j, a, b } of all) assert.ok(a < 29.6 && b < 29.6, `layer ${j} starts at ${a} and stops at ${b}`)
  }
})
test('the lowest row of a raised patch reaches out less, so the next one has something to rest on', () => {
  const d = small(d => { d.trial = true; d.color.mode = 'solid'; d.shape = { ...presetShape('cylinder'), height: 40, width: 60 }; Object.assign(d.stitch, { type: 'bead', out: 1.6, tall: 2, every: 1, drift: 0.5, count: 40 }); d.pattern.type = 'all'; d.bands = [{ id: 1, from: 0, to: 0.5, type: 'plain', size: 0, slot: null }] }), p = makePath(d), far = Array.from({ length: p.stats.layers }, (_, j) => { let r = 0; for (let i = p.layerStart[j]; i < p.layerStart[j + 1]; i++) r = Math.max(r, Math.hypot(p.pos[3 * i], p.pos[3 * i + 1])); return r - 30 })
  let rows = 0; for (let j = 20; j < p.stats.layers - 20; j++) if (far[j] > 0.3 && far[j - 1] < 0.1) { rows++; assert.ok(far[j] < 1.05, `layer ${j} hangs ${far[j]} mm out`); assert.ok(far[j + 3] > 1.2, `${far.slice(j, j + 5)}`) }
  assert.ok(rows > 0, far.map(v => v.toFixed(1)).join(' '))
})
test('one-line pieces with loops inside cross the wall above it, not through it', () => {
  const d = small(d => { d.print.printer = 'n4m'; d.print.loops = 2; d.color.mode = 'solid'; d.stitch.count = 40 }); let x = 0, y = 0, z = 0, loaded = true, hops = 0
  for (const l of makeGcode(d, makePath(d), machine('n4m')).split(';LAYER:8\n')[1].split('\n')) {
    const m = /^G1 X([\d.]+) Y([\d.]+)/.exec(l), e = Number(/^G1.* E(-?[\d.]+)/.exec(l)?.[1] ?? 0); if (e) loaded = e > 0
    if (m) { if (!e && Math.hypot(+m[1] - x, +m[2] - y) > 1.2) { hops++; assert.ok(!loaded || Number(/ Z([\d.]+)/.exec(l)?.[1] ?? z) > z - 1e-3, l) } x = +m[1]; y = +m[2] }
    z = Number(/^G1.* Z([\d.]+)/.exec(l)?.[1] ?? z)
  }
  assert.ok(hops > 30, `${hops}`) // enough hops to test; the wall engine of 2027 runs on from ring to ring with fewer of them
})
test('silk PLA prints hotter and slower, and printers know it as PLA', () => {
  const d = small(d => { Object.assign(d.print, setup(d.print, 'u1', 'Silk')) }), g = makeGcode(d, makePath(d), machine('u1'))
  assert.match(g, /filament_type = PLA;PLA;PLA;PLA/); assert.match(g, /M109 S230/); assert.ok(pace(d) * beadArea(d.print.lw, d.print.lh) <= 10 + 1e-6); assert.equal(fromJSON(toJSON(d)).print.material, 'Silk')
})
test('thick lines: the plastic asked for never passes the flow limit', () => {
  for (const [tip, wide, flow] of [[0.4, 2, 12], [0.8, 2, 15], [1.2, 3, 8]]) {
    const d = small(d => { d.color.mode = 'solid'; Object.assign(d.print, setup(d.print, 'n4m', 'PLA'), line(tip), { wide, lw: tip * wide, flow, speed: 200 }) })
    const area = beadArea(d.print.lw, d.print.lh), g = makeGcode(d, makePath(d), machine('n4m')).split(';LAYER:1\n')[1]
    const fast = Math.max(...[...g.matchAll(/^G1 X.* E[\d.]+ F(\d+)/gm)].map(m => +m[1] / 60))
    assert.ok(fast * area <= flow * 1.03 && (fast * area > flow * 0.95 || fast >= 199), `${tip}: ${fast} mm/s, ${fast * area} mm3/s`)
  }
})

test('limits are remembered for each printer and saved with the design', () => {
  const d = defaultDesign(); d.print.machines = { 'n4m.tip': 0.8, 'n4m.PLA.flow': 22, 'bad.tip': 9, 'u1.wide': 99 } as any
  const back = fromJSON(JSON.parse(JSON.stringify(toJSON(d)))).print
  assert.deepEqual(back.machines, { 'n4m.tip': 0.8, 'n4m.PLA.flow': 22, 'u1.wide': 3 })
  const n = { ...back, ...setup(back, 'n4m', 'PLA') }
  assert.deepEqual([n.tip, n.flow, n.lw, n.lh], [0.8, 22, 1.2, 0.6])
  const u = { ...n, ...setup(n, 'u1', 'PLA') }
  assert.deepEqual([u.tip, u.flow, u.lw], [0.4, 12, 0.6])
})

test('every pattern closes around the piece and answers to "How many"', () => {
  for (const [type] of PATTERNS) if (type !== 'all' && type !== 'image') {
    const share = (density: number) => { let n = 0; for (let r = 0; r < 60; r++) for (let c = 0; c < 60; c++) n += patternAt({ ...defaultDesign().pattern, type, density, fade: 0, size: 6 }, (c + 0.5) / 60, (r + 0.5) / 60, c, r, 60, 60); return n / 3600 }
    const a = share(0.15), b = share(0.5), c = share(0.85)
    if (isTile(type)) assert.ok(b > 0.08 && b < 0.88, type) // drawn once, so there is no "How many"
    else assert.ok(a < b && b < c && b > 0.12 && b < 0.88, `${type}: ${a} ${b} ${c}`)
    // one full turn on, a pattern must land on itself, or there is a jump at the seam
    if (!['scatter', 'blocks', 'streaks', 'ikat'].includes(type)) for (let i = 0; i < 400; i++) {
      const p = { ...defaultDesign().pattern, type: type as PatternType, fade: 0, size: 6 }, u = (i * 0.6180339) % 1, v = (i + 0.5) / 400, at = (u: number) => patternAt(p, u, v, 0, 0, 62, 200)
      assert.ok(Math.abs(at(u) - at(u + 1)) < 1e-9, `${type} at ${u}, ${v}`)
    }
  }
})

test('every stitch starts at the wall and stays in range', () => {
  for (const [type] of STITCHES) if (type !== 'line') for (const w of [0.2, 0.6, 0.94]) {
    const pts = stitchPoints(type, w)
    assert.equal(pts[0][0], 0); assert.ok(Math.abs(pts[0][1]) < 1e-9, type)
    for (const [x, y] of pts) assert.ok(Number.isFinite(x) && y >= -1e-9 && y <= 1 + 1e-9, `${type} ${w}: ${x} ${y}`)
  }
})

test('raised forms print without support, close around the piece and keep a plain rim', () => {
  for (const id of Object.keys(PUFFS) as (keyof typeof PUFFS)[]) for (const base of ['cylinder', 'totem']) {
    const s = { ...presetShape(base), puff: id, ...PUFFS[id].set, puffOut: 20, puffUp: 9 }
    if (id === 'picture') s.puffPic = { w: 8, h: 8, data: new Uint8Array(64).map((_, i) => (i % 3 ? 0 : 255)) }
    const { angle } = steepest(s); assert.ok(angle < 56, `${id} on ${base}: ${angle}`)
    for (const t of [0.31, 0.58]) assert.ok(Math.abs(relief(s, 0.0001, t) - relief(s, Math.PI * 2 - 0.0001, t)) < 0.05, `${id} seam`)
    if (id !== 'none' && id !== 'picture') assert.ok(Math.max(...Array.from({ length: 4000 }, (_, i) => relief(s, i * 0.7, (i % 97) / 97))) > 1.5, `${id} is flat`)
    if (s.puffEdge) assert.ok(id === 'picture' || Math.abs(relief(s, 1, 1)) < 1e-6 || ['skull', 'face'].includes(id))
  }
})

test('elements on the wall: each one shows, prints without support and closes around the piece', () => {
  for (const [n, kind] of (Object.keys(PARTS) as PartKind[]).entries()) {
    const base = n % 2 ? 'totem' : 'cylinder', s = { ...presetShape(base), parts: [{ ...newPart(kind, 0, 0.5), out: Math.sign(PARTS[kind][3]) * 22, rows: 3, around: 3, mix: 0.6 }] }
    const { angle } = steepest(s); assert.ok(angle < 52, `${kind} on ${base}: ${angle}`)
    assert.ok(Array.from({ length: 6000 }, (_, i) => Math.abs(relief(s, i * 0.7, (i % 97) / 97))).some(x => x > 1.5), `${kind} is flat`)
    for (const t of [0.31, 0.5, 0.58]) assert.ok(Math.abs(relief(s, 0.0001, t) - relief(s, Math.PI * 2 - 0.0001, t)) < 0.05, `${kind} seam`)
  }
  const bad = toJSON(defaultDesign()) as any; bad.shape.parts = [{ kind: 'toString' }, null, { kind: 'horn', size: 1e9, around: NaN, rows: 1e9 }]
  const p = fromJSON(bad).shape.parts; assert.equal(p.length, 1); assert.ok(p[0].size <= 250 && p[0].around === 1 && p[0].rows <= 30)
})

test('cords that bend round raised forms never cross, and shares of a path still equal the whole', () => {
  const d = small(d => { d.color.mode = 'solid'; d.pattern.type = 'all'; d.shape = { ...presetShape('cylinder'), height: 60, parts: [{ ...newPart('horn', 0.1, 0.5), around: 5, rows: 2, step: 30, size: 30 }] }; Object.assign(d.stitch, { type: 'wave', out: 1.2, tall: 1, every: 1, drift: 0, count: 110, hug: 1, rough: 1, calm: 0.2 }) })
  const part = makePart(d), { pos, layerStart, stats } = join(d, [part]); assert.ok(stats.spiral)
  // the foot under a patch of stitches goes along the wall and back on purpose
  for (let j = 10; j < stats.layers - 2; j += 9) { let back = 0; for (let i = layerStart[j] + 1; i < layerStart[j + 1]; i++) { if (part.seenAt?.has(i) || part.seenAt?.has(i - 1)) continue; const turn = Math.atan2(pos[3 * i - 3] * pos[3 * i + 1] - pos[3 * i - 2] * pos[3 * i], pos[3 * i - 3] * pos[3 * i] + pos[3 * i - 2] * pos[3 * i + 1]); if (turn < -0.004) back++ } assert.ok(back < 12, `${back} steps back in layer ${j}`) }
})

test('smooth line: the two colours trade places, and each layer still rests on the last', () => {
  const d = small(d => { Object.assign(d.stitch, { type: 'line', out: 0.42, count: 120, tall: 1, drift: 0 }); Object.assign(d.pattern, { type: 'clouds', size: 12, fade: 0 }); d.print.tower = false })
  const { meta, layerStart } = makePath(d), at = (j: number, c: number) => 4 * (layerStart[j] + c), push = (j: number) => Array.from({ length: 120 }, (_, c) => c).sort((p, q) => meta[at(j, p)] - meta[at(j, q)]).map(c => meta[at(j, c) + 3] / 65535)
  const a = push(60), b = push(61)
  assert.ok(a.every((x, i) => Math.abs(x + b[i] - 1) < 0.25)); assert.ok(Math.max(...a) - Math.min(...a) > 0.6)
})

test('wall loops: each one adds a ring inside the last, and none leaves the wall', () => {
  const at = (loops: number, f: (d: Design) => void = () => {}) => { const d = small(d => { d.color.mode = 'solid'; d.pattern.type = 'all'; Object.assign(d.stitch, { tall: 1, every: 1, drift: 0 }); d.print.loops = loops; f(d) }); return makePath(d) }
  const one = at(1), four = at(4), sum = (g: number[]) => g.reduce((a, b) => a + b)
  assert.ok(one.stats.spiral && four.stats.spiral)
  const least = (p: typeof one, j: number) => { let r = Infinity; for (let i = p.layerStart[j]; i < p.layerStart[j + 1]; i++) r = Math.min(r, Math.hypot(p.pos[3 * i], p.pos[3 * i + 1])); return r }
  assert.ok(Math.abs(least(one, 60) - least(four, 60) - (3 * 0.92 * 0.6 - (0.6 - 0.9 * 0.4) / 2)) < 0.05) // a one-loop wall has a foot under its stitches, whose inner line lies (lw - 0.9 tip) / 2 inside it
  assert.ok(sum(four.stats.grams) > sum(one.stats.grams) * 1.5) // the foot under its stitches makes a one-loop wall heavier than one line
  // narrow legs and sharp petals: no point may cross to the far side
  for (const f of [(d: Design) => { d.shape = { ...presetShape('stool'), height: 40, width: 60 } }, (d: Design) => { d.shape = { ...presetShape('star'), height: 40 } }]) { const p = at(6, f); assert.ok(p.pos.every(Number.isFinite)); assert.ok(p.count > 1000) }
})

test('extra plastic swells the line where it comes out, and the print slows to stay under the flow limit', () => {
  const d = small(d => { Object.assign(d.stitch, { type: 'line', out: 0.42, count: 120, tall: 1, extra: 0.6 }); Object.assign(d.pattern, { type: 'clouds', size: 12, fade: 0 }); Object.assign(d.print, { tower: false, speed: 200 }) })
  const { flow, meta, layerStart } = makePath(d)
  const a = layerStart[60], b = layerStart[61], edge = (b - a) / 5 // its two ends fade over each other
  for (let i = Math.ceil(a + edge); i < b - edge; i++) assert.ok(Math.abs(flow[i] - (1 + 0.6 * (meta[4 * i + 3] / 65535))) < 0.01)
  assert.ok(Math.abs(pace(d) * beadArea(d.print.lw, d.print.lh) - d.print.flow) < 1e-6)
  d.shape.width = 220 // a ring long enough to cool at full speed
  // only the fat stretches go slower, and none passes the limit
  const p = makePath(d); let x = 0, y = 0, z = 0, f = 0, slow = 0, quick = 0
  for (const l of makeGcode(d, p, machine('u1')).split(';LAYER:21\n')[1].split('PRINT_END')[0].split('\n')) {
    if (!l.startsWith('G1')) continue
    const v = (k: string, was: number) => { const m = new RegExp(`${k}(-?[\\d.]+)`).exec(l); return m ? Number(m[1]) : was }, [a, b, c, e] = [v('X', x), v('Y', y), v('Z', z), v('E', 0)], len = Math.hypot(a - x, b - y, c - z); f = v('F', f); x = a; y = b; z = c
    if (e <= 0 || len < 0.3) continue
    assert.ok((e * Math.PI * 0.875 ** 2 * f) / 60 / len < d.print.flow * 1.03, l); if (f / 60 < pace(d) * 0.8) slow++; else if (f / 60 > pace(d) * 0.95) quick++
  }
  assert.ok(slow > 100 && quick > 100, `${slow} ${quick}`)
  assert.equal(fromJSON({ ...toJSON(d), print: { ...d.print, loops: undefined, liner: true } }).print.loops, 2)
})

test('every shape, form, element and pattern offered exists and is offered once, and drawings are not ragged', () => {
  const once = (groups: readonly { items: readonly string[] }[], all: object, some = true) => { const ids = groups.flatMap(g => [...g.items]); assert.equal(new Set(ids).size, ids.length); for (const id of ids) assert.ok(id in all, id); if (!some) assert.equal(ids.length, Object.keys(all).length) }
  once(SHAPE_GROUPS, SHAPES); once(PUFF_GROUPS, PUFFS); once(PART_GROUPS, PARTS, false)
  assert.equal(new Set(PATTERNS.map(p => p[0])).size, PATTERNS.length)
  for (const [id, t] of Object.entries(TILES)) assert.equal(new Set(t.map(l => l.length)).size, 1, id)
})

test('stitches on separate necks never reach into each other', () => {
  const d = small(d => { d.shape = { ...presetShape('twins'), height: 120, width: 70 }; d.color.mode = 'solid'; d.pattern.type = 'all'; d.stitch.out = 4 })
  const { pos, meta, layerStart, stats } = makePath(d)
  for (let j = Math.floor(stats.layers * 0.62); j < stats.layers; j += 7) {
    const sides: number[][][] = [[], []]
    let side = 0
    for (let i = layerStart[j]; i < layerStart[j + 1]; i++) { sides[side].push([pos[3 * i], pos[3 * i + 1]]); if (meta[4 * i + 2] === TRAVEL) side++ }
    let near = Infinity
    for (const a of sides[0]) for (const b of sides[1]) near = Math.min(near, Math.hypot(a[0] - b[0], a[1] - b[1]))
    assert.ok(near > d.print.lw, `layer ${j}: ${near} mm apart`)
  }
})

test('no design has a seam: nothing about the wall gives away where a ring starts', () => {
  const looks: [string, (d: Design) => void][] = [
    ['two-tone', () => {}], ['one colour', d => { d.color.mode = 'solid' }],
    ['drifting line', d => { Object.assign(d.stitch, { type: 'line', count: 90, tall: 1, drift: 0.5, extra: 0.6 }); d.pattern.type = 'clouds' }],
    ['uneven count', d => { d.color.mode = 'solid'; Object.assign(d.stitch, { count: 35, alt: 0.6, tall: 1, every: 1, drift: 0 }) }],
    ['spiral', d => { d.color.mode = 'solid'; d.pattern.type = 'all'; d.shape.top = 1.5; Object.assign(d.stitch, { tall: 1, every: 1, drift: 0 }) }],
    ['necks', d => { d.shape.necks = 3; d.pattern.type = 'honeycomb' }], ['loops', d => { d.color.mode = 'solid'; d.print.loops = 3 }],
  ]
  for (const [name, f] of looks) {
    const d = small(d => { d.print.tower = false; f(d) }), part = makePart(d), { pos, meta, layerStart, stats } = join(d, [part]), lh = d.print.lh, starts: number[] = []
    for (let j = 12; j < stats.layers - 4; j++) for (let i = layerStart[j]; i < layerStart[j + 1]; i++) {
      const fresh = i === layerStart[j] || meta[4 * i - 2] === TRAVEL
      if (fresh) starts.push(Math.round(Math.atan2(pos[3 * i + 1], pos[3 * i]) * 20))
      if (stats.spiral) { // one unbroken climb, no step where a turn ends
        if (meta[4 * i + 2] === TRAVEL || part.seenAt?.has(i) || part.seenAt?.has(i + 1)) continue // the foot goes along the wall and back, level with the line it lies beside
        const rise = pos[3 * i + 5] - pos[3 * i + 2]
        assert.ok(rise > -1e-4 && rise < lh * 0.2, `${name}: climbs ${rise} mm at once`)
        if (fresh && d.print.loops === 1) assert.ok(Math.hypot(pos[3 * i] - pos[3 * i - 3], pos[3 * i + 1] - pos[3 * i - 2]) < Math.PI * d.shape.width * 1.5 / d.stitch.count, `${name}: jumps sideways`)
      } else assert.ok(pos[3 * i + 2] > j * lh && pos[3 * i + 2] < (j + 1) * lh + 1e-3, `${name}: ring ${j} leaves its layer`)
    }
    if (!stats.spiral) { const most = Math.max(...Object.values(Object.groupBy(starts, x => x)).map(x => x!.length)); assert.ok(most <= starts.length * 0.12, `${name}: ${most} of ${starts.length} rings start in one place`) }
  }
})

test('necks: the pattern runs on from the body, and meets itself between the necks', () => {
  const d = small(d => { d.shape = { ...presetShape('twins'), height: 90, width: 70 }; Object.assign(d.stitch, { type: 'line', count: 200, tall: 1, drift: 0, out: 0.4 }); Object.assign(d.pattern, { type: 'clouds', size: 30, fade: 0 }); d.print.tower = false })
  const { meta, layerStart, stats } = makePath(d), rings = (j: number) => { const all: number[][][] = [[]]; for (let i = layerStart[j]; i < layerStart[j + 1]; i++) { all.at(-1)!.push([meta[4 * i] / 65534, meta[4 * i + 3] / 65535]); if (meta[4 * i + 2] === TRAVEL) all.push([]) } return all.filter(r => r.length) }
  let split = 60; while (rings(split).length < 2) split += 2 // even layers all hold the stitch colour
  const below = rings(split - 2)[0].sort((a, b) => a[0] - b[0])
  let off = 0, seen = 0
  for (const ring of rings(split)) {
    for (const [u, w] of ring) { const near = below.reduce((a, b) => (Math.abs(b[0] - u) < Math.abs(a[0] - u) ? b : a)); off += Math.abs(near[1] - w); seen++ }
  }
  for (const ring of rings(stats.layers - 10)) for (let i = 1; i < ring.length; i++) assert.ok(Math.abs(ring[i][1] - ring[i - 1][1]) < 0.35, `jump of ${ring[i][1] - ring[i - 1][1]}`)
  assert.ok(stats.layers > split && off / seen < 0.08, `the pattern shifts by ${off / seen} at the split`)
})

/** Whether a point is inside, counted over all outlines at once. */
const inside = (loops: Float32Array[], x: number, y: number) => {
  let odd = false
  for (const o of loops) for (let i = 0, k = o.length - 2; i < o.length; k = i, i += 2) if ((o[i + 1] > y) !== (o[k + 1] > y) && x < o[k] + ((y - o[k + 1]) / (o[i + 1] - o[k + 1])) * (o[i] - o[k])) odd = !odd
  return odd
}

test('the logo is pressed into the lowest two of at least four floor layers, and reads from below', () => {
  for (const [width, floor, tip] of [[60, 4, 0.4], [200, 0, 0.4], [90, 6, 0.8]]) {
    const d = small(d => { d.shape.width = width; d.print.floor = floor; d.print.tip = tip; d.print.lw = tip * 1.5; d.print.tower = false; d.color.mode = 'solid' })
    const { pos, meta, layerStart, stats } = makePath(d), W = stats.logo, unit = W / 189.9
    assert.ok(W >= 30 && W <= 50, `${W}`)
    /** Whether plastic covers a point, given in the units of the logo drawing. From below, right is -x. */
    const covered = (j: number, sx: number, sy: number) => {
      const x = -(sx - 94.95) * unit, y = -(sy - 41.8) * unit
      for (let i = layerStart[j]; i + 1 < layerStart[j + 1]; i++) {
        if (meta[4 * i + 2] === TRAVEL) continue
        const ax = pos[3 * i], ay = pos[3 * i + 1], dx = pos[3 * i + 3] - ax, dy = pos[3 * i + 4] - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)))
        if (Math.hypot(x - ax - t * dx, y - ay - t * dy) < d.print.lw * (j > 1 ? 0.56 : 0.45)) return true
      }
      return false
    }
    // the stems of the N, the i and the f, and the dot, which sits to the right as you read it
    for (const [x, y] of [[5, 35], [128.5, 45], [146.4, 50], [128.5, 18.7]]) for (let j = 0; j < 4; j++) assert.equal(covered(j, x, y), j > 1, `${width} mm, layer ${j + 1} at ${x},${y}`)
    // the mirror image of the i has no gap there
    assert.ok(covered(0, 189.9 - 128.5, 5))
  }
})

test('every starting shape can carry the logo, and a foot that cannot stops the print', () => {
  for (const id in SHAPES) assert.ok(logoSpot({ shape: presetShape(id), print: defaultDesign().print }).fits, id)
  const tiny = makePath(small(d => { d.shape.width = 28 })).stats
  assert.ok(!tiny.logo && tiny.warnings.some(w => w.level === 'stop' && /logo/.test(w.text)))
  assert.ok(makePath(small(d => { d.shape.width = 28 * tiny.widen * 1.03 })).stats.logo >= 30)
})

test('a container that fits stays clear of the wall, and prints to its own size', () => {
  const d = small(d => { d.shape = presetShape('classic'); d.print.loops = 3; d.color.mode = 'solid' }); d.glass = fitGlass(d)
  const { pos, meta, layerStart, stats } = makePath(d)
  assert.ok(!stats.warnings.some(w => /container/.test(w.text)))
  let near = Infinity
  for (let i = layerStart[4]; i < layerStart[stats.layers]; i++) if (meta[4 * i + 1] !== 65535) near = Math.min(near, Math.hypot(pos[3 * i], pos[3 * i + 1]) - d.print.lw / 2)
  assert.ok(near >= d.glass.width / 2 + d.glass.gap - 0.3, `${near} mm to the wall`)
  const tube = makePath(liner(d)).stats
  assert.ok(Math.abs(2 * tube.reach - 2 * d.print.lw - (d.glass.width - d.print.lw)) < 0.2 && tube.logo >= 30)
  assert.match(makeGcode(liner(d), makePath(liner(d)), machine('u1')), /^G1 X/m)
  assert.ok(makePath({ ...d, glass: { ...d.glass, width: d.glass.width + 10 } }).stats.warnings.some(w => /container/.test(w.text)))
  assert.deepEqual(fromJSON(JSON.parse(JSON.stringify(toJSON(d)))).glass, d.glass)
})

test('columns never slide sideways faster than the layer below can carry', () => {
  for (const swayForm of ['round', 'zigzag', 'steps', 'wander'] as const) {
    const d = defaultDesign(); Object.assign(d.stitch, { sway: 12, swayCount: 5, swayForm, stream: 8, streamTurn: 3 })
    const T = steadied(d), girth = Math.PI * d.shape.width; let most = 0
    for (let i = 0; i < 2000; i++) most = Math.max(most, (Math.abs(swayAt(T, (i + 1) / 2000) - swayAt(T, i / 2000)) * 2000 * T.sway * girth) / T.count / d.shape.height)
    assert.ok(most > 0.7 && most < 1.55, `${swayForm}: ${most}`)
    assert.ok((0.75 * T.streamTurn * girth) / d.shape.height < 1.55)
  }
})

test('in one colour no motion lets rows slide out of step: stitches rest on the layer below', () => {
  for (const { id, set } of MOTIONS) for (const type of ['wave', 'loop', 'block'] as const) {
    const d = small(d => { d.color.mode = 'solid'; d.pattern.type = 'all'; d.pattern.fade = 0; Object.assign(d.stitch, { type, count: 70, out: 3, every: 1, tall: 1, drift: 0 }, set) })
    const { pos, layerStart, stats } = makePath(d), cell = d.print.lw / 2, seen = new Map<number, number>(); let hung = 0, all = 0
    for (let j = d.print.floor; j < stats.layers; j++) {
      const spots: [number, number][] = []
      for (let i = layerStart[j]; i < layerStart[j + 1] - 1; i++) {
        const dx = pos[3 * i + 3] - pos[3 * i], dy = pos[3 * i + 4] - pos[3 * i + 1], n = Math.ceil(Math.hypot(dx, dy) / cell)
        for (let q = 0; q < n; q++) spots.push([Math.round((pos[3 * i] + (dx * q) / n) / cell), Math.round((pos[3 * i + 1] + (dy * q) / n) / cell)])
      }
      if (j > d.print.floor) for (const [x, y] of spots) { all++; if ((seen.get(x * 8192 + y) ?? -1) < j - 1) hung++ }
      for (const [x, y] of spots) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) seen.set((x + a) * 8192 + y + b, j)
    }
    assert.ok(hung / all < 0.01, `${id} ${type}: ${hung / all} in the air`)
  }
})

test('cords split evenly on the way up, and join when turned over', () => {
  for (const fork of [2, -2]) {
    const d = small(d => { d.color.mode = 'solid'; d.pattern.type = 'all'; Object.assign(d.stitch, { type: 'wave', count: 64, tall: 1, every: 1, drift: 0, fork }) })
    const { pos, layerStart, stats } = makePath(d), cords = (j: number) => { // times the line comes out past its middle
      const r: number[] = []; for (let i = layerStart[j]; i < layerStart[j + 1]; i++) r.push(Math.hypot(pos[3 * i], pos[3 * i + 1]))
      const mid = (Math.max(...r) + Math.min(...r)) / 2; return r.filter((x, i) => i && x > mid && r[i - 1] <= mid).length
    }
    const seen = [1 / 6, 1 / 2, 5 / 6].map(t => cords(Math.round(t * stats.layers)))
    assert.deepEqual(seen, fork > 0 ? [16, 32, 64] : [64, 32, 16])
  }
})

test('every toolpath motion closes its rings, stays in reach and survives a save', () => {
  assert.deepEqual(MOTION_GROUPS.flatMap(g => g.items).sort(), MOTIONS.map(m => m.id).sort())
  const plain = makePath(small(d => { d.pattern.type = 'all'; d.color.mode = 'solid'; Object.assign(d.stitch, { tall: 1, drift: 0.5, every: 1 }) })).pos
  for (const { id, set } of MOTIONS) for (const mode of ['solid', 'duet'] as const) {
    const d = small(d => { d.color.mode = mode; d.print.tower = false; d.pattern.type = 'all'; Object.assign(d.stitch, { type: 'wave', tall: 1, every: 1, drift: 0.5, ...set }) })
    const piece = makePart(d), { pos, meta, layerStart, stats } = join(d, [piece]), far = d.shape.width / 2 + d.stitch.out + 0.01
    for (let j = 8; j < stats.layers; j++) {
      const a = layerStart[j], b = layerStart[j + 1] - Number(!stats.spiral); let turned = 0
      const from = stats.spiral ? a : meets(pos, a, b); assert.ok(from >= a, `${id}: ring ${j} is open`)
      if (stats.spiral && j === stats.layers - 1) continue
      for (let i = a; i < b; i++) {
        if (piece.seenAt?.has(i) || piece.seenAt?.has(i + 1)) continue // the foot under a patch of stitches goes along the wall and back
        const r = Math.hypot(pos[3 * i], pos[3 * i + 1]), step = Math.atan2(pos[3 * i] * pos[3 * i + 4] - pos[3 * i + 1] * pos[3 * i + 3], pos[3 * i] * pos[3 * i + 3] + pos[3 * i + 1] * pos[3 * i + 4])
        if (i >= from) turned += step
        assert.ok(r < far && step > -1e-4, `${id}: ring ${j} goes back or leaves the wall`)
      }
      if (stats.spiral) { assert.ok(Math.abs(turned - 2 * Math.PI) < 0.4 && pos[3 * b + 2] - pos[3 * a + 2] < d.print.lh + 1e-3 && meta[4 * b - 2] !== TRAVEL, `${id}: turn ${j} is not one unbroken climb`); continue }
      const part = Math.atan2(pos[3 * from] * pos[3 * b + 1] - pos[3 * from + 1] * pos[3 * b], pos[3 * from] * pos[3 * b] + pos[3 * from + 1] * pos[3 * b + 1]) // it closes in the middle of a line
      assert.ok(Math.abs(turned - part - 2 * Math.PI) < 1e-3, `${id}: ring ${j} turns ${turned}`)
    }
    if (id !== 'straight' && mode === 'solid') assert.notDeepEqual(pos, plain, id)
    assert.deepEqual(fromJSON(JSON.parse(JSON.stringify(toJSON(d)))).stitch, d.stitch)
  }
})

test('a square or narrower container is measured by its own form, and the fullest fit holds more', () => {
  const d = small(d => { d.shape = presetShape('trumpet'); d.shape.width = 140; d.color.mode = 'solid' })
  const holds = (g: Design['glass']) => g.width ** 2 * (1 + g.foot + g.foot ** 2)
  const straight = fitGlass(d), full = fitGlass(d, true)
  assert.ok(straight.foot === 1 && full.foot < 1 && holds(full) > holds(straight))
  for (const sides of [0, 4, 6]) {
    const e = { ...d, glass: { ...full, sides } }; e.glass = fitGlass(e, true)
    const { pos, meta, layerStart, stats } = makePath(e), base = 4 * d.print.lh, G = e.glass
    assert.ok(!stats.warnings.some(w => /container/.test(w.text)) && makePath(liner(e)).stats.logo >= 30, `${sides}`)
    // the wall keeps clear of the form at every height
    for (let i = layerStart[4]; i < layerStart[stats.layers]; i++) if (meta[4 * i + 1] !== 65535) {
      const o = outlines(tube(G), Math.min(1, Math.max(0, pos[3 * i + 2] - base) / G.height), 180)[0], r = Math.hypot(pos[3 * i], pos[3 * i + 1]), k = Math.round((Math.atan2(pos[3 * i + 1], pos[3 * i]) / Math.PI) * (o.length / 4)), q = 2 * ((k + o.length / 2) % (o.length / 2))
      assert.ok(r - d.print.lw / 2 >= Math.hypot(o[q], o[q + 1]) + G.gap - 0.4, `${sides} sides: ${r}`)
    }
    const flat = outlines(tube(G), 1, 720)[0]; let w = Infinity
    for (let i = 0; i < flat.length; i += 2) w = Math.min(w, Math.hypot(flat[i], flat[i + 1]))
    assert.ok(Math.abs(2 * w - G.width) < 1, `${sides} sides: ${2 * w} for ${G.width}`)
  }
})

test('up and down motion closes, clears the layer below, stays gentle and slows for the lifting axis', () => {
  for (const { id, set } of RISES) for (const side of [{}, { sway: 4 }, { cross: 10 }, { stream: 2.4, streamCount: 4, streamTurn: 0.4 }, { sway: 3, swayForm: 'steps' }, { fork: 2 }]) for (const necks of [1, 3]) {
    const d = small(d => { d.color.mode = 'solid'; d.shape.necks = necks; d.pattern.type = 'all'; Object.assign(d.stitch, { type: 'wave', tall: 1, every: 1, drift: 0.5, out: 1.5, ...set, ...side }) })
    const piece = makePart(d), { pos, flow, meta, layerStart, stats } = join(d, [piece]), name = `${id} ${JSON.stringify(side)} ${necks}`, lh = d.print.lh
    let last: number[] = [], seen: number[] = [], low = Infinity, high = -Infinity, off = 0
    const before = new Uint32Array(pos.length / 3 + 1); for (let i = 0; i < pos.length / 3; i++) before[i + 1] = before[i] + Number(!!piece.seenAt?.has(i)); const feet = (from: number, to: number) => before[to] - before[from]
    for (let j = 6; j < stats.layers; j++) {
      const a = layerStart[j], b = layerStart[j + 1] - 1, now: number[] = [], under = last, flat = (j + 1) * lh, meet = stats.spiral ? a : meets(pos, a, b)
      for (let i = a; i <= b; i++) {
        off = Math.max(off, Math.abs(pos[3 * i + 2] - flat))
        if (i < b && meta[4 * i + 2] !== TRAVEL) { const l = Math.hypot(pos[3 * i + 3] - pos[3 * i], pos[3 * i + 4] - pos[3 * i + 1]); if (l > 0.05) assert.ok(Math.abs(pos[3 * i + 5] - pos[3 * i + 2]) / l < 0.7, `${name}: climbs too steeply at ${j}`) }
        if (necks === 1 && !stats.spiral) { const q = Math.round(((Math.atan2(pos[3 * i + 1], pos[3 * i]) / (2 * Math.PI) + 1) % 1) * 720) % 720; assert.ok(under[q] === undefined || pos[3 * i + 2] > under[q], `${name}: scrapes the layer below at ${j}`) }
        if (stats.spiral && i > a && j < stats.layers - 1) { // against what lies there from the turn before
          // the foot under a patch of stitches is a level line beside them, so only the stitches count, and only they tell how far round the turn is
          if (piece.seenAt?.has(i)) continue
          const q = Math.round(((Math.atan2(pos[3 * i + 1], pos[3 * i]) / (2 * Math.PI) + 1) % 1) * 720) % 720; const now = j + (i - a - feet(a, i)) / (b - a - feet(a, b)); if (last[q] !== undefined && Math.abs(now - seen[q] - 1) < 0.5) { low = Math.min(low, pos[3 * i + 2] - last[q]); high = Math.max(high, pos[3 * i + 2] - last[q]) } last[q] = pos[3 * i + 2]; seen[q] = now
        } else if (necks === 1 && !stats.spiral && i > meet) now[Math.round(((Math.atan2(pos[3 * i + 1], pos[3 * i]) / (2 * Math.PI) + 1) % 1) * 720) % 720] = pos[3 * i + 2]
      }
      if (necks === 1) assert.ok(stats.spiral || meet >= a, `${name}: ring ${j} is open`)
      for (const q in now) if (last[q] !== undefined) { low = Math.min(low, now[q] - last[q]); high = Math.max(high, now[q] - last[q]) }
      if (!stats.spiral) last = now
    }
    if (necks === 1) assert.ok(low > 0.25 * lh && high < 1.75 * lh, `${name}: gap ${low} to ${high}`)
    assert.ok(id === 'flat' ? off < 1.1 * lh : off > 0.05, `${name}: moves ${off} mm`)
    assert.ok(stats.speed > 5 && stats.speed <= d.print.speed && flow.every(Number.isFinite), name)
    assert.deepEqual(fromJSON(JSON.parse(JSON.stringify(toJSON(d)))).stitch, d.stitch)
  }
})

test('flushing follows the matrix in the sliced cubes', () => {
  const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1.5, `${a} for ${b}`)
  near(flushed('#0ACC38', '#FFFFFF', 92), 546); near(flushed('#FFFFFF', '#0ACC38', 92), 289); near(flushed('#0ACC38', '#FFFFFF', 107), 561); near(flushed('#FFFFFF', '#000000', 143), 223)
  // to and from white on the U1. Its other cells were left at the slicer's 280, or belong to earlier colours
  near(flushed('#FFFFFF', '#FEC600', 143), 382); near(flushed('#FFFFFF', '#C12E1F', 143), 321); near(flushed('#000000', '#FFFFFF', 143), 703); near(flushed('#FEC600', '#FFFFFF', 143), 521); near(flushed('#C12E1F', '#FFFFFF', 143), 647)
})

for (const id of ['a1', 'p1s', 'u1'] as const) test(`${id}: the purge tower primes every new colour first, and ends at the last change`, () => {
  const d = small(d => { d.print.printer = id; d.color.mode = 'solid'; d.bands = [{ from: 0.3, to: 0.6, size: 1, slot: 1 } as any] })
  const path = makePath(d), { pos, meta, flow, layerStart, layerSlot, stats } = path, at = (j: number) => [...layerSlot].slice(1).findIndex((s, i) => i + 1 > j && s !== layerSlot[i]) + 1
  const first = at(0), last = at(first), area = beadArea(d.print.lw, d.print.lh), own = (i: number) => meta[4 * i + 1] === 65535
  assert.equal(stats.changes, 2)
  for (let j = 0; j < stats.layers; j++) {
    let primed = 0, i = layerStart[j]
    assert.equal(own(i), j <= last, `layer ${j}`)
    for (; own(i); i++) if (meta[4 * i + 2] !== TRAVEL) primed += Math.hypot(pos[3 * i + 3] - pos[3 * i], pos[3 * i + 4] - pos[3 * i + 1]) * area * flow[i]
    if (j === first || j === last) assert.ok(primed >= primeOf(d.print) * 0.98 && primed < primeOf(d.print) * 1.7, `primed ${primed}`)
  }
  // clear of the piece
  const gap = (() => { const T: number[] = [], S: number[] = []; for (let i = 0; i < layerStart[stats.layers]; i++) (own(i) ? T : S).push(i); let m = Infinity; for (const a of T.slice(0, 400)) for (const b of S.filter((_, k) => k % 5 === 0)) m = Math.min(m, Math.hypot(pos[3 * a] - pos[3 * b], pos[3 * a + 1] - pos[3 * b + 1])); return m })()
  assert.ok(gap > 3, `gap ${gap}`)
  const g = makeGcode(d, path, machine(id))
  assert.equal(stats.flush > 0, id !== 'u1'); assert.ok(stats.tower > 0); assert.doesNotMatch(g, /NaN|undefined/)
})

test('the purge tower is small, but its feet are as wide as its height asks', () => {
  for (const [tall, wide] of [[40, 14], [100, 20], [250, 40]]) for (const lw of [0.42, 0.6, 1.2]) {
    const area = beadArea(lw, lw / 2), T = towerShape(lw, area, tall, 6, 20), size = (l: [number, number][]) => Math.max(...l.map(p => p[0])) - Math.min(...l.map(p => p[0]))
    const plastic = (ls: [number, number][][]) => ls.reduce((s, l) => s + l.reduce((q, p, i) => q + (i ? Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0), 0), 0) * area
    const foot = T.layer(1, false, area, lw), top = T.layer(200, false, area, tall), prime = T.layer(200, true, area, tall)
    assert.ok(size(foot[1]) >= wide, `${tall} mm: foot ${size(foot[1])}`)
    assert.ok(size(top[1]) < size(foot[1]))
    assert.ok(plastic(prime) >= 19.6 && plastic(prime) < Math.max(34, area * 135), `${lw} mm: ${plastic(prime)}`)
    assert.ok(T.layer(0, true, area, lw / 2).length >= Math.round(6 / lw) + 2, 'a brim, the wall and a solid floor')
  }
})

test('between necks the nozzle wipes, pulls back and lifts before it crosses, and nothing is drawn in the gap', () => {
  const d = small(d => { d.shape = { ...presetShape('twins'), height: 90, width: 70 } }), path = makePath(d), g = makeGcode(d, path, machine(d.print.printer)).split('\n')
  let x = 0, y = 0, z = 0, back = 0, far = 0, wiped = 0
  const from = g.findIndex(l => l.startsWith(';LAYER:4')), to = g.findLastIndex(l => l.startsWith(';LAYER:'))
  for (const l of g.slice(from, to)) {
    if (!l.startsWith('G1')) continue
    const at = (k: string) => { const m = new RegExp(`${k}(-?[\\d.]+)`).exec(l); return m ? Number(m[1]) : null }, e = at('E'), X = at('X') ?? x, Y = at('Y') ?? y, Z = at('Z') ?? z, m = Math.hypot(X - x, Y - y)
    if (e !== null && e < 0 && m) wiped++
    if (e !== null) back = Math.max(0, back - e); if (e !== null && e > 0) back = 0
    if (m > 6 && (e === null || e === 0)) { far++; assert.ok(back > 0.5, `crosses ${m} mm without pulling back`) }
    x = X; y = Y; z = Z
  }
  assert.ok(far > 20 && wiped >= far * 0.9, `${far} crossings, ${wiped} wiped moves`)
})

for (const id of ['a1', 'u1'] as const) test(`${id}: after a colour change the nozzle lifts before it goes anywhere`, () => {
  const d = small(d => { d.print.printer = id; d.color.mode = 'solid'; d.bands = [{ from: 0.3, to: 0.6, size: 1, slot: 1 } as any] }), m = machine(id), g = makeGcode(d, makePath(d), m)
  const parts = g.split(m.change.trim().split('\n').at(-1)!.trim()).slice(1)
  assert.ok(parts.length >= 2)
  for (const p of parts) assert.doesNotMatch(p.split('\n').slice(1, 9).join('\n').split('G1 Z')[0], /G1 X/)
})

test('no purge tower in one colour, or where filament is swapped by hand', () => {
  assert.equal(makePath(small(d => { d.color.mode = 'solid' })).stats.tower, 0)
  assert.equal(makePath(small(d => { d.print.printer = 'n4m'; d.color.mode = 'solid'; d.bands = [{ from: 0.5, to: 1, size: 1, slot: 1 } as any] })).stats.tower, 0)
})

test('file and library names are never shared', () => {
  const a = small(d => { d.name = 'Coral / vase\nG28' }), b = { ...a, shape: { ...a.shape, width: a.shape.width + 1 } }
  assert.match(fileName(a), /^[\w-]+$/); assert.equal(fileName(a), fileName(structuredClone(a))); assert.notEqual(fileName(a), fileName(b))
  assert.equal(freeName('Agate', []), 'Agate'); assert.equal(freeName('Agate', ['Agate', 'Agate 2']), 'Agate 3'); assert.equal(freeName('Agate 2', ['Agate', 'Agate 2']), 'Agate 3'); assert.equal(freeName(' ', []), 'Design 2')
})

test('support free: every layer rests at least half on the one below, however steep the shape is made', () => {
  const steep: [string, object][] = [['cylinder', {}], ['shade', {}], ['dish', {}], ['candelabra', {}], ['stool', {}], ['cylinder', { flare: 0.6, height: 120 }], ['classic', { belly: 0.6, height: 90 }], ['cylinder', { lean: 0.4, twist: 200, sides: 4 }], ['bowl', { bulges: 3, bulgeDepth: 0.2 }], ['cylinder', PUFFS.spikes.set]]
  for (const [id, set] of steep) for (const print of [{}, { lh: 0.2, lw: 0.44 }]) {
    const d = small(d => { d.shape = { ...presetShape(id as any), ...(set === PUFFS.spikes.set ? { puff: 'spikes' } : {}), ...set } as any; Object.assign(d.print, print) }), p = plan(d), name = `${id} ${JSON.stringify(set)} ${JSON.stringify(print)}`
    assert.equal(p.needs, 0, name); assert.ok(Math.abs(p.top[p.L - 1] - d.shape.height) < d.print.lh, name)
    let was = outlines(d.shape, p.at(p.mid(0)), 180)
    for (let j = 1; j < p.L; j++) {
      const high = p.top[j] - p.top[j - 1], now = outlines(d.shape, p.at(p.mid(j)), 180)
      assert.ok(high > 0.07 && high <= d.print.lh + 1e-4 && (j > 1 || Math.abs(high - d.print.lh) < 1e-4), `${name} layer ${j} is ${high} mm`)
      if (j % 3 === 0 || p.eased !== null) for (const o of now) for (let i = 0; i < o.length; i += 6) {
        if (Math.hypot(o[i], o[i + 1]) < 4 && (d.shape.necks > 1 || d.shape.legs > 1)) continue // the last bridge, where necks part
        const off = Math.min(...was.map(w => distance(o[i], o[i + 1], w)))
        assert.ok(off < d.print.lw * 0.56, `${name} layer ${j}: ${off} mm of ${d.print.lw} hangs over`)
      }
      was = now
    }
  }
})

test('gentle walls keep full layers, and a shape too flat for its width is stopped with the height it needs', () => {
  const d = small(d => { d.shape = presetShape('cylinder') }), p = plan(d)
  assert.equal(p.L, Math.round(d.shape.height / d.print.lh)); assert.equal(p.at(0.37), 0.37); assert.equal(p.eased, null)
  const flat = small(d => { d.shape = { ...presetShape('bowl'), height: 20, width: 200 } }), { stats } = makePath(flat)
  assert.ok(stats.needs > 20 && stats.warnings.some(w => w.level === 'stop' && /too wide and flat/.test(w.text)))
  assert.equal(plan({ ...flat, shape: { ...flat.shape, height: stats.needs } }).needs, 0)
})

test('photo light: every lamp keeps its full power, and the first samples already hold the look of the whole', () => {
  for (const light of Object.keys(LIGHTS) as (keyof typeof LIGHTS)[]) {
    const all = rays({ ...freshLook(), light }), power = (n: number) => all.slice(0, n).reduce((a, r) => a + r.color.y * Math.max(0, r.dir.z), 0) / n
    assert.equal(all.length, QUALITY.standard.n)
    for (const r of all) assert.ok(Math.abs(r.dir.length() - 1) < 1e-6 && [r.color.x, r.color.y, r.color.z].every(c => c > 0 && Number.isFinite(c)), light)
    const L = LIGHTS[light], want = L.sky[1] + L.lamps.reduce((a, l) => a + l.power * l.color[1] * Math.sin((l.from[1] * Math.PI) / 180), 0)
    assert.ok(Math.abs(power(QUALITY.standard.n) / want - 1) < 0.1, `${light}: ${power(QUALITY.standard.n)} for ${want}`)
    assert.ok(Math.abs(power(16) / power(QUALITY.standard.n) - 1) < 0.35, `${light} starts at ${power(16)} of ${power(QUALITY.standard.n)}`)
  }
})

test('shared work: a path made in shares by several cores is exactly the path made in one go', () => {
  const designs = [small(), small(d => { d.color.mode = 'solid'; d.print.brim = 4 }), small(d => { d.shape = { ...presetShape('stool'), height: 60 }; d.glass.on = true }), small(d => { d.color.mode = 'solid'; d.stitch.type = 'plain'; d.stitch.drift = 0; d.pattern.type = 'all' }),
    small(d => { d.color.mode = 'solid'; d.bands = [{ from: 0.4, to: 0.8, size: 1, slot: 1 } as any]; d.print.loops = 2 })] // stops for the tower, the colours and the loops
  for (const d of designs) { // a preview is lighter, but fills the same space and shows the same colours
    const one = makePath(d), quick = join(d, [0, 1].map(k => makePart(d, k, 2, 3))), top = (p: typeof one) => p.pos.filter((_, i) => i % 3 === 2).reduce((a, z) => Math.max(a, z), 0)
    const slots = (p: typeof one) => new Set(p.meta.filter((_, i) => i % 4 === 2)), real = slots(one)
    assert.ok(quick.count < one.count * 0.75 && Math.abs(top(quick) - top(one)) <= 6 * d.print.lh); assert.deepEqual(slots(quick), real); assert.equal(one.skip, 1)
  }
  for (const [i, d] of designs.entries()) for (const n of [2, 5]) {
    const one = makePath(d), many = join(d, Array.from({ length: n }, (_, k) => makePart(structuredClone(d), k, n)))
    for (const k of ['pos', 'meta', 'flow', 'layerStart', 'layerTop', 'layerSlot'] as const) assert.deepEqual(many[k], one[k], `design ${i}, ${n} shares: ${k}`)
    const round = (s: object) => JSON.parse(JSON.stringify(s, (_, v) => (typeof v === 'number' ? Number(v.toPrecision(9)) : v)))
    assert.deepEqual(round(many.stats), round(one.stats), `design ${i}, ${n} shares`)
  }
})

test('what is drawn: a lighter copy that keeps the shape, the colours and the numbers, and never passes its limit', () => {
  for (const d of [small(), small(d => { d.shape = { ...presetShape('stool'), height: 60 } }), small(d => { d.color.mode = 'solid'; d.stitch.type = 'plain'; d.stitch.drift = 0; d.pattern.type = 'all' })]) {
    const whole = makePart(d), one = join(d, [whole]), s = gather(d, [0, 1, 2].map(k => thin(makePart(d, k, 3), 0.1))), near = (a: number, b: number) => Math.abs(a - b) <= Math.abs(b) * 1e-6
    whole.seenAt?.forEach(([x, y], i) => { one.pos[3 * i] = x; one.pos[3 * i + 1] = y }) // the two lines of a foot melt into one wall, and are drawn as one
    assert.ok(s.count < one.count); assert.ok(near(s.stats.seconds, one.stats.seconds) && near(s.stats.grams[0], one.stats.grams[0]))
    for (let j = 0; j < one.stats.layers; j++) { // every point left out lies on the line that is drawn
      const a = s.layerStart[j], b = s.layerStart[j + 1] - 1
      for (const [i, q] of [[one.layerStart[j], a], [one.layerStart[j + 1] - 1, b]]) assert.deepEqual([...s.pos.slice(3 * q, 3 * q + 3)], [...one.pos.slice(3 * i, 3 * i + 3)])
      let q = a, last = one.layerStart[j] // the kept points, matched in order
      for (let i = last + 1; i < one.layerStart[j + 1]; i++) {
        if (![0, 1, 2].every(c => one.pos[3 * i + c] === s.pos[3 * q + 3 + c])) continue
        const A = s.pos.subarray(3 * q, 3 * q + 3), v = [0, 1, 2].map(c => s.pos[3 * q + 3 + c] - A[c]), l = v.reduce((n, x) => n + x * x, 0) || 1e-9
        for (let k = last + 1; k < i; k++) {
          const P = one.pos.subarray(3 * k, 3 * k + 3), t = Math.max(0, Math.min(1, v.reduce((n, x, c) => n + x * (P[c] - A[c]), 0) / l)), e = Math.hypot(...v.map((x, c) => A[c] + x * t - P[c]))
          assert.ok(e <= 0.1001, `layer ${j}: ${e} mm off`)
        }
        last = i; q++
      }
      assert.equal(q, Math.max(a, b), `layer ${j}: a drawn point is not on the path`)
    }
    let pos = new Float32Array(), meta = new Uint16Array(); const got = fewer(s, s.count / 3, n => ({ pos: pos = new Float32Array(3 * n), meta: meta = new Uint16Array(4 * n) }))
    const slots = (m: Uint16Array) => new Set(m.filter((_, i) => i % 4 === 2)), top = (p: Float32Array) => p.reduce((a, z, i) => (i % 3 === 2 && z > a ? z : a), 0)
    assert.ok(got.skip === 3 && got.count < s.count * 0.6 && pos.length === 3 * got.count); assert.deepEqual(slots(meta), slots(s.meta)); assert.ok(Math.abs(top(pos) - top(s.pos)) < 3 * d.print.lh + 0.01)
  }
})

test('real plastic: corners turn into curves, long loops hang, short ones barely, and the wall stays up', () => {
  const run = (out: number, material: 'PLA' | 'PETG' = 'PLA') => {
    const d = small(d => { d.shape = { ...presetShape('cylinder'), height: 30, width: 50 }; d.color.mode = 'solid'; d.pattern.type = 'all'; d.stitch.type = 'zigzag'; d.stitch.out = out; d.stitch.count = 30; d.print.material = material })
    const s = gather(d, [thin(makePart(d), 0.02)]), r = settle(s, d.print), top = s.layerTop; let drop = 0, wall = 0, sharp = 0
    for (let j = s.floor; j < top.length; j++) for (let i = r.layerStart[j] + 1; i < r.layerStart[j + 1] - 1; i++) {
      const fell = top[j] - r.pos[3 * i + 2]; drop = Math.max(drop, fell); if (r.meta[4 * i + 3] < 6000) wall = Math.max(wall, fell)
      const [a, b] = [0, 1].map(k => [0, 1].map(c => r.pos[3 * (i + k) + c] - r.pos[3 * (i + k - 1) + c])), turn = Math.abs(Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]))
      if (Math.hypot(...a) > 0.1 && Math.hypot(...b) > 0.1) sharp = Math.max(sharp, turn)
    }
    assert.ok(r.pos.slice(0, 3 * r.count).every(Number.isFinite) && r.layerStart[top.length] === r.count)
    return { drop, wall, sharp }
  }
  const short = run(1), long = run(6), soft = run(6, 'PETG')
  assert.ok(short.drop < 0.6 && long.drop > 1 && long.drop < 3 && soft.drop > long.drop, JSON.stringify({ short, long, soft }))
  assert.ok(short.wall < 0.35 && long.wall < 0.35, JSON.stringify({ short, long })); assert.ok(long.sharp < 1.5, `${long.sharp}`)
})

test('no pits: the nozzle never stops on the wall, and every spot still gets one full line of plastic', () => {
  for (const loops of [1, 2, 3]) {
    const d = small(d => { Object.assign(d.print, { printer: 'n4m', loops }); d.color.mode = 'solid'; Object.assign(d.pattern, { type: 'hearts', size: 14, fade: 0 }); Object.assign(d.stitch, { count: 150, tall: 2, every: 1, drift: 0 }) })
    const path = makePath(d), { pos, meta, flow, layerStart, stats } = path, g = makeGcode(d, path, machine('n4m')), wall = g.slice(g.indexOf(';LAYER:7\n'), g.indexOf(`;LAYER:${stats.layers}\n`))
    assert.ok(stats.spiral && !/ E-/.test(wall) && !/G1 E/.test(wall), `${loops} loops: pulls back inside the wall`)
    for (const j of [20, 40, 60]) { // ten turns each, as every turn starts elsewhere
      const laid = new Float64Array(24) // plastic per 15 degrees of the plain rings
      for (let i = layerStart[j]; i < layerStart[j + 10]; i++) if (meta[4 * i + 2] !== TRAVEL) {
        const l = Math.hypot(pos[3 * i + 3] - pos[3 * i], pos[3 * i + 4] - pos[3 * i + 1])
        for (let q = 0; q < 8; q++) { const x = pos[3 * i] + (pos[3 * i + 3] - pos[3 * i]) * (q + 0.5) / 8, y = pos[3 * i + 1] + (pos[3 * i + 4] - pos[3 * i + 1]) * (q + 0.5) / 8, k = Math.floor((Math.atan2(y, x) / (2 * Math.PI) + 1) * 24) % 24; laid[k] += meta[4 * i + 3] || meta[4 * i + 7] ? NaN : (l * flow[i]) / 8 }
      }
      const want = 10 * loops * Math.PI * d.shape.width / 24, plain = [...laid].filter(Number.isFinite)
      assert.ok(plain.every(x => x > want * 0.88 && x < want * 1.12), `${loops} loops, layer ${j}: ${plain.map(x => (x / want).toFixed(2))}`)
    }
  }
})

test('crowded stitches never ask for more plastic than there is room for', () => {
  for (const count of [230, 180, 60]) {
    const d = small(d => { d.color.mode = 'solid'; d.pattern.type = 'all'; Object.assign(d.print, { lw: 0.8, printer: 'n4m' }); Object.assign(d.stitch, { count, out: 5.5, tall: 1, every: 1, drift: 0.5, width: 0.75 }) })
    const { pos, flow, layerStart } = makePath(d), a = layerStart[80], b = layerStart[81] - 1, from = a, lw = d.print.lw; let laid = 0, far = 0
    for (let i = from; i < b; i++) { far = Math.max(far, Math.hypot(pos[3 * i], pos[3 * i + 1])); laid += Math.hypot(pos[3 * i + 3] - pos[3 * i], pos[3 * i + 4] - pos[3 * i + 1]) * Math.max(flow[i], 0.4) * lw }
    const R = d.shape.width / 2, room = Math.PI * ((far + lw / 2) ** 2 - (R - lw / 2) ** 2)
    assert.ok(laid < room * 1.12, `${count} around: ${(laid / room).toFixed(2)} times the room`)
  }
})

test('pictures lose spots too small to print and scraps at the rim, and keep the rest', () => {
  const w = 100, h = 100, data = new Uint8Array(w * h).fill(255), box = (x: number, y: number, a: number, b: number, k: number) => { for (let j = y; j < y + b; j++) for (let i = x; i < x + a; i++) data[j * w + (i % w)] = k }
  box(20, 20, 40, 40, 0); box(25, 25, 2, 2, 255); box(40, 40, 8, 8, 255); box(90, 50, 20, 20, 0); box(99, 55, 2, 2, 255); box(5, 98, 3, 2, 0); box(70, 90, 10, 10, 0); box(70, 5, 2, 2, 0); box(50, 30, 2, 2, 255); box(52, 32, 2, 2, 255); box(54, 30, 2, 2, 255); box(30, 22, 2, 10, 255); box(34, 49, 3, 3, 110); box(35, 50, 1, 1, 255)
  const { data: got } = mended({ ...defaultDesign().pattern, image: { w, h, data } }, 100, 100)!, at = (x: number, y: number) => got[y * w + x]
  assert.deepEqual([at(25, 25), at(26, 26), at(99, 55), at(0, 56)], [0, 0, 0, 0]); assert.deepEqual([at(50, 30), at(53, 33), at(55, 31)], [0, 0, 0]) // spots that touch
  assert.ok(at(34, 49) < 96 && at(35, 50) < 96 && at(36, 51) < 96) // a soft edge goes with its spot
  assert.deepEqual([at(43, 43), at(5, 99), at(0, 0), at(30, 25)], [255, 255, 255, 255]); assert.deepEqual([at(75, 99), at(71, 6), at(35, 30)], [0, 0, 0])
  assert.equal(data[25 * w + 25], 255) // the saved picture itself stays as it was
})

test('the floor: no gaps, hardly any hops over the logo, and the layer above it closes in the air', () => {
  for (const [lw, width] of [[0.6, 60], [0.8, 90], [0.45, 60]]) {
    const d = small(d => { d.color.mode = 'solid'; Object.assign(d.shape, { width }); Object.assign(d.print, { lw, printer: 'n4m', loops: 2 }) }), { pos, meta, flow, layerStart } = makePath(d), lh = d.print.lh, area = beadArea(lw, lh)
    for (const j of [0, 1, 2, 3]) {
      let hops = 0, laid = 0
      for (let i = layerStart[j]; i < layerStart[j + 1] - 1; i++) {
        if (meta[4 * i + 2] === TRAVEL) { hops++; continue }
        laid += Math.hypot(pos[3 * i + 3] - pos[3 * i], pos[3 * i + 4] - pos[3 * i + 1]) * flow[i] * area
      }
      assert.ok(hops < 45, `${lw} mm line, layer ${j}: ${hops} hops`)
      const full = laid / (Math.PI * (width / 2) ** 2 * lh)
      if (j > 1) assert.ok(full > 0.97 && full < 1.1, `${lw} mm line, layer ${j}: ${full.toFixed(3)} full`)
    }
    // between two long lines side by side over the logo, round as they are in the air
    const a = layerStart[2], b = layerStart[3] - 1; let checked = 0
    for (let i = a + 1; i < b - 2; i++) {
      const [x, y, X, Y] = [pos[3 * i], pos[3 * i + 1], pos[3 * i + 3], pos[3 * i + 4]], l = Math.hypot(X - x, Y - y)
      if (l < width / 2 || meta[4 * i + 2] === TRAVEL || meta[4 * i + 6] === TRAVEL) continue
      const gap = Math.abs((pos[3 * i + 6] - x) * (Y - y) - (pos[3 * i + 7] - y) * (X - x)) / l
      assert.ok(gap <= 2 * Math.sqrt((flow[i] * area) / Math.PI) + 1e-3, `lines ${gap} mm apart over the logo`); checked++
    }
    assert.ok(checked > 20)
  }
})

test('each colour comes from the place it is loaded in, with the heat of its own filament', () => {
  for (const id of ['u1', 'a1', 'p1s'] as const) {
    const d = small(d => { Object.assign(d.print, setup(d.print, id, 'PLA')); d.color.mode = 'stripes'; d.color.stripes = [{ slot: 0, h: 8 }, { slot: 1, h: 100 }] })
    d.print.at = [2, 0, 1, 3]; d.print.types = [null, 'PETG', null, null]
    const path = makePath(d), g = makeGcode(d, path, machine(id)), [before, after] = [g.slice(0, g.indexOf(';LAYER:1\n')), g.slice(g.indexOf(';LAYER:1\n'))], hot = heat(id, 'PETG')
    assert.equal(path.layerSlot[0], 0)
    const start = id === 'u1' ? /^T(\d)$/gm : /^M620 S(\d)A?/gm
    assert.ok([...before.matchAll(start)].every(m => m[1] === '2') && start.test(before), `${id} starts from place 3`)
    assert.deepEqual([...after.matchAll(/^T(\d)$/gm)].map(m => m[1]), ['0'], `${id} changes to place 1`)
    assert.match(after, new RegExp(id === 'u1' ? `^M109 S${hot.nozzle} T0$` : `^M109 S${hot.nozzle}\\b`, 'm'))
    const c = d.color.palette.map(c => c.toUpperCase())
    assert.ok(g.includes(`; filament_colour = ${[c[1], c[2], c[0], c[3]].join(';')}\n; filament_type = PETG;PLA;PLA;PLA\n`))
    assert.ok(path.stats.speed <= hot.flow / beadArea(d.print.lw, d.print.lh) + 1e-9 && path.stats.warnings.some(w => /PLA and PETG/.test(w.text)))
    assert.deepEqual(fromJSON(JSON.parse(JSON.stringify(toJSON(d)))).print, d.print)
  }
  assert.deepEqual(fromJSON({ ...toJSON(defaultDesign()), print: { ...defaultDesign().print, at: [0, 0, 1, 9], types: 'x' } }).print, defaultDesign().print)
})

test('a design takes on the loaded filaments, each colour the one most like it', () => {
  const loaded = [{ color: '#ffffff', type: 'PLA' }, { color: '#cc2222', type: 'PETG' }, { color: '#1f5a3a', type: 'PETG' }, { color: '#111111', type: 'PLA' }] as const
  const d = defaultDesign(); Object.assign(d.color, { mode: 'duet', a: 0, b: 2, palette: ['#c0392b', '#000000', '#4d8a5c', '#eeeeee'] })
  const m = match(d, [...loaded])
  assert.deepEqual([m.color.palette, m.print.at], [['#cc2222', '#111111', '#1f5a3a', '#ffffff'], [1, 3, 2, 0]])
  assert.deepEqual(places(m), loaded)
  assert.deepEqual([m.print.material, m.print.nozzle], ['PETG', heat('u1', 'PETG').nozzle]) // both printed colours are PETG
  // two shades of one colour still go to two places, and the printed ones choose first
  Object.assign(d.color, { palette: ['#d02020', '#c82424', '#c02828', '#cc2222'] })
  const q = match(d, [...loaded]); assert.equal(new Set(q.print.at).size, 4); assert.ok([q.print.at[0], q.print.at[2]].includes(1))
  assert.deepEqual(match(q, [...loaded]), q)
})

test('colours changed in the design leave the loaded filaments alone, and the print keeps to those', () => {
  const loaded = [{ color: '#ffffff', type: 'PLA' }, { color: '#cc2222', type: 'PETG' }, { color: '#1f5a3a', type: 'PLA' }, { color: '#111111', type: 'PLA' }] as Parameters<typeof match>[1]
  const d = match(small(d => { d.color.mode = 'stripes' }), loaded); assert.ok(inStep(d, loaded) && wear(d, loaded) === d)
  const other = { ...d, color: { ...d.color, palette: ['#123456', '#654321', '#abcdef', '#fedcba'] } }
  assert.ok(!inStep(other, loaded)); assert.deepEqual(dyed(other, loaded), d)
  assert.match(makeGcode(dyed(other, loaded), makePath(other), machine('u1')), /^; filament_colour = #FFFFFF;#CC2222;#1F5A3A;#111111$/m)
  // a design with other types gets those of its places
  assert.deepEqual(places(wear({ ...other, print: { ...other.print, material: 'TPU', types: [null, null, null, null] } }, loaded)).map(s => s.type), loaded.map(s => s.type))
})

test('placing: a tap finds the element under it, on any copy, and a new base shape keeps as many as fit', () => {
  const s: Shape = { ...presetShape('cylinder'), parts: [{ ...newPart('horn', 0.1, 0.5), around: 4 }, newPart('star', 0.6, 0.3)] }, r = s.width / 2
  assert.equal(touched(s, 0.6, 0.3, r), 1); assert.equal(touched(s, 0.35, 0.5, r), 0); assert.equal(touched(s, 0.98, 0.95, r), -1)
  assert.equal(touched(s, 1.1, 0.5, r), 0, 'the same place one turn on')
  const twice = refit(s, { ...s, width: s.width * 2 }); assert.equal(twice.parts[0].around, 8); assert.equal(twice.parts[1].around, 1)
  assert.deepEqual(refit(s, s).parts, s.parts)
})

test('raised parts in colour: the first colour comes out on them, the second on the wall between', () => {
  const d = defaultDesign(); d.shape = { ...presetShape('cylinder'), height: 80, parts: [{ ...newPart('ball', 0.25, 0.5), size: 40 }] }
  Object.assign(d.stitch, { type: 'bead', count: 100, out: 1.1, tall: 1, drift: 0, both: true }); d.pattern.type = 'all'; Object.assign(d.color, { mode: 'duet', raise: true })
  const p = makePath(d), out = [0, 1].map(() => [0, 0]) // furthest out, by colour, on the ball and opposite it
  for (let i = 0; i < p.count; i++) {
    const slot = p.meta[4 * i + 2], u = p.meta[4 * i] / 65535, v = p.meta[4 * i + 1] / 65535
    if (slot < 2 && p.meta[4 * i + 1] !== 65535 && Math.abs(v - 0.5) < 0.04) for (const [k, at] of [0.25, 0.75].entries()) if (Math.abs(u - at) < 0.04) out[k][slot] = Math.max(out[k][slot], p.meta[4 * i + 3])
  }
  const [a, b] = [d.color.a, d.color.b]
  assert.ok(out[0][a] > 60000 && out[0][b] < 6000, `on it ${out[0]}`); assert.ok(out[1][b] > 60000 && out[1][a] < 6000, `beside it ${out[1]}`)
})

test('every filament: safe heat on every printer, its own top speed, saved by name', () => {
  for (const m of KINDS) for (const id of Object.keys(PRINTERS) as (keyof typeof PRINTERS)[]) {
    const h = heat(id, m), x = MATERIALS[m]; assert.ok(h.nozzle >= x.coolest && h.nozzle <= x.hottest && h.bed <= 90 && h.flow <= 15, `${m} on ${id}`)
    assert.ok(['PLA', 'PETG', 'PETG-CF', 'TPU'].includes(plainName(m)))
  }
  assert.deepEqual([heat('p1s', 'Matte').bed, heat('u1', 'Rainbow').flow], [55, heat('u1', 'Silk').flow])
  const d = small(d => { d.color.mode = 'duet'; d.print.lw = 0.4; d.print.lh = 0.1; Object.assign(d.print, setup(d.print, 'u1', 'PLA'), { lw: 0.4, lh: 0.1 }); d.print.types = [null, 'TriSilk', 'Glow', 'Wood'] })
  const path = makePath(d), back = fromJSON(toJSON({ ...d, print: { ...d.print, machines: { 'u1.Glow.flow': 9, 'u1.Nothing.flow': 9 } } }))
  assert.ok(path.stats.speed <= 100); assert.deepEqual(back.print.types, d.print.types); assert.deepEqual(back.print.machines, { 'u1.Glow.flow': 9 })
  assert.match(makeGcode(d, path, machine('u1')), /filament_type = PLA;PLA;PLA;PLA/)
  assert.ok(makePath({ ...d, print: { ...d.print, material: 'Stone', tip: 0.2 } }).stats.warnings.filter(w => /PLA Stone/.test(w.text)).length === 2)
})

test('the test print: half an hour at most on every printer, nothing refused, every zone different, in the filaments that are set', () => {
  for (const id of Object.keys(PRINTERS) as (keyof typeof PRINTERS)[]) for (const m of ['PLA', 'Silk', 'PETGClear'] as const) {
    const now = small(d => { d.color.a = 2; d.color.b = 2 }); Object.assign(now.print, setup(now.print, id, m))
    const d = testPiece(now), s = makePath(d).stats; assert.ok(s.seconds < 1800, `${id} ${m} ${s.seconds / 60}`); assert.ok(s.logo && !s.warnings.some(w => w.level === 'stop'))
    assert.ok(s.spiral && s.changes === 0 && s.grams[2] > 0)
  }
  assert.ok(ZONES.every((z, i) => !i || z.type !== ZONES[i - 1].type)); assert.equal(testPiece(small()).print.printer, small().print.printer)
})

test('a wall gets as much plastic as there is room for, also where its turns run past a full round', () => {
  for (const loops of [1, 2, 3]) {
    const d = small(d => { d.color.mode = 'solid'; d.stitch.type = 'plain'; d.pattern.type = 'all'; d.shape = { ...presetShape('cylinder'), height: 40, width: 60 }; Object.assign(d.print, { loops, tower: false }) }), p = makePath(d); let laid = 0, room = 0
    for (let j = 20; j < 110; j++) {
      const out = new Set<number>()
      for (let i = p.layerStart[j]; i + 1 < p.layerStart[j + 1]; i++) {
        const [x, y, , X, Y] = p.pos.subarray(3 * i); if (p.meta[4 * i + 2] !== TRAVEL) laid += Math.hypot(X - x, Y - y) * p.flow[i]
        const r = Math.hypot(x, y); if (![...out].some(o => Math.abs(o - r) < 0.3)) out.add(r)
      }
      for (const r of out) room += 2 * Math.PI * r
    }
    assert.ok(Math.abs(laid / room - 1) < 0.012, `${loops} loops: ${laid / room}`)
  }
})

test('the extremes print reaches out 2 to 10 mm, in under half an hour, and only test prints carry the test mark', () => {
  for (const id of ['u1', 'n4m', 'a1', 'p1s'] as const) {
    const now = small(); Object.assign(now.print, setup(now.print, id, 'PLA')); const d = extremePiece(now), p = makePath(d), far = [0, 0, 0, 0, 0]
    assert.ok(p.stats.seconds < 1830 && !p.stats.warnings.some(w => w.level === 'stop'), `${id} ${p.stats.seconds / 60}`)
    const j = p.layerTop.findIndex(z => z > 29.2); for (let i = p.layerStart[j]; i < p.layerStart[j + 1]; i++) { const f = ((Math.atan2(p.pos[3 * i + 1], p.pos[3 * i]) / (2 * Math.PI) + 1) % 1) * 5, k = Math.floor(f) % 5; if (f - k > 0.15 && f - k < 0.65) far[k] = Math.max(far[k], Math.hypot(p.pos[3 * i], p.pos[3 * i + 1]) - 21) }
    far.forEach((v, k) => assert.ok(Math.abs(v - 2 * (k + 1)) < 0.4, `${far}`))
    assert.equal(fromJSON(JSON.parse(JSON.stringify(toJSON(d)))).trial, true)
  }
  const one = LOOK_GROUPS[0].items[0]; assert.equal(openLook(one, testPiece(small())).trial, undefined); assert.equal(defaultDesign().trial, undefined)
})

test('no join shows: a plain layer closes with a scarf that is full all the way round, and joins between stitches never stack into a slit', () => {
  for (const make of [testPiece, extremePiece]) for (const id of ['u1', 'n4m'] as const) {
    const now = small(); Object.assign(now.print, setup(now.print, id, 'PLA')); const d = make(now); d.shape.parts = []; d.stitch.lift = 0; d.print.loops = 2; const p = makePath(d), lw = d.print.lw, A = 720
    let open = new Uint8Array(A), scarfs = 0
    for (let j = 6; j < p.stats.layers; j++) {
      const full = new Float64Array(A), seen = new Uint8Array(A), wall = profile(d.shape, (p.layerTop[j] + p.layerTop[j - 1]) / 2 / d.shape.height); let plain = true
      for (let i = p.layerStart[j]; i < p.layerStart[j + 1] - 1; i++) {
        if (p.meta[4 * i + 2] === TRAVEL || p.meta[4 * i + 1] === 65535) continue
        const [x, y, X, Y] = [p.pos[3 * i], p.pos[3 * i + 1], p.pos[3 * i + 3], p.pos[3 * i + 4]], n = Math.ceil(Math.hypot(X - x, Y - y) / 0.02)
        if (Math.hypot(x, y) > wall + 0.3) plain = false
        for (let q = 0; q < n; q++) { const u = x + ((X - x) * (q + 0.5)) / n, v = y + ((Y - y) * (q + 0.5)) / n, a = Math.floor(((Math.atan2(v, u) / (2 * Math.PI) + 1) % 1) * A), r = Math.hypot(u, v); if (p.flow[i] > 0.2) seen[a] = 1; if (r > wall - lw / 2) full[a] += (Math.hypot(X - x, Y - y) / n) * p.flow[i] }
      }
      const now = seen.map((v, a) => v ? 0 : 1 + Math.max(open[a], open[(a + 1) % A], open[(a + A - 1) % A])); assert.ok(Math.max(...now) < 2, `${d.name} ${id}: a slit at layer ${j}`); open = now
      if (!plain || p.stats.changes && p.layerSlot[j] !== p.layerSlot[j - 1]) continue
      // over a stretch as long as a nozzle hole and a half, the outer line is as full as anywhere else
      const each = (2 * Math.PI * wall) / A, sums = Array.from(full, (_, a) => { let t = 0; for (let k = 0; k < 6; k++) t += full[(a + k) % A]; return t / 6 / each }), mid = [...sums].sort((a, b) => a - b)[A / 2]
      scarfs++; assert.ok(Math.min(...sums) > 0.94 * mid && Math.max(...sums) < 1.06 * mid, `${d.name} ${id} layer ${j}: ${Math.min(...sums) / mid} to ${Math.max(...sums) / mid}`)
    }
    assert.ok(scarfs > 15, `${scarfs}`)
  }
})
test('with a loop inside the extremes print hardly ever stops, its scarfs never stand in a column, and it is drawn as thin as it prints', () => {
  const d = extremePiece(small(d => { d.print.printer = 'u1' })); d.print.loops = 2; const part = makePart(d), p = join(d, [part]), s = gather(d, [thin(makePart(d), 0.05)]), L = p.stats.layers, starts: number[] = []; let stops = 0
  for (let j = 6; j < L; j++) {
    if (p.meta[4 * p.layerStart[j] - 2] === TRAVEL) stops++
    let i = p.layerStart[j]; while (Math.hypot(p.pos[3 * i], p.pos[3 * i + 1]) < 20.6) i++
    if (part.low!.has(i)) starts[j] = Math.atan2(p.pos[3 * i + 1], p.pos[3 * i]) * 21
  }
  assert.ok(stops < 0.3 * L, `${stops} stops in ${L} layers`)
  const plain = starts.filter((_, j) => p.layerTop[j] > 30); assert.ok(plain.length > 40)
  for (const a of plain) { const same = plain.filter(b => Math.abs(a - b) < 1).length; assert.ok(same < 0.2 * plain.length, `${same} of ${plain.length} scarfs start at one place`) }
  const tones = new Set(Array.from(s.meta.filter((_, i) => i % 4 === 2), v => v === TRAVEL ? 0 : v >> 8)); assert.ok(tones.size > 10 && Math.max(...tones) <= 200)
  assert.ok(p.meta.every((v, i) => i % 4 !== 2 || v < 4 || v === TRAVEL)) // the print itself only knows colours
})
test('test prints are one line from floor to rim, with a closed wall behind every stitch', () => {
  for (const make of [testPiece, extremePiece]) {
    const now = small(); Object.assign(now.print, setup(now.print, 'u1', 'Silk')); const d = make(now); d.shape.parts = []; d.stitch.lift = 0; const part = makePart(d), p = join(d, [part]), lw = d.print.lw, A = 360, wall = (j: number) => profile(d.shape, p.layerTop[j] / d.shape.height); let patches = 0
    for (let j = 6; j < p.stats.layers - 1; j++) {
      const shut = new Uint8Array(A)
      for (let i = p.layerStart[j]; i < p.layerStart[j + 1]; i++) {
        assert.notEqual(p.meta[4 * i + 2], TRAVEL, `${d.name}: a stop in layer ${j}`)
        const at = (q: number) => [p.pos[3 * q], p.pos[3 * q + 1]], [x, y] = at(i), [X, Y] = at(i + 1), n = Math.ceil(Math.hypot(X - x, Y - y) / 0.1)
        for (let q = 0; q <= n; q++) { const u = x + ((X - x) * q) / n, v = y + ((Y - y) * q) / n, a = Math.floor(((Math.atan2(v, u) / (2 * Math.PI) + 1) % 1) * A); if (Math.abs(Math.hypot(u, v) - wall(j)) < lw / 2) shut[a] = 1 }
        if (part.seenAt!.has(i)) patches++
      }
      assert.ok(shut.every(Boolean), `${d.name}: the wall is open in layer ${j}`)
    }
    assert.ok(patches > 500)
  }
})
test('a long stitch stands on the one below and holds on to the wall with a foot', () => {
  const d = extremePiece(small(d => { d.print.printer = 'u1' })), p = makePath(d), at = (i: number) => [p.pos[3 * i], p.pos[3 * i + 1]]; let far = 0, before: number[] = []
  for (let j = p.layerTop.findIndex(z => z > 5.2); p.layerTop[j] < 11; j++) {
    const top: number[] = []; let foot = 0
    for (let i = p.layerStart[j]; i < p.layerStart[j + 1]; i++) { const [x, y] = at(i), r = Math.hypot(x, y), a = Math.round(((Math.atan2(y, x) / (2 * Math.PI) + 1) % 1) * 145); if (r < 40) top[a] = Math.max(top[a] ?? 0, r - 21); if (i && r > 20.7 && r < 20.98 && Math.hypot(...at(i - 1)) < 20.98) foot++ }
    top.forEach((v, a) => { if (before.length) assert.ok(v < Math.max(before[a] ?? 0, before[a - 1] ?? 0, before[a + 1] ?? 0) + d.print.lw + 0.1, `layer ${j}: ${v} over ${before[a]}`) }); before = top; far = Math.max(far, ...top.filter(Boolean)); assert.ok(foot > 10 || Math.max(...top.filter(Boolean)) < 1.6, `layer ${j} has ${foot} feet`)
  }
  assert.ok(far > 9.5, `${far}`)
})
