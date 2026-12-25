export type StitchType = 'plain' | 'wave' | 'zigzag' | 'bead' | 'loop'
export type PatternType = 'all' | 'scatter' | 'blocks' | 'streaks' | 'bands' | 'diamonds' | 'ripples' | 'fade' | 'image'
export type ColorMode = 'solid' | 'stripes' | 'duet' | 'blend'
export type PrinterId = 'u1' | 'a1' | 'p1s' | 'n4m'
export type Material = 'PLA' | 'PETG' | 'TPU'

export interface Shape {
  preset: string
  height: number; width: number; pts: number[]
  foot: number; top: number
  belly: number; bellyPos: number; neck: number; neckPos: number; flare: number; bulges: number; bulgeDepth: number
  sides: number; soft: number; lobes: number; lobeDepth: number; oval: number
  twist: number; lean: number; bend: number; sway: number
  organic: number; asym: number; seed: number
  necks: number; neckAt: number; neckSpread: number; neckThick: number
  legs: number; legAt: number; legSpread: number; legThick: number
}
export interface Stitch {
  type: StitchType; out: number; count: number; width: number; slant: number
  drift: number; every: number
  /** Stitched layers that share one place, so a stitch is this many layers tall. */
  tall: number; lift: number; liftCount: number
}
export interface Pattern {
  type: PatternType; density: number; size: number; fade: number; angle: number; seed: number; invert: boolean
  image: { w: number; h: number; data: Uint8Array } | null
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
}

export const neutralShape: Omit<Shape, 'preset' | 'pts' | 'height' | 'width'> = {
  foot: 1, top: 1, belly: 0, bellyPos: 0.4, neck: 0, neckPos: 0.75, flare: 0, bulges: 0, bulgeDepth: 0.12,
  sides: 0, soft: 0.3, lobes: 0, lobeDepth: 0.12, oval: 0, twist: 0, lean: 0, bend: 0, sway: 0,
  organic: 0, asym: 0, seed: 7,
  necks: 1, neckAt: 0.65, neckSpread: 0, neckThick: 0.7, legs: 1, legAt: 0.3, legSpread: 0, legThick: 0.7,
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
  stitch: { type: 'bead', out: 2, count: 64, width: 0.75, slant: 0, drift: 0.25, every: 2, tall: 3, lift: 0, liftCount: 6 },
  pattern: { type: 'scatter', density: 0.5, size: 4, fade: -0.75, angle: 0.3, seed: 3, invert: false, image: null, paint: null },
  color: {
    mode: 'duet', palette: ['#5f8f7b', '#f3ead2', '#c9472f', '#a89a3c'], a: 0, b: 1,
    stripes: [{ slot: 1, h: 40 }, { slot: 2, h: 8 }, { slot: 3, h: 6 }, { slot: 0, h: 10 }],
  },
  bands: [],
  print: {
    printer: 'u1', material: 'PLA', lh: 0.3, lw: 0.6, speed: 45, floor: 4,
    liner: false, brim: 0, tower: true, nozzle: 220, bed: 65,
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

export const STITCHES: [StitchType, string][] = [['bead', 'Bead'], ['wave', 'Wave'], ['zigzag', 'Zigzag'], ['loop', 'Loop'], ['plain', 'Plain']]
export const PATTERNS: [PatternType, string][] = [
  ['all', 'All over'], ['scatter', 'Scatter'], ['blocks', 'Blocks'], ['streaks', 'Streaks'], ['bands', 'Bands'],
  ['diamonds', 'Diamonds'], ['ripples', 'Ripples'], ['fade', 'Fade'], ['image', 'Picture'],
]
