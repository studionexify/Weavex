// Stlnex ready designs. Groups marked creators are made from pictures people sent in; the rest are Weavex's own.
import { type Deform, type Kind, type Model, type Section, type Texture, type Where, TILE, freshSection, fromAny } from './model.ts'
import { RINGS } from './remix.ts'
import { freshLamp } from '../engine/design.ts'

export interface Look { label: string; by?: 'creators'; model: Model }
type Part<T> = Partial<Omit<T, 'where'>> & { where?: Partial<Where> }
/** What differs from a fresh design. A single deform or texture needs no list. */
type Some = Partial<Omit<Model, 'paint' | 'rim' | 'zig' | 'deforms' | 'textures' | 'section'>> & { section?: Partial<Section> } & { deform?: Part<Deform>; texture?: Part<Texture>; deforms?: Part<Deform>[]; textures?: Part<Texture>[]; paint?: Part<Model['paint']>; rim?: Partial<Model['rim']>; zig?: Partial<Model['zig']> }

const WHITE = '#f4f2ee', RED = '#c8201c', BLACK = '#1c1c1f'
const mk = (label: string, kind: Kind, x: Some, by?: 'creators'): Look => ({ label, by, model: fromAny({ ...x, section: freshSection(x.section), name: label, kind }) })
const shade = (label: string, width: number, height: number, pts: number[], texture: Some['texture'], more: Some = {}) =>
  mk(label, 'shade', { width, height, pts, thick: 1.8, socket: 40, texture: { holes: true, ...texture }, paint: { colors: [WHITE, RED, BLACK, '#5fb7c9'] }, ...more })
/** A standing lamp shade: no flange, a foot plate and a join to the metal, in parts when it is tall. */
const stand = (label: string, lamp: Model['lamp']['kind'], width: number, height: number, pts: number[], texture: Some['texture'], more: Some = {}, parts = 1) => {
  const join = ({ pendant: 'tube', table: 'tube', floor: 'socket', sconce: 'plate', lantern: 'ring' } as const)[lamp]
  return shade(label, width, height, pts, texture, { socket: 0, lamp: { ...freshLamp(), kind: lamp, join, rod: join === 'socket' ? 16 : 10, parts }, ...more })
}
/** black, white and red, the creators' colours */
const cr = (a: number, inside = -1, more: Partial<Model['paint']> = {}): Partial<Model['paint']> => ({ colors: [WHITE, RED, BLACK, '#c9c9cc'], a, inside, ...more })

/** A tile from a shape: f is how far inside it a point is, in tiles, x to the right and y up. */
const tile = (f: (x: number, y: number) => number) => Array.from({ length: TILE * TILE }, (_, i) => Math.round(9 * Math.min(1, Math.max(0, 0.5 + (f(((i % TILE) + 0.5) / TILE, 1 - (Math.floor(i / TILE) + 0.5) / TILE) * TILE) / 2)))).join('')
const LEAF = (rib: number) => tile((x, y) => { const w = 0.3 * Math.sin(Math.PI * Math.min(1, Math.max(0, (y - 0.05) / 0.9))) ** 0.8, d = Math.abs(x - 0.5); return Math.min(w - d, rib ? d - rib : 1) })
const STAR8 = tile((x, y) => { const a = Math.abs(x - 0.5), b = Math.abs(y - 0.5); return Math.max(0.27 - Math.max(a, b), 0.27 - (a + b) / Math.SQRT2, 0.1 - (0.5 - a + 0.5 - b) / Math.SQRT2) })
const FAN = tile((x, y) => { for (let k = -2; k < 5; k++) for (const c of [-1, 0, 1, 2]) { const r = Math.hypot(x - c - (k & 1 ? 0.5 : 0), y - k * 0.25); if (r < 0.5) return Math.abs(((r * 6 + 0.25) % 1) - 0.5) / 6 - 0.045 } return 0 }) // the front fan hides the ones behind it
const KEY = ['11111100', '10000100', '10110100', '10100100', '10111100', '10000000', '11111111', '00000000'].map(l => [...l].map(c => (c === '1' ? '9999' : '0000')).join('').repeat(4)).join('')
const SKY = tile((x, y) => Math.max(...[[0.27, 0.72, 0.21], [0.74, 0.36, 0.14], [0.2, 0.2, 0.08], [0.8, 0.84, 0.08]].map(([a, b, r]) => { const u = x - a, v = y - b, h = Math.hypot(u, v), k = Math.abs(((Math.atan2(u, v) / Math.PI) * 2.5 + 10.5) % 1 - 0.5) * 2; return r * (0.5 + 0.5 * k) - h })))
const SPINE = tile((x, y) => 0.12 - Math.hypot(x - 0.5, y - 0.5))
const RISING = [0, 0.25, 0.5, 0.75, 1], FALLING = [1, 0.75, 0.5, 0.25, 0]

export const LOOKS: Look[] = [
  // the white pendant shades from the picture: lace, knit, scales and basket weave, printed upside down from the holder flange
  shade('Lace drop', 150, 210, [0.86, 1, 0.95, 0.8, 0.6, 0.42, 0.34], { type: 'lace', size: 12 }),
  shade('Lace onion', 210, 170, [0.8, 0.98, 1, 0.85, 0.55, 0.34, 0.26], { type: 'lace', size: 11 }),
  shade('Knit cone', 130, 230, [0.92, 1, 0.92, 0.78, 0.6, 0.45, 0.38], { type: 'knit', size: 6, depth: 1.2 }),
  shade('Scale drop', 150, 250, [0.8, 0.98, 1, 0.92, 0.75, 0.55, 0.36], { type: 'fishscale', size: 12, depth: 1.4 }, { zig: { count: 22, depth: 7 } }),
  shade('Spinning top', 220, 150, [0.62, 0.92, 1, 0.8, 0.55, 0.35, 0.26], { type: 'basket', size: 9, depth: 1.5 }),
  shade('Lace bell', 230, 140, [1, 0.78, 0.55, 0.4, 0.3, 0.24, 0.22], { type: 'stars', size: 11 }),
  shade('Honey onion', 200, 180, [0.75, 0.95, 1, 0.82, 0.55, 0.32, 0.26], { type: 'honeycomb', size: 9 }),

  // the creators' vases, now with their real holes, folds and red insides
  mk('Red cells', 'vase', { width: 115, height: 240, pts: [0.82, 0.94, 1, 1, 0.98, 0.95, 0.92, 0.97], deform: { type: 'cells', count: 7, amount: 6, holes: true }, rim: { slant: 30 }, paint: cr(0, 1) }, 'creators'),
  mk('Crumpled night', 'vase', { width: 115, height: 250, pts: [0.82, 0.8, 0.8, 0.86, 0.82, 0.88, 0.92, 1], organic: 0.3, deform: { type: 'crumple', count: 5, amount: 9 }, rim: { waves: 2, wave: 14 }, paint: cr(2, 1) }, 'creators'),
  mk('Pumice', 'vase', { width: 110, height: 240, pts: [0.76, 0.84, 0.92, 0.86, 0.96, 1, 0.9, 0.98, 0.88], organic: 0.4, deform: { type: 'pores', count: 6, amount: 7, holes: true }, rim: { waves: 2, wave: 20 }, paint: cr(2, 1, { colors: [WHITE, RED, '#2a1d1d', '#c9c9cc'] }) }, 'creators'),
  mk('Spiral flare', 'vase', { width: 125, height: 200, pts: [0.44, 0.44, 0.48, 0.56, 0.68, 0.84, 1], sides: 5, soft: 0.4, twist: 200, deform: { type: 'spiral', count: 5, amount: 4, turn: 0.55 }, rim: { slant: 25 }, paint: cr(2, -1, { colors: [WHITE, RED, '#2e2f33', '#c9c9cc'] }) }, 'creators'),
  mk('Slant herringbone', 'vase', { width: 95, height: 240, pts: [1, 0.97, 0.94, 0.91, 0.88, 0.85, 0.83], texture: { type: 'herring', size: 8, depth: 1.2, from: 0.3, to: 0.72 }, rim: { slant: 45 }, paint: cr(2, 1, { mode: 'bands', count: 3, a: 2, b: 3 }) }, 'creators'),
  mk('Ember crystal', 'vase', { width: 100, height: 230, pts: [0.52, 0.78, 0.95, 1, 0.95, 0.85, 0.7, 0.56], sides: 5, soft: 0, twist: 25, deform: { type: 'facets', count: 6, amount: 5 }, rim: { slant: 20 }, paint: cr(2, 1) }, 'creators'),
  mk('Speckled foam', 'vase', { width: 122, height: 200, pts: [0.7, 0.8, 0.9, 0.97, 1, 1, 0.97, 0.9], deform: { type: 'bubbles', count: 9, amount: 8 }, paint: cr(0, -1, { mode: 'speckle', b: 1, amount: 0.5 }) }, 'creators'),
  mk('Red lattice', 'vase', { width: 115, height: 240, pts: [0.62, 0.8, 0.95, 1, 1, 0.95, 0.86, 0.8], deform: { type: 'lattice', count: 4, amount: 5, turn: 1.3, holes: true }, paint: cr(2, 1) }, 'creators'),
  mk('Scarlet scales', 'vase', { width: 130, height: 250, pts: [0.62, 0.8, 0.92, 1, 1, 0.97, 0.9, 0.78, 0.5, 0.36, 0.44], deform: { type: 'scales', count: 7, amount: 6 }, paint: cr(1) }, 'creators'),

  // Weavex's own starting points for the rest of the generators
  mk('Pleat planter', 'planter', { width: 160, height: 140, pts: [0.8, 0.9, 1, 1, 1], deform: { type: 'pleats', count: 14, amount: 6 }, paint: { colors: ['#c0663f', '#e9d9c3', BLACK, '#4f7a4a'] } }),
  mk('Pyramid vase', 'vase', { width: 110, height: 220, pts: [0.7, 0.9, 1, 0.9, 0.7, 0.6, 0.66], deform: { type: 'diamonds', count: 10, up: 8, amount: 4 }, paint: { colors: ['#e8e2d6', '#1f3f6e', BLACK, '#c9a23c'], mode: 'relief', b: 1, amount: 0.6 } }),
  mk('Ripple bowl', 'bowl', { width: 200, height: 80, pts: [0.5, 0.8, 0.95, 1], deform: { type: 'rings', up: 6, amount: 3 }, paint: { colors: ['#7f9a86', '#f2efe9', BLACK, '#c9a23c'] } }),
  mk('Wave planter', 'planter', { width: 150, height: 150, pts: [0.82, 0.92, 1, 1, 0.98], deform: { type: 'waves', count: 6, up: 2, amount: 5 }, paint: { colors: ['#2a7fa0', '#f2efe9', BLACK, '#c9a23c'], mode: 'relief', b: 1, amount: 0.7 } }),
  mk('Basket planter', 'planter', { width: 170, height: 150, pts: [0.84, 0.94, 1, 1, 1], texture: { type: 'basket', size: 12, depth: 1.8 }, paint: { colors: ['#c08a4e', '#f2efe9', BLACK, '#c9a23c'] } }),
  mk('Diamond lantern', 'vase', { width: 110, height: 200, pts: [1, 1, 1, 0.96, 0.92], texture: { type: 'diamondholes', size: 10 }, paint: { colors: ['#f2e7d0', RED, BLACK, '#c9a23c'] } }),
  mk('Knit vase', 'vase', { width: 115, height: 210, pts: [0.75, 0.92, 1, 0.92, 0.72, 0.62, 0.68], texture: { type: 'knit', size: 6, depth: 1.2 }, paint: { colors: ['#a998d6', '#f2efe9', BLACK, '#c9a23c'], mode: 'bands', count: 5, b: 1 } }),
  mk('Stone grain', 'vase', { width: 110, height: 190, pts: [0.72, 0.9, 1, 0.98, 0.86, 0.72, 0.7], organic: 0.5, texture: { type: 'grain', size: 4, depth: 0.8 }, paint: { colors: ['#8a8378', '#f2efe9', BLACK, '#c9a23c'] } }),
  mk('Twisted flute', 'vase', { width: 100, height: 230, pts: [0.8, 0.95, 1, 0.9, 0.75, 0.7, 0.78], twist: 120, deform: { type: 'pleats', count: 9, amount: 5, turn: 0.6 }, paint: { colors: ['#1f6b4a', '#f2efe9', BLACK, '#c9a23c'], mode: 'spiral', count: 9, b: 1, amount: 0.3 } }),

  // standing lamps, the same four as in Gcodnex: open at both ends, on a foot plate, the tall one in two parts joined by a split sleeve
  stand('Walnut desk lamp', 'table', 170, 160, [1, 1, 1, 1, 1, 0.97, 0.84], { type: 'knit', size: 7, depth: 1, holes: false }, { paint: { colors: ['#4a2e1c', '#d8c3a0', BLACK, WHITE], mode: 'bands', count: 6, b: 1 } }),
  stand('Sand column', 'floor', 170, 400, [1, 0.96, 0.93, 0.92, 0.93, 0.96, 1], { type: 'wavy', size: 8, depth: 1, holes: false }, { paint: { colors: ['#d9c7a6', WHITE, BLACK, RED] } }, 2),
  stand('Terracotta sconce', 'sconce', 160, 150, [1, 0.97, 0.9, 0.8, 0.68, 0.56, 0.46], { type: 'ribs', size: 5, depth: 1, holes: false }, { paint: { colors: ['#b85c38', WHITE, BLACK, RED] } }),
  stand('Night lantern', 'lantern', 190, 240, [0.86, 0.96, 1, 1, 1, 0.96, 0.86], { type: 'honeycomb', size: 9, depth: 1, holes: true }, { paint: { colors: ['#f1e6cf', RED, BLACK, WHITE] } }),

  // lamp shades that need layers, drawn tiles or a drawn cross-section
  shade('Leaf canopy', 210, 150, [1, 0.96, 0.86, 0.68, 0.46, 0.3, 0.26], { type: 'drawn', tile: LEAF(0), drop: true, size: 24, from: 0.06, to: 0.82 }, { paint: { colors: ['#dfe6d2', '#3f6b46', BLACK, '#c9a23c'] } }),
  shade('Moorish star', 180, 200, [0.66, 0.92, 1, 0.9, 0.64, 0.4, 0.3], { type: 'drawn', tile: STAR8, size: 26 }, { paint: { colors: ['#d8b46a', '#7a3b1e', BLACK, WHITE] } }),
  shade('Paper lantern', 200, 190, [0.45, 0.82, 0.98, 1, 0.9, 0.66, 0.36], {}, { textures: [], deform: { type: 'rings', up: 12, amount: 4 }, paint: { colors: ['#f6ead0', RED, BLACK, WHITE] } }),
  shade('Pleated bell', 220, 160, [1, 0.88, 0.72, 0.56, 0.42, 0.32, 0.28], {}, { textures: [], deform: { type: 'pleats', count: 30, amount: 6, curve: [1, 0.95, 0.8, 0.55, 0.2] }, paint: { colors: ['#e7b7b0', WHITE, BLACK, '#8a2f4a'] } }),
  shade('Globe lattice', 190, 190, [0.5, 0.86, 1, 1, 0.88, 0.62, 0.34], {}, { textures: [], thick: 2.6, deform: { type: 'lattice', count: 7, amount: 4, turn: 1.1, holes: true }, paint: { colors: ['#e9dcc3', RED, BLACK, WHITE] } }),
  shade('Tulip skirt', 200, 180, [1, 0.94, 0.84, 0.7, 0.54, 0.38, 0.28], { type: 'dots', size: 8, curve: [1, 1, 0.8, 0.4, 0.1] }, { ...RINGS.Flower, morph: [1, 0.9, 0.65, 0.3, 0], rim: { waves: 6, wave: 14 }, paint: { colors: ['#e27a5f', '#f3c9b8', BLACK, WHITE] } }),
  shade('Night sky', 170, 220, [1, 0.97, 0.9, 0.78, 0.62, 0.45, 0.32], { type: 'drawn', tile: SKY, drop: true, size: 32 }, { paint: { colors: ['#1d2a56', '#e8c35a', BLACK, WHITE], inside: 1 } }),
  shade('Swirl jellyfish', 220, 140, [0.94, 1, 0.94, 0.78, 0.56, 0.36, 0.26], { type: 'diamondholes', size: 11, where: { type: 'spiral', count: 8, turn: 0.5, size: 0.5, soft: 0.1 } }, { rim: { waves: 8, wave: 16 }, swirl: 60, paint: { colors: ['#bfe0e2', '#2a7fa0', BLACK, WHITE] } }),
  shade('Terrace dome', 210, 150, [1, 0.94, 0.84, 0.72, 0.56, 0.4, 0.3], {}, { textures: [], deform: { type: 'steps', up: 6, amount: 7, turn: 0 }, zig: { count: 28, depth: 5 }, paint: { colors: [WHITE, '#c9a23c', BLACK, RED], inside: 1 } }),

  // vases
  mk('Star twist', 'vase', { width: 130, height: 230, pts: [0.7, 0.92, 1, 0.9, 0.68, 0.56, 0.66], ...RINGS.Star, twist: 110, paint: { colors: ['#6b3fa0', WHITE, BLACK, '#c9a23c'] } }),
  mk('Turbine', 'vase', { width: 130, height: 210, pts: [0.6, 0.8, 0.94, 1, 0.94, 0.84, 0.8], ...RINGS.Blades, twist: 80, paint: { colors: ['#1f2f3a', '#e8a13c', BLACK, WHITE], inside: 1 } }),
  mk('Greek amphora', 'vase', { width: 150, height: 230, pts: [0.42, 0.72, 0.96, 1, 0.74, 0.4, 0.5], texture: { type: 'drawn', tile: KEY, holes: false, size: 24, depth: 1.4, where: { type: 'band', at: 0.498, size: 0.285, soft: 0 } }, paint: { colors: ['#b5562f', '#221a18', BLACK, WHITE], mode: 'tips', b: 1, amount: 0.5 } }),
  mk('Swan neck', 'vase', { width: 120, height: 245, pts: [0.7, 0.96, 1, 0.72, 0.36, 0.26, 0.24, 0.32], bend: { path: [0, 0, 0.12, 0.42, 0.34], turn: 0 }, rim: { slant: 18 }, deform: { type: 'pleats', count: 24, amount: 2.5, turn: 0.4, curve: FALLING }, paint: { colors: ['#eef0ee', '#2f3b4a', BLACK, WHITE] } }),
  mk('Corkscrew', 'vase', { width: 90, height: 250, pts: [0.9, 1, 0.92, 0.92, 0.92, 0.88, 0.9], bend: { path: [0, 0.2, 0.24, 0.24, 0.2], turn: 1.6 }, texture: { type: 'ribs', size: 5, depth: 0.8 }, paint: { colors: ['#e0673a', WHITE, BLACK, '#c9a23c'] } }),
  mk('Contour canyon', 'vase', { width: 125, height: 220, pts: [0.78, 0.96, 1, 0.92, 0.8, 0.78, 0.9], texture: { type: 'topo', size: 12, depth: 1.6 }, paint: { colors: ['#c98a5a', '#6e2f1c', BLACK, WHITE], mode: 'tips', b: 1, amount: 0.5 } }),
  mk('Heart spiral', 'vase', { width: 130, height: 210, pts: [0.8, 0.9, 0.96, 1, 0.96, 0.9, 0.9], ...RINGS.Heart, twist: 150, paint: { colors: ['#d23c5b', WHITE, BLACK, '#f3c9b8'] } }),
  mk('Window knit', 'vase', { width: 125, height: 220, pts: [0.84, 0.97, 1, 1, 0.97, 0.88, 0.8], textures: [{ type: 'knit', size: 7, depth: 1.3 }, { type: 'honeycomb', size: 7, where: { type: 'windows', count: 5, up: 3, turn: 1.5, size: 0.7, soft: 0 } }], paint: { colors: ['#e9ddc7', '#35506b', BLACK, WHITE], inside: 1 } }),
  mk('Harlequin', 'vase', { width: 115, height: 230, pts: [0.7, 0.9, 1, 0.94, 0.78, 0.62, 0.72], deform: { type: 'facets', count: 9, amount: 4 }, paint: { colors: ['#f2efe9', '#1f3f6e', BLACK, '#c9a23c'], mode: 'checks', count: 10, b: 1 } }),
  mk('Silk moire', 'vase', { width: 120, height: 230, pts: [0.62, 0.72, 0.9, 1, 0.94, 0.7, 0.54, 0.6], deform: { type: 'moire', count: 18, up: 6, amount: 5 }, paint: { colors: ['#3e8f86', '#d9efe8', BLACK, WHITE] } }),
  mk('Sea fans', 'vase', { width: 130, height: 210, pts: [0.7, 0.94, 1, 0.9, 0.66, 0.5, 0.56], texture: { type: 'drawn', tile: FAN, holes: false, size: 32, depth: 1.3 }, paint: { colors: ['#1f4f86', '#f2efe9', BLACK, WHITE], mode: 'tips', b: 1, amount: 0.5 } }),
  mk('Half lace', 'vase', { width: 120, height: 220, pts: [0.66, 0.86, 1, 0.98, 0.84, 0.7, 0.78], organic: 0.4, texture: { type: 'lace', size: 12, where: { type: 'spiral', count: 1, turn: 1, size: 0.45, soft: 0.05 } }, paint: { colors: [WHITE, '#2f6f5e', BLACK, '#c9a23c'], mode: 'area', b: 1, where: { type: 'spiral', count: 1, turn: 1, size: 0.52, soft: 0 } } }),
  mk('Hourglass ribbon', 'vase', { width: 130, height: 220, pts: [0.96, 0.8, 0.58, 0.46, 0.58, 0.82, 1], deform: { type: 'pleats', count: 16, amount: 6, curve: [1, 0.7, 0.3, 0.7, 1] }, swirl: 200, turning: [0, 0.5, 1, 0.5, 0], paint: { colors: ['#e3b23c', '#7a3b1e', BLACK, WHITE] } }),
  mk('Bamboo', 'vase', { width: 80, height: 245, pts: [1, 0.98, 0.96, 0.95, 0.94, 0.93, 0.92], deforms: [{ type: 'steps', up: 5, amount: 5 }], texture: { type: 'ribs', size: 4, depth: 0.5 }, paint: { colors: ['#7fa05a', '#4f6f34', BLACK, '#e9ddc7'], inside: 3 } }),

  // planters
  mk('Cactus pot', 'planter', { width: 150, height: 150, pts: [0.7, 0.92, 1, 1, 0.9], deform: { type: 'pleats', count: 12, amount: 10 }, texture: { type: 'drawn', tile: SPINE, holes: false, size: 15, depth: 2.4 }, paint: { colors: ['#4f7f4a', '#f2efe9', BLACK, '#c9a23c'], mode: 'tips', b: 1, amount: 0.45 } }),
  mk('Brick pot', 'planter', { width: 160, height: 140, pts: [0.9, 0.94, 0.98, 1, 1], sides: 6, soft: 0.35, texture: { type: 'bricks', size: 26, depth: 1.4 }, paint: { colors: ['#e6ddd0', '#a9472c', BLACK, WHITE], mode: 'tips', b: 1, amount: 0.5 } }),
  mk('Leaf relief', 'planter', { width: 170, height: 150, pts: [0.76, 0.92, 1, 1, 0.98], texture: { type: 'drawn', tile: LEAF(0.02), holes: false, drop: true, size: 34, depth: 2.2 }, paint: { colors: ['#efe7d6', '#4f7a4a', BLACK, WHITE], mode: 'tips', b: 1, amount: 0.5 } }),
  mk('Clover pot', 'planter', { width: 180, height: 130, pts: [0.86, 0.95, 1, 1, 0.97], ...RINGS.Clover, twist: 40, texture: { type: 'ribs', size: 6, depth: 0.9 }, paint: { colors: ['#6d9a7c', '#f2efe9', BLACK, WHITE] } }),
  mk('Low-poly pot', 'planter', { width: 160, height: 140, pts: [0.72, 0.9, 1, 1, 0.92], sides: 8, soft: 0, deform: { type: 'facets', count: 8, amount: 10, seed: 5 }, paint: { colors: ['#3a4a6b', '#e39a86', BLACK, WHITE], mode: 'gradient', b: 1, amount: 0.3 } }),
  mk('Dune pot', 'planter', { width: 170, height: 140, pts: [0.84, 0.95, 1, 1, 0.98], deform: { type: 'dunes', count: 9, up: 7, amount: 5, turn: 0 }, paint: { colors: ['#d9b98a', '#a8733f', BLACK, WHITE] } }),
  mk('Scale pot', 'planter', { width: 160, height: 150, pts: [0.7, 0.9, 1, 1, 0.94], texture: { type: 'fishscale', size: 18, depth: 2.2 }, paint: { colors: ['#2b6e78', '#8fd0c8', BLACK, '#c9a23c'], mode: 'gradient', b: 1, amount: 0.2 } }),

  // bowls
  mk('Lotus bowl', 'bowl', { width: 210, height: 90, pts: [0.44, 0.7, 0.88, 1], ...RINGS.Petals, repeat: 9, morph: RISING, rim: { waves: 9, wave: 14 }, paint: { colors: ['#f0c6cf', '#b8325e', BLACK, WHITE], inside: 1 } }),
  mk('Lace bowl', 'bowl', { width: 220, height: 85, pts: [0.5, 0.78, 0.92, 1], thick: 2.4, texture: { type: 'stars', size: 17 }, paint: { colors: ['#f2efe9', RED, BLACK, '#c9a23c'] } }),
  mk('Shell bowl', 'bowl', { width: 210, height: 85, pts: [0.42, 0.72, 0.9, 1], deform: { type: 'pleats', count: 22, amount: 8, turn: 0.35, curve: RISING }, paint: { colors: ['#efe0cf', '#d88a6a', BLACK, WHITE], inside: 1 } }),
  mk('Nest bowl', 'bowl', { width: 200, height: 95, pts: [0.56, 0.84, 0.97, 1], thick: 3, deform: { type: 'cells', count: 16, amount: 3, holes: true }, paint: { colors: ['#2a2a2e', '#e3b23c', BLACK, WHITE], inside: 1 } }),
  mk('Star bowl', 'bowl', { width: 220, height: 80, pts: [0.48, 0.76, 0.92, 1], ...RINGS.Star, repeat: 7, morph: RISING, twist: 35, paint: { colors: ['#24505a', '#e8c35a', BLACK, WHITE], inside: 1 } }),
  mk('Pebble bowl', 'bowl', { width: 200, height: 80, pts: [0.6, 0.9, 1, 0.94], ...RINGS.Pebble, organic: 0.5, texture: { type: 'grain', size: 4, depth: 0.6 }, paint: { colors: ['#cfc8bb', '#5b5750', BLACK, WHITE], mode: 'speckle', b: 1, amount: 0.35 } }),
  // Weavex's own trophies: closed on top, smooth, in metal colours
  mk('Victory flame', 'trophy', { cover: true, plinth: { on: true, sides: 4, width: 0, height: 40, taper: 0.06, plate: true, slot: 2 }, width: 95, height: 220, pts: [0.86, 0.66, 0.56, 0.62, 0.8, 0.96, 1], section: { type: 'points', n: 3, depth: 0.4, pinch: -0.5, skew: 0.6 }, twist: 150, paint: { colors: ['#c9a23c', '#2a2a2d', WHITE, RED], a: 0 } }),
  mk('Crystal spire', 'trophy', { cover: true, plinth: { on: true, sides: 4, width: 0, height: 40, taper: 0.06, plate: true, slot: 2 }, width: 90, height: 230, pts: [1, 0.86, 0.74, 0.66, 0.6, 0.55, 0.5], section: { type: 'super', n: 3, n1: 4.5, n2: 10, n3: 10, depth: 0.85 }, twist: 60, deform: { type: 'facets', count: 6, amount: 3, seed: 12 }, paint: { colors: ['#b9bcc2', '#2a2a2d', WHITE, RED], a: 0 } }),
  mk('Ribbon cup', 'trophy', { cover: true, plinth: { on: true, sides: 4, width: 0, height: 40, taper: 0.06, plate: true, slot: 2 }, width: 105, height: 210, pts: [1, 0.78, 0.6, 0.55, 0.66, 0.86, 1], section: { type: 'points', n: 2, depth: 0.05, aspect: 0.45 }, twist: 180, paint: { colors: ['#c98b6b', '#2a2a2d', WHITE, RED], a: 0 } }),
  mk('Angled award', 'trophy', { cover: true, plinth: { on: true, sides: 4, width: 0, height: 40, taper: 0.06, plate: true, slot: 0 }, width: 85, height: 220, pts: [1, 0.95, 0.92, 0.9, 0.9, 0.92, 0.95], section: { type: 'blades', n: 14, depth: 0.1, pinch: 0.4 }, rim: { slant: 40 }, paint: { colors: ['#2a2a2d', '#c9a23c', WHITE, RED], mode: 'bands', count: 1, a: 0, b: 1 } }),
  // trophies from the pictures of 31 December: blades, figure eights, folded sheets, cusps, creases, ripples, flowing ridges and braids, made from numbers so every one can be pushed further
  mk('Twisted blades', 'trophy', { cover: true, plinth: { on: true, sides: 4, width: 0, height: 40, taper: 0.06, plate: true, slot: 2 }, width: 110, height: 230, pts: [1, 0.8, 0.64, 0.58, 0.62, 0.72, 0.82], section: { type: 'blades', n: 4, depth: 0.55, pinch: -0.6 }, twist: 90, paint: { colors: ['#9a4a33', '#c9c9cc', BLACK, WHITE], a: 0 } }, 'creators'),
  mk('Twin trophy', 'trophy', { cover: true, plinth: { on: true, sides: 4, width: 0, height: 40, taper: 0, plate: true, slot: 3 }, width: 100, height: 220, pts: [1, 0.84, 0.66, 0.58, 0.66, 0.84, 1], section: { type: 'points', n: 2, depth: 0.45, pinch: 1, aspect: 0.72 }, twist: 180, texture: { type: 'ribs', size: 2.5, depth: 0.5 }, paint: { colors: ['#127a6b', '#c9a23c', BLACK, '#5a3d2b'], a: 0 } }, 'creators'),
  mk('Slotted twin', 'trophy', { cover: true, plinth: { on: true, sides: 4, width: 0, height: 40, taper: 0, plate: true, slot: 3 }, width: 100, height: 220, pts: [1, 0.84, 0.66, 0.58, 0.66, 0.84, 1], section: { type: 'blades', n: 2, depth: 0.42, pinch: -0.3, aspect: 0.75 }, twist: -180, texture: { type: 'ribs', size: 2.5, depth: 0.5 }, paint: { colors: ['#c9a23c', '#127a6b', BLACK, '#5a3d2b'], a: 0 } }, 'creators'),
  mk('Folded cones', 'trophy', { cover: true, plinth: { on: true, sides: 4, width: 0, height: 40, taper: 0.06, plate: true, slot: 2 }, width: 120, height: 200, pts: [0.55, 0.62, 0.7, 0.78, 0.86, 0.93, 1], organic: 0.15, section: { type: 'points', n: 3, depth: 0.35, pinch: -0.9, skew: 0.7 }, twist: 70, texture: { type: 'grain', size: 3, depth: 0.6 }, paint: { colors: ['#2b2d2f', '#8b8f93', BLACK, WHITE], a: 0 } }, 'creators'),
  mk('Cusp award', 'trophy', { cover: true, plinth: { on: true, sides: 4, width: 0, height: 40, taper: 0.06, plate: true, slot: 2 }, width: 110, height: 230, pts: [0.62, 0.66, 0.72, 0.78, 0.86, 0.93, 1], section: { type: 'points', n: 4, depth: 0.45, pinch: -1 }, paint: { colors: [WHITE, '#c9c9cc', BLACK, RED], a: 0 } }, 'creators'),
  mk('Waffle twist', 'trophy', { cover: true, plinth: { on: true, sides: 4, width: 0, height: 40, taper: 0.06, plate: true, slot: 2 }, width: 110, height: 230, pts: [0.62, 0.7, 0.78, 0.86, 0.93, 1, 1], section: { type: 'points', n: 4, depth: 0.22, pinch: -0.3, aspect: 0.7 }, twist: 120, turning: [0, 0.5, 0.8, 0.95, 1], rim: { waves: 2, wave: 16 }, texture: { type: 'waffle', size: 3, depth: 0.8, from: 0.45, to: 1 }, paint: { colors: [WHITE, '#c9c9cc', BLACK, RED], a: 0 } }, 'creators'),
  mk('Indigo crease', 'trophy', { cover: true, plinth: { on: true, sides: 4, width: 0, height: 40, taper: 0.06, plate: true, slot: 2 }, width: 120, height: 240, pts: [0.62, 0.8, 0.94, 1, 0.95, 0.84, 0.72], section: { type: 'points', n: 1, depth: 0.3, pinch: -1 }, twist: 240, paint: { colors: ['#e6edf5', '#1f4a86', BLACK, WHITE], mode: 'crease', count: 30, amount: 0.7, a: 0, b: 1 } }, 'creators'),
  mk('Indigo dots', 'trophy', { cover: true, plinth: { on: true, sides: 4, width: 0, height: 40, taper: 0.06, plate: true, slot: 2 }, width: 130, height: 250, pts: [0.55, 0.8, 0.95, 1, 0.95, 0.82, 0.62], section: { type: 'points', n: 1, depth: 0.25, pinch: -1 }, twist: 200, paint: { colors: [WHITE, '#1f4a86', BLACK, '#c9c9cc'], mode: 'creasedots', count: 36, amount: 0.8, a: 0, b: 1 } }, 'creators'),
  mk('Wrung column', 'trophy', { cover: true, plinth: { on: true, sides: 4, width: 0, height: 40, taper: 0.06, plate: true, slot: 2 }, width: 70, height: 240, pts: [0.9, 0.9, 0.95, 1, 0.95, 0.9, 0.9], section: { type: 'blades', n: 1, depth: 0.45, pinch: 0.7 }, twist: 360, turning: [0, 0, 0.5, 1, 1], paint: { colors: ['#9fb3c4', WHITE, BLACK, '#c9c9cc'], a: 0 } }, 'creators'),
  mk('Ripple spindle', 'trophy', { cover: true, plinth: { on: true, sides: 4, width: 0, height: 40, taper: 0.06, plate: true, slot: 2 }, width: 90, height: 240, pts: [0.36, 0.6, 0.9, 1, 0.9, 0.6, 0.36], deform: { type: 'ripples', count: 4, up: 26, amount: 1.6, seed: 3, curve: [0, 0.6, 1, 0.6, 0] }, paint: { colors: ['#f6a21a', '#e2561b', BLACK, WHITE], mode: 'relief', a: 0, b: 1, amount: 0.5 } }, 'creators'),
  mk('Flow spindle', 'trophy', { cover: true, plinth: { on: true, sides: 4, width: 0, height: 40, taper: 0.06, plate: true, slot: 2 }, width: 90, height: 240, pts: [0.36, 0.6, 0.9, 1, 0.9, 0.6, 0.36], deform: { type: 'swirls', count: 10, up: 8, amount: 2.5, turn: 0.6, seed: 7, curve: [0, 0.6, 1, 0.6, 0] }, paint: { colors: ['#f5cf2c', '#5a5ec8', BLACK, WHITE], mode: 'relief', a: 1, b: 0, amount: 0.25 } }, 'creators'),
  mk('Braided award', 'trophy', { cover: true, plinth: { on: true, sides: 4, width: 0, height: 40, taper: 0.06, plate: true, slot: 2 }, width: 100, height: 250, pts: [0.8, 0.95, 1, 0.8, 0.5, 0.42, 0.42], section: { type: 'points', n: 6, depth: 0.3, pinch: 0.2, skew: 0.6, top: true, depth2: 0.12, pinch2: 0.2, skew2: 0, aspect2: 1 }, twist: 240, turning: [0, 0.6, 0.95, 1, 1], paint: { colors: [WHITE, '#c9c9cc', BLACK, RED], a: 0 } }, 'creators'),
]
// a plinth in the darkest filament the trophy does not use for itself, as a wooden or black block would be
const dark = (c: string) => [1, 3, 5].reduce((s, i) => s + parseInt(c.slice(i, i + 2), 16), 0)
for (const { model: m } of LOOKS) if (m.plinth.on && m.plinth.slot === 2) m.plinth.slot = m.paint.colors.map((c, i) => [dark(c), i]).filter(([, i]) => i !== m.paint.a).sort((x, y) => x[0] - y[0])[0][1]
export const BY_LABEL = new Map(LOOKS.map(l => [l.label, l]))
