// Stlnex: new designs out of one. vary() changes a design as far as asked, mix() goes from one design to another, motif() draws a pattern.
import { PALETTES } from '../engine/surprise.ts'
import { type Blend, type Deform, type DeformType, type Model, type PaintMode, type Section, type Texture, type TextureType, type Where, ACCENTS, DEFORMS, HOLED, MOST_LAYERS, OPENS, ROUND, TEXTURES, TILE, freshDeform, freshSection, freshTexture, freshWhere } from './model.ts'
import { rand } from './fields.ts'
import { outlineAt } from './mesh.ts'

export const PARTS = { shape: 'Shape', deform: 'Deform', texture: 'Texture', colour: 'Colour' } as const
export type Part = keyof typeof PARTS

/** Outlines from foot to rim, as fractions of the width. */
export const OUTLINES: Record<string, number[]> = {
  Drop: [0.7, 0.95, 1, 0.86, 0.6, 0.4, 0.32], Bottle: [0.86, 1, 1, 0.95, 0.5, 0.3, 0.32], Tulip: [0.45, 0.8, 0.96, 0.88, 0.78, 0.84, 1], Hourglass: [1, 0.86, 0.6, 0.48, 0.6, 0.84, 0.98], Barrel: [0.74, 0.92, 1, 1, 1, 0.92, 0.76], Trumpet: [0.5, 0.46, 0.46, 0.5, 0.6, 0.78, 1],
  Moon: [0.4, 0.86, 1, 1, 0.92, 0.7, 0.42], Column: [1, 1, 1, 1, 1, 1, 1], Amphora: [0.42, 0.72, 0.96, 1, 0.74, 0.4, 0.5], Double: [0.72, 1, 0.8, 0.52, 0.7, 0.82, 0.6], Cone: [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.42], Beads: [0.7, 1, 0.66, 0.92, 0.6, 0.82, 0.55],
}
const around = (f: (x: number) => number) => ROUND.map((_, i) => Math.round(f((i / 12) * 2 * Math.PI) * 100) / 100)
/** Cross-sections drawn once and repeated round the piece. */
export const RINGS: Record<string, { ring: number[]; repeat: number }> = {
  Round: { ring: ROUND, repeat: 1 }, Oval: { ring: around(a => 0.86 + 0.14 * Math.cos(2 * a)), repeat: 1 }, Peanut: { ring: around(a => 0.8 + 0.2 * Math.cos(2 * a) + 0.05 * Math.cos(4 * a)), repeat: 1 }, Pebble: { ring: around(a => 0.88 + 0.08 * Math.cos(a + 1) + 0.06 * Math.sin(2 * a) + 0.03 * Math.cos(3 * a)), repeat: 1 },
  Heart: { ring: [0.6, 0.86, 1, 0.96, 0.86, 0.84, 0.9, 0.84, 0.86, 0.96, 1, 0.86], repeat: 1 }, Clover: { ring: around(a => 0.82 + 0.18 * Math.cos(a)), repeat: 3 }, Flower: { ring: around(a => 0.88 + 0.12 * Math.cos(a)), repeat: 6 }, Star: { ring: [1, 0.9, 0.82, 0.76, 0.7, 0.67, 0.65, 0.67, 0.7, 0.76, 0.82, 0.9], repeat: 5 },
  Gear: { ring: [1, 1, 1, 0.99, 0.94, 0.89, 0.88, 0.88, 0.88, 0.89, 0.94, 0.99], repeat: 12 }, Petals: { ring: [0.78, 0.9, 0.96, 0.99, 1, 1, 1, 1, 1, 0.99, 0.96, 0.9], repeat: 7 }, Blades: { ring: [1, 0.98, 0.96, 0.94, 0.92, 0.9, 0.88, 0.86, 0.84, 0.82, 0.8, 0.86], repeat: 8 }, Cross: { ring: [1, 0.98, 0.9, 0.76, 0.68, 0.64, 0.63, 0.64, 0.68, 0.76, 0.9, 0.98], repeat: 4 },
}

/** Cross-sections from numbers, ready to start from. */
export const SECTION_LOOKS: Record<string, Partial<Section>> = {
  Star: { type: 'points', n: 5, depth: 0.45, pinch: -0.8 }, Cusps: { type: 'points', n: 4, depth: 0.5, pinch: -1 }, 'Figure eight': { type: 'points', n: 2, depth: 0.4, pinch: 1, aspect: 0.75 }, Clover: { type: 'points', n: 3, depth: 0.35, pinch: 0.6 },
  Teardrop: { type: 'points', n: 1, depth: 0.35, pinch: -0.6 }, Pinwheel: { type: 'points', n: 6, depth: 0.3, pinch: 0, skew: 0.7 }, Ribbon: { type: 'points', n: 2, depth: 0.05, pinch: 0, aspect: 0.45 }, Lobes: { type: 'points', n: 7, depth: 0.2, pinch: 0.8 },
  Blades: { type: 'blades', n: 4, depth: 0.6, pinch: -0.5 }, Fluted: { type: 'blades', n: 14, depth: 0.1, pinch: 0.4 }, Ratchet: { type: 'blades', n: 9, depth: 0.25, pinch: 0.2, skew: 0.8 },
  Squircle: { type: 'super', n: 4, n1: 4, n2: 4, n3: 4, depth: 0.85 }, 'Soft star': { type: 'super', n: 5, n1: 2, n2: 7, n3: 7, depth: 0.85 }, Bloom: { type: 'super', n: 6, n1: 1, n2: 7, n3: 8, depth: 0.85 }, 'Round triangle': { type: 'super', n: 3, n1: 4.5, n2: 10, n3: 10, depth: 0.85 },
}

/** A drawing of a few dots, rings and strokes, mirrored so that it joins up on every side. The same seed always draws the same. For holes there are only dots, so that no piece of wall is left hanging inside a ring. */
export function motif(seed: number, holes = false) {
  let k = 0; const r = () => rand(++k, seed, 91), n = 2 + Math.floor(r() * 3), eight = r() < 0.6
  const marks = Array.from({ length: n }, () => { const kind = holes ? 0 : Math.floor(r() * 3), x = r(), y = r(), s = 0.12 + 0.3 * r(), a = r() * Math.PI, w = 0.07 + 0.07 * r(); return (X: number, Y: number) => kind === 0 ? s * 0.8 - Math.hypot(X - x, Y - y) : kind === 1 ? w - Math.abs(Math.hypot(X - x, Y - y) - s) : w - Math.abs((X - x) * Math.cos(a) + (Y - y) * Math.sin(a)) })
  return Array.from({ length: TILE * TILE }, (_, i) => {
    let x = Math.abs(((i % TILE) + 0.5) / TILE - 0.5) * 2, y = Math.abs((Math.floor(i / TILE) + 0.5) / TILE - 0.5) * 2; if (eight && y > x) [x, y] = [y, x]
    return Math.round(9 * Math.min(1, Math.max(0, 0.5 + 9 * Math.max(...marks.map(f => f(x, y))))))
  }).join('')
}

/** Another design from this one. wild 0..1: from a small change to a leap. Only the parts asked for change; the same seed always gives the same. */
export function vary(m: Model, seed: number, wild: number, parts: readonly Part[]): Model {
  let k = 0; const r = () => rand(++k, seed, 17), pick = <T>(l: readonly T[]) => l[Math.floor(r() * l.length)], yes = (p: number) => r() < p, near = (v: number, by: number) => v * (1 + (2 * r() - 1) * by * wild), between = (a: number, b: number) => a + (b - a) * r(), clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
  const graph = () => pick([[0, 0.25, 0.5, 0.75, 1], [1, 0.75, 0.5, 0.25, 0], [0, 0.6, 1, 0.6, 0], [1, 0.5, 0.1, 0.5, 1], [0, 0, 0.3, 0.9, 1], [0.2, 1, 0.3, 1, 0.2], [1, 1, 1, 1, 1]])
  const where = (): Where => { const type = pick(['band', 'fade', 'side', 'spiral', 'spiral', 'patches', 'windows', 'checks'] as const); return { ...freshWhere(), type, at: between(0.3, 0.7), size: between(0.35, 0.65), soft: between(0.1, 0.5), count: type === 'patches' ? Math.round(between(3, 6)) : Math.round(between(2, 7)), up: Math.round(between(2, 5)), turn: pick([-1, -0.5, 0.5, 0.5, 1]), seed: 1 + Math.floor(r() * 98), flip: yes(0.3) } }
  const seedOf = () => 1 + Math.floor(r() * 98), layer = <T extends Deform | Texture>(l: T): T => ({ ...l, where: yes(wild * 0.4) ? where() : l.where, curve: yes(wild * 0.4) ? graph() : l.curve })
  let x: Model = { ...m, name: `${m.name.replace(/ [A-Z0-9]{3,4}$/, '')} ${(seed % 46655 + 46656).toString(36).toUpperCase().slice(-3)}` }

  if (parts.includes('shape')) {
    const to = yes(wild * 0.6) ? pick(Object.values(OUTLINES)) : null, n = 6, phase = r() * 6, far = wild * 0.75
    const pts = Array.from({ length: n + 1 }, (_, i) => { const own = outlineAt(m, i / n), hold = m.kind === 'shade' && i > n - 2 ? 0.1 : 1; return clamp((own + ((to ? to[i] : own) - own) * far * hold) * (1 + 0.28 * wild * hold * Math.sin(phase + i * 1.7) * r()), 0.2, 1.1) })
    x = { ...x, knots: null, pts, height: Math.round(clamp(near(m.height, 0.3), 40, 250)), width: Math.round(clamp(near(m.width, 0.25), 50, 230)) }
    if (yes(wild * 0.55)) { const c = pick(Object.entries(RINGS).filter(([id]) => id !== 'Round')); x = { ...x, sides: 0, ...c[1], repeat: c[1].repeat > 2 ? Math.max(3, c[1].repeat + Math.round(between(-2, 3))) : c[1].repeat, morph: yes(0.45) ? graph() : m.morph } } else if (yes(wild * 0.25)) x = { ...x, sides: pick([3, 4, 5, 6, 8]), soft: between(0.1, 0.7), ring: ROUND }
    if (yes(wild * 0.5)) { const s = pick(Object.values(SECTION_LOOKS)); x = { ...x, ring: ROUND, repeat: 1, sides: 0, section: freshSection({ ...s, n: s.type === 'super' || (s.n ?? 4) < 3 ? s.n : Math.max(3, (s.n ?? 4) + Math.round(between(-2, 2))), skew: yes(0.3) ? between(-0.7, 0.7) : s.skew ?? 0, top: yes(0.3), depth2: between(0, 0.5), pinch2: between(-1, 1), skew2: between(-0.6, 0.6), aspect2: between(0.6, 1) }) } }
    else if (yes(wild * 0.3)) x.section = freshSection()
    if (yes(wild * 0.5)) x.twist = Math.round(between(-24, 24)) * 5
    if (yes(wild * 0.3) && m.kind !== 'bowl') x.bend = pick([{ path: [0, 0.06, 0.12, 0.06, 0], turn: 0 }, { path: [0, 0.08, 0, -0.08, 0], turn: 0 }, { path: [0, 0.04, 0.07, 0.09, 0.1], turn: 1 }, { path: [0, 0.02, 0.07, 0.14, 0.2], turn: 0 }])
    if (yes(wild * 0.3) && m.kind !== 'shade') x.rim = pick([{ slant: Math.round(x.height * between(0.08, 0.25)), waves: 0, wave: 0 }, { slant: 0, waves: Math.round(between(2, 6)), wave: Math.round(x.height * between(0.04, 0.12)) }])
  }
  if (parts.includes('deform')) {
    const kinds = (Object.keys(DEFORMS) as DeformType[]).filter(k => k !== 'none'), big = Math.min(1, x.width / 110)
    const fresh = (): Deform => { const type = pick(kinds); return freshDeform({ type, amount: Math.round(between(2.5, 6.5) * big * 2) / 2, count: Math.round(type === 'lattice' || type === 'pores' || type === 'crumple' ? between(3, 6) : between(5, 16)), up: Math.round(between(2, 9)), turn: type === 'lattice' ? 1.3 : pick([0, 0, 0.5, 1, -0.5]), seed: seedOf(), holes: OPENS.includes(type) && yes(0.6) }) }
    let l = m.deforms.map(d => layer(yes(wild * 0.45) ? { ...fresh(), where: d.where, curve: d.curve, blend: d.blend } : { ...d, amount: Math.round(clamp(near(d.amount, 0.7), -10, 12) * 2) / 2, count: Math.round(clamp(near(d.count, 0.6), 3, 30)), up: Math.round(clamp(near(d.up, 0.6), 1, 16)), turn: yes(wild * 0.5) ? pick([0, 0.5, 1, -0.5, -1]) || (d.type === 'lattice' ? 1.2 : 0) : d.turn, seed: yes(wild + 0.2) ? seedOf() : d.seed }))
    if (l.length < 2 && yes(l.length ? wild * 0.35 : 0.35 + wild * 0.5)) l = [...l, { ...layer(fresh()), blend: l.length ? pick<Blend>(['add', 'over', 'cut']) : 'add' }]
    x.deforms = l
    if (yes(wild * 0.4)) x.swirl = Math.round(between(-18, 18)) * 5
    if (yes(wild * 0.25)) x.flow = { amount: Math.round(between(4, 16)), count: Math.round(between(1, 4)) }
  }
  if (parts.includes('texture')) {
    const kinds: TextureType[] = [...(Object.keys(TEXTURES) as TextureType[]).filter(k => k !== 'none'), 'drawn', 'drawn']
    const fresh = (): Texture => { const type = pick(kinds), holes = type !== 'drawn' || yes(0.25); return freshTexture({ type, size: Math.round(type === 'drawn' ? between(18, 45) : between(6, 14)), depth: Math.round(between(0.8, 1.8) * 10) / 10, holes, tile: motif(seed, holes), drop: yes(0.4) }) }
    let l = m.textures.map(d => layer(yes(wild * 0.55) ? { ...fresh(), where: d.where, curve: d.curve } : { ...d, size: Math.round(clamp(near(d.size, 0.6), d.type === 'drawn' ? 12 : 4, 60) * 2) / 2, depth: Math.round(clamp(near(d.depth, 0.5), 0.4, 3) * 10) / 10, tile: d.type === 'drawn' && yes(wild) ? motif(seed, d.holes) : d.tile }))
    if (!l.length && yes(0.3 + wild * 0.4)) l = [layer(fresh())]
    x.textures = l
  }
  if (parts.includes('colour')) {
    const colors = pick(PALETTES).slice(), turn = Math.floor(r() * 4), relief = x.deforms.some(d => d.amount > 1), tips = x.textures.some(t => !HOLED.includes(t.type) && !(t.type === 'drawn' && t.holes))
    const mode = pick<PaintMode>(['solid', 'solid', 'bands', 'gradient', 'stripes', 'spiral', 'speckle', 'area', 'twisted', 'diamonds', 'dither', 'marble', 'zigzag', 'waves', 'dots', 'harlequin', ...(relief ? ['relief', 'relief'] as const : []), ...(tips ? ['tips', 'tips'] as const : [])])
    x.paint = { ...m.paint, colors: [...colors.slice(turn), ...colors.slice(0, turn)], mode, a: 0, b: 1, count: Math.round(between(3, 10)), amount: between(0.35, 0.65), inside: yes(0.3) ? 2 : -1, where: where(), accent: yes(0.3) ? { mode: pick(ACCENTS.filter(k => !['solid', 'relief', 'tips'].includes(k))), c: 2, count: Math.round(between(3, 12)), amount: between(0.3, 0.7) } : { ...m.paint.accent, mode: 'solid' } }
  }
  return x
}

/** A design between two: 0 is a, 1 is b. Sizes and outlines go over smoothly, and the layers of one fade out as those of the other come in. What it is for stays as in a. */
export function mix(a: Model, b: Model, t: number): Model {
  if (t <= 0) return a
  const at = (x: number, y: number) => x + (y - x) * t, all = (x: number[], y: number[]) => x.length === y.length ? x.map((v, i) => at(v, y[i])) : t < 0.5 ? x : y, main = t < 0.5 ? a : b
  // two cross-sections meet in a round one, unless they are alike
  const like = a.sides === b.sides && a.repeat === b.repeat, part = like ? 1 : Math.abs(1 - 2 * t)
  const fade = <T extends Deform | Texture>(l: T[], f: number): T[] => f < 0.03 ? [] : l.map(d => ({ ...d, curve: d.curve.map(c => c * f) })), join = <T extends Deform | Texture>(x: T[], y: T[]) => (t < 0.5 ? [...x, ...y].slice(0, MOST_LAYERS) : [...y, ...x].slice(0, MOST_LAYERS))
  return {
    ...a, name: `${a.name} x ${b.name}`.slice(0, 60), height: Math.round(at(a.height, b.height)), width: Math.round(at(a.width, b.width)),
    pts: a.pts, knots: Array.from({ length: 13 }, (_, i) => ({ z: i / 12, r: Math.round(at(outlineAt(a, i / 12), outlineAt(b, i / 12)) * 1000) / 1000, line: false })),
    sides: main.sides, repeat: main.repeat, section: a.section.type === b.section.type && a.section.n === b.section.n ? { ...main.section, depth: at(a.section.depth, b.section.depth), pinch: at(a.section.pinch, b.section.pinch), skew: at(a.section.skew, b.section.skew), aspect: at(a.section.aspect, b.section.aspect) } : { ...main.section, depth: main.section.depth * part, depth2: main.section.depth2 * part }, soft: like ? at(a.soft, b.soft) : main.soft, ring: like ? all(a.ring, b.ring) : main.ring, morph: like ? all(a.morph, b.morph) : main.morph.map(c => c * part),
    twist: Math.round(at(a.twist, b.twist)), swirl: Math.round(at(a.swirl, b.swirl)), turning: all(a.turning, b.turning), flow: { amount: at(a.flow.amount, b.flow.amount), count: main.flow.count }, bend: { path: all(a.bend.path, b.bend.path), turn: at(a.bend.turn, b.bend.turn) }, organic: at(a.organic, b.organic),
    rim: { slant: Math.round(at(a.rim.slant, b.rim.slant)), waves: main.rim.waves, wave: Math.round(a.rim.waves === b.rim.waves ? at(a.rim.wave, b.rim.wave) : main.rim.wave * Math.abs(1 - 2 * t)) },
    deforms: join(fade(a.deforms, 1 - t), fade(b.deforms, t)), textures: join(fade(a.textures, 1 - t), fade(b.textures, t)), paint: main.paint,
  }
}
