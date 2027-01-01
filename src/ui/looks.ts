import { type Color, type Design, type Part, type Pattern, type PatternType, type PuffType, type Shape, type Stitch, type Trophy, type Insert, type LampKind, FLAME_SAFE, freshCandle, freshLamp, PATTERNS, PUFFS, SHAPES, STITCHES, defaultDesign, freshTrophy, presetShape, sectionOf } from '../engine/design.ts'
import { fitTo } from '../engine/candle.ts'
import { LAMP_KINDS, ROD, partsNeeded } from '../engine/lamp.ts'
import { fitGlass } from '../engine/glass.ts'
import { PARTS, PART_GROUPS, type PartKind, newPart } from '../engine/parts.ts'
import { type Motif, story } from './pictures.ts'

/** The container a design opens with: its flat sides, and full for one with a narrower base that fills more of the piece. */
interface Hold { sides?: 4 | 6; full?: true }
export interface Look { label: string; bands?: Design['bands']; shape: Shape; stitch: Partial<Stitch>; pattern: Partial<Pattern>; color: Partial<Color>; cast?: Motif[]; glass?: Hold; /** A candle holder, and what it holds. */ light?: Insert; /** A lamp other than a pendant. */ lamp?: LampKind }
const on = (preset: string, more: Partial<Shape> = {}): Shape => ({ ...presetShape(preset), ...more })
const puffy = (preset: string, puff: PuffType, more: Partial<Shape> = {}): Shape => ({ ...presetShape(preset), puff, ...PUFFS[puff].set, ...more })
const pal = (a: string, b: string, c = '#2b2b30', d = '#e8b84a') => ({ palette: [a, b, c, d] })
const one = (c: string): Partial<Color> => ({ mode: 'solid', a: 0, ...pal(c, '#f3ead2') })
const two = (a: string, b: string): Partial<Color> => ({ mode: 'duet', a: 0, b: 1, ...pal(a, b) })
const melt = (...p: string[]): Partial<Color> => ({ mode: 'sunset', palette: p })

/** Fine upright ribs that follow every raised form. */
const ribs = (label: string, shape: Shape, color: Partial<Color>, more: Partial<Stitch> = {}): Look => ({ label, shape, color, pattern: { type: 'all' }, stitch: { type: 'wave', count: Math.round(shape.width * 1.32), out: 1.4, width: 0.6, tall: 1, every: 1, drift: 0, ...more } })
/** Two colours in smooth lines that swell where they come out. */
const lines = (label: string, shape: Shape, type: PatternType, size: number, stretch: number, a: string, b: string, more: Partial<Pattern> = {}): Look => ({ label, shape, color: two(a, b), stitch: { type: 'line', count: 160, tall: 1, drift: 0, extra: 0.6 }, pattern: { type, size, stretch, density: 0.5, ...more } })
/** Two colours that both bead, in straight columns. */
const knit = (label: string, shape: Shape, type: PatternType, size: number, a: string, b: string, more: Partial<Pattern> = {}): Look => ({ label, shape, color: two(a, b), stitch: { type: 'bead', count: 144, out: 1.1, width: 0.9, tall: 1, drift: 0, both: true }, pattern: { type, size, density: 0.5, ...more } })
const folk = (label: string, shape: Shape, cast: Motif[], edge: PatternType, a: string, b: string): Look => ({ ...knit(label, shape, 'image', 4, a, b, { also: edge, how: 'edge', edge: 0.15 }), cast })
/** Loose stitches in one or more colours. */
const yarn = (label: string, shape: Shape, stitch: Partial<Stitch>, color: Partial<Color>, pattern: Partial<Pattern> = { type: 'all' }): Look => ({ label, shape, color, pattern, stitch: { every: 1, tall: 2, ...stitch } })

/** Upright cords with a different colour on each side, so the piece changes as you walk round it. */
const cords = (label: string, shape: Shape, a: string, b: string, more: Partial<Stitch> = {}): Look => ({ label, shape, color: two(a, b), pattern: { type: 'all' }, stitch: { type: 'wave', count: Math.round(shape.width * 0.5), out: 1.8, width: 0.6, tall: 1, drift: 0, both: true, sides: 0.45, ...more } })
/** One whole-wall stitch whose columns travel: crossing, combed, bunched. */
const moves = (label: string, shape: Shape, color: Partial<Color>, stitch: Partial<Stitch>): Look => ({ label, shape, color, pattern: { type: 'all' }, stitch: { type: 'wave', width: 0.6, every: 1, tall: 1, drift: 0, ...stitch } })
const glass = (l: Look, how: Hold = {}): Look => ({ ...l, glass: how })
const tube = (height: number, width: number, more: Partial<Shape> = {}) => on('cylinder', { height, width, ...more })
/** The same shape with elements on its wall. */
const put = (shape: Shape, ...parts: Part[]): Shape => ({ ...shape, parts })
/** A trophy form with its plaque, and its top printed by itself unless it stays open. */
const award = (preset: string, more: Partial<Shape> = {}, t: Partial<Trophy> = {}): Shape => ({ ...presetShape(preset), ...more, trophy: { ...freshTrophy(), top: true, ...t } })
const el = (kind: PartKind, more: Partial<Part> = {}): Part => ({ ...newPart(kind, 0.816, 0.5), ...more })
/** Rows of one element all over, every other row between the ones below. */
const all = (kind: PartKind, around: number, rows: number, step: number, more: Partial<Part> = {}) => el(kind, { around, rows, step, ...more })

/** Finished starting points. Each is built on an idea that no other one here uses, so none is another one with its sliders moved: see `idea`. */
/** Groups marked creators hold designs made from pictures people sent in; the rest are Weavex's own. */
export const LOOK_GROUPS: { label: string; by?: 'creators'; items: Look[] }[] = [
  { label: 'Vases', by: 'creators', items: [
    ribs('Red cells', puffy('egg', 'hexes', { height: 230, width: 112, pts: [0.8, 0.92, 1, 1, 0.98, 0.95, 0.92, 0.97], puffAround: 6, puffUp: 6, puffOut: 6, puffMix: 0.6, puffEdge: 0.06 }), one('#f3f1ec'), { out: 0.4 }),
    ribs('Crumpled night', puffy('jar', 'folds', { height: 250, width: 112, pts: [0.82, 0.8, 0.8, 0.86, 0.82, 0.88, 0.92, 1], organic: 0.5, asym: 0.3, twist: 45, puffAround: 4, puffUp: 3, puffOut: 6, puffMix: 0.9, puffEdge: 0.12 }), one('#141416'), { out: 0.4 }),
    ribs('Pumice', puffy('plinth', 'dimples', { height: 230, width: 108, pts: [0.76, 0.84, 0.92, 0.86, 0.96, 1, 0.9, 0.98, 0.88], organic: 0.5, asym: 0.3, puffAround: 5, puffUp: 6, puffOut: 6, puffMix: 0.8 }), one('#2a1d1d'), { out: 0.4 }),
    ribs('Spiral flare', puffy('trumpet', 'columns', { height: 200, width: 125, pts: [0.44, 0.44, 0.48, 0.56, 0.68, 0.84, 1], sides: 5, soft: 0.4, twist: 200, puffAround: 5, puffOut: 3, puffTurn: 0.55 }), one('#2e2f33'), { out: 0.4 }),
    knit('Slant herringbone', tube(240, 95, { pts: [1, 0.97, 0.94, 0.91, 0.88, 0.85, 0.83] }), 'herring', 3, '#8d8d92', '#d4d4d7'),
    lines('Ember crystal', on('crystal', { height: 230, width: 100, pts: [0.52, 0.78, 0.95, 1, 0.95, 0.85, 0.7, 0.56], sides: 5, soft: 0, twist: 25 }), 'triangles', 22, 0.8, '#151518', '#2c2c31'),
    yarn('Speckled foam', puffy('gourd', 'pearls', { height: 200, width: 122, pts: [0.7, 0.8, 0.9, 0.97, 1, 1, 0.97, 0.9], puffAround: 9, puffUp: 8, puffOut: 9, puffFull: 0.9, puffEdge: 0.1, puffMix: 0.4 }), { type: 'bead', count: 96, out: 0.6, tall: 2, drift: 0.5 }, one('#f3f1ec')),
    ribs('Red lattice', puffy('spindle', 'lattice', { height: 240, width: 115, pts: [0.62, 0.8, 0.95, 1, 1, 0.95, 0.86, 0.8], twist: 150, puffAround: 3, puffUp: 3, puffOut: 10, puffFull: 0.8 }), one('#18181b'), { out: 0.4 }),
    ribs('Scarlet scales', puffy('flask', 'lozenge', { height: 260, width: 130, pts: [0.62, 0.8, 0.92, 1, 1, 0.97, 0.9, 0.78, 0.5, 0.36, 0.44], puffAround: 6, puffUp: 11, puffOut: 7, puffEdge: 0.15 }), one('#a8161b'), { out: 0.4, count: 96 }) ] },
  { label: 'Trophies', by: 'creators', items: [
    ribs('Obsidian turn', award('monument', {}, { w: 46, h: 30, at: 0.2 }), one('#1d1d22'), { out: 1.1 }),
    moves('Gold prism', award('prism', {}, { form: 'cut', w: 44, h: 28, at: 0.18 }), one('#c9a23c'), { type: 'line', count: 150, out: 0.6, sway: 3, swayCount: 1.5 }),
    ribs('Silver blade', award('blade', {}, { form: 'rect', w: 40, h: 26, at: 0.16, turn: 90 }), one('#b9bcc2'), { out: 0.9, slant: 0.4 }),
    moves('Bronze wave', award('slab', {}, { form: 'arch', w: 44, h: 34, at: 0.24, turn: 0 }), melt('#5a3a1e', '#8c5a2b', '#c08a4a', '#e8c07a'), { type: 'wave', count: 120, out: 1.6, bunch: 0.9, bunchForm: 'ripple', bunchCount: 4, bunchUp: 3 }),
    moves('Emerald helix', award('helix', {}, { form: 'rect', w: 28, h: 40, at: 0.2, flat: false }), one('#1f6b4a'), { type: 'wave', count: 110, out: 1.4, climb: 1.2 }),
    yarn('Pearl pinch', award('pinch', {}, { form: 'oval', w: 40, h: 26, at: 0.12 }), { type: 'bead', count: 120, out: 1.1, tall: 1, drift: 0.5 }, two('#f1ece2', '#c9a23c'), { type: 'all' }),
    moves('Crown of light', award('crown', {}, { form: 'shield', w: 38, h: 30, at: 0.1, top: false, flat: false }), one('#d8b04a'), { type: 'spike', count: 84, out: 2.6, sway: 4 }),
    yarn('Ruby chalice', award('chalice', {}, { form: 'rounded', w: 36, h: 24, at: 0.13, top: false }), { type: 'gem', count: 96, out: 2, tall: 2, drift: 0.5 }, one('#8e1b2a')),
    moves('Torch bearer', award('torch', {}, { form: 'oval', w: 34, h: 24, at: 0.16, top: false, flat: false }), melt('#2b1a12', '#7a2e1a', '#d9662b', '#f5c04a'), { type: 'wave', count: 100, out: 1.8, stream: 2.4, streamCount: 3 }),
    moves('Ember flame', award('flame', {}, { form: 'arch', w: 36, h: 30, at: 0.17, split: 0.62 }), melt('#3a0f0f', '#a8321e', '#e8742a', '#f7d27a'), { type: 'wave', count: 96, out: 1.6, bunch: 0.95, bunchForm: 'fan', bunchCount: 6, bunchTurn: 0.5 }),
    ribs('Midnight spire', award('spire', {}, { form: 'cut', w: 42, h: 28, at: 0.16 }), two('#1c2340', '#c9a23c'), { out: 1, alt: 0.6 }) ] },
  { label: 'Candle holders', by: 'creators', items: [
    { ...ribs('Berry tiers', on('tier'), one('#7a1f35'), { out: 0.6, alt: 0.3 }), light: 'tealight' },
    { ...moves('Cocoa bubbles', on('bubbles', { twist: 90 }), one('#5b3427'), { type: 'wave', count: 110, out: 1, cross: 6 }), light: 'pillar' },
    { ...yarn('Oat donuts', on('donuts'), { type: 'bead', count: 120, out: 1.2, tall: 2, drift: 0.5 }, one('#d9c6a5')), light: 'tealight' },
    { ...moves('Lilac ruffle', on('ruffle'), one('#a998d6'), { type: 'spike', count: 112, out: 1, sway: 2, swayCount: 3 }), light: 'tealight' },
    { ...ribs('Sage squat', on('squat'), two('#7f9a86', '#c9d4c4'), { out: 0.8, alt: 0.5 }), light: 'tealight' },
    { ...yarn('Plum facets', on('facet'), { type: 'gem', count: 96, out: 1.4, tall: 3, drift: 0.5 }, two('#4a2350', '#b07cb6')), light: 'pillar' } ] },
  { label: 'Lamps', items: [
    moves('Honey hood', on('hood'), melt('#3d230c', '#9a5a1c', '#e09a3e', '#f9dca0'), { type: 'wave', count: 140, out: 1.4, cross: 8 }),
    yarn('Linen tulip', on('tulipshade'), { type: 'bead', count: 110, out: 1.2, tall: 2, drift: 0.5 }, one('#efe7d8'), { type: 'lace', size: 7 }),
    ribs('Ink drum', on('drum'), two('#1b1f33', '#c9a96a'), { out: 1, alt: 0.6 }),
    moves('Coral globe', on('globe'), one('#e2765a'), { type: 'spike', count: 96, out: 1.8, sway: 4, swayCount: 2 }),
    { ...yarn('Walnut desk lamp', on('drum', { height: 160, width: 170 }), { type: 'bead', count: 100, out: 1.2, tall: 2, drift: 0.5 }, two('#4a2e1c', '#d8c3a0')), lamp: 'table' },
    { ...moves('Sand column', on('floorshade', { height: 420 }), one('#d9c7a6'), { type: 'wave', count: 130, out: 1.2, lift: 2, liftCount: 4 }), lamp: 'floor' },
    { ...ribs('Terracotta sconce', on('hood', { height: 150, width: 160 }), one('#b85c38'), { out: 1, slant: 0.5 }), lamp: 'sconce' },
    { ...yarn('Night lantern', on('barrel'), { type: 'bead', count: 96, out: 1.2, tall: 2, drift: 0.5 }, one('#f1e6cf'), { type: 'honeycomb', size: 8 }), lamp: 'lantern' } ] },
  { label: 'Candle holders', items: [
    { ...moves('Amber storm', on('storm'), melt('#3b1d0e', '#8a4a1c', '#d98a3a', '#f6c879'), { type: 'wave', count: 120, out: 1.6, cross: 6 }), light: 'pillar' },
    { ...ribs('Ivory hurricane', on('hurricane'), one('#efe6d6'), { out: 1.2, slant: 0.6 }), light: 'pillar' },
    { ...yarn('Moss votive', on('votive'), { type: 'bead', count: 72, out: 1.4, tall: 2, drift: 0.5 }, two('#4c5e3a', '#c8b98a'), { type: 'honeycomb', size: 6 }), light: 'votive' },
    { ...moves('Rose tealight', on('tealight'), one('#c98a8f'), { type: 'spike', count: 48, out: 2, sway: 3 }), light: 'tealight' },
    { ...moves('Glow drop', on('tealight', { width: 58, height: 40 }), one('#f2e7d0'), { type: 'wave', count: 60, out: 1.2, lift: 2, liftCount: 3 }), light: 'ledtea' },
    { ...ribs('Brass candlestick', on('candlestick'), one('#b08d3c'), { out: 0.8, alt: 0.6 }), light: 'taper' },
    { ...moves('Indigo sleeve', on('sleeve'), two('#1f2a5a', '#d9c9a0'), { type: 'wave', count: 108, out: 1.4, bunch: 0.9, bunchForm: 'ripple', bunchCount: 3 }), light: 'pillar' },
    { ...moves('Saffron trio', on('cluster'), melt('#5a2a0c', '#c2621a', '#f0a23a', '#fbe3a0'), { type: 'wave', count: 90, out: 1.4, stream: 2, streamCount: 3 }), light: 'tealight' },
    { ...yarn('Lotus five', on('cluster', { lobes: 5, lobeDepth: 0.2, width: 160 }), { type: 'gem', count: 80, out: 1.6, tall: 2, drift: 0.5 }, two('#f3d9de', '#b4475e')), light: 'tealight' } ] },
  { label: 'Horns, fins and studs', items: [
    glass(ribs('Red horns', put(tube(190, 112), all('horn', 5, 5, 34, { size: 40, out: 19 })), one('#c8201c'), { rough: 1, out: 1.2 })),
    glass({ ...yarn('Tartan ears', put(on('classic', { height: 200, width: 125, pts: [0.86, 0.8, 0.92, 1, 1, 0.9, 0.72, 0.68, 0.84], lobes: 10, lobeDepth: 0.05 }), el('fin', { u: 0.066, t: 0.66, around: 2, size: 64, out: 20 })), { type: 'bead', count: 108, out: 1.4, width: 0.85, tall: 1, drift: 0, both: true }, two('#12402f', '#9ccf4a'), { type: 'tartan', size: 9 }) }),
    ribs('Dragon back', put(on('spindle', { width: 120 }), all('plate', 4, 6, 32, { size: 40, out: 15, grow: 0.3 })), one('#3f7d4e'), { out: 0.9 }), ribs('Sea urchin', put(on('pebble', { height: 120, width: 140 }), all('thorn', 14, 6, 17, { size: 20, out: 9 })), melt('#2a1640', '#5a3d8a', '#a86bb8', '#f0c8e8'), { out: 0.8 }),
    ribs('Dragon claws', put(on('totem'), all('claw', 5, 4, 46, { size: 46, out: 17, flip: true })), one('#26262b'), { rough: 0.7, out: 1.1 }), ribs('Antler vase', put(on('bottle', { height: 220, width: 115 }), el('antler', { around: 4, size: 92, out: 7, t: 0.36 })), one('#b98a5a'), { out: 0.8 }), ribs('Quill jar', put(on('jar', { height: 170 }), all('quill', 9, 5, 29, { size: 32, out: 11 })), one('#6b4a34'), { out: 0.8 }),
    ribs('Shark bay', put(on('urn'), all('shark', 7, 1, 40, { size: 58, out: 17, t: 0.55, wide: 1.3 })), melt('#0f3a5f', '#2f7fa8', '#9fd4dc', '#f7faf5'), { out: 0.8 }) ] },
  { label: 'Garden on the wall', items: [
    ribs('Rose wall', put(on('planter', { height: 150 }), all('rose', 7, 4, 32, { size: 38, out: 8 })), one('#c93a55'), { out: 0.7 }), ribs('Sunflower field', put(on('capsule', { height: 180, width: 125 }), el('sunflower', { size: 66, out: 7, t: 0.62, around: 3 }), el('sprig', { size: 60, u: 0.98, around: 3, t: 0.3 })), one('#e8a92e'), { out: 0.7 }),
    glass(ribs('Monstera', put(tube(190, 115), el('monstera', { around: 4, rows: 3, step: 58, size: 62, out: 6, mix: 0.45, turn: 12 })), one('#2f6b45'), { out: 0.7 })), ribs('Wheat sheaf', put(on('flask', { height: 200, width: 130 }), el('wheat', { around: 9, size: 88, t: 0.32, out: 7, flip: true, turn: 7 })), one('#d9b24a'), { count: 100, out: 0.7 }),
    ribs('Tulip row', put(tube(150, 115), el('tulip', { around: 6, size: 100, t: 0.46, out: 7 })), melt('#2f5d43', '#4d8a5c', '#d9436b', '#f7a8b8'), { out: 0.7 }), ribs('Lily pond', put(on('bowl', { height: 95, width: 175 }), el('lotus', { around: 7, size: 60, t: 0.5, out: 9 })), one('#f3b7c6'), { out: 0.7 }), ribs('Toadstools', put(on('gourd', { width: 125 }), el('mushroom', { around: 5, rows: 3, step: 46, size: 44, mix: 0.5, out: 10 })), one('#b8432f'), { out: 0.8 }),
    ribs('Desert', put(on('cloudpot'), el('cactus', { around: 6, size: 78, t: 0.46, out: 8, mix: 0.25 })), one('#4d8a5c'), { out: 0.7 }), ribs('Cherry tree', put(on('driftstone'), el('cherry', { around: 6, rows: 4, step: 38, size: 38, out: 8, mix: 0.3 })), one('#a81f3a'), { out: 0.7 }), ribs('Vineyard', put(on('amphora', { height: 220, width: 135 }), el('grapes', { around: 6, size: 62, t: 0.52, out: 9 }), el('vine', { around: 6, u: 0.9, size: 150, t: 0.5 })), one('#5a2f6a'), { out: 0.7 }),
    ribs('Daisy chain', put(on('lantern', { height: 160, width: 120 }), all('daisy', 9, 4, 32, { size: 36, out: 6 })), one('#fbf6e8'), { out: 0.7 }), ribs('Palm beach', put(on('monolith', { width: 110 }), el('palm', { around: 4, size: 110, t: 0.4, out: 6 }), el('sun', { around: 4, u: 0.94, t: 0.78, size: 34 })), melt('#c98a4a', '#f0b070', '#f6d9a8', '#f7a58a'), { out: 0.7 }), ribs('Oak', put(on('beehive', { bulges: 0 }), all('acorn', 9, 5, 28, { size: 30, out: 9 })), one('#8a5a33'), { out: 0.7 }) ] },
  { label: 'Creatures', items: [
    ribs('Seashell pot', put(on('moonjar', { height: 165, width: 145 }), all('shell', 7, 4, 36, { size: 44, out: 9 })), one('#f1b8a8'), { out: 0.7 }), ribs('Starfish shore', put(on('dewdrop'), el('starfish', { around: 6, rows: 4, step: 40, size: 42, out: 7, mix: 0.6 })), melt('#d9b384', '#f0d9b0', '#7fc4c8', '#2f7f9f'), { out: 0.7 }), ribs('Turtle island', put(on('urn', { width: 150 }), el('turtle', { around: 5, rows: 3, step: 44, size: 50, out: 9, turn: 40, mix: 0.3 })), one('#3f8f7f'), { out: 0.7 }),
    ribs('Butterfly garden', put(tube(170, 118), el('butterfly', { around: 6, rows: 4, step: 40, size: 42, out: 6, mix: 0.55 })), one('#7a6ad0'), { out: 0.7 }), ribs('Owl tree', put(on('stepped', { height: 210, width: 140 }), el('owl', { around: 5, size: 52, t: 0.2, out: 9 }), el('leaf', { around: 9, rows: 2, step: 34, t: 0.56, size: 34 })), one('#7a5a3c'), { out: 0.7 }), ribs('Bear hug', put(on('capsule', { height: 150, width: 130 }), el('bear', { size: 92, out: 13, t: 0.52 })), one('#a87448'), { out: 0.7 }),
    ribs('Cat face', put(on('moonjar', { height: 150 }), el('cat', { size: 100, out: 11, t: 0.5, around: 2 })), one('#33343b'), { out: 0.7 }), ribs('Bunny pot', put(on('moonjar', { height: 175, width: 140 }), el('bunny', { size: 110, out: 12, t: 0.5 })), one('#f3dfe0'), { out: 0.7 }), ribs('Octopus', put(on('teardrop', { height: 190, width: 140 }), el('octopus', { size: 112, out: 12, t: 0.36, around: 3 })), one('#d8567a'), { count: 110, out: 0.7 }),
    ribs('Peacock feathers', put(on('teardrop', { height: 210, width: 125 }), all('feather', 9, 6, 30, { size: 46, out: 6 })), melt('#123f4f', '#1d8a7a', '#5fb87a', '#e8d27a'), { count: 100, out: 0.7 }), ribs('Ladybirds', put(on('petalbox'), el('ladybird', { around: 7, rows: 5, step: 32, size: 26, out: 8, mix: 0.8 })), one('#c8281f'), { out: 0.7 }) ] },
  { label: 'Fun and faces', items: [
    ribs('Haunted', put(on('flask', { height: 170, width: 130 }), el('ghost', { around: 5, rows: 3, step: 46, size: 48, out: 9, mix: 0.4, t: 0.42 })), one('#efeef2'), { count: 110, out: 0.7 }), ribs('Jack o lantern', put(on('bowl', { height: 110, width: 160, pts: [0.7, 0.94, 1, 0.98, 0.9, 0.78] }), el('pumpkin', { around: 7, size: 46, t: 0.5, out: 11 })), one('#e8742c'), { out: 0.7 }), ribs('Kisses', put(on('hearts'), el('lips', { around: 7, rows: 4, step: 34, size: 40, out: 9, mix: 0.3 })), one('#d8204a'), { out: 0.7 }),
    ribs('Theatre', put(on('spindle', { height: 220, width: 130 }), el('face', { around: 3, size: 100, out: 13, t: 0.5 })), one('#e9dfcc'), { out: 0.6 }), ribs('Crypt', put(on('crosstower'), all('skull', 6, 4, 42, { size: 42, out: 9 })), one('#8f8a80'), { out: 0.7 }), ribs('Watching eyes', put(on('goblet', { width: 130 }), all('eye', 6, 5, 32, { size: 42, out: 7 })), one('#2f56b0'), { out: 0.7 }),
    ribs('Gift wrap', put(on('monolith', { height: 150, width: 125, sides: 4 }), el('bow', { size: 86, t: 0.62, out: 9 }), el('rib', { around: 4, size: 170, out: 4, wide: 0.6 })), one('#c93a55'), { out: 0.6 }), ribs('Smile', put(on('cylinder', { height: 110, width: 110 }), el('smile', { around: 4, size: 72, out: 7 })), one('#f2c230'), { out: 0.7 }) ] },
  { label: 'Shapes and trims', items: [
    ribs('Hearts', put(on('hearts', { from: 'round', height: 160, width: 115 }), all('heart', 8, 5, 28, { size: 28, out: 8 })), one('#e0506e'), { out: 0.7 }), ribs('Night sky', put(on('onion'), el('star', { around: 6, rows: 5, step: 34, size: 26, mix: 0.9, out: 7 }), el('moon', { size: 54, t: 0.42, out: 8 })), melt('#0f1a3f', '#24407a', '#6a5acd', '#f4c95d'), { count: 92, out: 0.7 }), ribs('Clockwork', put(on('gearpot', { height: 160, width: 130 }), el('gear', { around: 5, rows: 4, step: 34, size: 46, out: 6, mix: 0.75 })), one('#a8793c'), { out: 0.6 }),
    glass(ribs('Snowfall', put(tube(190, 112), el('snow', { around: 7, rows: 5, step: 36, size: 38, mix: 0.55, out: 4.5 })), one('#dfeaf4'), { out: 0.6 })), ribs('Royal', put(on('corolla'), el('crown', { around: 6, size: 44, t: 0.45, out: 8 }), el('gem', { around: 6, u: 0.9, size: 26, t: 0.2, out: 8 })), one('#d8a93a'), { out: 0.6 }), ribs('Harbour', put(on('pawn'), el('anchor', { around: 5, size: 52, t: 0.17, out: 6 }), el('chain', { around: 5, u: 0.9, size: 78, t: 0.2 })), one('#24407a'), { out: 0.6 }),
    ribs('Rainbows', put(on('blossom', { height: 140 }), all('arch', 7, 3, 36, { size: 48, out: 6 })), melt('#d9343f', '#f0a030', '#4fae5a', '#2f7fd0'), { out: 0.6 }), ribs('Cathedral', put(on('pavilion', { height: 230 }), el('window', { around: 4, rows: 2, step: 72, size: 66, shift: 0, t: 0.42, out: 6 })), one('#cfc6b4'), { out: 0.6 }), ribs('Temple columns', put(tube(210, 105), el('column', { around: 9, size: 190, wide: 0.5, out: 7 })), one('#e9e2d2'), { out: 0.5 }),
    ribs('Party garlands', put(on('bell'), el('swag', { around: 6, rows: 3, step: 38, size: 72, out: 6, shift: 0.5 })), one('#e8b84a'), { out: 0.6 }), ribs('Lace collar', put(on('trumpet', { height: 200, width: 140 }), el('lace', { around: 11, rows: 7, step: 25, size: 38, out: 4 })), one('#fbf3ea'), { out: 0.5 }), ribs('Laced boot', put(on('hourglass'), el('stitch', { around: 6, rows: 2, step: 84, size: 84, shift: 0, out: 5 })), one('#6b3a2a'), { out: 0.6 }), ribs('Zip jacket', put(on('snake', { height: 200 }), el('zip', { size: 170, out: 5, wide: 1.4, around: 2 })), one('#3f5f94'), { out: 0.8 }),
    ribs('Knots', put(on('classic', { width: 125 }), all('knot', 7, 5, 34, { size: 38, out: 7 })), one('#d9c39a'), { out: 0.6 }), ribs('Toy blocks', put(on('house'), all('cube', 8, 4, 31, { size: 36, out: 8 })), one('#2f7f9f'), { out: 0.6 }), ribs('Tailor', put(on('accordion', { bulges: 0, height: 140, width: 120 }), el('button', { around: 8, rows: 4, step: 32, size: 30, mix: 0.35, out: 5 })), one('#8d6bb8'), { out: 0.6 }) ] },
  { label: 'Food and fruit', items: [
    ribs('Orchard', put(on('bowl', { height: 105, width: 170 }), el('apple', { around: 9, size: 42, t: 0.55, out: 10 }), el('leaf', { around: 9, u: 0.87, size: 26, t: 0.24, turn: 50, out: 5 })), one('#b8232f'), { out: 0.7 }),
    ribs('Strawberry patch', put(on('capsule', { height: 165, width: 120 }), all('strawberry', 8, 5, 31, { size: 32, out: 9 }), el('blossom', { around: 4, rows: 2, step: 62, size: 20, u: 0.87, t: 0.4, out: 4 })), one('#e0344a'), { out: 0.7 }),
    ribs('Banana split', put(on('petalbox', { height: 160 }), el('banana', { around: 6, rows: 4, step: 38, size: 42, out: 8, turn: 18 })), one('#f2c83a'), { out: 0.7 }),
    ribs('Pineapple', put(on('gourd', { height: 200, width: 125 }), el('pineapple', { around: 5, rows: 2, step: 78, size: 72, out: 11, t: 0.45 })), one('#d9a02a'), { out: 0.7 }),
    glass(ribs('Lemonade', put(tube(180, 112), all('citrus', 7, 5, 36, { size: 40, out: 6 })), one('#f5d63a'), { out: 0.7 })),
    ribs('Avocado', put(on('dewdrop'), all('avocado', 6, 4, 42, { size: 46, out: 10 })), one('#5f7f35'), { out: 0.7 }),
    ribs('Pea pods', put(on('totem', { height: 180 }), all('peapod', 9, 4, 44, { size: 48, out: 8, turn: 24, flip: true })), one('#6fae45'), { out: 0.7 }),
    ribs('Chilli string', put(on('spindle', { height: 200 }), el('chilli', { around: 8, rows: 4, step: 42, size: 46, out: 8, mix: 0.45, turn: 25 })), one('#c4211c'), { out: 0.7 }),
    ribs('Carrot patch', put(on('planter', { height: 130, width: 140 }), el('carrot', { around: 8, size: 82, t: 0.5, out: 9, mix: 0.2 })), melt('#e0701c', '#ee8a2a', '#a8b84a', '#4f8f3a'), { out: 0.7 }),
    ribs('Ice cream parlour', put(on('monolith', { height: 170, width: 120 }), all('icecream', 6, 3, 54, { size: 52, out: 10 })), melt('#d9a066', '#f0c8a0', '#f7b8c8', '#fdf0f3'), { out: 0.7 }),
    ribs('Bakery', put(on('cloudpot', { height: 130, width: 130 }), all('cupcake', 7, 3, 42, { size: 42, out: 10 })), one('#f0a8b8'), { out: 0.7 }),
    ribs('Sweet jar', put(on('jar', { height: 175 }), el('candy', { around: 6, rows: 5, step: 33, size: 38, out: 8, mix: 0.5, turn: 30 })), one('#e0559a'), { out: 0.7 }),
    ribs('Pizza night', put(on('house', { height: 140, width: 125 }), all('pizza', 7, 3, 44, { size: 46, out: 7 })), one('#e08a34'), { out: 0.7 }),
    ribs('Coffee break', put(tube(120, 112), el('coffee', { around: 5, size: 60, t: 0.5, out: 9 }), el('bean', { around: 10, rows: 2, step: 92, size: 16, t: 0.5, shift: 0, out: 5, turn: 35 })), one('#6b4630'), { out: 0.7 }) ] },
  { label: 'Leaves, trees and buds', items: [
    ribs('Autumn', put(on('driftstone', { height: 175 }), el('maple', { around: 6, rows: 4, step: 42, size: 48, out: 5, mix: 0.6, turn: 15 })), melt('#7a2e1f', '#c4502a', '#e8963a', '#f2c95a'), { out: 0.7 }),
    ribs('Ginkgo gold', put(on('swan', { height: 210, width: 130 }), el('ginkgo', { around: 7, rows: 5, step: 38, size: 42, out: 5.5, mix: 0.5 })), one('#e0b93a'), { out: 0.7 }),
    ribs('Succulent garden', put(on('pebble', { height: 120, width: 155 }), el('succulent', { around: 7, rows: 3, step: 40, size: 48, out: 7, mix: 0.5 })), melt('#5f8f7a', '#8ab89a', '#b8d0b0', '#e0b8c0'), { out: 0.7 }),
    ribs('Dandelion wishes', put(on('teardrop', { height: 200, width: 130 }), el('dandelion', { around: 5, size: 98, t: 0.42, out: 6, mix: 0.35 })), one('#e9ecdf'), { count: 100, out: 0.7 }),
    ribs('Forest walk', put(tube(150, 125), el('tree', { around: 6, size: 84, t: 0.42, out: 9, mix: 0.35 }), el('bird', { around: 3, size: 22, t: 0.85, out: 5 })), one('#3f7a48'), { out: 0.7 }),
    ribs('Winter wood', put(on('lantern', { height: 180, width: 125 }), el('fir', { around: 6, size: 96, t: 0.4, out: 8, mix: 0.4 }), el('star', { around: 6, u: 0.9, size: 18, t: 0.8, out: 5 })), melt('#23503f', '#3f7f62', '#a8cfc0', '#f4f8f6'), { out: 0.7 }),
    ribs('Holly', put(on('goblet', { width: 130 }), all('holly', 6, 5, 35, { size: 44, out: 7 })), one('#2f6b3f'), { out: 0.7 }),
    glass(ribs('Bamboo grove', put(tube(200, 108), el('bamboo', { around: 8, size: 190, t: 0.5, out: 7, mix: 0.12 })), one('#8fae4a'), { out: 0.7 })) ] },
  { label: 'More creatures', items: [
    ribs('Honey bees', put(on('beehive', { bulges: 0, height: 165 }), el('bee', { around: 6, rows: 3, step: 48, size: 40, out: 8, mix: 0.4 }), el('hex', { around: 6, rows: 3, step: 48, size: 24, u: 0.9, out: 4 })), one('#eab030'), { out: 0.7 }),
    ribs('Dragonfly pond', put(on('lotus'), el('dragonfly', { around: 4, rows: 3, step: 52, size: 54, out: 6, mix: 0.45, turn: 35 })), melt('#1f5f5a', '#3f9f8f', '#8fd0c0', '#e4f4e8'), { out: 0.7 }),
    ribs('Penguin parade', put(tube(130, 125), el('penguin', { around: 7, size: 74, t: 0.45, out: 9 })), one('#3a4452'), { out: 0.7 }),
    ribs('Puppy', put(on('moonjar', { height: 160, width: 140 }), el('dog', { size: 104, t: 0.5, out: 12, around: 2 }), el('paw', { size: 34, u: 0.066, t: 0.5, around: 2, out: 6 })), one('#b98352'), { out: 0.7 }),
    ribs('Fox den', put(on('capsule', { height: 150, width: 130 }), el('fox', { around: 4, size: 74, t: 0.52, out: 11 })), one('#d9662a'), { out: 0.7 }),
    ribs('Elephant walk', put(on('urn', { height: 170, width: 155 }), el('elephant', { around: 5, size: 74, t: 0.55, out: 11 }), el('blossom', { around: 10, size: 20, t: 0.14, out: 4 })), one('#8d949e'), { out: 0.7 }),
    ribs('Frog pond', put(on('bowl', { height: 100, width: 170 }), el('frog', { around: 7, size: 54, t: 0.52, out: 10 })), one('#6aa83f'), { out: 0.7 }),
    ribs('Hedgehog hill', put(on('driftstone', { height: 140, width: 140 }), el('hedgehog', { around: 5, rows: 2, step: 58, size: 56, out: 8, mix: 0.25 })), one('#8a6242'), { out: 0.7 }),
    ribs('Snake charmer', put(on('amphora', { height: 230, width: 130 }), el('snake', { around: 4, size: 150, t: 0.46, out: 9 })), one('#4f7f3f'), { out: 0.7, count: 110 }),
    ribs('Dinosaurs', put(on('totem', { height: 175, width: 125 }), all('dino', 4, 3, 56, { size: 60, out: 9, flip: true })), one('#5a9a6a'), { out: 0.7 }),
    ribs('Cobwebs', put(on('hourglass', { width: 125 }), el('web', { around: 4, rows: 3, step: 62, size: 72, out: 4.5, mix: 0.5 })), one('#3a3842'), { out: 0.7 }) ] },
  { label: 'Under the sea', items: [
    ribs('Whale song', put(tube(150, 130), el('whale', { around: 4, size: 84, t: 0.56, out: 11, turn: 8, flip: true }), el('wave', { around: 14, size: 26, t: 0.12, out: 5 })), melt('#123a5f', '#2a6f9f', '#7fb8d0', '#eaf5f7'), { out: 0.7 }),
    ribs('Crab beach', put(on('dewdrop', { height: 150, width: 140 }), el('crab', { around: 6, rows: 3, step: 46, size: 48, out: 8, mix: 0.4 })), one('#d9502f'), { out: 0.7 }),
    ribs('Seahorse', put(on('bottle', { height: 220, width: 125 }), el('seahorse', { around: 5, size: 110, t: 0.36, out: 8, flip: true })), one('#e8a04a'), { out: 0.7, count: 110 }),
    ribs('Jellyfish', put(on('bell', { height: 190, width: 140 }), el('jelly', { around: 6, rows: 2, step: 78, size: 72, out: 9, mix: 0.3, t: 0.48 })), melt('#3a2a7a', '#7a5fc0', '#c89ad8', '#f7dcec'), { out: 0.7 }),
    ribs('Coral reef', put(tube(180, 122), el('coral', { around: 6, size: 96, t: 0.3, out: 7, mix: 0.35 }), el('fish', { around: 5, rows: 2, step: 30, size: 28, t: 0.78, out: 6, mix: 0.4 })), one('#f07a62'), { out: 0.7 }),
    ribs('The great wave', put(on('planter', { height: 150, width: 140 }), all('wave', 7, 4, 36, { size: 48, out: 8 })), melt('#12305f', '#2a5f9f', '#8fc0d8', '#f6f4e8'), { out: 0.7 }),
    ribs('Kraken', put(on('jar', { height: 190, width: 135 }), el('tentacle', { around: 7, size: 165, t: 0.46, out: 10, flip: true })), one('#7a2f5a'), { out: 0.7 }) ] },
  { label: 'Sky and travel', items: [
    ribs('Rocket launch', put(tube(180, 118), el('rocket', { around: 4, size: 96, t: 0.5, out: 10 }), el('star4', { around: 4, rows: 3, step: 52, u: 0.94, size: 24, out: 6, shift: 0 })), one('#d8dbe2'), { out: 0.7 }),
    ribs('Saturn', put(on('onion', { height: 180 }), el('planet', { around: 5, rows: 4, step: 40, size: 50, out: 9, mix: 0.6 })), melt('#1a1440', '#4a3a8a', '#b87ab8', '#f4c98a'), { count: 100, out: 0.7 }),
    ribs('Shooting stars', put(on('tornado', { twist: 0, sway: 0 }), el('comet', { around: 5, rows: 4, step: 44, size: 46, out: 8, mix: 0.4 })), one('#2a3f8a'), { out: 0.7 }),
    ribs('Paper planes', put(on('leaning', { lean: 0.08, height: 190 }), el('plane', { around: 5, rows: 4, step: 44, size: 48, out: 7, mix: 0.4 })), one('#e6eef4'), { out: 0.7 }),
    ribs('Balloon festival', put(on('capsule', { height: 200, width: 130 }), el('balloon', { around: 5, rows: 2, step: 82, size: 78, out: 11, mix: 0.4 })), melt('#3f8fd0', '#8fd0e0', '#f4c04a', '#e0503f'), { out: 0.7 }),
    ribs('Regatta', put(on('bowl', { height: 120, width: 165, pts: [0.72, 0.9, 1, 1, 0.98, 0.96] }), el('boat', { around: 7, size: 68, t: 0.52, out: 8 }), el('wave', { around: 18, size: 18, t: 0.1, out: 4 })), one('#2f7fc0'), { out: 0.7 }),
    ribs('Lighthouse', put(on('stepped', { height: 210, width: 140 }), el('lighthouse', { around: 4, size: 112, t: 0.3, out: 9 })), one('#d9402f'), { out: 0.7 }),
    ribs('High peaks', put(tube(160, 135), el('mountain', { around: 5, size: 92, t: 0.34, out: 14, mix: 0.3 }), el('cloud', { around: 5, u: 0.9, size: 34, t: 0.8, out: 6 })), melt('#4a5568', '#7f8fa6', '#c8d4e0', '#ffffff'), { out: 0.7 }),
    ribs('Rush hour', put(on('accordion', { bulges: 0, height: 150, width: 130 }), all('car', 6, 4, 34, { size: 46, out: 8, flip: true })), one('#e8a82a'), { out: 0.7 }),
    ribs('Village', put(on('planter', { height: 145, width: 145 }), el('cottage', { around: 6, size: 54, t: 0.28, out: 8 }), el('fir', { around: 6, u: 0.9, size: 40, t: 0.26, out: 7 }), el('cloud', { around: 6, size: 30, t: 0.76, out: 6 })), one('#c2643f'), { out: 0.7 }),
    ribs('Rainy day', put(on('mushroom', { height: 170, width: 140 }), el('umbrella', { around: 5, size: 60, t: 0.26, out: 8 }), el('tear', { around: 10, rows: 2, step: 22, size: 15, t: 0.68, out: 4 })), one('#3f5f9f'), { out: 0.7 }) ] },
  { label: 'Around the house', items: [
    ribs('Tea party', put(on('capsule', { height: 130, width: 140 }), el('teapot', { around: 5, size: 76, t: 0.48, out: 11 }), el('heart', { around: 10, size: 14, t: 0.88, out: 4 })), one('#7fb0c8'), { out: 0.7 }),
    ribs('Bright idea', put(on('teardrop', { height: 190, width: 135 }), el('bulb', { around: 5, rows: 2, step: 78, size: 66, out: 11, t: 0.42 })), one('#f4d04a'), { count: 100, out: 0.7 }),
    ribs('Old keys', put(on('urn', { height: 170, width: 135 }), all('key', 9, 3, 54, { size: 54, out: 6, flip: true })), one('#a07a3f'), { out: 0.7 }),
    ribs('Jingle bells', put(on('bell', { height: 165, width: 130 }), el('bell', { around: 6, rows: 3, step: 46, size: 46, out: 10, turn: 14, flip: true })), one('#d8a22f'), { out: 0.7 }),
    ribs('Guitar band', put(on('monolith', { height: 190, width: 125, sides: 6 }), el('guitar', { around: 6, size: 130, t: 0.48, out: 7 })), one('#a8612f'), { out: 0.6 }),
    ribs('Piano bar', put(tube(130, 121), el('piano', { around: 7, size: 54, t: 0.25, out: 6, wide: 0.995 }), el('note', { around: 6, size: 32, t: 0.74, out: 6, mix: 0.4 })), one('#24242a'), { out: 0.5 }),
    ribs('Reading glasses', put(on('spindle', { height: 190, width: 130 }), all('glasses', 5, 6, 28, { size: 60, out: 6 })), one('#3f4a5a'), { out: 0.7 }),
    ribs('Lucky dice', put(on('gem', { swing: 0, twist: 0, height: 170, width: 125 }), el('dice', { around: 6, rows: 4, step: 40, size: 38, out: 8, turn: 14, flip: true })), one('#c02a35'), { out: 0.7 }),
    ribs('Jigsaw', put(tube(155, 118), el('puzzle', { around: 7, rows: 4, step: 37, size: 46, shift: 0, out: 5 })), one('#3f9fb0'), { out: 0.5 }),
    ribs('Movie night', put(on('hourglass', { height: 195, width: 125 }), el('film', { around: 6, size: 180, t: 0.5, out: 5 })), one('#2b2b31'), { out: 0.5 }),
    ribs('Treehouse ladder', put(on('tower', { twist: 40, sides: 0 }), el('ladder', { around: 6, size: 170, t: 0.48, out: 5.5 })), one('#a8794a'), { out: 0.6 }) ] },
  { label: 'Ornament', items: [
    ribs('Mandala', put(on('pebble', { height: 130, width: 160 }), el('mandala', { around: 6, size: 84, t: 0.5, out: 4.5 })), one('#c2408a'), { out: 0.5 }),
    ribs('Paisley shawl', put(on('classic', { width: 130, height: 195 }), all('paisley', 7, 5, 37, { size: 46, out: 6.5, turn: 12, flip: true })), one('#8a2f5f'), { out: 0.6 }),
    ribs('Peacock eyes', put(on('trumpet', { height: 215, width: 145 }), all('plume', 8, 6, 34, { size: 58, out: 6 })), melt('#1d6a5f', '#2f8f9f', '#3f5fc0', '#6a3fa0'), { out: 0.5 }),
    ribs('Festival of lamps', put(on('lantern', { height: 170, width: 130 }), all('diya', 7, 4, 40, { size: 46, out: 9 }), el('star4', { around: 7, rows: 3, step: 40, size: 14, u: 0.816, shift: 0.5, out: 4 })), melt('#8a2f1f', '#d9642a', '#f0a83a', '#fbe08a'), { out: 0.7 }),
    ribs('Fleur-de-lis', put(on('amphora', { height: 215, width: 135 }), all('fleur', 7, 5, 42, { size: 46, out: 7 })), one('#2f3f8a'), { out: 0.7 }),
    ribs('Wrought iron', put(on('goblet', { height: 190, width: 135 }), all('scroll', 6, 4, 46, { size: 58, out: 7, flip: true })), one('#2f3034'), { out: 0.5 }),
    ribs('Curtain tassels', put(on('jar', { height: 180, width: 130 }), el('tassel', { around: 10, size: 74, t: 0.36, out: 7 }), el('rope', { around: 20, size: 22, t: 0.72, out: 5, wide: 1.4 })), one('#9a2f3a'), { out: 0.7 }),
    glass(ribs('Moorish stars', put(tube(175, 122), el('star8', { around: 8, rows: 4, step: 43, size: 46, shift: 0, out: 6 }), el('quatrefoil', { around: 8, rows: 3, step: 43, size: 18, u: 0.8785, shift: 0, out: 4 })), one('#1f7f8f'), { out: 0.4 })),
    ribs('Gothic tracery', put(on('plinth', { height: 185, width: 125 }), all('quatrefoil', 6, 4, 45, { size: 50, out: 6 })), one('#a8a49a'), { out: 0.5 }),
    ribs('Triskele stone', put(on('urn', { height: 165, width: 145 }), el('triskele', { around: 5, rows: 2, step: 72, size: 72, out: 6 })), one('#6f7f6a'), { out: 0.5 }),
    ribs('Greek temple', put(tube(170, 121), el('greek', { around: 9, rows: 2, step: 128, size: 40, shift: 0, t: 0.5, out: 5 }), el('column', { around: 9, size: 82, t: 0.5, wide: 0.7, out: 6 })), one('#e6dcc4'), { out: 0.4 }),
    ribs('Cornice', put(on('stepped', { height: 170, width: 140 }), el('eggdart', { around: 10, rows: 3, step: 54, size: 42, shift: 0, out: 7 })), one('#d8c8ae'), { out: 0.5 }),
    ribs('Forever', put(on('gourd', { height: 185, width: 130 }), all('infinity', 6, 5, 36, { size: 54, out: 7 })), one('#b06a9a'), { out: 0.6 }),
    ribs('Mooring ropes', put(on('pawn', { height: 185, width: 125 }), el('rope', { around: 12, size: 170, t: 0.48, out: 6 })), one('#cdb288'), { out: 0.4 }),
    ribs('Maypole ribbons', put(on('capsule', { height: 195, width: 120 }), el('ribbon', { around: 9, size: 175, t: 0.5, out: 8 })), melt('#d8436b', '#f08a5a', '#f4c95d', '#7fc4a8'), { out: 0.4 }),
    ribs('Backbone', put(on('hourglass', { height: 200, width: 120 }), el('spine', { around: 6, size: 180, t: 0.5, out: 8 })), one('#e4ddcd'), { out: 0.5 }),
    ribs('Icicles', put(on('corolla', { height: 150 }), el('icicle', { around: 9, size: 84, t: 0.66, out: 8, mix: 0.2 })), melt('#6fa8d0', '#a8d0e4', '#dcecf4', '#ffffff'), { out: 0.5 }),
    ribs('Sergeant stripes', put(on('tower', { twist: 0, sides: 0, height: 190 }), el('chevrons', { around: 8, size: 180, t: 0.5, out: 6 })), one('#56683a'), { out: 0.5 }) ] },
  { label: 'Balls, drips and dents', items: [
    { ...yarn('Cream pebble', put(on('capsule', { height: 200, width: 120 }), el('capsule', { around: 9, rows: 6, step: 26, size: 34, out: 6, mix: 0.4, wide: 1.1 })), { type: 'plain', count: 150, out: 0, tall: 1, drift: 0 }, one('#efe6d2')) }, ribs('Donut shop', put(tube(165, 115), all('donut', 7, 5, 31, { size: 36, out: 8 })), one('#f0a8c0'), { out: 0.7 }), ribs('Moon craters', put(on('moonjar', { height: 160, width: 150 }), el('crater', { around: 8, rows: 6, step: 26, size: 34, out: 5, mix: 1 })), one('#a9a9ae'), { out: 0.5 }),
    { ...yarn('Thumb pot', put(on('pebble', { height: 125, width: 150 }), all('dent', 9, 4, 27, { size: 36, out: 8 })), { type: 'plain', count: 150, out: 0, tall: 1, drift: 0 }, one('#c4683f')) }, ribs('Berries', put(on('teardrop', { height: 180, width: 130 }), all('berry', 7, 5, 31, { size: 36, out: 10 })), one('#8a1f4f'), { count: 110, out: 0.6 }), ribs('Pearl strings', put(on('swan'), el('beads', { around: 12, rows: 4, step: 48, size: 60, shift: 0, t: 0.5, out: 6 })), one('#f4efe6'), { out: 0.5 }), ribs('Honey drip', put(on('beehive'), el('drip', { around: 11, size: 84, t: 0.74, out: 8, mix: 0.6 })), one('#e8a024'), { out: 0.5 }),
    ribs('Soap bubbles', put(on('snowman', { pts: [0.7, 0.92, 1, 0.95, 0.8, 0.7] }), el('bubbles', { around: 7, rows: 6, step: 30, size: 40, out: 11, mix: 0.6 })), melt('#6fb8d8', '#a8d8e0', '#f0c8e0', '#fdf3f8'), { out: 0.5 }) ] },
  { label: 'Clay', items: [
    yarn('Terracotta beads', on('spindle', { height: 210, width: 140, pts: [0.7, 0.86, 1, 1, 0.92, 0.74, 0.5, 0.32, 0.3], puff: 'lumps', ...PUFFS.lumps.set, puffOut: 14 }), { type: 'wave', count: 200, out: 5.5, tall: 1, drift: 0, bunch: 1, bunchForm: 'ball', bunchCount: 24, bunchUp: 24, calm: 0.22 }, one('#c8653a')), yarn('White swirl bottle', on('bottle', { height: 230, width: 130, puff: 'swirls', ...PUFFS.swirls.set, puffAround: 4, puffUp: 2, puffOut: 6 }), { type: 'bead', count: 92, out: 2, width: 0.9, tall: 3, drift: 0.5, calm: 0.18, extra: 0.4 }, one('#f2efe8')),
    ribs('Dripping glaze', puffy('urn', 'drips', { height: 175 }), melt('#7a4a30', '#a8693c', '#3f6f8a', '#dfeef0'), { out: 0.4 }), ribs('Birch bark', puffy('tower', 'bark', { sides: 0, twist: 0, width: 105 }), one('#d9d2c4'), { out: 0.4, hug: 1 }), ribs('Melted wax', puffy('pebble', 'melt', { height: 150, width: 140 }), one('#1f5fd0'), { hug: 1, out: 1.1 }), ribs('Wood grain', puffy('plinth', 'grain'), one('#e8742c'), { out: 0.6 }), ribs('Cracked earth', puffy('gourd', 'pebbles', { width: 125 }), one('#b5552f'), { out: 0.6 }) ] },
  { label: 'Carved and folded', items: [
    { ...yarn('Olive braid', puffy('moonjar', 'twistleaf', { height: 175, width: 150 }), { type: 'wave', count: 190, out: 0.9, tall: 1, drift: 0, jitter: 0.9 }, one('#7a8a2a')) }, ribs('Magenta curls', puffy('capsule', 'curls', { height: 180, width: 130 }), one('#c2206a'), { out: 0.4 }), glass(ribs('Red wave crate', puffy('cylinder', 'eggcrate', { height: 170, width: 125, puffAround: 5, puffUp: 4 }), one('#b8242a'), { hug: 1, out: 1.3 })), glass(ribs('Basalt', puffy('cylinder', 'pits', { height: 165, width: 118, puffAround: 7 }), one('#4a4a50'), { out: 0.8 })),
    glass(ribs('Yellow sparkle', puffy('cylinder', 'sparkle', { height: 165, width: 118, puffAround: 5, puffUp: 3 }), one('#f0c81e'), { out: 0.8, hug: 0.6 })), glass(ribs('Violet drops', puffy('planter', 'drops', { height: 170, width: 120, puffUp: 2, puffAround: 10 }), melt('#2f4fd0', '#5f4fd0', '#a050c8', '#d86ac0'), { out: 0.8 })), ribs('Diamond cones', puffy('cylinder', 'studs', { height: 200, width: 110, puffAround: 11, puffUp: 9, puffSize: 1.15 }), one('#8a6a4c'), { out: 0.4 }),
    glass(yarn('Stepped discs', puffy('cylinder', 'discs', { height: 190, width: 112 }), { type: 'bead', count: 108, out: 1.4, width: 0.85, tall: 2, drift: 0 }, one('#ece6d6'))), ribs('Folded paper', puffy('gem', 'origami', { sides: 0, swing: 0, height: 180, width: 120 }), one('#f3f0ea'), { out: 0.35 }), ribs('Cut crystal', puffy('goblet', 'facets', { width: 130 }), one('#8fc4d8'), { out: 0.3 }), ribs('Stepped pyramids', puffy('monolith', 'ziggurat', { height: 180, width: 115 }), one('#c98a4a'), { out: 0.4 }), ribs('Rock crystal', puffy('star', 'crystal', { lobes: 0, twist: 0, height: 180, width: 125 }), one('#a88fd0'), { out: 0.35 }) ] },
  { label: 'Soft and flowing', items: [
    ribs('Marble drape', puffy('trumpet', 'drape', { width: 130, puffAround: 9 }), one('#f3f0ea'), { out: 0.6 }), ribs('Ruffled collar', puffy('bell', 'ruffles', { height: 170, width: 125 }), one('#f0a8a0'), { out: 0.6 }), ribs('Turning fins', puffy('hourglass', 'fins'), one('#d9a441'), { out: 0.6 }), ribs('Plaited lamp', puffy('lantern', 'plait', { height: 180, width: 120 }), one('#ead9b8'), { out: 0.8 }), ribs('Sea waves', puffy('snake', 'waves', { height: 200, width: 105 }), one('#1597a5'), { out: 0.8 }),
    cords('Twister', { ...puffy('capsule', 'rope', { height: 190, width: 125, puffAround: 3, puffUp: 7, puffOut: 14 }) }, '#d8d022', '#2f7fc0', { count: 84, out: 1.3 }), ribs('Bubble belts', puffy('cylinder', 'belts', { height: 135, width: 110 }), one('#e23fb4')), ribs('Artichoke', puffy('gourd', 'petals', { height: 180, width: 115 }), melt('#22403a', '#4f7a6b', '#94b49f', '#e8efd8'), { out: 0.7 }), ribs('Pine cone', puffy('dewdrop', 'leaves', { from: 'round', height: 180 }), one('#8a5a3b'), { out: 0.6 }),
    glass(ribs('Long capsules', puffy('cylinder', 'capsules', { height: 170, width: 115, puffUp: 4 }), one('#e8a81e'))), ribs('Quilted jar', puffy('jar', 'quilt', { height: 180, width: 120 }), one('#d98a7b'), { out: 0.7 }), ribs('Honeycomb pot', puffy('planter', 'bubbles', { height: 140 }), one('#eaa92b'), { out: 0.7 }), ribs('Woven pot', puffy('bowl', 'weave', { height: 110, width: 170 }), one('#c9a36a'), { out: 0.7 }), ribs('Link chain', puffy('totem', 'chain', { height: 200 }), one('#8f959c'), { out: 0.6 }) ] },
  { label: 'Panels and two sides', items: [
    glass({ ...yarn('Ikat panels', puffy('cylinder', 'panels', { height: 180, width: 125 }), { type: 'bead', count: 132, out: 1.3, width: 0.88, tall: 1, drift: 0, on: 1 },
      { mode: 'mosaic', a: 0, b: 1, palette: ['#1f5fa8', '#2f9f6a', '#e87aa8', '#f3ead2'], stripes: [[0, 22], [2, 5], [0, 9], [3, 3], [2, 14], [3, 3], [0, 9], [2, 5]].map(([slot, h]) => ({ slot, h })) }, { type: 'dashes', size: 9 }) }),
    glass(cords('Moss and plum', on('spindle', { height: 210, width: 125, twist: 55 }), '#4fae5a', '#7b3fa0', { type: 'bead', count: 48, out: 2, width: 0.9 })), cords('Swaying reeds', on('leaning', { lean: 0.1 }), '#4f8a5b', '#e0843a', { count: 40, out: 2.4, sway: 3, swayCount: 1 }), cords('Bolt cords', on('cactus', { lobes: 0 }), '#f2c230', '#2a2a35', { count: 48, out: 2.4, sway: 4, swayCount: 4, swayForm: 'zigzag' }), ribs('Two necks', on('twins'), one('#c96f4a')), ribs('Tripod', on('tripod'), one('#3b5b7a'), { width: 0.3 }) ] },
  { label: 'Travelling lines', items: [
    moves('Aztec cords', on('tower', { twist: 0 }), one('#b8562f'), { count: 60, out: 2.6, sway: 3, swayCount: 2.5, swayForm: 'steps' }), moves('Wild river', on('tornado'), melt('#123a5a', '#2a7fa0', '#8fcfd0', '#f0f6e8'), { count: 72, out: 2.2, sway: 5, swayCount: 1.5, swayForm: 'wander' }), moves('Fishing net', tube(190, 95), one('#2f6f8f'), { count: 60, out: 2, cross: 14 }), moves('Moiré lamp', on('mushroom', { height: 150 }), one('#e9e6df'), { count: 100, out: 2.2, moire: 8 }), moves('Combed hair', on('classic', { width: 125 }), one('#8a5a3c'), { count: 88, out: 1.8, stream: 2.4, streamCount: 4 }), moves('Young forest', on('trumpet', { height: 210 }), melt('#4a3220', '#6f5a2f', '#5f8f4a', '#cfe08f'), { count: 96, out: 3, fork: 2 }),
    moves('Ocean swell', tube(180, 100), melt('#0f2f55', '#2370a0', '#7fc4d0', '#f3f7ee'), { count: 72, out: 2.2, lift: 3, liftCount: 5, liftTurn: 0.6, wavyRim: true }), moves('Mountain rim', on('planter'), one('#6f6a78'), { count: 70, out: 2, lift: 4, liftCount: 6, liftForm: 'peaks', wavyRim: true }), moves('Chevron climb', on('jar'), one('#a8643c'), { count: 92, out: 1.8, climb: 1.8, climbWide: 2 }) ] },
  { label: 'Drawn by stitch length', items: [
    moves('Picnic basket', on('planter', { height: 145 }), one('#c08a4e'), { count: 96, out: 3, bunch: 0.95, bunchForm: 'weave', bunchCount: 12, bunchUp: 12 }), moves('Zen pond', on('pebble', { height: 120 }), one('#d8d0bc'), { count: 124, out: 3.4, bunch: 1, bunchForm: 'ripple', bunchCount: 6, bunchUp: 2 }), moves('Van Gogh sky', on('classic', { width: 125 }), one('#2f66a8'), { count: 112, out: 3.8, bunch: 1, bunchForm: 'whirl', bunchCount: 5, bunchUp: 4 }), moves('Roof tiles', on('pagoda'), one('#a8432f'), { count: 96, out: 3, bunch: 0.95, bunchForm: 'scallop', bunchCount: 12, bunchUp: 10 }),
    moves('Pinwheel', on('goblet'), one('#e8a23a'), { count: 90, out: 3.4, bunch: 1, bunchForm: 'fan', bunchCount: 6, bunchTurn: 0.6 }), moves('Tufted chair', on('cloudpot'), one('#8a2f3f'), { count: 130, out: 3.4, bunch: 1, bunchCount: 9, bunchTurn: 0.35, bunchBoth: true }), moves('Sheaves', on('hourglass'), one('#d8b45a'), { count: 80, out: 3.4, bunch: 1, bunchCount: 10 }), moves('Rosettes', on('swan', { width: 125 }), one('#c86b8a'), { count: 128, out: 3, bunch: 1, bunchForm: 'petal', bunchCount: 6, bunchUp: 7 }), moves('Challah', on('gourd'), one('#c98a3c'), { count: 112, out: 3.4, bunch: 1, bunchForm: 'braid', bunchCount: 8, bunchUp: 7 }),
    moves('Clay bubbles', on('bottle', { height: 210, width: 125 }), one('#d98a6a'), { count: 118, out: 3, bunch: 1, bunchForm: 'ball', bunchCount: 14, bunchUp: 14, calm: 0.15 }), moves('Fountain', on('corolla'), melt('#123f6f', '#2f8fc0', '#a8dcec', '#ffffff'), { count: 110, out: 3, bunch: 1, bunchForm: 'spray', bunchCount: 6, bunchUp: 3 }), moves('Escher stairs', on('stepped'), one('#6a7078'), { count: 88, out: 3, bunch: 1, bunchForm: 'stairs', bunchCount: 6, bunchUp: 14 }) ] },
  { label: 'Shaded lines', items: [
    lines('Cloud lines', on('lantern', { height: 180, width: 112 }), 'clouds', 11, 0.32, '#1f3f6e', '#efe8dc'), lines('Ikat lamp', on('mushroom', { height: 170 }), 'ikat', 20, 0.6, '#1d5a45', '#efe6d3'), glass(lines('Smoked glass', tube(220, 105), 'smoke', 14, 0.8, '#2f3138', '#d9dfe2')), lines('Dunes', on('driftstone'), 'dunes', 13, 0.7, '#c9713f', '#f6e3c5'), lines('Lagoon', on('dewdrop'), 'water', 12, 0.6, '#0f6b78', '#e6f1ea'),
    lines('Walnut', on('bean'), 'wood', 8, 1.2, '#5b3421', '#d9b384'), lines('Northern light', on('tornado', { sway: 0, twist: 120 }), 'aurora', 12, 1, '#1d7a63', '#1b2347'), lines('Contour map', on('pebble', { height: 130 }), 'contours', 12, 0.8, '#8a4b2c', '#f1e4cd'), lines('Agate', on('onion'), 'agate', 9, 0.8, '#7b2f4b', '#f3dccf'), lines('Marbled bowl', on('bowl'), 'marble', 9, 1, '#274b7a', '#f4efe6'), lines('Zebra', on('hourglass'), 'zebra', 13, 0.8, '#1a1a1c', '#f5f1e8'), lines('Flames', on('teardrop'), 'flames', 12, 1, '#d8432a', '#f7c65a') ] },
  { label: 'Two-colour pictures', items: [
    folk('Folk vase', on('jar'), ['person', 'heart', 'bird', 'squirrel', 'leaf'], 'lace', '#f4e6d2', '#d9343f'), knit('Nordic', on('lantern'), 'nordic', 8, '#f4efe4', '#8f2430'), knit('Greek vase', on('amphora', { height: 220, width: 130 }), 'key', 8, '#23201f', '#d98a4a'), knit('Houndstooth', on('house', { height: 130 }), 'hounds', 8, '#222226', '#f1ece2'), knit('Folk hearts', on('hearts'), 'folkheart', 8, '#fff1e0', '#c7363f'), knit('Mushroom wood', on('urn'), 'shrooms', 8, '#f4e5cf', '#a63d2f'), knit('Cubes', on('monolith', { width: 110, height: 160 }), 'cubes', 9, '#2b4c7e', '#f2e9d8'), knit('Celtic braid', on('totem'), 'celtic', 9, '#1f5f4a', '#ead9a8'),
    knit('Bulging checks', on('capsule'), 'optic', 9, '#1f1d20', '#f4efe6'), knit('Vortex', on('moonjar'), 'vortex', 10, '#c23b2a', '#f6e8d0'), knit('Kilim', on('planter'), 'kilim', 9, '#a8322a', '#f0dcb8'), knit('Guilloche', on('classic'), 'guilloche', 10, '#1f5f5a', '#f0e2b8'), knit('Maze', on('gearpot'), 'maze', 7, '#1e1e22', '#f2eee6', { density: 0.35 }), knit('Paisley', on('petalbox', { twist: 0 }), 'paisley', 7, '#7a2e6a', '#f3dcb8'), knit('Evil eye', on('bottle', { width: 115 }), 'eyes', 10, '#1f4fa8', '#f2f4f7'), knit('Sun rays', on('saucer'), 'rays', 7, '#e8932a', '#fbeecb'), knit('Barcode', on('leaning'), 'barcode', 9, '#18181b', '#f5f3ee'),
    knit('Orbits', on('snowman'), 'orbit', 8, '#f4c95d', '#1c2350'), knit('Jewel box', on('gem', { height: 170, swing: 0, twist: 0 }), 'gems', 6, '#1f7f6f', '#eef3e2', { density: 0.7 }), knit('Leopard', on('swan'), 'leopard', 7, '#2a211c', '#d9a45c', { density: 0.45 }) ] },
  { label: 'Loops and lace', items: [
    yarn('Sage scatter', on('cylinder'), { type: 'bead', count: 64, out: 2, tall: 3, drift: 0.25 }, two('#5f8f7b', '#f3ead2'), { type: 'scatter', density: 0.5, fade: -0.75 }), yarn('Loop fringe', on('bell'), { type: 'loop', count: 70, out: 3.5, tall: 3, drift: 0.5, grow: 0.5 }, one('#e8b84a')), yarn('Bat wings', on('hourglass'), { type: 'cup', count: 36, out: 4, tall: 1, drift: 0 }, one('#3c3550')), yarn('Fringe', on('trumpet'), { type: 'fringe', count: 40, out: 3.4, tall: 2, drift: 0.25 }, melt('#7a2e3a', '#c9472f', '#f2b8a0', '#fdf1e1')),
    moves('Rolling surf', on('bowl', { height: 100 }), melt('#0f3a5f', '#2f7fa8', '#9fd4dc', '#f7faf5'), { type: 'hook', count: 60, out: 3.4 }), 
    moves('Clover lace', on('petalbox'), one('#4f8a4a'), { type: 'trefoil', count: 40, out: 4.4, width: 0.85 }), 
    moves('Tulip lace', on('lotus'), melt('#4f7f4a', '#a0b85a', '#f0a8b8', '#d9436b'), { type: 'tulip', count: 42, out: 4 }) ] },
]
/** Everything on a ready design, in words, so that a search finds it. */
export const about = ({ shape: S, stitch: T, pattern: P, glass }: Look) => [SHAPES[S.preset]?.label, ...S.parts.map(p => `${PARTS[p.kind][0]} ${PART_GROUPS.find(g => g.items.includes(p.kind))!.label}`), S.puff !== 'none' && PUFFS[S.puff].label, STITCHES.find(x => x[0] === T.type)?.[1], P.type !== 'all' && PATTERNS.find(x => x[0] === P.type)?.[1], glass && 'glass container inside'].filter(Boolean).join(' ')
/** What a ready design is built on. No two may be the same. */
export function idea({ shape: S, stitch: T, pattern: P, color: C, light, lamp }: Look) {
  if (S.trophy) return `trophy: ${S.preset}`
  if (S.open) return `lamp: ${lamp ?? 'pendant'} ${S.preset}`
  if (light) return `candle: ${S.preset} ${S.lobes} for ${light}`
  if (S.parts.length) return `on the wall: ${S.parts[0].kind}`
  if (S.puff !== 'none') return `raised: ${S.puff}`
  if (S.necks > 1 || S.legs > 1) return S.necks > 1 ? 'necks' : 'legs'
  if (P.type && P.type !== 'all') return `pattern: ${P.type}`
  const ways = [T.sway && `sway ${T.swayForm ?? 'round'}`, T.cross && 'cross', T.moire && 'moire', T.stream && 'comb', T.fork && 'fork', T.bunch && `bunch ${T.bunchForm ?? 'groups'}${T.bunchBoth ? ' both' : ''}`, T.lift && `lift ${T.liftForm ?? 'round'}`, T.climb && `climb ${T.climbWide ? 'wide' : ''}`].filter(Boolean)
  return ways.length ? `motion: ${ways.join(' + ')}` : `stitch: ${T.type}${T.sides ? ', two sides' : ''}${C.mode === 'stripes' ? ', stripes' : ''}`
}

export const strong = (p: Design['print']): Design['print'] => ({ ...p, loops: Math.max(3, p.loops), floor: Math.max(6, p.floor) })
/** Printer settings are kept. */
export function openLook(l: Look, now: Design): Design {
  const d = defaultDesign()
  const next: Design = { ...d, name: l.label, section: sectionOf(l.shape.preset), shape: l.shape, stitch: { ...d.stitch, ...l.stitch }, pattern: { ...d.pattern, fade: 0, ...l.pattern }, color: { ...d.color, ...l.color, own: l.color.palette ?? d.color.palette }, bands: l.bands ?? [], print: now.print, glass: { ...now.glass, on: false, foot: 1, sides: l.glass?.sides ?? 0 } }
  // a trophy's wall and floor are thick enough that it has no weak point
  if (l.shape.trophy) next.print = strong(next.print)
  if (l.glass) next.glass = fitGlass(next, l.glass.full)
  if (l.shape.open) { const k = LAMP_KINDS.find(k => k.id === (l.lamp ?? 'pendant'))!; next.lamp = { ...freshLamp(), kind: k.id, join: k.join, rod: ROD[k.join] }; if (k.id !== 'pendant') next.lamp.parts = Math.min(4, partsNeeded(next)) }
  if (l.light) { const c = { ...freshCandle(l.light, FLAME_SAFE.includes(now.print.material)), cups: l.shape.preset === 'cluster' ? l.shape.lobes : 1 }; Object.assign(next, fitTo({ ...next, candle: c }, c)) }
  next.pattern.cast = l.cast ?? []
  if (l.cast) next.pattern.image = story(l.cast, next)
  // thick lines need wider gaps
  next.stitch.count = Math.min(next.stitch.count, Math.floor((Math.PI * l.shape.width) / (now.print.lw * (l.stitch.type === 'line' ? 1.6 : 2.6))))
  if (l.stitch.type === 'line') next.stitch.out = Math.round(now.print.lw * 7) / 10
  return next
}
