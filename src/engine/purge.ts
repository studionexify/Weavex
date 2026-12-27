import { PRINTERS } from './printers.ts'
import type { Print } from './design.ts'

/** Changing colour the way BambuStudio and Snapmaker Orca do: flush, then prime on a tower. Settings come from the owner's own sliced files. */

const RIB = 6, EXTRA = 8, CORE = 10
/** Filament each new colour prints on the tower before it touches the piece, mm3. The owner can set another amount for each printer. */
export const primeOf = (p: Print) => p.machines[`${p.printer}.prime`] ?? PRINTERS[p.printer].prime
/** Smallest safe width for a tower this tall, mm. shortcut: from memory of the slicers' own table, check against a sliced multicolour file. */
const STEADY = [[0, 5], [100, 20], [250, 40], [350, 60], [500, 80]]

const read = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), v = Math.max(r, g, b), d = v - Math.min(r, g, b)
  const h = !d ? 0 : v === r ? (g - b) / d : v === g ? (b - r) / d + 2 : (r - g) / d + 4, a = (h * Math.PI) / 3
  return { x: Math.cos(a) * d, y: Math.sin(a) * d, v, light: 0.3 * r + 0.59 * g + 0.11 * b }
}
/** Filament flushed to go from one colour to another, mm3: little from light to dark, a lot from dark to light. held is what the nozzle holds. */
export function flushed(from: string, to: string, held: number) {
  const a = read(from), b = read(to), up = b.light >= a.light
  const light = up ? (b.light - a.light) ** 0.7 * 560 : (a.light - b.light) * 80
  const hue = 230 * Math.min(up ? 1.2 : 0.67 * b.v + 0.33 * a.v, 1.2, Math.hypot(a.x - b.x, a.y - b.y))
  return Math.max(60, Math.sqrt(hue * hue + light * light + hue * light)) + held
}

export type Line = [number, number][]
/**
 * A small square tower that stands on four long feet. The feet are as wide as a slicer's tower at the bed and run out at the top, where nothing can tip it.
 * The walls count as priming, so little more than the asked amount goes into it. area is the cross-section of the thinnest line that primes, tall the height of the last colour change.
 */
export function towerShape(lw: number, area: number, tall: number, brim: number, prime: number) {
  // room inside for all of it, even near the top where the walls are short
  const c = 1.15 * lw, w = Math.max(CORE, (c * (Math.sqrt(16 + (4 * prime) / (area * c)) - 4)) / 2), b = w / 2 + 0.9 * lw, r = Math.min(RIB, b) / 2
  const i = Math.max(1, STEADY.findIndex(s => s[0] >= tall)), [[h0, d0], [h1, d1]] = [STEADY[i - 1], STEADY[i]]
  const foot = (Math.SQRT2 * Math.max(2 * b, 1.15 * (d0 + ((tall - h0) / (h1 - h0)) * (d1 - d0))) + EXTRA) / (2 * Math.SQRT2)
  const rings = Math.round(brim / lw), tipAt = (z: number) => b + (foot - b) * Math.max(0.12, 1 - z / tall)
  /** The wall, or a brim ring o mm outside it. */
  const wall = (tip: number, o = 0): Line => {
    const B = b + o, k = (r + o) / Math.SQRT2, q = tip + o / Math.SQRT2, e = Math.max(0, B - 2 * k)
    const p = ([[1, 1], [-1, 1], [-1, -1], [1, -1]] as const).flatMap(([x, y]): Line => {
      const c: Line = [[x * B, y * e], [x * (q + k), y * (q - k)], [x * (q - k), y * (q + k)], [x * e, y * B]]
      return x === y ? c : c.reverse()
    })
    return [...p, p[0]]
  }
  /** This many lines to and fro inside the wall, across the ones below. */
  const zigzag = (n: number, across: boolean): Line => Array.from({ length: 2 * n }, (_, i): [number, number] => {
    const row = i >> 1, u = (row % 2 === i % 2 ? -1 : 1) * (w / 2), v = (row / (n - 1) - 0.5) * w
    return across ? [v, u] : [u, v]
  })
  const solid = Math.ceil(w / lw) + 1, long = (l: Line) => l.reduce((s, p, i) => s + (i ? Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0), 0)
  return {
    reach: foot + r / Math.SQRT2 + rings * lw * Math.SQRT2 + lw,
    /** What the layer at height z lays down. A new colour is primed inside first, then in the wall, so the piece only gets clean plastic. The lowest three are solid, to hold on to the bed. */
    layer: (j: number, change: boolean, bead: number, z: number): Line[] => {
      const round = wall(tipAt(j ? z : 0)); if (!j) return [...Array.from({ length: rings }, (_, i) => wall(foot, (rings - i) * lw)), round, zigzag(solid, false)]
      const left = change ? Math.max(0.4 * prime, prime - long(round) * bead) / bead : 0 // mm of line still to prime
      return [zigzag(j < 3 ? solid : Math.max(3, Math.ceil((left - w) / w) + 1), j % 2 === 1), round]
    },
  }
}
