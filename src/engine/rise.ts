import { type Design, type RiseForm, type Stitch } from './design.ts'
import { SWAY_RATE, swayAt } from './motion.ts'
import { profile } from './shape.ts'
import type { Plan } from './support.ts'

const TAU = Math.PI * 2
// shortcut: one careful guess for all four printers, not measured; raise it per printer after a real print
const Z_SPEED = 10, Z_PUSH = 300 // mm/s and mm/s2
/** Shapes of the up-and-down wave, -1..1, and how much steeper than a plain wave each one is. */
const FORMS: Record<RiseForm, [number, (x: number) => number]> = {
  round: [1, Math.sin],
  peaks: [1, x => Math.asin(0.95 * Math.sin(x)) / Math.asin(0.95)],
  arches: [1, x => 2 * (Math.hypot(Math.sin(x / 2), 0.2) - 0.2) / (Math.hypot(1, 0.2) - 0.2) - 1], // the feet are a little round, or lines a layer apart would touch there
  leaning: [1.5, x => Math.sin(x + 0.5 * Math.sin(x))],
  terraces: [2.3, x => Math.tanh(2.2 * Math.sin(x)) / Math.tanh(2.2)],
  twin: [1.5, x => 0.68 * Math.sin(x) + 0.4 * Math.sin(2 * x)],
}
/** Where the up-and-down wave stands at u around and t up, -1..1, for this many waves. */
export const waveAt = (T: Stitch, u: number, t: number, waves = Math.round(T.liftCount)) =>
  (T.liftBeat ? Math.cos(Math.PI * T.liftBeat * t) : 1) * FORMS[T.liftForm][1](TAU * waves * (u + T.liftTurn * t))

/**
 * Height of the nozzle above or below its level layer. Two promises hold for every design:
 * a layer never gets thinner than 0.45 or thicker than 1.55 of its height, so the nozzle clears what is below,
 * and the line never climbs steeper than about 30 degrees, so the side of the nozzle does too.
 */
export function rising(d: Design, { L: layers, top, H, mid, at: section }: Plan, floor: number, cords: number, comb: { most: number }) {
  const { shape: S, stitch: T } = d, lh = d.print.lh, L = H / lh, split = S.necks > 1 || S.legs > 1 // in whole layers: thinner ones move less, in step with their height
  let slim = Infinity
  for (let i = 0; i <= 20; i++) slim = Math.min(slim, profile(S, i / 20))
  if (split) slim *= 0.35
  const n = split ? Math.max(S.necks, S.legs) : 1
  const waves = Math.max(1, Math.round(T.liftCount / n)), groups = Math.max(1, Math.round(cords / T.climbWide))
  const up = T.lift > 0, climbs = T.climb !== 0, turn = Math.abs(T.liftTurn), beat = Math.abs(T.liftBeat)
  // cords that wander sideways carry their rise along
  const wander = climbs ? ((Math.abs(T.sway) * T.swayCount * SWAY_RATE[T.swayForm] + Math.min(T.stream, comb.most) * (T.streamUp + Math.round(T.streamCount) * Math.abs(T.streamTurn))) * TAU * groups) / cords / L : 0
  // and where combed cords crowd together, everything gets steeper
  const squeeze = 1 - 0.75 * Math.min(1, T.stream / comb.most)
  const parts = Number(up) + Number(climbs) + Number(up && turn > 0) + Number(up && beat > 0) + Number(wander > 0)
  const step = Math.min(0.35, 0.55 / Math.max(1, parts)) * lh, slope = (up && climbs ? 0.28 : 0.55) * slim
  const steep = FORMS[T.liftForm][0]
  const lift = up ? Math.min(T.lift, 6, slope / waves / steep, turn ? (step * L) / (TAU * waves * turn * steep) : 6, beat ? (step * L) / (Math.PI * beat) : 6) : 0
  const climb = climbs ? Math.min(Math.abs(T.climb), 4, (2 * slope * squeeze) / groups, wander ? step / (Math.PI * wander) : 4) : 0
  const at = (s: number) => { let j = 0; while (j < layers - 1 && section(mid(j)) < s) j++; return j }, splits = [...(S.necks > 1 ? [at(S.neckAt)] : []), ...(S.legs > 1 ? [at(S.legAt)] : [])]
  /** Layers since the last flat one: at the floor, at a split, and at the rim unless it may wave. */
  const free = (j: number) => Math.max(0, Math.min(top[j] - top[floor], T.wavyRim ? Infinity : top[layers - 1] - top[j], ...splits.map(s => Math.abs(top[j] - top[s]))) / lh)
  const sway = (t: number) => (T.sway * swayAt(T, t) * groups) / cords
  const known: { k: number; t: number; lean: number }[] = []
  const height = (j: number, u: number, raw: number) => {
    const { k, t, lean } = known[j] ??= { k: free(j) * step, t: mid(j), lean: climb ? sway(mid(j)) : 0 }
    let h = lift && k ? Math.min(lift, k) * waveAt(T, u, t, waves) : 0
    if (climb && k) h += Math.min(climb, k) * (0.5 - 0.5 * Math.sign(T.climb) * Math.cos(TAU * (groups * raw - lean)))
    return h
  }
  /** Fastest speed, mm/s, at which every printer's slow up-and-down axis keeps up, for this much line per ring. */
  const steady = (ring: number) => Math.min(...([[lift, waves * n], [climb / 2, (groups * n) / squeeze]] as const).map(([a, times]) => {
    if (!a) return Infinity
    const turn = (TAU * times) / ring // per mm of line
    return Math.min(Z_SPEED / (a * turn), Math.sqrt(Z_PUSH / a) / turn)
  }))
  return { most: lift + climb, height, steady, any: lift > 0 || climb > 0 }
}
