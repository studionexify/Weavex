export type StitchType = 'plain' | 'wave' | 'zigzag' | 'bead' | 'loop' | 'block' | 'spike' | 'shell' | 'twin' | 'arch' | 'line' | 'curl' | 'cup' | 'fringe' | 'stair' | 'keyhole' | 'eight' | 'hook' | 'leaf' | 'crown' | 'pulse'
export type PatternType = typeof PATTERN_GROUPS[number]['items'][number][0]
export type PuffType = 'none' | 'pillows' | 'drops' | 'capsules' | 'belts' | 'bubbles' | 'quilt' | 'rope' | 'petals' | 'weave' | 'folds' | 'dimples' | 'studs' | 'rings' | 'pebbles' | 'hearts' | 'skull' | 'face' | 'picture'
  | 'hexes' | 'bricks' | 'stars' | 'leaves' | 'shells' | 'waves' | 'arches' | 'spikes' | 'ripples' | 'columns' | 'crystal' | 'lattice' | 'blooms' | 'drape' | 'grain' | 'pearls' | 'lozenge' | 'fins' | 'plait' | 'cushions' | 'ruffles'
export type RiseForm = 'round' | 'peaks' | 'arches' | 'leaning' | 'terraces' | 'twin'
export type SwayForm = 'round' | 'zigzag' | 'steps' | 'wander'
export type BunchForm = 'groups' | 'weave' | 'ripple' | 'whirl' | 'scallop' | 'fan'
export type ColorMode = 'solid' | 'stripes' | 'duet' | 'blend' | 'mosaic' | 'sunset'
export type PrinterId = 'u1' | 'a1' | 'p1s' | 'n4m'
export type Material = 'PLA' | 'PETG' | 'TPU'

export interface Picture { w: number; h: number; data: Uint8Array }
export interface Shape {
  preset: string
  height: number; width: number; pts: number[]
  foot: number; top: number
  belly: number; bellyPos: number; neck: number; neckPos: number; flare: number; bulges: number; bulgeDepth: number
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
}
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
}
export interface Pattern {
  type: PatternType; density: number; size: number; fade: number; angle: number; seed: number; invert: boolean
  /** Turns round the piece from foot to top, and tile height against width. */
  turn: number; stretch: number
  also: PatternType | 'none'; how: 'add' | 'cut' | 'swap' | 'edge'
  /** With 'edge', how much of the height the second pattern takes at foot and rim. */
  edge: number
  image: Picture | null
  paint: Uint8Array | null
}
export interface Color {
  mode: ColorMode; palette: string[]; a: number; b: number
  stripes: { slot: number; h: number }[]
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
export interface Glass { on: boolean; width: number; height: number; foot: number; sides: number; gap: number; loops: number; slot: number }
export interface Design {
  v: 1; name: string; shape: Shape; stitch: Stitch; pattern: Pattern; color: Color; bands: Band[]; print: Print; glass: Glass
}

/** Paint grid: PAINT x PAINT cells, u across and height up. 0 untouched, 1 stitch, 2 no stitch. */
export const PAINT = 256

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
}

export const neutralShape: Omit<Shape, 'preset' | 'pts' | 'height' | 'width'> = {
  foot: 1, top: 1, belly: 0, bellyPos: 0.4, neck: 0, neckPos: 0.75, flare: 0, bulges: 0, bulgeDepth: 0.12,
  sides: 0, soft: 0.3, lobes: 0, lobeDepth: 0.12, oval: 0, twist: 0, lean: 0, bend: 0, sway: 0,
  lobeSharp: 0, lobeFade: 0, sideFade: 0, ribs: 0, ribDepth: 1.5, ribTurn: 0, swing: 0, swingCount: 2,
  organic: 0, asym: 0, seed: 7,
  necks: 1, neckAt: 0.65, neckSpread: 0, neckThick: 0.7, legs: 1, legAt: 0.3, legSpread: 0, legThick: 0.7,
  puff: 'none', puffOut: 8, puffAround: 8, puffUp: 5, puffSize: 1, puffFull: 0.6, puffTurn: 0, puffMix: 0, puffEdge: 0.05, puffFade: 0, puffAt: 0.6, puffPic: null,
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
  hearts: { label: 'Hearts', set: { puffAround: 6, puffUp: 4, puffOut: 6 } },
  skull: { label: 'Skull', set: { puffAround: 1, puffOut: 13 } },
  face: { label: 'Face', set: { puffAround: 1, puffOut: 16 } },
  picture: { label: 'Picture', set: { puffAround: 1, puffOut: 5 } },
}
export const presetShape = (id: string): Shape =>
  ({ ...neutralShape, height: 180, width: 80, pts: [], ...SHAPES[id].set, preset: id })

export const MATERIALS: Record<Material, { nozzle: number; bed: number; density: number; maxFlow: number; fan: number; tg: number; hottest: number }> = {
  PLA: { nozzle: 220, bed: 60, density: 1.24, maxFlow: 12, fan: 255, tg: 45, hottest: 240 },
  PETG: { nozzle: 245, bed: 75, density: 1.27, maxFlow: 9, fan: 110, tg: 70, hottest: 270 },
  TPU: { nozzle: 228, bed: 40, density: 1.21, maxFlow: 3, fan: 200, tg: 30, hottest: 250 },
}

const STILL = { sway: 0, swayCount: 1, swayForm: 'round' as SwayForm, cross: 0, moire: 0, stream: 0, streamCount: 6, streamUp: 1, streamTurn: 0, bunch: 0, bunchCount: 8, bunchTurn: 0, bunchBoth: false, bunchForm: 'groups' as BunchForm, bunchUp: 8, fork: 0 }
const FLAT = { lift: 0, liftCount: 6, wavyRim: false, liftForm: 'round' as RiseForm, liftTurn: 0, liftBeat: 0, tie: 0, climb: 0, climbWide: 1 }
/** Ways the nozzle rises and falls. Any of them goes with any of the sideways motions. */
export const RISES = ([
  ['flat', 'Level', {}], ['waves', 'Rolling', { lift: 2.5, liftCount: 5, wavyRim: true }], ['travel', 'Travelling', { lift: 2.5, liftCount: 5, liftTurn: 0.6 }], ['tide', 'Tide', { lift: 2.5, liftCount: 5, liftTurn: 0.5, tie: 0.9 }],
  ['peaks', 'Peaks', { lift: 3, liftCount: 6, liftForm: 'peaks', wavyRim: true }], ['arches', 'Arches', { lift: 2.5, liftCount: 8, liftForm: 'arches', wavyRim: true }], ['flip', 'Flipping', { lift: 2.5, liftCount: 6, liftBeat: 3, tie: 0.5 }], ['terraces', 'Terraces', { lift: 2.5, liftCount: 5, liftForm: 'terraces', wavyRim: true }], ['twin', 'Double wave', { lift: 2.5, liftCount: 4, liftForm: 'twin', liftTurn: 0.3, tie: 0.5 }], ['storm', 'Storm', { lift: 2, liftCount: 6, liftForm: 'leaning', liftTurn: -0.5, tie: 0.6, climb: 0.8 }],
  ['climb', 'Climbing cords', { climb: 1.2 }], ['sag', 'Sagging cords', { climb: -1.2 }], ['chevron', 'Chevrons', { climb: 1.8, climbWide: 2 }], ['tweed', 'Tweed', { climb: 2.6, climbWide: 4 }],
] as [string, string, Partial<Stitch>][]).map(([id, label, set]) => ({ id, label, set: { ...FLAT, ...set } }))
/** Ways the columns travel up the piece. Each one starts from straight columns. */
export const MOTIONS = ([
  ['straight', 'Straight', {}], ['sway', 'Sway', { sway: 4 }], ['cross', 'Crossing', { cross: 10 }], ['moire', 'Moiré', { moire: 7 }], ['spun', 'Spun moiré', { moire: 6, bunch: 0.4, bunchCount: 6, bunchTurn: 0.5 }],
  ['stream', 'Combed', { stream: 2.4, streamCount: 3 }], ['eyes', 'Eyes', { stream: 3, streamCount: 8, streamUp: 2.5 }], ['bunch', 'Bunches', { bunch: 0.9 }], ['spiral', 'Spiral bunches', { bunch: 0.9, bunchCount: 6, bunchTurn: 0.7 }],
  ['quilt', 'Diamonds', { bunch: 0.9, bunchCount: 6, bunchTurn: 0.6, bunchBoth: true }], ['net', 'Crossed net', { cross: 14, bunch: 0.7, bunchCount: 8, bunchTurn: 0.5, bunchBoth: true }],
  ['zigzag', 'Switchback', { sway: 4, swayCount: 3, swayForm: 'zigzag' }], ['hop', 'Side steps', { sway: 3, swayCount: 2.5, swayForm: 'steps' }], ['wander', 'Meander', { sway: 5, swayCount: 1.5, swayForm: 'wander' }],
  ['river', 'River', { stream: 2.4, streamCount: 4, streamUp: 0, streamTurn: 0.5 }], ['eddy', 'Eddies', { stream: 3, streamCount: 5, streamUp: 2, streamTurn: 0.6 }],
  ['weave', 'Basket weave', { bunch: 0.9, bunchForm: 'weave', bunchCount: 8, bunchUp: 14 }], ['twill', 'Twill', { bunch: 0.9, bunchForm: 'weave', bunchCount: 7, bunchUp: 10, bunchTurn: 0.5 }],
  ['ripple', 'Ripples', { bunch: 0.9, bunchForm: 'ripple', bunchCount: 4, bunchUp: 3 }], ['whirl', 'Swirls', { bunch: 1, bunchForm: 'whirl', bunchCount: 4, bunchUp: 3 }],
  ['scallop', 'Scallops', { bunch: 0.9, bunchForm: 'scallop', bunchCount: 7, bunchUp: 7 }], ['fan', 'Sails', { bunch: 0.95, bunchForm: 'fan', bunchCount: 6, bunchTurn: 0.5 }],
  ['branch', 'Branching', { fork: 2 }], ['join', 'Joining', { fork: -2 }], ['tree', 'Tree', { fork: 3, sway: 4, swayCount: 1, swayForm: 'wander' }],
] as [string, string, Partial<Stitch>][]).map(([id, label, set]) => ({ id, label, set: { ...STILL, ...set } }))

export const MOTION_GROUPS = [
  { label: 'Simple', items: ['straight', 'sway', 'zigzag', 'hop', 'wander', 'cross', 'moire', 'spun'] },
  { label: 'Flowing', items: ['stream', 'eyes', 'river', 'eddy'] },
  { label: 'Woven and rippled', items: ['weave', 'twill', 'ripple', 'whirl', 'scallop', 'net'] },
  { label: 'Bunched', items: ['bunch', 'spiral', 'quilt', 'fan'] },
  { label: 'Splitting cords', items: ['branch', 'join', 'tree'] },
]

export const defaultDesign = (): Design => ({
  v: 1,
  name: 'Sage scatter',
  shape: presetShape('cylinder'),
  stitch: { type: 'bead', out: 2, count: 64, width: 0.75, slant: 0, drift: 0.25, every: 2, tall: 3, ...FLAT, grow: 0, swell: 0, swellCount: 3, jitter: 0, alt: 0, flip: false, both: false, extra: 0, sides: 0, ...STILL },
  pattern: { type: 'scatter', density: 0.5, size: 4, fade: -0.75, angle: 0.3, seed: 3, invert: false, image: null, paint: null, turn: 0, stretch: 1, also: 'none', how: 'cut', edge: 0.14 },
  color: {
    mode: 'duet', palette: ['#5f8f7b', '#f3ead2', '#c9472f', '#a89a3c'], a: 0, b: 1,
    stripes: [{ slot: 1, h: 40 }, { slot: 2, h: 8 }, { slot: 3, h: 6 }, { slot: 0, h: 10 }],
  },
  bands: [],
  glass: { on: false, width: 60, height: 180, foot: 1, sides: 0, gap: 1.5, loops: 3, slot: 1 },
  print: {
    printer: 'u1', material: 'PLA', at: [0, 1, 2, 3], types: [null, null, null, null], lh: 0.3, lw: 0.6, speed: 45, floor: 4,
    loops: 1, brim: 0, tower: true, nozzle: 220, bed: 65,
    tip: 0.4, wide: 2, flow: 12, machines: {},
  },
})

export const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
/** Repeatable 0..1 noise for a pair of integers. */
export function hash(x: number, y: number, seed: number) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h = Math.imul(h ^ (h >>> 16), 2246822519)
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296
}

export const STITCHES: [StitchType, string][] = [['bead', 'Bead'], ['wave', 'Wave'], ['zigzag', 'Zigzag'], ['loop', 'Loop'], ['plain', 'Plain'], ['block', 'Block'], ['spike', 'Spike'], ['shell', 'Shell'], ['twin', 'Twin'], ['arch', 'Arch'], ['line', 'Smooth line'], ['curl', 'Curl'], ['cup', 'Cups'], ['fringe', 'Fringe'], ['stair', 'Stair'], ['keyhole', 'Keyhole'], ['eight', 'Figure eight'], ['hook', 'Hook'], ['leaf', 'Leaf'], ['crown', 'Crown'], ['pulse', 'Pulse']]
/** Layers take turns between a stitch colour and a background colour. */
export const takesTurns = (m: ColorMode) => m === 'duet' || m === 'mosaic'
export const PATTERN_GROUPS = [
  { label: 'Simple', items: [['all', 'All over'], ['scatter', 'Scatter'], ['blocks', 'Blocks'], ['bands', 'Bands'], ['image', 'Picture'], ['checks', 'Checks'], ['dots', 'Dots'], ['fade', 'Fade'], ['streaks', 'Streaks'], ['spiral', 'Spiral'], ['grid', 'Grid'], ['steps', 'Steps']] },
  { label: 'Soft shades', items: [['clouds', 'Clouds'], ['ikat', 'Ikat'], ['waves', 'Waves'], ['smoke', 'Smoke'], ['dunes', 'Dunes'], ['water', 'Water'], ['contours', 'Contours'], ['aurora', 'Aurora'], ['rain', 'Rain'], ['wood', 'Wood'], ['dusk', 'Dusk'], ['breeze', 'Breeze'],
    ['shimmer', 'Shimmer'], ['feather', 'Feather'], ['mist', 'Mist'], ['dashes', 'Dashes'], ['pools', 'Pools'], ['tide', 'Tide'], ['silk', 'Silk'], ['agate', 'Agate'], ['marble', 'Marble'], ['ripples', 'Ripples']] },
  { label: 'Geometric', items: [['diamonds', 'Diamonds'], ['chevron', 'Chevron'], ['honeycomb', 'Honeycomb'], ['triangles', 'Triangles'], ['cubes', 'Cubes'], ['herring', 'Herringbone'], ['argyle', 'Argyle'], ['nested', 'Nested'], ['net', 'Net'], ['zigzag', 'Zigzag'], ['maze', 'Maze'], ['loops', 'Loops'],
    ['targets', 'Targets'], ['pinwheel', 'Pinwheel'], ['pills', 'Pills'], ['ogee', 'Ogee'], ['circles', 'Circles'], ['bricks', 'Bricks'], ['peaks', 'Peaks'], ['key', 'Greek key']] },
  { label: 'Optical', items: [['optic', 'Bulging checks'], ['ribbonwave', 'Bent stripes'], ['vortex', 'Vortex'], ['guilloche', 'Guilloche'], ['celtic', 'Celtic braid'], ['interfere', 'Interference'], ['kilim', 'Kilim'], ['burst', 'Starburst'], ['zebra', 'Zebra'], ['flames', 'Flames'], ['halftone', 'Halftone'], ['lightning', 'Lightning']] },
  { label: 'Woven and knit', items: [['stitches', 'Knit'], ['cable', 'Cable'], ['seed', 'Seed stitch'], ['ribbing', 'Ribbing'], ['weave2', 'Over under'], ['basket', 'Basket'], ['plaid', 'Plaid'], ['panels', 'Panels'], ['tartan', 'Tartan'], ['hounds', 'Houndstooth'], ['waveblock', 'Twill'], ['lace', 'Lace'], ['crosses', 'Crosses']] },
  { label: 'Nature', items: [['leaves', 'Leaves'], ['fern', 'Ferns'], ['vines', 'Vines'], ['daisies', 'Daisies'], ['tulips', 'Tulips'], ['grass', 'Grass'], ['trees', 'Trees'], ['shrooms', 'Mushrooms'], ['scales', 'Scales'], ['fans', 'Fans'], ['shells', 'Shells'], ['teardrops', 'Teardrops'],
    ['pebbles', 'Pebbles'], ['crackle', 'Crackle'], ['leopard', 'Leopard'], ['bubbles', 'Bubbles']] },
  { label: 'Folk and fun', items: [['nordic', 'Nordic star'], ['snow', 'Snowflake'], ['reindeer', 'Reindeer'], ['folkheart', 'Folk heart'], ['hearts', 'Hearts'], ['birds', 'Birds'], ['cats', 'Cats'], ['fishes', 'Fish'], ['butterfly', 'Butterflies'], ['bows', 'Bows'], ['stars', 'Stars'], ['moons', 'Moons'],
    ['suns', 'Suns'], ['arrows', 'Arrows'], ['confetti', 'Confetti'], ['terrazzo', 'Terrazzo']] },
] as const
export const PATTERNS: (readonly [PatternType, string])[] = PATTERN_GROUPS.flatMap(g => [...g.items] as (readonly [PatternType, string])[])
export const SHAPE_GROUPS = [
  { label: 'Vases', items: ['cylinder', 'classic', 'bottle', 'gourd', 'jar', 'amphora', 'trumpet', 'tulip', 'hourglass', 'goblet', 'moonjar', 'teardrop', 'flask', 'pitcher', 'reed', 'bulb'] },
  { label: 'Tall and slender', items: ['spindle', 'plinth', 'diamond', 'pavilion', 'obelisk', 'monolith', 'swan', 'lotus', 'corolla'] },
  { label: 'Bowls and pots', items: ['bowl', 'planter', 'pebble', 'egg', 'pot', 'cup', 'dish', 'urn'] },
  { label: 'Lamps', items: ['shade', 'cone', 'lantern', 'mushroom', 'dome', 'pagoda', 'beehive', 'bell'] },
  { label: 'Bold', items: ['star', 'fluted', 'gem', 'totem', 'stack', 'clover', 'column', 'ribbon', 'cactus', 'tower', 'shellform', 'crystal'] },
  { label: 'Necks and legs', items: ['twins', 'tripod', 'trio', 'stool', 'candelabra', 'walker'] },
] as const
export const PUFF_GROUPS = [
  { label: 'Soft', items: ['none', 'pillows', 'bubbles', 'belts', 'drops', 'capsules', 'quilt', 'pebbles', 'dimples', 'columns', 'rings', 'petals'] },
  { label: 'Woven', items: ['weave', 'rope', 'folds', 'waves', 'lattice', 'bricks', 'hexes', 'arches'] },
  { label: 'Flowing', items: ['drape', 'grain', 'pearls', 'lozenge', 'cushions', 'plait', 'ruffles', 'fins'] },
  { label: 'Sharp', items: ['studs', 'spikes', 'stars', 'crystal', 'leaves', 'shells', 'ripples', 'blooms'] },
  { label: 'Pictures', items: ['hearts', 'skull', 'face', 'picture'] },
] as const
