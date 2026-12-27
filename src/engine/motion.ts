import { type Design, type Stitch, type SwayForm, clamp, smooth, takesTurns } from './design.ts'

const TAU = Math.PI * 2, frac = (x: number) => x - Math.floor(x)

/** How a column leans on its way up, -1..1. */
export function swayAt(T: Stitch, t: number) {
  const a = TAU * T.swayCount * t
  switch (T.swayForm) {
    case 'zigzag': return Math.asin(0.97 * Math.sin(a)) / Math.asin(0.97)
    case 'steps': return Math.tanh(2 * Math.sin(a)) / Math.tanh(2)
    case 'wander': return 0.55 * Math.sin(a) + 0.3 * Math.sin(2.3 * a + 1) + 0.15 * Math.sin(3.7 * a + 4)
    default: return Math.sin(a)
  }
}

/** Steepest part of each sway, against a round one. */
export const SWAY_RATE: Record<SwayForm, number> = { round: 1, zigzag: 0.74, steps: 2.08, wander: 1.8 }

// shortcut: 1.5 is a careful guess, about 56 degrees; loosen it after a real print
const LEAN = 1.5 // mm sideways for each mm up
/** A stitch as the nozzle can make it. net: crossing and moiré that are drawn by the length of the stitches. */
export type Steady = Stitch & { net?: { cross: number; moire: number; around: number } }
/** The same stitch, with columns slowed where they would slide off the layer below. */
export function steadied(d: Design): Steady {
  const T = d.stitch, S = d.shape, girth = Math.PI * S.width, K = Math.round(T.streamCount), most = (LEAN * S.height) / girth // turns, foot to top
  const sway = (most * T.count) / (TAU * T.swayCount * SWAY_RATE[T.swayForm]), part = Math.min((T.stream / T.count) * TAU * K, 0.75)
  // Rows can only slide past each other where two colours take turns: one hides the gaps of the other. In one colour the rows would fall in and out of step and leave holes, so there the columns stand still.
  const net = (T.cross || T.moire) && !takesTurns(d.color.mode) ? { net: { cross: T.cross, moire: T.moire, around: Math.max(4, Math.round(T.count / 9)) }, cross: 0, moire: 0 } : {}
  return { ...T, ...net, sway: clamp(T.sway, -sway, sway), streamTurn: part ? clamp(T.streamTurn, -most / part, most / part) : 0 }
}

/** From the nearest of n x up points, every other row half a step along: distance and direction, in steps. */
function nearest(x: number, y: number) {
  let d = 9, dx = 0, dy = 0
  for (let r = Math.floor(y) - 1; r <= Math.floor(y) + 1; r++) {
    const X = frac(x + (r & 1) / 2) - 0.5, Y = y - r - 0.5, l = Math.hypot(X, Y)
    if (l < d) { d = l; dx = X; dy = Y }
  }
  return [d, dx, dy] as const
}

/** -1..1 to 0..1 with a steeper middle, so rings and arms stand out. */
const crisp = (x: number) => 0.5 + 0.5 * (Math.tanh(2 * x) / Math.tanh(2))

/** Length of a stitch where cords cross like a net, and where wavy bands of light and shade go round. */
function netAt({ cross, moire, around }: NonNullable<Steady['net']>, u: number, t: number) {
  const off = (x: number) => Math.abs(x - Math.round(x)), cord = Math.min(off(around * u + (cross * t) / 2), off(around * u - (cross * t) / 2))
  return (cross ? 1 - 0.85 * smooth(0.13, 0.3, cord) : 1) * (moire ? 0.12 + 0.88 * crisp(Math.cos(TAU * (moire * u + 0.42 * Math.sin(TAU * 2.5 * t)))) : 1)
}

/** Length of a stitch, 0..1, where they grow and shrink in groups. */
export function bunchAt(T: Steady, u: number, t: number) {
  const net = T.net ? netAt(T.net, u, t) : 1
  if (!T.bunch) return net
  const n = Math.round(T.bunchCount), x = n * (u + T.bunchTurn * t), y = T.bunchUp * t
  let a: number
  switch (T.bunchForm) {
    case 'weave': a = 0.5 + 0.5 * Math.tanh(4 * Math.sin(TAU * x) * Math.sin(Math.PI * y)); break
    case 'ripple': a = crisp(Math.cos(TAU * 2.4 * nearest(x, y)[0])); break
    case 'whirl': { const [d, dx, dy] = nearest(x, y); a = crisp(Math.cos(2 * Math.atan2(dy, dx) + 11 * d) * smooth(0, 0.12, d) * (1 - smooth(0.45, 0.65, d))); break }
    case 'scallop': a = frac(y + 0.25 * Math.cos(TAU * x)); break
    case 'fan': a = frac(x); break
    case 'petal': { const [d, dx, dy] = nearest(x, y); a = d < 0.12 ? 1 - 0.7 * smooth(0.05, 0.1, d) : smooth(0, 0.16, 0.2 + 0.32 * Math.abs(Math.cos(3 * Math.atan2(dy, dx))) - d); break }
    case 'braid': { const f = frac(x) - 0.5; a = 0; for (let i = 0; i < 3; i++) { const p = TAU * (y / 2 + i / 3); a = Math.max(a, (1 - Math.min(1, ((f - 0.3 * Math.sin(p)) / 0.24) ** 2)) * (0.65 + 0.35 * Math.cos(2 * p))) } break }
    case 'ball': { const d = nearest(x, y)[0] / 0.56; a = d < 1 ? Math.sqrt(1 - d * d) : 0; break }
    case 'stairs': a = crisp(Math.cos(TAU * (x + Math.floor(y) / 4))); break
    case 'spray': { const Y = frac(y), f = 2 * Math.abs(frac(x + (Math.floor(y) & 1) / 2) - 0.5); a = crisp(Math.cos(TAU * 1.5 * (f / (0.25 + 0.75 * Y ** 0.7)))) * smooth(1.15, 0.9, f / (0.25 + 0.75 * Y ** 0.7)); break }
    default: {
      const c = Math.abs(Math.cos(Math.PI * x))
      a = T.bunchBoth ? (c * Math.abs(Math.cos(Math.PI * n * (u - T.bunchTurn * t)))) ** 0.6 : c * c
    }
  }
  return net * (1 - T.bunch * (1 - a))
}

/** Cords that split in two on the way up, or join below 0: how many times fewer there are here, and how far they draw in at the split. */
export function forkAt(T: Stitch, t: number) {
  const f = Math.abs(T.fork); if (!f) return { fewer: 1, draw: 1 }
  const at = clamp(Math.floor(t * (f + 1)), 0, f)
  let near = 1; for (let b = 1; b <= f; b++) near = Math.min(near, Math.abs(t - b / (f + 1)))
  return { fewer: 2 ** (T.fork > 0 ? f - at : at), draw: 0.3 + 0.7 * smooth(0, 0.05, near) }
}
/** Whole cords around at the finest place, so every split and every pair comes out even. */
export function cordsAt(T: Stitch, count: number) {
  const q = 2 ** Math.abs(T.fork) * (T.alt ? 2 : 1)
  return q * Math.max(T.alt ? 2 : 3, Math.round(count / q))
}
