import { type Design, type PatternType, type PuffType, type StitchType, PATTERNS, PATTERN_GROUPS, MOTIONS, PUFFS, PUFF_GROUPS, RISES, SHAPE_GROUPS, STITCHES, defaultDesign, hash, presetShape, takesTurns } from './design.ts'
import { PART_GROUPS, PARTS, newPart } from './parts.ts'
import { logoSpot } from './path.ts'
import { isRaised } from './relief.ts'
import { steepest } from './shape.ts'

export const PALETTES = [
  ['#5f8f7b', '#f3ead2', '#c9472f', '#a89a3c'], ['#2f56b0', '#e9eef7', '#7fa3e0', '#16306e'],
  ['#c2452d', '#fbf4ea', '#ecabaa', '#a59a35'], ['#1f7a4d', '#1c63b7', '#f0d5d9', '#0c4f5c'],
  ['#d63a34', '#f4ede0', '#2b6cb5', '#6d7278'], ['#3b2b4a', '#e8b84a', '#d9685a', '#f2e6d8'],
  ['#e07a3f', '#fdf1e1', '#7a2e3a', '#f2b8a0'], ['#202227', '#efece4', '#9aa39b', '#c78b3b'],
  ['#f4b942', '#e4572e', '#a8285a', '#3d1e6d'], ['#dfe8d8', '#94b49f', '#4f7a6b', '#22403a'], ['#f7d9c4', '#e58f7b', '#8fb8c9', '#30546b'], ['#e9e4f5', '#b39ddb', '#6a5acd', '#f3b6c8'],
]

/** The same number always gives the same design. Printer settings are kept. */
export function surprise(seed: number, now: Design): Design {
  let k = 0
  const r = () => hash(++k, 77, seed), pick = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)], maybe = (p: number, v: () => number, or = 0) => (r() < p ? v() : or)
  const between = (a: number, b: number) => a + (b - a) * r()
  const d = defaultDesign()
  d.name = `Design ${seed}`; d.print = now.print
  const base: string[] = SHAPE_GROUPS.flatMap(g => [...g.items])
  for (let tries = 0; tries < 24; tries++) {
    const s = presetShape(pick(base))
    s.height = Math.round(s.height * between(0.75, 1.1)); s.width = Math.round(s.width * between(0.8, 1.15))
    s.belly = maybe(0.4, () => between(0.05, 0.3)); s.bellyPos = between(0.25, 0.6)
    s.neck = maybe(0.3, () => between(0.05, 0.25)); s.flare = maybe(0.35, () => between(0.05, 0.3))
    s.bulges = maybe(0.25, () => Math.floor(between(2, 5))); s.bulgeDepth = between(0.05, 0.15)
    if (r() < 0.3) { s.lobes = Math.floor(between(3, 9)); s.lobeDepth = between(0.04, 0.14) } else if (r() < 0.25) { s.ribs = Math.floor(between(10, 36)); s.ribDepth = between(1, 3); s.ribTurn = maybe(0.6, () => between(-90, 90)) } else if (r() < 0.2) { s.sides = Math.floor(between(3, 8)); s.soft = between(0.3, 0.6) }
    s.lobeSharp = maybe(0.4, () => between(0.4, 1)); s.lobeFade = maybe(0.4, () => between(-1, 1), s.lobeFade)
    s.swing = maybe(0.2, () => between(8, 28)); s.swingCount = pick([1, 1.5, 2])
    s.twist = maybe(0.4, () => between(-120, 120)); s.sway = maybe(0.15, () => between(0.03, 0.08)); s.organic = maybe(0.2, () => between(0.03, 0.1)); s.seed = seed % 997
    if (r() < 0.12 && s.height > 140) { s.necks = Math.floor(between(2, 4)); s.neckAt = between(0.6, 0.72) }
    if (r() < 0.35 && s.necks < 2 && s.legs < 2) {
      s.puff = pick(PUFF_GROUPS.flatMap(g => g.items as readonly PuffType[]).filter(p => p !== 'none' && p !== 'picture')); Object.assign(s, PUFFS[s.puff].set)
      s.puffOut *= between(0.6, 1.1); s.puffTurn = maybe(0.3, () => between(-0.6, 0.6)); s.puffMix = maybe(0.3, () => between(0.2, 0.8)); s.puffFade = maybe(0.25, () => between(-0.9, 0.9)); s.bulges = s.lobes = s.ribs = 0
    } else if (r() < 0.35 && s.necks < 2 && s.legs < 2) {
      const kind = pick(PART_GROUPS.flatMap(g => g.items)), size = Math.min(PARTS[kind][2] * between(0.8, 1.2), s.height * 0.8), step = size * between(0.75, 1.1)
      const rows = Math.max(1, Math.floor((s.height * 0.9) / step)), around = Math.max(1, Math.round((s.width * Math.PI * 0.9) / (size * between(0.9, 1.6))))
      s.parts = [{ ...newPart(kind, r(), 0.5), size, step, rows, around, out: PARTS[kind][3] * between(0.7, 1.1), mix: maybe(0.35, () => between(0.2, 0.7)), grow: maybe(0.3, () => between(-0.6, 0.6)), flip: r() < 0.3 }]
      s.bulges = s.lobes = s.ribs = 0
    }
    if (steepest(s, 2).angle < 50 && logoSpot({ shape: s, print: now.print }).fits) { d.shape = s; break }
  }
  Object.assign(d.stitch, {
    type: pick<StitchType>(['bead', 'bead', ...STITCHES.map(x => x[0]).filter(x => x !== 'plain' && x !== 'line')]), out: Math.round(between(1, 2.8) * 10) / 10,
    count: Math.round((d.shape.width * between(0.7, 1.15)) / 2) * 2, width: between(0.5, 0.85), drift: pick([0, 0.1, 0.25, 0.5]), every: 1, tall: pick([1, 2, 3, 4]),
    grow: maybe(0.3, () => between(-0.8, 0.8)), swell: maybe(0.25, () => between(0.4, 1)), swellCount: Math.floor(between(1, 5)), jitter: maybe(0.15, () => between(0.2, 0.6)), alt: maybe(0.15, () => between(0.3, 0.8)),
    slant: maybe(0.25, () => between(-1, 1)), ...pick(r() < 0.45 ? MOTIONS : [MOTIONS[0]]).set, ...pick(r() < 0.35 ? RISES : [RISES[0]]).set, flip: r() < 0.5,
  })
  Object.assign(d.pattern, {
    type: pick<PatternType>(PATTERNS.map(x => x[0]).filter(x => x !== 'image')), density: between(0.35, 0.7),
    size: Math.round(between(3, 9)), fade: pick([-0.8, 0, 0, 0.8]), angle: between(-0.6, 0.6), turn: maybe(0.25, () => between(-0.6, 0.6)), also: r() < 0.15 ? pick(['bands', 'spiral', 'fade'] as const) : 'none', how: pick(['cut', 'swap'] as const), seed: seed % 991,
  })
  if (isRaised(d.shape)) { // big forms read best under fine ribs
    Object.assign(d.stitch, { type: 'wave', out: 1.4, width: 0.6, count: Math.round(d.shape.width * 1.3), tall: 1, drift: 0, slant: 0, jitter: 0, alt: 0, swell: 0, grow: 0, hug: maybe(0.25, () => 1), rough: maybe(0.15, () => 1) })
    d.pattern.type = 'all'; d.pattern.also = 'none'
  } else if (r() < 0.2) {
    Object.assign(d.stitch, { type: 'line', extra: between(0.3, 0.8), out: Math.round(now.print.lw * 7) / 10, count: 160, tall: 1, drift: 0 })
    Object.assign(d.pattern, { type: pick<PatternType>(PATTERN_GROUPS[1].items.map(x => x[0])), size: Math.round(between(8, 20)), stretch: between(0.4, 1.2), also: 'none' })
  } else d.stitch.both = r() < 0.35
  d.color.palette = [...pick(PALETTES)]
  d.color.mode = d.pattern.type === 'all' ? pick(['stripes', 'solid', 'blend', 'sunset'] as const) : pick(['duet', 'duet', 'mosaic'] as const)
  d.color.stripes = Array.from({ length: Math.floor(between(3, 6)) }, () => ({ slot: Math.floor(r() * 4), h: Math.round(between(3, 30)) }))
  if (takesTurns(d.color.mode) || d.stitch.drift % 1) d.stitch.fork = 0 // wide cords only hold where each stands on itself
  return d
}
