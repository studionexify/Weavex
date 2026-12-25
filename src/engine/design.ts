export type StitchType = 'plain' | 'wave' | 'zigzag' | 'bead' | 'loop' | 'block' | 'spike' | 'shell' | 'twin' | 'arch' | 'line'
export type PatternType = 'all' | 'scatter' | 'blocks' | 'streaks' | 'bands' | 'diamonds' | 'ripples' | 'fade' | 'image'
  | 'checks' | 'dots' | 'spiral' | 'chevron' | 'honeycomb' | 'bricks' | 'hearts' | 'leaves' | 'scales' | 'peaks' | 'plaid' | 'basket' | 'marble'
  | 'clouds' | 'ikat' | 'lace' | 'hounds' | 'key' | 'nordic' | 'crosses' | 'fern'
export type PuffType = 'none' | 'pillows' | 'drops' | 'capsules' | 'belts' | 'bubbles' | 'quilt' | 'rope' | 'petals' | 'weave' | 'folds' | 'dimples' | 'studs' | 'rings' | 'pebbles' | 'hearts' | 'skull' | 'face' | 'picture'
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
  printer: PrinterId; material: Material; lh: number; lw: number; speed: number; floor: number
  liner: boolean; brim: number; tower: boolean; nozzle: number; bed: number
  /** Nozzle hole in mm, widest line as a multiple of it, and the most plastic the hot end melts, mm3/s. */
  tip: number; wide: number; flow: number
  /** Limits the user set, kept per printer: 'n4m.tip', 'n4m.wide', 'n4m.PLA.flow'. */
  machines: Record<string, number>
}
export interface Design {
  v: 1; name: string; shape: Shape; stitch: Stitch; pattern: Pattern; color: Color; bands: Band[]; print: Print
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
  tripod: { label: 'Tripod', set: { pts: [0.92, 0.94, 0.97, 1, 0.94, 0.76, 0.7], height: 170, width: 120, legs: 3, legAt: 0.3 } },
  jar: { label: 'Jar', set: { pts: [0.86, 1, 1, 1, 1, 0.78, 0.9], height: 210, width: 100 } },
  lantern: { label: 'Lantern', set: { pts: [0.74, 0.98, 1, 1, 1, 0.98, 0.76], height: 170, width: 105 } },
  totem: { label: 'Totem', set: { pts: [0.94, 0.86, 0.78, 0.72, 0.92, 1, 0.82], height: 220, width: 110 } },
  goblet: { label: 'Goblet', set: { pts: [0.72, 0.52, 0.38, 0.5, 0.8, 0.98, 1], height: 200, width: 115 } },
  egg: { label: 'Egg', set: { pts: [0.6, 0.88, 1, 0.98, 0.85, 0.66, 0.46], height: 150, width: 115 } },
  twins: { label: 'Two necks', set: { pts: [0.84, 0.98, 1, 0.98, 0.96, 0.96, 1], height: 190, width: 110, necks: 2, neckAt: 0.55 } },
}

export const neutralShape: Omit<Shape, 'preset' | 'pts' | 'height' | 'width'> = {
  foot: 1, top: 1, belly: 0, bellyPos: 0.4, neck: 0, neckPos: 0.75, flare: 0, bulges: 0, bulgeDepth: 0.12,
  sides: 0, soft: 0.3, lobes: 0, lobeDepth: 0.12, oval: 0, twist: 0, lean: 0, bend: 0, sway: 0,
  lobeSharp: 0, lobeFade: 0, ribs: 0, ribDepth: 1.5, ribTurn: 0, swing: 0, swingCount: 2,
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

export const defaultDesign = (): Design => ({
  v: 1,
  name: 'Sage scatter',
  shape: presetShape('cylinder'),
  stitch: { type: 'bead', out: 2, count: 64, width: 0.75, slant: 0, drift: 0.25, every: 2, tall: 3, lift: 0, liftCount: 6, wavyRim: false, grow: 0, swell: 0, swellCount: 3, jitter: 0, alt: 0, flip: false, both: false },
  pattern: { type: 'scatter', density: 0.5, size: 4, fade: -0.75, angle: 0.3, seed: 3, invert: false, image: null, paint: null, turn: 0, stretch: 1, also: 'none', how: 'cut', edge: 0.14 },
  color: {
    mode: 'duet', palette: ['#5f8f7b', '#f3ead2', '#c9472f', '#a89a3c'], a: 0, b: 1,
    stripes: [{ slot: 1, h: 40 }, { slot: 2, h: 8 }, { slot: 3, h: 6 }, { slot: 0, h: 10 }],
  },
  bands: [],
  print: {
    printer: 'u1', material: 'PLA', lh: 0.3, lw: 0.6, speed: 45, floor: 4,
    liner: false, brim: 0, tower: true, nozzle: 220, bed: 65,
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

export const STITCHES: [StitchType, string][] = [['bead', 'Bead'], ['wave', 'Wave'], ['zigzag', 'Zigzag'], ['loop', 'Loop'], ['plain', 'Plain'], ['block', 'Block'], ['spike', 'Spike'], ['shell', 'Shell'], ['twin', 'Twin'], ['arch', 'Arch'], ['line', 'Smooth line']]
/** Layers take turns between a stitch colour and a background colour. */
export const takesTurns = (m: ColorMode) => m === 'duet' || m === 'mosaic'
export const PATTERNS: [PatternType, string][] = [
  ['all', 'All over'], ['scatter', 'Scatter'], ['blocks', 'Blocks'], ['streaks', 'Streaks'], ['bands', 'Bands'],
  ['diamonds', 'Diamonds'], ['ripples', 'Ripples'], ['image', 'Picture'], ['fade', 'Fade'],
  ['checks', 'Checks'], ['dots', 'Dots'], ['spiral', 'Spiral'], ['chevron', 'Chevron'], ['honeycomb', 'Honeycomb'], ['bricks', 'Bricks'], ['hearts', 'Hearts'],
  ['leaves', 'Leaves'], ['scales', 'Scales'], ['peaks', 'Peaks'], ['plaid', 'Plaid'], ['basket', 'Basket'], ['marble', 'Marble'],
  ['clouds', 'Clouds'], ['ikat', 'Ikat'], ['lace', 'Lace'], ['nordic', 'Nordic star'], ['hounds', 'Houndstooth'], ['key', 'Greek key'], ['crosses', 'Crosses'], ['fern', 'Ferns'],
]
