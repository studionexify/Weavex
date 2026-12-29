import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { strToU8, zipSync } from 'fflate'
import { type Design, defaultDesign, freshCandle } from '../src/engine/design.ts'
import { TRAVEL } from '../src/engine/bead.ts'
import { makePath } from '../src/engine/path.ts'
import { plain, numbers, readProfiles, variants } from '../src/engine/variants.ts'
import { type Order, build, orders, resized } from '../src/engine/versions.ts'
import { type Pack, type Version, decode, encode, readPack, readPath } from '../src/stitcher/pack.ts'
import { HEAT, PRINTERS } from '../src/stitcher/printers.ts'
import { type Choice, measure, nameOf, plan, stitch, suit } from '../src/stitcher/stitch.ts'

const small = (f: (d: Design) => void = () => {}) => { const d = structuredClone(defaultDesign()); d.name = 'Test & "vase"'; d.shape.height = 60; d.shape.width = 70; f(d); return d }
const mix = (d: Design, layers: number[][], sizes: number[], mats: Material[]) => sizes.flatMap(k => layers.flatMap(([tip, lh]) => mats.map(material => ({ k, tall: Math.round(d.shape.height * k), tip, lh, material }))))
const made = (d: Design, o: Order[]) => {
  const files: Record<string, Uint8Array> = {}, versions = o.map(({ design: _, ...v }, i): Version => { const { bytes, ...b } = build(o[i]); files[v.file] = bytes; return { ...v, ...b } })
  return zipSync({ ...files, 'design.json': strToU8(JSON.stringify({ stitcher: 1, name: d.name, colors: d.color.palette, versions })) }, { level: 0 })
}
const choose = (id: string, x: Partial<Choice> = {}): Choice => { const printer = PRINTERS.find(p => p.id === id)!; const [nozzle, bed] = printer.heat.PLA!; return { printer, material: 'PLA', nozzle, bed, at: [0, 1, 2, 3], loaded: ['#aa2233', '#ffffff', '#22aa44', '#112233'], types: [null, null, null, null], shift: [0, 0], ...x } }

const duet = small(), zip = made(duet, orders(duet, mix(duet, [[0.4, 0.3]], [1], ['PLA', 'PETG']))), pack = readPack(zip), path = readPath(zip, pack.versions[0].file)

test('a path comes out of the package as it went in', () => {
  const real = makePath({ ...duet, print: { ...duet.print, tip: 0.4, lh: 0.3, printer: 'u1', speed: 1e4, flow: 1e6 } }), back = decode(encode(real))
  assert.deepEqual([...back.layerStart], [...real.layerStart]); assert.deepEqual([...back.layerSlot], [...real.layerSlot])
  for (let i = 0; i < real.flow.length; i++) {
    for (let k = 0; k < 3; k++) assert.ok(Math.abs(back.pos[3 * i + k] - real.pos[3 * i + k]) < 0.0012)
    assert.equal(back.meta[4 * i + 2], real.meta[4 * i + 2]); assert.ok(Math.abs(back.flow[i] - real.flow[i]) < 0.0002)
    assert.equal(back.meta[4 * i + 1] === 65535, real.meta[4 * i + 1] === 65535)
  }
})

/** Every point printed after the first layer mark, with its filament. */
const read = (g: string) => {
  const at: number[][] = []; let X = 0, Y = 0, Z = 0, E = 0; const from = g.indexOf(';LAYER:1\n')
  for (const l of g.slice(from).split('\n')) { if (!/^G1 /.test(l)) continue; const v = (k: string) => { const m = new RegExp(` ${k}(-?[\\d.]+)`).exec(l); return m && Number(m[1]) }; X = v('X') ?? X; Y = v('Y') ?? Y; Z = v('Z') ?? Z; E = v('E') ?? 0; if (/^G1 X[\d.]+ Y[\d.]+( Z[\d.]+)? E\d/.test(l)) at.push([X, Y, Z, E]) }
  return at
}
for (const pr of PRINTERS) test(`${pr.name}: the whole piece, on the bed, in its own printer code`, () => {
  const one = pr.multi ? [0, 1, 2, 3] : [0, 0, 0, 0], s = measure(suit(path, one, pr.multi)), c = choose(pr.id, { at: one, nozzle: 215, bed: 58, shift: [4, -3] }), p = plan(pack, pack.versions[0], s, c)
  assert.deepEqual(p.stops, []); assert.equal(p.tower, pr.multi)
  const g = stitch(p), points = read(g), [w, d, h] = pr.bed, [ox, oy] = pr.origin
  assert.ok(!/[{}]|\bNaN\b|undefined/.test(g.replace(/^;.*$/gm, '')), 'nothing left to fill in')
  assert.match(g, /M(104|109) S215/); assert.match(g, /M(140|190) S58/)
  for (const [x, y, z, e] of points) assert.ok(x >= ox && y >= oy && x <= ox + w && y <= oy + d && z > 0 && z <= h && e < 5)
  // all plastic of the path is in the file, and none more
  const area = Math.PI * 0.875 ** 2, sum = points.reduce((a, b) => a + b[3], 0) * area, want = p.grams.reduce((a, b) => a + b) / 1.24 * 1000
  assert.ok(Math.abs(sum - want) / want < 0.004, `${sum} against ${want}`)
  // the middle of the piece and tower sits where it was put
  const xs = points.map(q => q[0]), ys = points.map(q => q[1]), mid = (a: number[]) => (a.reduce((m, v) => Math.min(m, v), 1e9) + a.reduce((m, v) => Math.max(m, v), -1e9)) / 2
  assert.ok(Math.abs(mid(xs) - ox - w / 2 - 4) < 0.1 && Math.abs(mid(ys) - oy - d / 2 + 3) < 0.1)
  if (pr.multi) assert.equal((g.slice(g.indexOf(';LAYER:1\n')).match(pr.flavor === 'bambu' ? /^M620 S/gm : /^T\d$/gm) ?? []).length, p.changes + (pr.flavor === 'bambu' ? 1 : 0))
  assert.equal(nameOf(pack, pack.versions[0], c, s.used), `${pr.name}-Test vase-0.4 nozzle-0.3 layer-60mm-PLA${pr.flavor === 'bambu' ? '.gcode.3mf' : '.gcode'}`)
})

test('colours that share a place print as one, without a tower', () => {
  const s = measure(suit(path, [2, 2, 0, 1], true)); assert.equal(s.changes, 0); assert.equal(s.tower, false); assert.deepEqual(s.used, [0])
  const p = plan(pack, pack.versions[0], s, choose('a1', { at: [2, 2, 0, 1] })), g = stitch(p); assert.match(g, /M620 S2A/)
  assert.deepEqual([...p.job.spools.map(x => x.at)].sort(), [0, 1, 2, 3])
})
test('what cannot print is stopped with a reason', () => {
  const v = pack.versions[0], many = measure(suit(path, [0, 1, 2, 3], false)), whole = measure(suit(path, [0, 1, 2, 3], true)), says = (s: typeof many, c: Choice, x = v) => plan(pack, x, s, c).stops.join(' ')
  assert.match(says(many, choose('n4m')), /by hand/); assert.match(says(whole, choose('p1s', { shift: [80, 0] })), /edge/)
  assert.match(says(whole, choose('u1', { nozzle: 290 })), /not safe/); assert.match(says(whole, choose('a1'), { ...v, tip: 1 }), /nozzle/)
  assert.match(says(measure(suit({ ...path, pos: path.pos.map(x => x * 4) }, [0, 1, 2, 3], true)), choose('a1m')), /Too wide.*Too tall/)
  assert.throws(() => stitch(plan(pack, v, many, choose('n4m'))), /by hand/)
  for (const p of PRINTERS) for (const [m, [n, b]] of Object.entries(p.heat)) { const r = HEAT[m as 'PLA']; assert.ok(n >= r.nozzle[0] && n <= r.nozzle[1] && b >= r.bed[0] && b <= r.bed[1], `${p.name} ${m}`) }
})
test('a strange file is refused, never read half', () => {
  assert.throws(() => readPack(strToU8('hello')), /design package/); assert.throws(() => readPack(zipSync({ 'a.txt': strToU8('x') })), /not a design package/)
  const json = (x: object) => zipSync({ 'design.json': strToU8(JSON.stringify({ ...pack, ...x })) })
  assert.throws(() => readPack(json({ versions: [{ ...pack.versions[0], lh: 'thick' }] })), /not a design package/); assert.throws(() => readPack(json({ colors: ['red'] })), /not a design package/); assert.throws(() => readPack(json({ stitcher: 2 })), /newer/)
  const good = encode(path); for (const b of [good.slice(0, 900), new Uint8Array(40), Uint8Array.from(good, (x, i) => i < 4 ? 255 : x)]) assert.throws(() => decode(b), /damaged/)
})
test('a bigger size has more stitches of the same size, and thinner layers keep the height of a stitch', () => {
  const d = small(), big = resized(d, 1.5); assert.equal(big.stitch.count, d.stitch.count * 1.5); assert.equal(big.stitch.out, d.stitch.out); assert.equal(big.shape.width, 105)
  const o = orders(small(d => { d.stitch.tall = 3 }), mix(small(d => { d.stitch.tall = 3 }), [[0.4, 0.3], [0.6, 0.45]], [1, 1.5], ['PLA'])); assert.equal(o.length, 4); assert.equal(new Set(o.map(x => x.file)).size, 4)
  const back = build(o[2]); assert.ok(decode(back.bytes).flow.length > 1000 && back.steady > 0)
  assert.ok(o.every(x => x.design.shape.height / x.tall > 0.98))
})
test('a design in several pieces brings them all', () => {
  const d = small(d => { d.candle = { ...freshCandle('tealight', true) }; d.shape.width = 120; d.shape.height = 90 }), o = orders(d, mix(d, [[0.4, 0.3]], [1], ['PETG']))
  assert.deepEqual(o.map(x => x.part), ['Piece', 'Seat ring'])
  for (const x of o) { const p = decode(build(x).bytes); assert.ok(p.meta.some((m, i) => i % 4 === 2 && m !== TRAVEL)) }
})

test('the public page never pulls in the design engine', () => {
  const seen = new Set<string>(), walk = (f: string) => {
    if (seen.has(f)) return
    seen.add(f)
    for (const m of readFileSync(f, 'utf8').matchAll(/^(?:import|export)(?! type)[^'\n]*? from '(\.[^']+\.tsx?)/gm)) if (!/^(?:import|export) \{(?:\s*type [^,}]+,?)+\s*\}/.test(m[0])) walk(join(dirname(f), m[1]))
  }
  walk('src/stitcher/main.tsx'); walk('src/stitcher/worker.ts')
  const bad = [...seen].filter(f => /engine\/(shape|stitch|pattern|path|design|presets|worker)\.ts$/.test(f))
  assert.ok(seen.size > 8); assert.deepEqual(bad, [])
})

test('a package offers every combination that can be printed, less the ones switched off', () => {
  const d = small(), o = { ...plain(d), tips: [0.4, 0.8], lhs: [0.2, 0.3, 0.6], sizes: [60, 90], materials: ['PLA', 'PETG'] as Material[] }, all = variants(d, o)
  assert.equal(all.length, 2 * 5 * 2); // 0.4 takes 0.2 and 0.3, 0.8 takes all three
  assert.equal(new Set(all.map(v => v.key)).size, all.length)
})
test('sizes in % follow the design, and a piece made to fit keeps its size', () => {
  const o = { ...plain(small()), unit: '%' as const, sizes: [50, 100, 150] }
  assert.deepEqual(variants(small(), o).map(v => v.tall), [30, 60, 90]); assert.deepEqual(variants(small(d => { d.shape.height = 200 }), o).map(v => v.tall), [100, 200, 300])
  const cup = small(d => { d.candle = { ...freshCandle('tealight', true) }; d.shape.height = 90 }); assert.deepEqual(variants(cup, { ...o, materials: ['PLA', 'PETG'] }).map(v => [v.tall, v.k, v.material]), [[90, 1, 'PETG']])
})
test('materials share one file, and only those left on are offered', () => {
  const d = small(), all = variants(d, { ...plain(d), sizes: [60, 90], materials: ['PLA', 'PETG'] }), o = orders(d, all.filter(v => !(v.tall === 90 && v.material === 'PLA')))
  assert.deepEqual(o.map(x => [x.tall, x.materials]), [[60, ['PLA', 'PETG']], [90, ['PETG']]]); assert.equal(o[1].design.shape.height, 90)
})
test('typed values and kept profiles are cleaned up', () => {
  assert.deepEqual(numbers('0.3, 0.2 0.2;9 x', [0.06, 0.8], false), [0.2, 0.3]); assert.deepEqual(numbers('', [1, 2], true), [])
  assert.deepEqual(readProfiles('junk'), []); assert.deepEqual(readProfiles([{ name: ' ' }, null, { name: 'Shop', offer: { tips: [0.4, 'x'], lhs: [5], sizes: [100], unit: '%', materials: ['PLA', 'Clay'], off: [3, 'a'] } }]), [{ name: 'Shop', offer: { tips: [0.4], lhs: [0.8], sizes: [100], unit: '%', materials: ['PLA'], off: ['a'] } }])
})

test('each place takes its own filament, of those the seller allows and that stick to the main one', () => {
  const zip = made(duet, orders(duet, mix(duet, [[0.4, 0.3]], [1], ['PLA', 'Silk', 'Wood', 'PETG']))), pack = readPack(zip), v = pack.versions[0], s = measure(suit(readPath(zip, v.file), [0, 1, 2, 3], true))
  const c = choose('u1', { types: ['Silk', 'PETG', 'Wood', null] }), p = plan(pack, v, s, c), only = plan(pack, v, s, choose('u1')), g = stitch(p), by = (i: number) => p.job.spools[i]
  assert.deepEqual([by(0).type, by(1).type, by(0).nozzle], ['Silk', 'PLA', 230]) // PETG would split off
  assert.match(g, /S230/); assert.ok(p.path.stats.speed <= only.path.stats.speed && p.grams[0] > only.grams[0])
  assert.match(nameOf(pack, v, c, s.used), /PLA Silk and PLA/)
})
