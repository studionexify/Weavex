import { test } from 'node:test'
import assert from 'node:assert/strict'
import { type Design, type Insert, FLAME_GAP, defaultDesign, freshCandle, presetShape } from '../src/engine/design.ts'
import { GRIP, fitTo, glassOf, seat, verdict } from '../src/engine/candle.ts'
import { makePath } from '../src/engine/path.ts'
import { fromJSON, toJSON } from '../src/engine/project.ts'

const holder = (preset: string, insert: Insert, flame: boolean, material: 'PLA' | 'PETG' = 'PETG'): Design => {
  const b = defaultDesign(), c = freshCandle(insert, flame), d = { ...b, section: 'candle' as const, shape: presetShape(preset), candle: c, print: { ...b.print, material, loops: 2 } }
  return { ...d, glass: glassOf(d, c) }
}
const stops = (d: Design) => makePath(d).stats.warnings.filter(w => w.level === 'stop').length

test('a burning glass keeps its air gap, and fitting the piece makes it hold the glass', () => {
  const d = holder('votive', 'votive', true)
  assert.equal(d.glass.gap, FLAME_GAP)
  const f = fitTo(d, d.candle!), free = makePath(f).stats.glass!
  assert.ok(free >= d.candle!.width && free < d.candle!.width + 2, `free ${free}`)
  assert.ok(verdict(f, f.candle!, free).ok)
  assert.equal(stops(f), 0)
})

test('a real flame is refused in PLA, and an LED tealight cannot be lit', () => {
  const d = holder('votive', 'votive', true, 'PLA')
  assert.equal(verdict(d, d.candle!, 70).ok, false)
  assert.equal(freshCandle('ledtea', true).flame, false)
})

test('a candlestick neck grips a taper: neither too tight nor too loose', () => {
  const d = holder('candlestick', 'taper', true), f = fitTo(d, d.candle!), free = makePath(f).stats.glass!
  assert.ok(free >= 22 + GRIP[0] && free <= 22 + GRIP[1], `free ${free}`)
  assert.equal(verdict(f, f.candle!, 22 + GRIP[1] + 1).ok, false)
  assert.equal(verdict(f, f.candle!, 22).ok, false)
})

test('the seat ring holds the glass with play, passes the opening, and prints whole', () => {
  const d = fitTo(holder('storm', 'pillar', true), freshCandle('pillar', true)), r = seat(d, d.candle!)!
  assert.ok(r, 'a seat ring')
  const inner = r.shape.width - 2 * r.print.loops * r.print.lw * 0.92
  assert.ok(inner >= d.candle!.width - 0.01 && r.shape.width <= makePath(d).stats.glass! + 2 * FLAME_GAP, `${inner} ${r.shape.width}`)
  assert.equal(stops(r), 0)
  assert.ok(makePath(r).stats.logo > 0)
})

test('a candle holder comes back from a saved file just as it was', () => {
  const d = holder('tealight', 'tealight', true)
  assert.deepEqual(fromJSON(toJSON(d)).candle, d.candle)
})
