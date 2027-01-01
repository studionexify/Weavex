import { clamp } from './clamp.ts'
import type { PartKind } from './parts.ts'

export type StitchType = 'plain' | 'wave' | 'zigzag' | 'bead' | 'loop' | 'block' | 'spike' | 'shell' | 'twin' | 'arch' | 'line' | 'curl' | 'cup' | 'fringe' | 'stair' | 'keyhole' | 'eight' | 'hook' | 'leaf' | 'crown' | 'pulse'
  | 'dovetail' | 'mushroom' | 'trefoil' | 'heart' | 'castle' | 'comb' | 'scroll' | 'coil' | 'tulip' | 'fishtail' | 'bolt' | 'gem' | 'ripple' | 'bell'
export type PatternType = typeof PATTERN_GROUPS[number]['items'][number][0] | typeof OLD_PATTERNS[number][0]
export type PuffType = 'none' | 'pillows' | 'drops' | 'capsules' | 'belts' | 'bubbles' | 'quilt' | 'rope' | 'petals' | 'weave' | 'folds' | 'dimples' | 'studs' | 'rings' | 'pebbles' | 'hearts' | 'skull' | 'face' | 'picture'
  | 'hexes' | 'bricks' | 'stars' | 'leaves' | 'shells' | 'waves' | 'arches' | 'spikes' | 'ripples' | 'columns' | 'crystal' | 'lattice' | 'blooms' | 'drape' | 'grain' | 'pearls' | 'lozenge' | 'fins' | 'plait' | 'cushions' | 'ruffles'
  | 'twistleaf' | 'curls' | 'pits' | 'sparkle' | 'discs' | 'panels' | 'melt' | 'eggcrate' | 'lumps' | 'swirls' | 'origami' | 'drips' | 'bark' | 'chain' | 'donuts' | 'ziggurat' | 'facets'
export type RiseForm = 'round' | 'peaks' | 'arches' | 'leaning' | 'terraces' | 'twin'
export type SwayForm = 'round' | 'zigzag' | 'steps' | 'wander'
export type BunchForm = 'groups' | 'weave' | 'ripple' | 'whirl' | 'scallop' | 'fan' | 'petal' | 'braid' | 'ball' | 'stairs' | 'spray'
export type FromType = 'round' | 'heart' | 'drop' | 'leaf' | 'cross' | 'cloud' | 'gear' | 'bean' | 'house'
export type ColorMode = 'solid' | 'stripes' | 'duet' | 'blend' | 'mosaic' | 'sunset'
export type PrinterId = 'u1' | 'a1' | 'p1s' | 'n4m'
import { type Material, KINDS, baseOf } from './materials.ts'
export type { Material }

export interface Picture { w: number; h: number; data: Uint8Array }
/** One element on the wall, or a set of the same: where the middle is, mm tall and out (below 0 goes in), stretch across, degrees turned, then how it repeats. */
export interface Part {
  kind: PartKind; u: number; t: number; size: number; out: number; wide: number; turn: number; full: number
  around: number; rows: number; /** Between rows, mm. */ step: number; /** Of every other row, 0..1 of the gap. */ shift: number; /** How much of the way round, 1 is all. */ arc: number
  grow: number; mix: number; /** Every other one is mirrored. */ flip: boolean
}
export interface Shape {
  preset: string
  height: number; width: number; pts: number[]
  foot: number; top: number
  belly: number; bellyPos: number; neck: number; neckPos: number; flare: number; bulges: number; bulgeDepth: number
  /** Outline seen from above, before sides and petals. */
  from: FromType
  /** Elements put on the wall one by one. */
  parts: Part[]
  sides: number; soft: number; lobes: number; lobeDepth: number; oval: number
  /** 0 round petals, 1 pointed. lobeFade: 1 petals only at the top, -1 only at the foot. */
  lobeSharp: number; lobeFade: number
  /** The same for flat sides, so a square foot can turn into a round top. */
  sideFade: number
  /** Fine grooves; depth in mm, ribTurn in degrees from foot to top. */
  ribs: number; ribDepth: number; ribTurn: number
  /** Twist that goes back and forth, in degrees. */
  swing: number; swingCount: number
  twist: number; lean: number; bend: number; sway: number
  organic: number; asym: number; seed: number
  necks: number; neckAt: number; neckSpread: number; neckThick: number
  legs: number; legAt: number; legSpread: number; legThick: number
  /** Raised forms on the wall: mm out, how many around and up, size, plumpness, turns from foot to top. */
  puff: PuffType; puffOut: number; puffAround: number; puffUp: number; puffSize: number; puffFull: number; puffTurn: number
  /** Uneven sizes, plain edge at foot and rim, more towards the top (or foot), and the height of a single form. */
  puffMix: number; puffEdge: number; puffFade: number; puffAt: number; puffPic: Picture | null
  /** Plaque face and separate top of a trophy, or null. */
  trophy: Trophy | null
  /** The outline drawn in the shape graph, foot to rim. When set it is the whole side outline, in place of the points and curve settings. */
  knots: Knot[] | null
  /** A fitted part, printed solid from stacked outlines instead of woven. */
  solid: Solid | null
  /** No floor: a lamp shade open at the foot. Its logo goes on the fitted part. */
  open: boolean
  /** Set only on a piece cut from a design to print by itself (see trophy.ts), never by hand. */
  win: Win | null
}
export type PlaqueForm = 'rect' | 'rounded' | 'oval' | 'arch' | 'shield' | 'cut'
/** A plaque sits in a pocket as deep as it is thick, on a flat face or on the curve. Sizes in mm, height 0..1, turn in degrees. The top can print by itself, split at a height 0..1, with a fit in mm. */
export interface Trophy { plaque: boolean; form: PlaqueForm; w: number; h: number; thick: number; at: number; turn: number; flat: boolean; top: boolean; split: number; fit: number }
/** Part of a taller piece: from..to of a whole height, upside down for a top, and a round plug of radius rs, plug mm tall, narrowing over ramp mm below the cut. */
export interface Win { from: number; to: number; whole: number; flip: boolean; plug: number; rs: number; ramp: number }
export type Section = 'vase' | 'planter' | 'bowl' | 'trophy' | 'lamp' | 'candle'
export const SECTIONS: { id: Section; label: string }[] = [
  { id: 'vase', label: 'Vases' }, { id: 'planter', label: 'Planters' }, { id: 'bowl', label: 'Bowls' }, { id: 'trophy', label: 'Trophies' }, { id: 'lamp', label: 'Lamps' }, { id: 'candle', label: 'Candle holders' },
]
export const freshTrophy = (): Trophy => ({ plaque: true, form: 'rounded', w: 50, h: 32, thick: 1.5, at: 0.22, turn: 0, flat: true, top: false, split: 0.8, fit: 0.2 })
export interface Stitch {
  type: StitchType; out: number; count: number; width: number; slant: number
  drift: number; every: number
  /** Stitched layers that share one place, so a stitch is this many layers tall. */
  tall: number; lift: number; liftCount: number; wavyRim: boolean
  /** How stitch length changes: towards the top, in waves up the piece, by chance, and on every other stitch. */
  grow: number; swell: number; swellCount: number; jitter: number; alt: number
  /** Turn the sideways lean around on every other row. */
  flip: boolean
  /** In two-tone, the background colour stitches wherever the first one does not. */
  both: boolean
  /** Extra plastic where a line is pushed out, so it swells: 0.5 is half as much again. */
  extra: number
  /** The up-and-down wave: its form, turns round the piece from foot to top, how often it flips over, and how much shorter stitches get in its valleys. */
  liftForm: RiseForm; liftTurn: number; liftBeat: number; tie: number
  /** Height each cord climbs above its edges in mm, below 0 to sag, and how many cords share one climb. */
  climb: number; climbWide: number
  /** In two-tone, how far the two colours stand beside each other, 0..1 stitch, so each side of a cord shows its own colour. */
  sides: number
  /** Columns that sway from side to side on their way up: how many stitches wide, and how often. */
  sway: number; swayCount: number; swayForm: SwayForm
  /** Every other row leans the other way, so two sets of cords cross: how many stitches each moves from foot to top. */
  cross: number
  /** Extra stitches on every other row. The rows fall in and out of step, that many times around. */
  moire: number
  /** Columns that gather and part like combed hair: how many stitches wide, how many times around, how often it turns over, and turns the partings travel round the piece. */
  stream: number; streamCount: number; streamUp: number; streamTurn: number
  /** Stitches grow and shrink in groups: how much, groups around, turns from foot to top, and both ways at once for diamonds. */
  bunch: number; bunchCount: number; bunchTurn: number; bunchBoth: boolean
  /** What the groups look like, and how many rows of them go up. */
  bunchForm: BunchForm; bunchUp: number
  /** How often each cord splits in two on the way up. Below 0 they join instead. */
  fork: number
  /** Cords that bend round raised forms, 0..1. */
  hug: number
  /** Where stitches are: 1 only on what stands out, -1 only in the hollows. */
  on: number
  /** Rough skin on what stands out, 0..1. */
  rough: number
  /** Part of the height at foot and rim that melts into plain rings. */
  calm: number
}
export interface Pattern {
  type: PatternType; density: number; size: number; fade: number; angle: number; seed: number; invert: boolean
  /** Turns round the piece from foot to top, and tile height against width. */
  turn: number; stretch: number
  also: PatternType | 'none'; how: 'add' | 'cut' | 'swap' | 'edge'
  /** With 'edge', how much of the height the second pattern takes at foot and rim. */
  edge: number
  image: Picture | null
  /** The folk pictures the image is drawn from, in order; a picture may come more than once. */
  cast: string[]
  paint: Uint8Array | null
}
export interface Color {
  mode: ColorMode; palette: string[]; a: number; b: number
  stripes: { slot: number; h: number }[]
  /** Two-tone only: colour a on what stands out from the wall, b on the wall itself. */
  raise: boolean
  /** The colours a ready design was made in, whatever is loaded now. */
  own: string[]
}
/** A range of layers (fractions of the height) with its own settings. */
export interface Band { id: number; from: number; to: number; type: StitchType | null; size: number; slot: number | null }
export interface Print {
  printer: PrinterId; material: Material
  /** For printers that change colour by themselves: where colour i sits (each place once), and its filament where that is not `material`. */
  at: number[]; types: (Material | null)[]
  lh: number; lw: number; speed: number; floor: number
  /** Rings per layer: the stitched outer one and plain ones inside it. */
  loops: number; brim: number; tower: boolean; nozzle: number; bed: number
  /** Nozzle hole in mm, widest line as a multiple of it, and the most plastic the hot end melts, mm3/s. */
  tip: number; wide: number; flow: number
  /** Limits the user set, kept per printer: 'n4m.tip', 'n4m.wide', 'n4m.PLA.flow'. */
  machines: Record<string, number>
}
/** A container that stands inside. Width is its outside at the rim in mm, foot the base width against it, sides 0 for round, gap the free space all round. Loops and slot are for printing one. */
import type { Tilt } from './tilt.ts'
export interface Glass { on: boolean; width: number; height: number; foot: number; sides: number; gap: number; loops: number; slot: number }
export interface Design {
  v: 1; name: string; section: Section; shape: Shape; stitch: Stitch; pattern: Pattern; color: Color; bands: Band[]; print: Print; glass: Glass; candle: Candle | null; lamp: Lamp | null
  /** A test print: made by the engine in trial.ts also with loops inside. */
  trial?: true
  /** Non-planar layers on a test print, made in tilt.ts. */
  tilt?: Tilt
}

/** Paint grid: PAINT x PAINT cells, u across and height up. 0 untouched, 1 stitch, 2 no stitch. */
export const PAINT = 256

/** Outline points for a preset: [z, r, straight] each. */
const kn = (p: number[][]): Knot[] => p.map(([z, r, l]) => ({ z, r, line: l === 1 }))
export const SHAPES: Record<string, { label: string; set: Partial<Shape> }> = {
  cylinder: { label: 'Cylinder', set: { pts: [1, 1, 1, 1, 1, 1, 1], height: 180, width: 80 } },
  classic: { label: 'Vase', set: { pts: [0.6, 0.86, 1, 0.94, 0.68, 0.5, 0.62], height: 190, width: 110 } },
  bottle: { label: 'Bottle', set: { pts: [0.9, 1, 1, 0.86, 0.46, 0.36, 0.4], height: 200, width: 95 } },
  gourd: { label: 'Gourd', set: { pts: [0.72, 1, 0.9, 0.56, 0.72, 0.68, 0.46], height: 200, width: 110 } },
  bowl: { label: 'Bowl', set: { pts: [0.46, 0.66, 0.79, 0.88, 0.94, 0.98, 1], height: 80, width: 150 } },
  planter: { label: 'Planter', set: { pts: [0.74, 0.8, 0.86, 0.91, 0.95, 0.98, 1], height: 130, width: 130 } },
  shade: { label: 'Lampshade', set: { pts: [0.5, 0.88, 1, 0.94, 0.78, 0.6, 0.45], height: 130, width: 170 } },
  cone: { label: 'Cone', set: { pts: [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4], height: 180, width: 110 } },
  tulip: { label: 'Tulip', set: { pts: [0.5, 0.82, 0.96, 0.94, 0.86, 0.84, 0.96], height: 170, width: 110, lobes: 6, lobeDepth: 0.14, lobeFade: 1 } },
  hourglass: { label: 'Hourglass', set: { pts: [1, 0.92, 0.7, 0.54, 0.7, 0.92, 1], height: 190, width: 100 } },
  amphora: { label: 'Amphora', set: { pts: [0.42, 0.7, 0.94, 1, 0.78, 0.46, 0.54], height: 210, width: 115 } },
  trumpet: { label: 'Trumpet', set: { pts: [0.5, 0.42, 0.4, 0.43, 0.52, 0.7, 1], height: 210, width: 110 } },
  pebble: { label: 'Pebble', set: { pts: [0.7, 0.93, 1, 0.99, 0.9, 0.74, 0.5], height: 95, width: 130, oval: 0.12, organic: 0.06 } },
  star: { label: 'Star', set: { pts: [0.86, 0.94, 1, 1, 0.96, 0.92, 0.94], height: 170, width: 105, lobes: 5, lobeDepth: 0.16, lobeSharp: 0.8, twist: 50 } },
  fluted: { label: 'Fluted', set: { pts: [0.8, 0.95, 1, 0.96, 0.86, 0.78, 0.82], height: 180, width: 95, ribs: 24, ribDepth: 2.5, ribTurn: 40 } },
  gem: { label: 'Gem', set: { pts: [0.8, 0.92, 1, 1, 0.94, 0.86, 0.82], height: 160, width: 110, sides: 6, soft: 0.1, swing: 22, swingCount: 1 } },
  tripod: { label: 'Tripod', set: { pts: [0.92, 0.94, 0.97, 1, 0.94, 0.76, 0.7], height: 180, width: 142, legs: 3, legAt: 0.3, legThick: 0.9 } },
  jar: { label: 'Jar', set: { pts: [0.86, 1, 1, 1, 1, 0.78, 0.9], height: 210, width: 100 } },
  lantern: { label: 'Lantern', set: { pts: [0.74, 0.98, 1, 1, 1, 0.98, 0.76], height: 170, width: 105 } },
  totem: { label: 'Totem', set: { pts: [0.94, 0.86, 0.78, 0.72, 0.92, 1, 0.82], height: 220, width: 110 } },
  goblet: { label: 'Goblet', set: { pts: [0.72, 0.52, 0.38, 0.5, 0.8, 0.98, 1], height: 200, width: 115 } },
  moonjar: { label: 'Moon jar', set: { pts: [0.5, 0.86, 1, 1, 0.9, 0.64, 0.5], height: 165, width: 145 } },
  teardrop: { label: 'Teardrop', set: { pts: [0.62, 0.95, 1, 0.84, 0.58, 0.36, 0.26], height: 200, width: 105 } },
  flask: { label: 'Flask', set: { pts: [1, 0.98, 0.8, 0.54, 0.36, 0.34, 0.4], height: 180, width: 110 } },
  pitcher: { label: 'Pitcher', set: { pts: [0.74, 0.96, 1, 0.86, 0.66, 0.68, 0.84], height: 200, width: 110, asym: 0.08, oval: 0.06 } },
  reed: { label: 'Reed', set: { pts: [0.9, 0.84, 0.8, 0.8, 0.84, 0.9, 1], height: 240, width: 60 } },
  bulb: { label: 'Bulb', set: { pts: [0.64, 0.94, 1, 0.8, 0.48, 0.42, 0.52], height: 170, width: 120 } },
  pot: { label: 'Pot', set: { pts: [0.8, 0.95, 1, 1, 0.97, 0.94, 0.96], height: 115, width: 130 } },
  cup: { label: 'Cup', set: { pts: [0.8, 0.86, 0.9, 0.93, 0.95, 0.97, 1], height: 100, width: 85 } },
  dish: { label: 'Dish', set: { pts: [0.68, 0.79, 0.86, 0.91, 0.95, 0.98, 1], height: 45, width: 170, lobes: 10, lobeDepth: 0.03 } },
  urn: { label: 'Urn', set: { pts: [0.6, 0.56, 0.74, 0.94, 1, 0.92, 0.9], height: 160, width: 135 } },
  mushroom: { label: 'Mushroom', set: { pts: [0.8, 1, 0.98, 0.88, 0.72, 0.54, 0.4], height: 160, width: 170 } },
  dome: { label: 'Dome', set: { pts: [1, 0.99, 0.96, 0.9, 0.8, 0.66, 0.48], height: 150, width: 170 } },
  pagoda: { label: 'Pagoda', set: { pts: [1, 0.88, 0.8, 0.72, 0.64, 0.56, 0.48], height: 170, width: 140, bulges: 4, bulgeDepth: 0.12 } },
  beehive: { label: 'Beehive', set: { pts: [0.86, 0.98, 1, 0.95, 0.84, 0.68, 0.46], height: 165, width: 140, bulges: 7, bulgeDepth: 0.06 } },
  bell: { label: 'Bell', set: { pts: [1, 0.86, 0.78, 0.74, 0.7, 0.6, 0.42], height: 160, width: 150 } },
  stack: { label: 'Stack', set: { pts: [0.9, 0.95, 1, 0.98, 0.92, 0.86, 0.8], height: 190, width: 105, bulges: 5, bulgeDepth: 0.16 } },
  clover: { label: 'Clover', set: { pts: [0.92, 1, 1, 0.98, 0.94, 0.94, 1], height: 170, width: 100, lobes: 4, lobeDepth: 0.2, twist: 45 } },
  column: { label: 'Column', set: { pts: [1, 0.88, 0.84, 0.84, 0.84, 0.88, 1], height: 210, width: 85, ribs: 18, ribDepth: 3 } },
  ribbon: { label: 'Ribbon', set: { pts: [0.8, 0.92, 1, 0.98, 0.9, 0.84, 0.88], height: 190, width: 100, lobes: 3, lobeDepth: 0.16, twist: 200 } },
  cactus: { label: 'Cactus', set: { pts: [0.7, 0.92, 1, 1, 0.96, 0.84, 0.62], height: 170, width: 100, lobes: 11, lobeDepth: 0.1, lobeSharp: 0.4 } },
  tower: { label: 'Twist tower', set: { pts: [1, 0.96, 0.92, 0.88, 0.84, 0.8, 0.78], height: 220, width: 90, sides: 4, soft: 0.25, twist: 90 } },
  shellform: { label: 'Sea shell', set: { pts: [0.56, 0.82, 0.98, 1, 0.92, 0.8, 0.76], height: 170, width: 115, lobes: 14, lobeDepth: 0.07, twist: 130, swing: 10 } },
  crystal: { label: 'Crystal', set: { pts: [0.7, 0.9, 1, 0.94, 0.84, 0.74, 0.62], height: 180, width: 105, sides: 5, soft: 0.05, twist: 70 } },
  trio: { label: 'Three necks', set: { pts: [0.8, 0.98, 1, 1, 1, 1, 1], height: 200, width: 130, necks: 3, neckAt: 0.5 } },
  stool: { label: 'Four legs', set: { pts: [1, 1, 1, 0.98, 0.9, 0.84, 0.86], height: 180, width: 142, legs: 4, legAt: 0.32, legThick: 0.9 } },
  candelabra: { label: 'Five necks', set: { pts: [0.7, 0.9, 1, 1, 1, 1, 1], height: 190, width: 150, necks: 5, neckAt: 0.5, neckThick: 0.6 } },
  walker: { label: 'Legs and necks', set: { pts: [1, 1, 1, 0.98, 0.98, 1, 1], height: 244, width: 131, legs: 3, legAt: 0.18, legThick: 0.9, necks: 2, neckAt: 0.82 } },
  egg: { label: 'Egg', set: { pts: [0.6, 0.88, 1, 0.98, 0.85, 0.66, 0.46], height: 150, width: 115 } },
  spindle: { label: 'Spindle', set: { pts: [0.52, 0.66, 0.86, 1, 0.9, 0.62, 0.44], height: 240, width: 100 } },
  plinth: { label: 'Square foot', set: { pts: [0.6, 0.68, 0.88, 1, 0.88, 0.6, 0.42], height: 240, width: 105, sides: 4, soft: 0.12, sideFade: -1 } },
  diamond: { label: 'Diamond', set: { pts: [0.42, 0.67, 0.98, 0.93, 0.7, 0.52, 0.4], height: 210, width: 125 } },
  pavilion: { label: 'Pavilion', set: { pts: [0.62, 0.62, 0.62, 0.62, 0.63, 0.74, 1], height: 220, width: 145, sides: 4, soft: 0.4, sideFade: 1 } },
  obelisk: { label: 'Obelisk', set: { pts: [0.86, 0.94, 1, 1, 0.94, 0.84, 0.76], height: 230, width: 90, sides: 4, soft: 0.45, twist: 45 } },
  monolith: { label: 'Monolith', set: { pts: [0.92, 0.98, 1, 1, 0.98, 0.94, 0.88], height: 210, width: 95, sides: 4, soft: 0.55 } },
  lotus: { label: 'Lotus', set: { pts: [0.44, 0.7, 0.88, 0.9, 0.82, 0.84, 1], height: 180, width: 130, lobes: 8, lobeDepth: 0.1, lobeSharp: 0.5, lobeFade: 1 } },
  swan: { label: 'Swan', set: { pts: [0.62, 0.94, 1, 0.72, 0.44, 0.36, 0.46], height: 240, width: 110 } },
  corolla: { label: 'Corolla', set: { pts: [0.6, 0.56, 0.56, 0.58, 0.64, 0.8, 1], height: 190, width: 140, lobes: 5, lobeDepth: 0.13, lobeFade: 1, twist: 40 } },
  twins: { label: 'Two necks', set: { pts: [0.84, 0.98, 1, 0.98, 0.96, 0.96, 1], height: 190, width: 110, necks: 2, neckAt: 0.55 } },
  hearts: { label: 'Heart', set: { from: 'heart', pts: [0.86, 0.94, 1, 1, 0.97, 0.94, 0.96], height: 150, width: 125 } },
  dewdrop: { label: 'Drop', set: { from: 'drop', pts: [0.9, 0.96, 1, 0.98, 0.92, 0.88, 0.92], height: 170, width: 125 } },
  petalbox: { label: 'Leaf', set: { from: 'leaf', pts: [0.8, 0.9, 0.97, 1, 0.97, 0.92, 0.96], height: 180, width: 135, twist: 35 } },
  crosstower: { label: 'Cross', set: { from: 'cross', pts: [1, 0.96, 0.92, 0.9, 0.92, 0.96, 1], height: 190, width: 120 } },
  cloudpot: { label: 'Cloud', set: { from: 'cloud', pts: [0.92, 0.98, 1, 1, 1, 1, 0.98], height: 120, width: 150 } },
  gearpot: { label: 'Gear', set: { from: 'gear', pts: [1, 1, 1, 1, 1, 1, 1], height: 130, width: 120, twist: 25 } },
  bean: { label: 'Bean', set: { from: 'bean', pts: [0.82, 0.94, 1, 1, 0.97, 0.92, 0.9], height: 110, width: 160 } },
  house: { label: 'House', set: { from: 'house', pts: [1, 1, 1, 1, 1, 1, 1], height: 140, width: 125 } },
  snowman: { label: 'Three balls', set: { pts: [0.62, 0.9, 1, 0.92, 0.66, 0.56, 0.74, 0.82, 0.76, 0.54, 0.44, 0.56, 0.6, 0.52, 0.38], height: 230, width: 115 } },
  pawn: { label: 'Chess pawn', set: { pts: [1, 1, 0.9, 0.66, 0.5, 0.44, 0.42, 0.46, 0.66, 0.62, 0.52, 0.66, 0.74, 0.72, 0.56], height: 230, width: 120 } },
  onion: { label: 'Onion dome', set: { pts: [0.66, 0.68, 0.74, 0.9, 1, 1, 0.9, 0.7, 0.5, 0.36, 0.28, 0.25], height: 210, width: 125 } },
  saucer: { label: 'Saucer', set: { pts: [0.36, 0.42, 0.6, 0.84, 1, 0.98, 0.78, 0.56, 0.42, 0.38, 0.4], height: 170, width: 160 } },
  snake: { label: 'S curve', set: { pts: [0.86, 0.82, 0.8, 0.8, 0.82, 0.86, 0.92], height: 230, width: 95, sway: 0.13 } },
  leaning: { label: 'Leaning tower', set: { pts: [1, 0.97, 0.94, 0.92, 0.9, 0.9, 0.92], height: 220, width: 95, lean: 0.24 } },
  stepped: { label: 'Three steps', set: { pts: [1, 1, 1, 0.99, 0.94, 0.78, 0.73, 0.73, 0.73, 0.72, 0.67, 0.51, 0.46, 0.46, 0.46], height: 230, width: 125 } },
  driftstone: { label: 'Drift stone', set: { pts: [0.74, 0.9, 1, 0.98, 0.9, 0.78, 0.7], height: 170, width: 125, organic: 0.16, asym: 0.12, seed: 12 } },
  tornado: { label: 'Tornado', set: { pts: [0.44, 0.46, 0.52, 0.56, 0.7, 0.82, 1], height: 220, width: 130, lobes: 3, lobeDepth: 0.12, twist: 260, sway: 0.05 } },
  accordion: { label: 'Accordion', set: { pts: [0.9, 0.9, 0.9, 0.9, 0.9, 0.9, 0.9], height: 180, width: 110, bulges: 8, bulgeDepth: 0.17 } },
  capsule: { label: 'Capsule', set: { pts: [0.66, 0.86, 0.97, 1, 1, 1, 1, 1, 0.97, 0.86, 0.62], height: 190, width: 100 } },
  // trophies: strong walls, a waist never under 24 mm, room for a plaque
  monument: { label: 'Turning column', set: { pts: [1, 1, 1, 1, 1, 1, 1], height: 240, width: 72, sides: 4, soft: 0.08, twist: 75 } },
  prism: { label: 'Rising prism', set: { pts: [1, 1, 0.97, 0.92, 0.84, 0.74, 0.62], height: 230, width: 88, sides: 3, soft: 0.07, twist: 30 } },
  blade: { label: 'Twisted blade', set: { pts: [1, 1, 0.96, 0.92, 0.87, 0.82, 0.77], height: 230, width: 86, oval: 0.4, lobes: 2, lobeDepth: 0.18, lobeSharp: 1, twist: 110 } },
  slab: { label: 'Wave slab', set: { pts: [1, 1, 1, 1, 1, 1, 1], height: 220, width: 84, sides: 4, soft: 0.3, oval: 0.28, swing: 28, swingCount: 1 } },
  helix: { label: 'Cross helix', set: { from: 'cross', pts: [1, 1, 1, 1, 1, 1, 1], height: 230, width: 82, twist: 200 } },
  pinch: { label: 'Pinched twist', set: { pts: [1, 0.86, 0.62, 0.54, 0.62, 0.86, 1], height: 190, width: 74, sides: 4, soft: 0.15, twist: 90 } },
  crown: { label: 'Crown cup', set: { pts: [0.66, 0.44, 0.36, 0.44, 0.7, 0.95, 1], height: 200, width: 132, lobes: 7, lobeDepth: 0.3, lobeSharp: 1, lobeFade: 1, flare: 0.22 } },
  chalice: { label: 'Faceted chalice', set: { pts: [0.72, 0.46, 0.38, 0.52, 0.86, 1, 0.96], height: 210, width: 118, sides: 8, soft: 0.05 } },
  torch: { label: 'Torch', set: { pts: [0.62, 0.5, 0.46, 0.48, 0.58, 0.8, 1], height: 220, width: 100, ribs: 20, ribDepth: 2, ribTurn: 120 } },
  flame: { label: 'Flame', set: { pts: [0.9, 1, 0.96, 0.82, 0.66, 0.5, 0.36], height: 240, width: 92, lobes: 3, lobeDepth: 0.24, lobeSharp: 0.7, twist: 160, sway: 0.05 } },
  storm: { label: 'Storm lantern', set: { pts: [0.9, 1, 1, 1, 1, 0.97, 0.94], height: 200, width: 124 } },
  hurricane: { label: 'Hurricane', set: { pts: [0.8, 0.94, 1, 1, 0.97, 0.93, 0.95], height: 230, width: 136 } },
  votive: { label: 'Votive cup', set: { pts: [0.9, 1, 1, 1, 1, 1, 1], height: 82, width: 90 } },
  tealight: { label: 'Tealight bowl', set: { pts: [0.84, 0.96, 1, 1, 1, 0.98, 0.95], height: 56, width: 74 } },
  candlestick: { label: 'Candlestick', set: { pts: [1, 0.72, 0.5, 0.4, 0.34, 0.31, 0.31], height: 150, width: 92 } },
  cluster: { label: 'Tealight cluster', set: { pts: [0.94, 1, 1, 1, 1, 1, 1], height: 62, width: 130, lobes: 3, lobeDepth: 0.22 } },
  sleeve: { label: 'Pillar sleeve', set: { pts: [1, 1, 1, 1, 1, 1, 1], height: 170, width: 118, sides: 6, soft: 0.2 } },
  tier: { label: 'Tiered stand', set: { height: 80, width: 112, ribs: 56, ribDepth: 1.2, knots: kn([[0, 0.82, 1], [0.12, 0.82, 1], [0.26, 1, 1], [0.46, 1, 1], [0.68, 0.66, 1], [1, 0.66, 1]]) } },
  bubbles: { label: 'Bubble stack', set: { height: 150, width: 92, knots: kn([[0, 0.8], [0.17, 1], [0.33, 0.76], [0.5, 1], [0.67, 0.76], [0.83, 1], [1, 0.82]]) } },
  donuts: { label: 'Donut stack', set: { height: 72, width: 112, knots: kn([[0, 0.74], [0.25, 1], [0.5, 0.8], [0.75, 1], [1, 0.72]]) } },
  ruffle: { label: 'Ruffle dish', set: { height: 60, width: 150, lobes: 14, lobeDepth: 0.07, lobeFade: -1, knots: kn([[0, 1, 1], [0.04, 1, 1], [0.55, 0.6, 1], [1, 0.6, 1]]) } },
  squat: { label: 'Fluted squat', set: { height: 72, width: 132, ribs: 40, ribDepth: 2, knots: kn([[0, 0.62], [0.35, 1], [0.75, 0.82], [1, 0.62]]) } },
  facet: { label: 'Faceted globe', set: { height: 86, width: 122, sides: 12, soft: 0.15, knots: kn([[0, 0.7], [0.45, 1], [1, 0.78]]) } },
  hood: { label: 'Dome pendant', set: { pts: [1, 0.97, 0.9, 0.8, 0.68, 0.56, 0.46], height: 210, width: 205, open: true } },
  tulipshade: { label: 'Bell pendant', set: { pts: [1, 0.84, 0.72, 0.64, 0.58, 0.54, 0.48], height: 200, width: 200, open: true } },
  drum: { label: 'Drum pendant', set: { pts: [1, 1, 1, 1, 1, 0.97, 0.84], height: 190, width: 220, open: true } },
  floorshade: { label: 'Floor column', set: { pts: [1, 0.96, 0.93, 0.92, 0.93, 0.96, 1], height: 250, width: 170, open: true } },
  barrel: { label: 'Lantern barrel', set: { pts: [0.86, 0.96, 1, 1, 1, 0.96, 0.86], height: 240, width: 190, open: true } },
  globe: { label: 'Open globe', set: { pts: [0.62, 0.9, 1, 1, 0.92, 0.74, 0.5], height: 230, width: 205, open: true } },
  spire: { label: 'Faceted spire', set: { pts: [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4], height: 240, width: 96, sides: 6, soft: 0.1, swing: 18, swingCount: 1.5 } },
  blossom: { label: 'Open flower', set: { pts: [0.4, 0.46, 0.52, 0.6, 0.72, 0.86, 1], height: 130, width: 165, lobes: 6, lobeDepth: 0.2, lobeFade: 1, lobeSharp: 0.2 } },
}

export const neutralShape: Omit<Shape, 'preset' | 'pts' | 'height' | 'width'> = {
  foot: 1, top: 1, belly: 0, bellyPos: 0.4, neck: 0, neckPos: 0.75, flare: 0, bulges: 0, bulgeDepth: 0.12,
  from: 'round', parts: [], sides: 0, soft: 0.3, lobes: 0, lobeDepth: 0.12, oval: 0, twist: 0, lean: 0, bend: 0, sway: 0,
  lobeSharp: 0, lobeFade: 0, sideFade: 0, ribs: 0, ribDepth: 1.5, ribTurn: 0, swing: 0, swingCount: 2,
  organic: 0, asym: 0, seed: 7,
  necks: 1, neckAt: 0.65, neckSpread: 0, neckThick: 0.7, legs: 1, legAt: 0.3, legSpread: 0, legThick: 0.7,
  puff: 'none', puffOut: 8, puffAround: 8, puffUp: 5, puffSize: 1, puffFull: 0.6, puffTurn: 0, puffMix: 0, puffEdge: 0.05, puffFade: 0, puffAt: 0.6, puffPic: null, trophy: null, win: null, solid: null, open: false, knots: null,
}
/** Every raised form, with the numbers that suit it when it is first picked. */
export const PUFFS: Record<PuffType, { label: string; set: Partial<Shape> }> = {
  none: { label: 'None', set: {} },
  pillows: { label: 'Pillows', set: { puffAround: 5, puffUp: 6, puffOut: 13, puffFull: 0.5 } },
  drops: { label: 'Drops', set: { puffAround: 9, puffUp: 4, puffOut: 7, puffFull: 0.75 } },
  capsules: { label: 'Capsules', set: { puffAround: 12, puffUp: 6, puffOut: 8, puffEdge: 0 } },
  belts: { label: 'Belts', set: { puffAround: 8, puffUp: 5, puffOut: 12, puffEdge: 0, puffFull: 0.5 } },
  bubbles: { label: 'Bubbles', set: { puffAround: 8, puffUp: 6, puffOut: 9 } },
  quilt: { label: 'Quilt', set: { puffAround: 8, puffUp: 7, puffOut: 7 } },
  rope: { label: 'Rope', set: { puffAround: 9, puffUp: 5, puffOut: 7 } },
  petals: { label: 'Petals', set: { puffAround: 9, puffUp: 6, puffOut: 9 } },
  weave: { label: 'Weave', set: { puffAround: 10, puffUp: 5, puffOut: 9 } },
  folds: { label: 'Folds', set: { puffAround: 12, puffUp: 4, puffOut: 7 } },
  dimples: { label: 'Dimples', set: { puffAround: 10, puffUp: 7, puffOut: 5 } },
  studs: { label: 'Studs', set: { puffAround: 10, puffUp: 8, puffOut: 8 } },
  rings: { label: 'Rings', set: { puffUp: 6, puffOut: 9 } },
  pebbles: { label: 'Pebbles', set: { puffAround: 9, puffUp: 7, puffOut: 7 } },
  hexes: { label: 'Honeycomb', set: { puffAround: 9, puffUp: 7, puffOut: 6 } },
  bricks: { label: 'Bricks', set: { puffAround: 9, puffUp: 8, puffOut: 5 } },
  stars: { label: 'Stars', set: { puffAround: 7, puffUp: 5, puffOut: 7 } },
  leaves: { label: 'Leaves', set: { puffAround: 9, puffUp: 5, puffOut: 7 } },
  shells: { label: 'Shells', set: { puffAround: 7, puffUp: 5, puffOut: 9 } },
  waves: { label: 'Waves', set: { puffAround: 6, puffUp: 6, puffOut: 7 } },
  arches: { label: 'Arches', set: { puffAround: 7, puffUp: 4, puffOut: 7 } },
  spikes: { label: 'Spikes', set: { puffAround: 9, puffUp: 6, puffOut: 12 } },
  ripples: { label: 'Ripples', set: { puffAround: 4, puffUp: 2, puffOut: 5, puffFull: 0.4 } },
  columns: { label: 'Columns', set: { puffAround: 12, puffUp: 3, puffOut: 8 } },
  crystal: { label: 'Crystal', set: { puffAround: 7, puffUp: 5, puffOut: 9 } },
  lattice: { label: 'Lattice', set: { puffAround: 8, puffUp: 6, puffOut: 5 } },
  blooms: { label: 'Blooms', set: { puffAround: 6, puffUp: 4, puffOut: 8 } },
  drape: { label: 'Draped folds', set: { puffAround: 11, puffUp: 1, puffOut: 10, puffEdge: 0, puffFull: 0.7 } },
  grain: { label: 'Wood grain', set: { puffAround: 9, puffUp: 5, puffOut: 5, puffEdge: 0, puffFull: 0.6 } },
  pearls: { label: 'Pearls', set: { puffAround: 16, puffUp: 14, puffOut: 5, puffEdge: 0 } },
  lozenge: { label: 'Scales', set: { puffAround: 20, puffUp: 20, puffOut: 4, puffEdge: 0, puffFull: 0.7 } },
  fins: { label: 'Fins', set: { puffAround: 14, puffUp: 4, puffOut: 9, puffEdge: 0 } },
  plait: { label: 'Plaits', set: { puffAround: 6, puffUp: 5, puffOut: 7, puffEdge: 0 } },
  cushions: { label: 'Cushions', set: { puffAround: 16, puffUp: 12, puffOut: 5, puffEdge: 0 } },
  ruffles: { label: 'Ruffles', set: { puffAround: 9, puffUp: 6, puffOut: 8, puffEdge: 0 } },
  twistleaf: { label: 'Twisted leaves', set: { puffAround: 9, puffUp: 3, puffOut: 13, puffFull: 0.6 } },
  curls: { label: 'Curled fins', set: { puffAround: 13, puffUp: 6, puffOut: 10, puffEdge: 0 } },
  pits: { label: 'Pyramids with pits', set: { puffAround: 8, puffUp: 4, puffOut: 10, puffEdge: 0, puffFull: 0.6 } },
  sparkle: { label: 'Four-point stars', set: { puffAround: 6, puffUp: 4, puffOut: 9, puffEdge: 0 } },
  discs: { label: 'Overlapping discs', set: { puffAround: 6, puffUp: 5, puffOut: 7, puffEdge: 0 } },
  panels: { label: 'Panels and channels', set: { puffAround: 9, puffUp: 1, puffOut: 7, puffEdge: 0 } },
  melt: { label: 'Melted', set: { puffAround: 6, puffUp: 4, puffOut: 9 } },
  eggcrate: { label: 'Egg crate', set: { puffAround: 7, puffUp: 5, puffOut: 9 } },
  lumps: { label: 'Clay lumps', set: { puffAround: 5, puffUp: 4, puffOut: 9 } },
  swirls: { label: 'Swirls', set: { puffAround: 5, puffUp: 3, puffOut: 7 } },
  origami: { label: 'Folded paper', set: { puffAround: 9, puffUp: 5, puffOut: 9, puffEdge: 0 } },
  drips: { label: 'Dripping glaze', set: { puffAround: 16, puffUp: 1, puffOut: 6, puffEdge: 0 } },
  bark: { label: 'Bark', set: { puffAround: 14, puffUp: 4, puffOut: 6, puffEdge: 0 } },
  chain: { label: 'Chain links', set: { puffAround: 8, puffUp: 4, puffOut: 6, puffEdge: 0 } },
  donuts: { label: 'Donuts', set: { puffAround: 7, puffUp: 5, puffOut: 7 } },
  ziggurat: { label: 'Stepped pyramids', set: { puffAround: 7, puffUp: 4, puffOut: 10 } },
  facets: { label: 'Cut facets', set: { puffAround: 8, puffUp: 5, puffOut: 9, puffEdge: 0 } },
  hearts: { label: 'Hearts', set: { puffAround: 6, puffUp: 4, puffOut: 6 } },
  skull: { label: 'Skull', set: { puffAround: 1, puffOut: 13 } },
  face: { label: 'Face', set: { puffAround: 1, puffOut: 16 } },
  picture: { label: 'Picture', set: { puffAround: 1, puffOut: 5 } },
}
export const presetShape = (id: string): Shape =>
  ({ ...neutralShape, height: 180, width: 80, pts: [1, 1, 1, 1, 1, 1, 1], ...SHAPES[id].set, preset: id })

export { MATERIALS } from './materials.ts'

const STILL = { sway: 0, swayCount: 1, swayForm: 'round' as SwayForm, cross: 0, moire: 0, stream: 0, streamCount: 6, streamUp: 1, streamTurn: 0, bunch: 0, bunchCount: 8, bunchTurn: 0, bunchBoth: false, bunchForm: 'groups' as BunchForm, bunchUp: 8, fork: 0, hug: 0 }
const FLAT = { lift: 0, liftCount: 6, wavyRim: false, liftForm: 'round' as RiseForm, liftTurn: 0, liftBeat: 0, tie: 0, climb: 0, climbWide: 1 }
/** Ways the nozzle rises and falls. Any of them goes with any of the sideways motions. */
export const RISES = ([
  ['flat', 'Level', {}], ['waves', 'Rolling', { lift: 2.5, liftCount: 5, wavyRim: true }], ['peaks', 'Peaks', { lift: 3, liftCount: 6, liftForm: 'peaks', wavyRim: true }], ['arches', 'Arches', { lift: 2.5, liftCount: 8, liftForm: 'arches', wavyRim: true }],
  ['terraces', 'Terraces', { lift: 2.5, liftCount: 5, liftForm: 'terraces', wavyRim: true }], ['twin', 'Double wave', { lift: 2.5, liftCount: 4, liftForm: 'twin', liftTurn: 0.3, tie: 0.5 }], ['storm', 'Breakers', { lift: 2, liftCount: 6, liftForm: 'leaning', liftTurn: -0.5, tie: 0.6 }],
  ['climb', 'Climbing cords', { climb: 1.2 }], ['chevron', 'Chevrons', { climb: 1.8, climbWide: 2 }],
] as [string, string, Partial<Stitch>][]).map(([id, label, set]) => ({ id, label, set: { ...FLAT, ...set } }))
/** Ways the columns travel up the piece. Each one starts from straight columns, and none can be made from another with its sliders. */
export const MOTIONS = ([
  ['straight', 'Straight', {}], ['sway', 'Sway', { sway: 4 }], ['zigzag', 'Switchback', { sway: 4, swayCount: 3, swayForm: 'zigzag' }], ['hop', 'Side steps', { sway: 3, swayCount: 2.5, swayForm: 'steps' }], ['wander', 'Meander', { sway: 5, swayCount: 1.5, swayForm: 'wander' }],
  ['cross', 'Crossing', { cross: 10 }], ['moire', 'Moiré', { moire: 7 }], ['stream', 'Combed', { stream: 2.4, streamCount: 3 }], ['hug', 'Round the forms', { hug: 1 }], ['branch', 'Branching', { fork: 2 }],
  ['bunch', 'Bunches', { bunch: 0.9 }], ['quilt', 'Diamonds', { bunch: 0.9, bunchCount: 6, bunchTurn: 0.6, bunchBoth: true }], ['fan', 'Sails', { bunch: 0.95, bunchForm: 'fan', bunchCount: 6, bunchTurn: 0.5 }],
  ['weave', 'Basket weave', { bunch: 0.9, bunchForm: 'weave', bunchCount: 8, bunchUp: 14 }], ['braid', 'Braids', { bunch: 0.95, bunchForm: 'braid', bunchCount: 6, bunchUp: 6 }], ['stairs', 'Staircase', { bunch: 0.95, bunchForm: 'stairs', bunchCount: 6, bunchUp: 12 }],
  ['ripple', 'Ripples', { bunch: 0.9, bunchForm: 'ripple', bunchCount: 4, bunchUp: 3 }], ['whirl', 'Swirls', { bunch: 1, bunchForm: 'whirl', bunchCount: 4, bunchUp: 3 }], ['petal', 'Rosettes', { bunch: 1, bunchForm: 'petal', bunchCount: 5, bunchUp: 4 }],
  ['ball', 'Bubbles', { bunch: 1, bunchForm: 'ball', bunchCount: 9, bunchUp: 8 }], ['scallop', 'Scallops', { bunch: 0.9, bunchForm: 'scallop', bunchCount: 7, bunchUp: 7 }], ['spray', 'Fountains', { bunch: 1, bunchForm: 'spray', bunchCount: 6, bunchUp: 3 }],
] as [string, string, Partial<Stitch>][]).map(([id, label, set]) => ({ id, label, set: { ...STILL, ...set } }))

export const MOTION_GROUPS = [
  { label: 'Moving columns', items: ['straight', 'sway', 'zigzag', 'hop', 'wander', 'cross', 'moire', 'stream', 'hug', 'branch'] },
  { label: 'Long and short in groups', items: ['bunch', 'quilt', 'fan', 'weave', 'braid', 'stairs', 'scallop'] },
  { label: 'Drawn by stitch length', items: ['ripple', 'whirl', 'petal', 'ball', 'spray'] },
]

export const defaultDesign = (): Design => ({
  v: 1,
  name: 'Sage scatter',
  section: 'vase',
  shape: presetShape('cylinder'),
  stitch: { type: 'bead', out: 2, count: 64, width: 0.75, slant: 0, drift: 0.25, every: 2, tall: 3, ...FLAT, grow: 0, swell: 0, swellCount: 3, jitter: 0, alt: 0, flip: false, both: false, extra: 0, sides: 0, on: 0, rough: 0, calm: 0, ...STILL },
  pattern: { type: 'scatter', density: 0.5, size: 4, fade: -0.75, angle: 0.3, seed: 3, invert: false, image: null, cast: [], paint: null, turn: 0, stretch: 1, also: 'none', how: 'cut', edge: 0.14 },
  color: {
    mode: 'duet', palette: ['#5f8f7b', '#f3ead2', '#c9472f', '#a89a3c'], a: 0, b: 1,
    stripes: [{ slot: 1, h: 40 }, { slot: 2, h: 8 }, { slot: 3, h: 6 }, { slot: 0, h: 10 }], raise: false, own: [],
  },
  bands: [],
  glass: { on: false, width: 60, height: 180, foot: 1, sides: 0, gap: 1.5, loops: 3, slot: 1 },
  candle: null,
  lamp: null,
  print: {
    printer: 'u1', material: 'PLA', at: [0, 1, 2, 3], types: [null, null, null, null], lh: 0.3, lw: 0.6, speed: 200, floor: 4,
    loops: 1, brim: 0, tower: true, nozzle: 220, bed: 65,
    tip: 0.4, wide: 2, flow: 12, machines: {},
  },
})

export { clamp }
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
/** Repeatable 0..1 noise for a pair of integers. */
export function hash(x: number, y: number, seed: number) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h = Math.imul(h ^ (h >>> 16), 2246822519)
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296
}

/** Stitches to choose from. Any two look different whatever their fullness. */
export const STITCHES: [StitchType, string][] = [['bead', 'Bead'], ['wave', 'Wave'], ['zigzag', 'Zigzag'], ['loop', 'Loop'], ['plain', 'Plain'], ['line', 'Smooth line'], ['block', 'Block'], ['spike', 'Spike'], ['twin', 'Twin'], ['curl', 'Curl'], ['cup', 'Cups'], ['fringe', 'Fringe'], ['stair', 'Stair'], ['eight', 'Figure eight'], ['hook', 'Hook'], ['crown', 'Crown'], ['pulse', 'Pulse'],
  ['dovetail', 'Dovetail'], ['mushroom', 'Mushroom'], ['trefoil', 'Trefoil'], ['heart', 'Heart'], ['castle', 'Castle'], ['comb', 'Comb'], ['scroll', 'Scroll'], ['coil', 'Coil'], ['tulip', 'Tulip'], ['fishtail', 'Fishtail'], ['bolt', 'Bolt'], ['gem', 'Gem'], ['ripple', 'Ripple'], ['bell', 'Bell']]
/** No longer offered, because another stitch looks the same with its sliders moved. Designs saved with them still open. */
export const OLD_STITCHES: StitchType[] = ['shell', 'arch', 'leaf', 'keyhole']
/** Layers take turns between a stitch colour and a background colour. */
export const takesTurns = (m: ColorMode) => m === 'duet' || m === 'mosaic'
export const PATTERN_GROUPS = [
  { label: 'Simple', items: [['all', 'All over'], ['scatter', 'Scatter'], ['blocks', 'Blocks'], ['bands', 'Bands'], ['image', 'Picture'], ['checks', 'Checks'], ['fade', 'Fade'], ['streaks', 'Streaks'], ['spiral', 'Spiral'], ['grid', 'Grid'], ['steps', 'Steps']] },
  { label: 'Soft shades', items: [['clouds', 'Clouds'], ['ikat', 'Ikat'], ['waves', 'Waves'], ['smoke', 'Smoke'], ['dunes', 'Dunes'], ['water', 'Water'], ['contours', 'Contours'], ['aurora', 'Aurora'], ['rain', 'Rain'], ['wood', 'Wood'], 
    ['shimmer', 'Shimmer'], ['dashes', 'Dashes'], ['pools', 'Pools'], ['agate', 'Agate'], ['marble', 'Marble']] },
  { label: 'Geometric', items: [['diamonds', 'Diamonds'], ['chevron', 'Chevron'], ['honeycomb', 'Honeycomb'], ['triangles', 'Triangles'], ['cubes', 'Cubes'], ['herring', 'Herringbone'], ['argyle', 'Argyle'], ['maze', 'Maze'], ['loops', 'Loops'],
    ['targets', 'Targets'], ['pills', 'Pills'], ['ogee', 'Ogee'], ['circles', 'Circles'], ['bricks', 'Bricks'], ['key', 'Greek key'], ['gems', 'Gems'], ['rays', 'Rays'], ['ladder', 'Ladders'], ['orbit', 'Orbits']] },
  { label: 'Optical', items: [['optic', 'Bulging checks'], ['ribbonwave', 'Bent stripes'], ['vortex', 'Vortex'], ['guilloche', 'Guilloche'], ['celtic', 'Celtic braid'], ['interfere', 'Interference'], ['kilim', 'Kilim'], ['burst', 'Starburst'], ['zebra', 'Zebra'], ['flames', 'Flames'], ['halftone', 'Halftone'], ['lightning', 'Lightning'], ['barcode', 'Barcode']] },
  { label: 'Woven and knit', items: [['stitches', 'Knit'], ['weave2', 'Over under'], ['panels', 'Panels'], ['tartan', 'Tartan'], ['hounds', 'Houndstooth'], ['waveblock', 'Twill'], ['lace', 'Lace'], ['crosses', 'Crosses']] },
  { label: 'Nature', items: [['leaves', 'Leaves'], ['fern', 'Ferns'], ['vines', 'Vines'], ['daisies', 'Daisies'], ['tulips', 'Tulips'], ['grass', 'Grass'], ['trees', 'Trees'], ['shrooms', 'Mushrooms'], ['scales', 'Scales'], ['shells', 'Shells'], ['teardrops', 'Teardrops'],
    ['pebbles', 'Pebbles'], ['crackle', 'Crackle'], ['leopard', 'Leopard'], ['drips', 'Drips']] },
  { label: 'Folk and fun', items: [['nordic', 'Nordic star'], ['snow', 'Snowflake'], ['reindeer', 'Reindeer'], ['folkheart', 'Folk heart'], ['hearts', 'Hearts'], ['birds', 'Birds'], ['cats', 'Cats'], ['fishes', 'Fish'], ['butterfly', 'Butterflies'], ['bows', 'Bows'], ['stars', 'Stars'], ['moons', 'Moons'],
    ['suns', 'Suns'], ['arrows', 'Arrows'], ['confetti', 'Confetti'], ['terrazzo', 'Terrazzo'], ['paisley', 'Paisley'], ['eyes', 'Eyes']] },
] as const
/** As with stitches: kept for saved designs only. */
export const OLD_PATTERNS = [['dots', 'Dots'], ['seed', 'Seed stitch'], ['ripples', 'Ripples'], ['feather', 'Feather'], ['dusk', 'Dusk'], ['zigzag', 'Zigzag'], ['plaid', 'Plaid'], ['net', 'Net'], ['fans', 'Fans'], ['basket', 'Basket'], ['mist', 'Mist'], ['tide', 'Tide'], ['silk', 'Silk'], ['nested', 'Nested'], ['bubbles', 'Bubbles'], ['ribbing', 'Ribbing'], ['cable', 'Cable'], ['peaks', 'Peaks'], ['breeze', 'Breeze'], ['pinwheel', 'Pinwheel']] as const
export const PATTERNS: (readonly [PatternType, string])[] = PATTERN_GROUPS.flatMap(g => [...g.items] as (readonly [PatternType, string])[])
/** Shapes to choose from. The ones in SHAPES but not here are another one of these with its sliders moved, kept for saved designs. */
export const SHAPE_GROUPS = [
  { label: 'Vases', items: ['cylinder', 'classic', 'bottle', 'gourd', 'jar', 'amphora', 'trumpet', 'hourglass', 'goblet', 'moonjar', 'teardrop', 'flask', 'swan', 'spindle'] },
  { label: 'Pots and bowls', items: ['planter', 'bowl', 'pebble', 'urn', 'capsule', 'driftstone', 'blossom'] },
  { label: 'Seen from above', items: ['hearts', 'dewdrop', 'petalbox', 'crosstower', 'cloudpot', 'gearpot', 'bean', 'house', 'gem', 'star', 'cactus', 'fluted'] },
  { label: 'Towers', items: ['tower', 'monolith', 'plinth', 'pavilion', 'totem', 'stepped', 'snake', 'leaning', 'tornado', 'lotus', 'corolla'] },
  { label: 'Lamps and figures', items: ['lantern', 'mushroom', 'pagoda', 'beehive', 'bell', 'onion', 'saucer', 'accordion', 'snowman', 'pawn'] },
  { label: 'Necks and legs', items: ['twins', 'tripod'] },
  { label: 'Trophy columns', items: ['monument', 'prism', 'blade', 'slab', 'helix'] },
  { label: 'Trophy cups and waists', items: ['pinch', 'crown', 'chalice', 'torch'] },
  { label: 'Trophy spires', items: ['flame', 'spire'] },
  { label: 'Lamp shades', items: ['hood', 'tulipshade', 'drum', 'globe', 'floorshade', 'barrel'] },
  { label: 'Candle holders', items: ['storm', 'hurricane', 'votive', 'tealight', 'candlestick', 'sleeve', 'cluster', 'tier', 'bubbles', 'donuts', 'ruffle', 'squat', 'facet'] },
] as const
/** A point of the side outline: z up the piece 0..1, r its width as a share of the piece's width, line when the way up to the next point is straight. */
export interface Knot { z: number; r: number; line: boolean }

/** One straight run of a solid part, from z to z mm: an outline and the holes through it, as x,y pairs. Each run must stand on the one below. */
export interface Stage { from: number; to: number; outer: Float32Array; holes: Float32Array[]; /** More separate pieces at the same height, each with its own holes. */ islands?: { outer: Float32Array; holes: Float32Array[] }[] }
export interface Solid { stages: Stage[] }

/** How the holder holds on: its own shade ring screwed down, an M10 tube and nuts, or a printed cup it presses into. */
export type Mount = 'ring' | 'nipple' | 'snap'
export type LampKind = 'pendant' | 'table' | 'floor' | 'sconce' | 'lantern'
/** How a standing lamp's foot plate meets the metal: an M10 tube and nuts, a rod or tube in a socket with a grub screw, a flat plate with screws, or a ring frame it sits in. */
export type Join = 'tube' | 'socket' | 'plate' | 'ring'
/** A lamp's fitted parts, sizes in mm. A pendant's shade hangs on a crown plate that goes in from its open foot; every other lamp's shade stands on a foot plate. */
export interface Lamp { kind: LampKind; join: Join; /** Tube or rod width, holder base above the plate, screw width and spacing, ring frame width and its wire. */ rod: number; rise: number; screw: number; spacing: number; ring: number; wire: number; /** A standing shade taller than the printer prints in this many parts, each sliding over a plug on the one below. */ parts: number; holder: string; mount: Mount; spider: boolean; skirt: number; body: number; length: number; nipple: number; cable: number; bulbD: number; bulbL: number; /** How far below the rim the crown plate rests. */ lip: number; thick: number }
export const freshLamp = (): Lamp => ({ kind: 'pendant', join: 'tube', rod: 10, rise: 10, screw: 4, spacing: 60, ring: 240, wire: 5, parts: 1, holder: 'E27', mount: 'ring', spider: false, skirt: 40, body: 40, length: 60, nipple: 10, cable: 10, bulbD: 60, bulbL: 85, lip: 14, thick: 5 })

/** What a candle holder holds. Sizes in mm; a taper is held by the neck and stands on the floor. */
export type Insert = 'tealight' | 'votive' | 'pillar' | 'ledtea' | 'taper'
export interface Candle { insert: Insert; flame: boolean; seat: boolean; width: number; height: number; /** Glasses in one piece, one in each lobe. */ cups: number }
export const INSERTS: Record<Insert, { label: string; width: number; height: number; flame: boolean }> = {
  tealight: { label: 'Tealight glass', width: 42, height: 55, flame: true },
  votive: { label: 'Votive glass', width: 62, height: 75, flame: true },
  pillar: { label: 'Pillar glass', width: 90, height: 150, flame: true },
  ledtea: { label: 'LED tealight', width: 38, height: 22, flame: false },
  taper: { label: 'Taper candle', width: 22, height: 0, flame: true },
}
/** Free air between a burning candle's glass and the weave. */
export const FLAME_GAP = 8
/** Filaments that may stand near a flame. PLA softens too soon. */
export const FLAME_SAFE = KINDS.filter(m => baseOf(m) === 'PETG')
export const freshCandle = (insert: Insert = 'votive', flame = true): Candle => ({ insert, flame: flame && INSERTS[insert].flame, seat: insert !== 'taper' && flame && INSERTS[insert].flame, width: INSERTS[insert].width, height: INSERTS[insert].height, cups: 1 })

/** Which groups of base shapes each section offers. */
const IN_SECTION: Record<Section, string[]> = {
  vase: ['Vases', 'Seen from above', 'Towers', 'Necks and legs'], planter: ['Pots and bowls', 'Seen from above', 'Necks and legs'], bowl: ['Pots and bowls'],
  trophy: ['Trophy columns', 'Trophy cups and waists', 'Trophy spires', 'Towers'], lamp: ['Lamp shades', 'Lamps and figures', 'Vases'], candle: ['Candle holders', 'Pots and bowls', 'Vases'],
}
export const shapeGroups = (s: Section) => SHAPE_GROUPS.filter(g => IN_SECTION[s].includes(g.label))
/** The section a base shape belongs to first. */
export function sectionOf(preset: string): Section {
  if (['bowl', 'dish', 'saucer', 'pebble', 'blossom'].includes(preset)) return 'bowl'
  const g = SHAPE_GROUPS.find(g => (g.items as readonly string[]).includes(preset))?.label ?? ''
  return g.startsWith('Trophy') ? 'trophy' : g === 'Candle holders' ? 'candle' : g === 'Lamp shades' ? 'lamp' : g === 'Pots and bowls' ? 'planter' : g === 'Lamps and figures' ? 'lamp' : 'vase'
}
/** The same for raised patterns. */
export const PUFF_GROUPS = [
  { label: 'Soft', items: ['none', 'bubbles', 'belts', 'drops', 'capsules', 'quilt', 'pebbles', 'rings', 'petals', 'eggcrate', 'donuts'] },
  { label: 'Flowing', items: ['twistleaf', 'curls', 'ruffles', 'drape', 'waves', 'rope', 'swirls', 'fins', 'plait', 'grain'] },
  { label: 'Cut and folded', items: ['pits', 'facets', 'origami', 'studs', 'crystal', 'ziggurat', 'sparkle', 'stars', 'bricks', 'lattice'] },
  { label: 'Clay and nature', items: ['lumps', 'melt', 'drips', 'bark', 'discs', 'leaves', 'shells', 'blooms', 'ripples'] },
  { label: 'Built', items: ['panels', 'weave', 'arches', 'chain'] },
  { label: 'Pictures', items: ['skull', 'face', 'picture'] },
] as const
