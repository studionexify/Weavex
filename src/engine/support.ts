import { type Design, type Shape, clamp } from './design.ts'
import { distance, outlines } from './shape.ts'

/** At least this much of a line's width rests on the line below. */
const REST = 0.5
// shortcut: 60 degrees is the usual limit for thin, well cooled layers, not measured on these printers; tune it after a real print
const STEEP = Math.tan(Math.PI / 3)
/** Layers grow or shrink by at most this much per mm of height, so a change never shows as a line. */
const EASE = 0.06

export interface Plan {
  /** Number of layers, and the height of the top of each, mm. */
  L: number; top: Float32Array
  /** Height of the piece, mm. */
  H: number
  /** Middle of layer j, 0..1. */
  mid: (j: number) => number
  /** Which cross-section of the shape stands at height t. Differs from t only where a wall had to be spread out. */
  at: (t: number) => number
  /** How far layer j reaches sideways past the one below, mm. */
  shift: (j: number) => number
  /** Steepest lean as printed, degrees, and where, mm. */
  angle: number; where: number
  /** Where the wall was too steep and is spread over more height, mm. */
  eased: number | null
  /** Height the piece needs if its walls cannot fit in this one, mm. */
  needs: number
}

const drifted = new WeakMap<Shape, { step: number; move: Float32Array }>(), sketched: typeof drifted = new WeakMap()
/** How far the wall moves sideways, mm, in each small step up the shape. */
function drift(s: Shape, rough: boolean) {
  const drifts = rough ? sketched : drifted; let out = drifts.get(s)
  if (!out) {
    const n = Math.min(500, Math.ceil(s.height / (rough ? 2 : 0.5))), points = rough ? 90 : 180, move = new Float32Array(n)
    let was = outlines(s, 0, points)
    for (let i = 0; i < n; i++) {
      const now = outlines(s, (i + 1) / n, points)
      now.forEach((o, k) => {
        // the same loop is searched only near the same place, which is many times faster
        const same = now.length === was.length && o.length === was[k].length
        for (let q = 0; q < o.length; q += 2) {
          // no use looking where the wall has moved less than elsewhere in this step
          if (same && (o[q] - was[k][q]) ** 2 + (o[q + 1] - was[k][q + 1]) ** 2 <= move[i] * move[i]) continue
          let d = same ? distance(o[q], o[q + 1], was[k], q, o.length >> 3, move[i]) : Infinity
          if (!same) for (const w of was) if (d > move[i]) d = Math.min(d, distance(o[q], o[q + 1], w, 0, w.length / 2, move[i]))
          if (d > move[i]) move[i] = d
        }
      })
      was = now
    }
    drifts.set(s, out = { step: s.height / n, move })
  }
  return out
}

const kept = new WeakMap<Shape, [string, Plan]>()
/** Layers that each rest on the one below: thinner where the wall leans, and past the steepest printable lean the wall itself is spread over more height. */
/** A rough plan is only for a preview while something is being dragged. */
export function plan({ shape: S, print: P }: Pick<Design, 'shape' | 'print'>, rough = false): Plan {
  const key = [P.lh, P.lw, P.tip, rough].join(), old = kept.get(S)
  if (old?.[0] === key) return old[1]
  const { lh, lw } = P, { step, move } = drift(S, rough), n = move.length, thinnest = Math.min(lh, Math.max(0.08, P.tip * 0.2))
  // the lowest two layers carry the logo and keep their height, so there the wall gives way instead
  const cap = (i: number) => Math.min(STEEP, (REST * lw) / (i * step < 3 * lh ? lh : thinnest))
  const near = (a: ArrayLike<number>, i: number, r: number, f: (x: number, y: number) => number) => { let x = a[i]; for (let k = Math.max(0, i - r); k <= Math.min(n - 1, i + r); k++) x = f(x, a[k]); return x }
  // the least height each step needs, eased so the wall bends softly
  const least = Array.from(move, (m, i) => m / cap(i)), wide = least.map((_, i) => near(least, i, 3, Math.max))
  const need = wide.map((_, i) => { let sum = 0; for (let k = -3; k <= 3; k++) sum += wide[clamp(i + k, 0, n - 1)]; return sum / 7 })
  const steep = least.reduce((b, x, i) => (x > least[b] ? i : b), 0), spread = least[steep] > step * 1.01, all = need.reduce((a, b) => a + b)
  let high = need.map(() => step)
  if (spread) {
    let lo = 0, hi = 1
    for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (need.reduce((a, x) => a + Math.max(x, m * step), 0) > S.height) hi = m; else lo = m }
    high = need.map(x => Math.max(x, lo * step, 1e-6))
  }
  const z = new Float32Array(n + 1); for (let i = 0; i < n; i++) z[i + 1] = z[i] + high[i]
  const find = (h: number) => { let a = 0, b = n - 1; while (a < b) { const c = (a + b + 1) >> 1; if (z[c] <= h) a = c; else b = c - 1 } return a }
  const at = spread ? (t: number) => { const h = t * z[n], i = find(h); return clamp((i + (h - z[i]) / high[i]) / n, 0, 1) } : (t: number) => t

  const slope = Array.from(move, (m, i) => m / high[i])
  const most = slope.map((_, i) => clamp((REST * lw) / Math.max(near(slope, i, 1, Math.max), 1e-6), thinnest, lh))
  for (let i = 1; i < n; i++) most[i] = Math.min(most[i], most[i - 1] + EASE * high[i])
  for (let i = n - 2; i >= 0; i--) most[i] = Math.min(most[i], most[i + 1] + EASE * high[i])

  let L = Math.max(4, Math.round(S.height / lh)), top = Float32Array.from({ length: L }, (_, j) => (j + 1) * lh)
  if (Math.min(...most) < lh * 0.98) {
    const tops = [lh, 2 * lh], base = 2 * lh
    let h = base; while (h < S.height - 1e-3) { h += Math.min(most[find(h)], most[find(h + lh)]); tops.push(h) }
    const fit = (S.height - base) / (h - base)
    L = tops.length; top = Float32Array.from(tops, (x, j) => (j < 2 ? x : base + (x - base) * fit))
  }
  const H = top[L - 1], steepest = slope.map((_, i) => near(slope, i, 1, Math.max)), lean = slope.reduce((b, x, i) => (x > slope[b] ? i : b), 0)
  const p: Plan = {
    L, top, H, at, mid: j => ((top[j - 1] ?? 0) + (top[j] ?? H)) / 2 / H, shift: j => steepest[find(top[j])] * (top[j] - (top[j - 1] ?? 0)), angle: (Math.atan(slope[lean]) * 180) / Math.PI, where: z[lean],
    eased: spread && z.some((h, i) => Math.abs(h - i * step) > 1) ? z[steep] : null, // under a millimetre nobody can see
    needs: spread && all > S.height ? Math.ceil(all * 1.03) : 0,
  }
  kept.set(S, [key, p])
  return p
}
