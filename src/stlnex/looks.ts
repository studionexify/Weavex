// Stlnex ready designs. Groups marked creators are made from pictures people sent in; the rest are Weavex's own.
import { type Kind, type Model, freshModel } from './model.ts'

export interface Look { label: string; by?: 'creators'; model: Model }
type Some = Partial<Omit<Model, 'deform' | 'texture' | 'paint' | 'rim' | 'zig'>> & { deform?: Partial<Model['deform']>; texture?: Partial<Model['texture']>; paint?: Partial<Model['paint']>; rim?: Partial<Model['rim']>; zig?: Partial<Model['zig']> }

const WHITE = '#f4f2ee', RED = '#c8201c', BLACK = '#1c1c1f'
const mk = (label: string, kind: Kind, x: Some, by?: 'creators'): Look => {
  const f = freshModel()
  return { label, by, model: { ...f, ...x, name: label, kind, rim: { ...f.rim, ...x.rim }, zig: { ...f.zig, ...x.zig }, deform: { ...f.deform, ...x.deform }, texture: { ...f.texture, ...x.texture }, paint: { ...f.paint, ...x.paint } } }
}
const shade = (label: string, width: number, height: number, pts: number[], texture: Some['texture'], more: Some = {}) =>
  mk(label, 'shade', { width, height, pts, thick: 1.8, socket: 40, texture: { holes: true, ...texture }, paint: { colors: [WHITE, RED, BLACK, '#5fb7c9'] }, ...more })
/** black, white and red, the creators' colours */
const cr = (a: number, inside = -1, more: Partial<Model['paint']> = {}): Partial<Model['paint']> => ({ colors: [WHITE, RED, BLACK, '#c9c9cc'], a, inside, ...more })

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
]
export const BY_LABEL = new Map(LOOKS.map(l => [l.label, l]))
