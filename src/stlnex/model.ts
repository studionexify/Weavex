// Stlnex: designs saved as solid models (STL or painted 3MF) for any slicer. A design is a base shape, a deform, a texture and paint.
import { type Knot, type Lamp, freshLamp } from '../engine/design.ts'

export type Kind = 'shade' | 'vase' | 'planter' | 'bowl' | 'trophy'
export const KINDS: { id: Kind; label: string }[] = [{ id: 'shade', label: 'Lamp shades' }, { id: 'vase', label: 'Vases' }, { id: 'planter', label: 'Planters' }, { id: 'bowl', label: 'Bowls' }, { id: 'trophy', label: 'Trophies' }]

/** solid: a real wall that can have holes. skin: one closed surface for the slicer's spiral vase mode. */
export type Wall = 'solid' | 'skin'

export const DEFORMS = {
  none: 'None', spiral: 'Spiral fins', pleats: 'Pleats', waves: 'Waves', rings: 'Rings', diamonds: 'Pyramids', facets: 'Low-poly facets',
  crumple: 'Crumpled', bubbles: 'Bubbles', scales: 'Scales', cells: 'Cells', lattice: 'Twisted lattice', pores: 'Pumice',
  dunes: 'Dunes', moire: 'Interference', steps: 'Terraces',
  panel: 'Flat panel', ripples: 'Ripples', swirls: 'Swirls', knots: 'Knots', braid: 'Braid', drapes: 'Drapes', chevron: 'Chevrons', hammer: 'Hammered',
} as const
export type DeformType = keyof typeof DEFORMS
/** Deforms that can open holes through the wall. */
export const OPENS: DeformType[] = ['cells', 'lattice', 'pores']

export const TEXTURES = {
  none: 'None', knit: 'Knit', herring: 'Herringbone', basket: 'Basket weave', ribs: 'Fine ribs', grain: 'Stone grain', fishscale: 'Fish scales',
  bricks: 'Bricks', topo: 'Contour lines', drawn: 'Your own drawing',
  waffle: 'Waffle', studs: 'Studs', zigzag: 'Zigzag', linen: 'Linen', wavy: 'Wavy lines', triangles: 'Triangles', crackle: 'Crackle',
  lace: 'Lace', stars: 'Star lace', diamondholes: 'Diamond holes', honeycomb: 'Honeycomb holes', dots: 'Pin holes',
} as const
export type TextureType = keyof typeof TEXTURES
/** Textures made of holes through the wall; on a skin they stay as dents. */
export const HOLED: TextureType[] = ['lace', 'stars', 'diamondholes', 'honeycomb', 'dots']

export const PAINTS = {
  solid: 'One colour', bands: 'Bands', gradient: 'Fade up', relief: 'Raised parts', tips: 'Texture tips', stripes: 'Stripes around',
  spiral: 'Spiral stripes', checks: 'Checks', speckle: 'Speckles', rims: 'Hole edges and rim', area: 'An area',
  twisted: 'Stripes with the twist', diamonds: 'Diamond fade', dither: 'Dotted fade', marble: 'Marble', zigzag: 'Zigzag bands', waves: 'Wavy bands', dots: 'Polka dots', harlequin: 'Harlequin', crease: 'Fade from the crease', creasedots: 'Dots from the crease',
} as const
/** Patterns a second colour can lay over the first: every one but those that need the whole piece to themselves. */
export const ACCENTS = (Object.keys(PAINTS) as PaintMode[]).filter(k => !['rims', 'area'].includes(k))

/** Cross-sections made from a few numbers. points: stars with sharp tips through to round lobes; blades: deep slots; super: the superformula. */
export const SECTIONS = { none: 'Plain', points: 'Points and lobes', blades: 'Blades', super: 'Superformula' } as const
export type SectionType = keyof typeof SECTIONS
/** n: how many round; depth: how far in it goes, 0..0.85; pinch -1..1: sharp tips to round lobes (blades: slot width); skew -0.9..0.9: each repeat leans like a pinwheel; aspect 0.4..1: squashed to an oval.
 *  n1..n3: the superformula's own numbers. With top on, depth to aspect change to their second values at the rim. */
export interface Section { type: SectionType; n: number; depth: number; pinch: number; skew: number; aspect: number; n1: number; n2: number; n3: number; top: boolean; depth2: number; pinch2: number; skew2: number; aspect2: number }
export const freshSection = (x: Partial<Section> = {}): Section => ({ type: 'none', n: 4, depth: 0.3, pinch: 0, skew: 0, aspect: 1, n1: 4, n2: 8, n3: 8, top: false, depth2: 0, pinch2: 0, skew2: 0, aspect2: 1, ...x })
export type PaintMode = keyof typeof PAINTS

/** Where on the piece a layer or a paint shows. at: height, or place round the piece, 0..1; size and soft 0..1; count round, up and turn: how many and how far they lean. */
export const PLACES = { all: 'Everywhere', band: 'Band', fade: 'Fade up', side: 'One side', spiral: 'Spiral ribbons', patches: 'Patches', windows: 'Windows', checks: 'Checks' } as const
export type Place = keyof typeof PLACES
export interface Where { type: Place; at: number; size: number; soft: number; count: number; up: number; turn: number; seed: number; flip: boolean }
/** How a layer joins the ones under it. */
export const BLENDS = { add: 'Add', over: 'On top', cut: 'Carve', times: 'Multiply' } as const
export type Blend = keyof typeof BLENDS
/** where: which part it covers. curve: how strong it is from foot to rim, 0..1; holes get smaller with it. */
interface Layer { where: Where; curve: number[]; blend: Blend; /** Hidden: kept in the design, left out of the piece. */ off?: boolean }
export interface Deform extends Layer { type: DeformType; amount: number; count: number; up: number; turn: number; seed: number; holes: boolean }
/** tile: a drawing of TILE x TILE heights 0..9, top row first. drop: every other column half a repeat lower. */
export interface Texture extends Layer { type: TextureType; size: number; depth: number; holes: boolean; from: number; to: number; tile: string; drop: boolean }
export const TILE = 32, MOST_LAYERS = 4

export interface Model {
  v: 1; name: string; kind: Kind
  wall: Wall; /** mm */ thick: number
  /** Outline from foot to top as fractions of the width, or the points drawn in the graph. */
  height: number; width: number; pts: number[]; knots: Knot[] | null
  /** Seen from above: sides (0 round) and how round their corners are; a drawn outline, repeated round the piece; and how much of both there is from foot to rim. */
  sides: number; soft: number; ring: number[]; repeat: number; morph: number[]
  /** A cross-section from numbers, on top of the drawn one and the sides. */
  section: Section
  /** Degrees the shape and the pattern turn, how that runs from foot to rim, and the pattern's waves to and fro in degrees. */
  twist: number; swirl: number; turning: number[]; flow: { amount: number; count: number }
  /** The middle line's way sideways from foot to rim, as fractions of the width, and how many turns it winds. */
  bend: { path: number[]; turn: number }; /** Organic wobble 0..1. */ organic: number
  /** The rim: how much lower one side is, and waves along it. */
  rim: { slant: number; waves: number; wave: number }
  /** Points along the foot, how many and how tall in mm. */
  zig: { count: number; depth: number }
  /** A lamp shade's hole for the lamp holder, mm across, when it hangs as a pendant. */
  socket: number
  /** A lamp shade's kind, metal join, holder and parts, the same as in Gcodnex. A pendant hangs on its flange; every other kind is open at both ends and stands on a foot plate. */
  lamp: Lamp
  /** A solid wall closed on top, over a pointed roof inside that prints without supports. */
  cover: boolean
  /** A block for a trophy to stand on, printed on its own: sides (0 round), mm across (0: sized to the trophy) and high, how much narrower on top, a recess for a name plate, and its filament. */
  plinth: { on: boolean; sides: number; width: number; height: number; taper: number; plate: boolean; slot: number }
  deforms: Deform[]; textures: Texture[]
  /** Four filament colours, the paint mode, the two colours it uses, how many and how much, a colour for the inside, or -1, and the area for that mode. */
  paint: { colors: string[]; mode: PaintMode; a: number; b: number; count: number; amount: number; inside: number; where: Where
    /** A second pattern over the first in filament c; mode solid is none. */
    accent: { mode: PaintMode; c: number; count: number; amount: number } }
}

export const freshWhere = (): Where => ({ type: 'all', at: 0.5, size: 0.5, soft: 0.2, count: 4, up: 3, turn: 0.5, seed: 1, flip: false })
export const freshDeform = (x: Partial<Deform> = {}): Deform => ({ type: 'waves', amount: 6, count: 8, up: 8, turn: 0, seed: 1, holes: false, where: freshWhere(), curve: [1, 1, 1, 1, 1], blend: 'add', ...x })
export const freshTexture = (x: Partial<Texture> = {}): Texture => ({ type: 'knit', size: 8, depth: 1, holes: true, from: 0, to: 1, tile: '0'.repeat(TILE * TILE), drop: false, where: freshWhere(), curve: [1, 1, 1, 1, 1], blend: 'add', ...x })
export const ROUND = Array.from({ length: 12 }, () => 1)
export const freshModel = (): Model => ({
  v: 1, name: 'Stlnex design', kind: 'vase', wall: 'solid', thick: 2, height: 200, width: 110, pts: [0.8, 0.95, 1, 0.95, 0.85, 0.8, 0.85], knots: null,
  sides: 0, soft: 0.3, ring: ROUND, repeat: 1, morph: [1, 1, 1, 1, 1], section: freshSection(), twist: 0, swirl: 0, turning: [0, 0.25, 0.5, 0.75, 1], flow: { amount: 0, count: 3 }, bend: { path: [0, 0, 0, 0, 0], turn: 0 }, organic: 0,
  rim: { slant: 0, waves: 0, wave: 0 }, zig: { count: 0, depth: 0 }, socket: 40, lamp: freshLamp(), cover: false, plinth: { on: false, sides: 4, width: 0, height: 40, taper: 0.06, plate: true, slot: 2 }, deforms: [], textures: [],
  paint: { colors: ['#f2efe9', '#c8201c', '#1c1c1f', '#c9a23c'], mode: 'solid', a: 0, b: 1, count: 6, amount: 0.5, inside: -1, where: { ...freshWhere(), type: 'windows' }, accent: { mode: 'solid', c: 2, count: 8, amount: 0.5 } },
})

/** x with the shape of `f`: a value of another type, or a number that is none, gets the default. */
function like<T>(f: T, x: any): T {
  if (Array.isArray(f)) return (Array.isArray(x) && x.length >= 2 && x.length <= 40 && x.every(v => typeof v === typeof f[0] && (typeof v !== 'number' || Number.isFinite(v))) ? x : f) as T
  if (f && typeof f === 'object') return Object.fromEntries(Object.entries(f).map(([k, v]) => [k, like(v, x?.[k])])) as T
  return typeof x === typeof f && (typeof x !== 'number' || Number.isFinite(x)) ? x : f
}
const whereFrom = (w: Where) => w.type in PLACES ? w : freshWhere()
const layer = <T extends Layer>(l: T): T => ({ ...l, where: whereFrom(l.where), blend: l.blend in BLENDS ? l.blend : 'add' })
/** A saved or shared design, with anything missing or out of range set back to its default. Older ones have a single deform and a single texture. */
export function fromAny(x: any): Model {
  const f = freshModel(), m = like({ ...f, knots: null, deforms: null, textures: null } as any, { ...x, knots: null, deforms: null, textures: null }) as Model, list = (many: any, one: any): any[] => (Array.isArray(many) ? many : one ? [one] : []).slice(0, MOST_LAYERS)
  const k = x?.knots; m.knots = Array.isArray(k) && k.length > 2 && k.length < 60 && k.every((p, i) => Number.isFinite(p?.z) && p.r > 0 && p.r < 20 && (!i || p.z > k[i - 1].z)) && k[0].z === 0 && k[k.length - 1].z === 1 ? k.map(p => ({ z: p.z, r: p.r, line: !!p.line })) : null
  m.deforms = list(x?.deforms, x?.deform).map(d => ({ ...layer(like(freshDeform(), d)), ...(d?.off === true && { off: true }) })).filter(d => d.type in DEFORMS && d.type !== 'none')
  m.textures = list(x?.textures, x?.texture).map(d => ({ ...layer(like(freshTexture(), d)), ...(d?.off === true && { off: true }) })).filter(d => d.type in TEXTURES && d.type !== 'none')
  for (const d of m.textures) if (!/^[0-9]+$/.test(d.tile) || d.tile.length !== TILE * TILE) d.tile = freshTexture().tile
  if (!(m.paint.mode in PAINTS)) m.paint.mode = 'solid'
  const within = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
  m.paint.where = whereFrom(m.paint.where)
  if (!ACCENTS.includes(m.paint.accent.mode)) m.paint.accent.mode = 'solid'
  if (!(m.section.type in SECTIONS)) m.section.type = 'none'
  const S = m.section, slot = (v: number) => Math.min(3, Math.max(0, Math.round(v)))
  const B = m.plinth; B.sides = B.sides >= 3 ? within(Math.round(B.sides), 3, 8) : 0; B.width = B.width ? within(B.width, 30, 250) : 0; B.height = within(B.height, 10, 120); B.taper = within(B.taper, 0, 0.4); B.slot = slot(B.slot)
  m.paint.accent.c = slot(m.paint.accent.c); m.paint.a = slot(m.paint.a); m.paint.b = slot(m.paint.b)
  S.n = within(Math.round(S.n), 1, 24); S.n1 = within(S.n1, 0.3, 40); S.n2 = within(S.n2, 0.3, 40); S.n3 = within(S.n3, 0.3, 40)
  for (const k of ['depth', 'depth2'] as const) S[k] = within(S[k], 0, 0.85)
  for (const k of ['pinch', 'pinch2'] as const) S[k] = within(S[k], -1, 1)
  for (const k of ['skew', 'skew2'] as const) S[k] = within(S[k], -0.9, 0.9)
  for (const k of ['aspect', 'aspect2'] as const) S[k] = within(S[k], 0.4, 1)
  if (!KINDS.some(k => k.id === m.kind)) m.kind = 'vase'
  const L = m.lamp, fl = freshLamp()
  if (!['pendant', 'table', 'floor', 'sconce', 'lantern'].includes(L.kind)) L.kind = fl.kind
  if (!['tube', 'socket', 'plate', 'ring'].includes(L.join)) L.join = fl.join
  if (!['ring', 'nipple', 'snap'].includes(L.mount)) L.mount = fl.mount
  L.parts = within(Math.round(L.parts), 1, 4); L.rod = within(L.rod, 4, 60); L.rise = within(L.rise, 0, 150); L.screw = within(L.screw, 2, 10); L.spacing = within(L.spacing, 10, 300); L.ring = within(L.ring, 40, 500); L.wire = within(L.wire, 2, 20)
  L.length = within(L.length, 5, 150); L.bulbD = within(L.bulbD, 0, 200); L.bulbL = within(L.bulbL, 0, 300); L.body = within(L.body, 10, 80); L.thick = within(L.thick, 3, 12)
  if (m.pts.some(p => !(p > 0))) m.pts = f.pts
  if (m.ring.length !== 12) m.ring = ROUND
  if (m.paint.colors.length !== 4) m.paint.colors = f.paint.colors
  m.thick = within(m.thick, 1.2, 6); m.height = within(m.height, 30, 400); m.width = within(m.width, 30, 380); m.repeat = within(Math.round(m.repeat), 1, 24)
  return m
}
