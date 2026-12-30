// Stlnex: designs saved as solid models (STL or painted 3MF) for any slicer. A design is a base shape, a deform, a texture and paint.

export type Kind = 'shade' | 'vase' | 'planter' | 'bowl'
export const KINDS: { id: Kind; label: string }[] = [{ id: 'shade', label: 'Lamp shades' }, { id: 'vase', label: 'Vases' }, { id: 'planter', label: 'Planters' }, { id: 'bowl', label: 'Bowls' }]

/** solid: a real wall that can have holes. skin: one closed surface for the slicer's spiral vase mode. */
export type Wall = 'solid' | 'skin'

export const DEFORMS = {
  none: 'None', spiral: 'Spiral fins', pleats: 'Pleats', waves: 'Waves', rings: 'Rings', diamonds: 'Pyramids', facets: 'Low-poly facets',
  crumple: 'Crumpled', bubbles: 'Bubbles', scales: 'Scales', cells: 'Cells', lattice: 'Twisted lattice', pores: 'Pumice',
} as const
export type DeformType = keyof typeof DEFORMS
/** Deforms that can open holes through the wall. */
export const OPENS: DeformType[] = ['cells', 'lattice', 'pores']

export const TEXTURES = {
  none: 'None', knit: 'Knit', herring: 'Herringbone', basket: 'Basket weave', ribs: 'Fine ribs', grain: 'Stone grain', fishscale: 'Fish scales',
  lace: 'Lace', stars: 'Star lace', diamondholes: 'Diamond holes', honeycomb: 'Honeycomb holes', dots: 'Pin holes',
} as const
export type TextureType = keyof typeof TEXTURES
/** Textures made of holes through the wall; on a skin they stay as dents. */
export const HOLED: TextureType[] = ['lace', 'stars', 'diamondholes', 'honeycomb', 'dots']

export const PAINTS = {
  solid: 'One colour', bands: 'Bands', gradient: 'Fade up', relief: 'Raised parts', tips: 'Texture tips', stripes: 'Stripes around',
  spiral: 'Spiral stripes', checks: 'Checks', speckle: 'Speckles', rims: 'Hole edges and rim',
} as const
export type PaintMode = keyof typeof PAINTS

export interface Model {
  v: 1; name: string; kind: Kind
  wall: Wall; /** mm */ thick: number
  /** Outline from foot to top as fractions of the width, sides of the cross-section (0 round), how sharp its corners are, twist in degrees, organic wobble 0..1. */
  height: number; width: number; pts: number[]; sides: number; soft: number; twist: number; organic: number
  /** The rim: how much lower one side is, and waves along it. */
  rim: { slant: number; waves: number; wave: number }
  /** Points along the foot, how many and how tall in mm. */
  zig: { count: number; depth: number }
  /** A lamp shade's hole for the lamp holder, mm across. */
  socket: number
  deform: { type: DeformType; amount: number; count: number; up: number; turn: number; seed: number; holes: boolean }
  texture: { type: TextureType; size: number; depth: number; holes: boolean; from: number; to: number }
  /** Four filament colours, the paint mode, the two colours it uses, how many and how much, and a colour for the inside, or -1. */
  paint: { colors: string[]; mode: PaintMode; a: number; b: number; count: number; amount: number; inside: number }
}

export const freshModel = (): Model => ({
  v: 1, name: 'Stlnex design', kind: 'vase', wall: 'solid', thick: 2, height: 200, width: 110, pts: [0.8, 0.95, 1, 0.95, 0.85, 0.8, 0.85], sides: 0, soft: 0.3, twist: 0, organic: 0,
  rim: { slant: 0, waves: 0, wave: 0 }, zig: { count: 0, depth: 0 }, socket: 40,
  deform: { type: 'none', amount: 6, count: 8, up: 8, turn: 0, seed: 1, holes: false },
  texture: { type: 'none', size: 8, depth: 1, holes: true, from: 0, to: 1 },
  paint: { colors: ['#f2efe9', '#c8201c', '#1c1c1f', '#c9a23c'], mode: 'solid', a: 0, b: 1, count: 6, amount: 0.5, inside: -1 },
})

/** A saved or shared design, with anything missing or out of range set back to its default. */
export function fromAny(x: any): Model {
  const f = freshModel(), m: Model = { ...f, ...x, rim: { ...f.rim, ...x?.rim }, zig: { ...f.zig, ...x?.zig }, deform: { ...f.deform, ...x?.deform }, texture: { ...f.texture, ...x?.texture }, paint: { ...f.paint, ...x?.paint } }
  if (!(m.deform.type in DEFORMS)) m.deform.type = 'none'
  if (!(m.texture.type in TEXTURES)) m.texture.type = 'none'
  if (!(m.paint.mode in PAINTS)) m.paint.mode = 'solid'
  if (!KINDS.some(k => k.id === m.kind)) m.kind = 'vase'
  if (!Array.isArray(m.pts) || m.pts.length < 2 || m.pts.some(p => !(p > 0))) m.pts = f.pts
  if (!Array.isArray(m.paint.colors) || m.paint.colors.length !== 4) m.paint.colors = f.paint.colors
  m.thick = Math.min(6, Math.max(1.2, Number(m.thick) || 2)); m.height = Math.min(400, Math.max(30, Number(m.height) || 200)); m.width = Math.min(380, Math.max(30, Number(m.width) || 110))
  return m
}
