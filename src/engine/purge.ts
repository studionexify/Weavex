/** Changing colour the way BambuStudio and Snapmaker Orca do: flush, then prime on a tower. Settings come from the owner's own sliced files. */

/** Filament each new colour prints on the tower before it touches the piece, mm3 (prime_volume). */
export const PRIME = 45
const RIB = 8, EXTRA = 8, GAP = 1.5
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
/** A square tower with a rib on each corner. area is the cross-section of the thinnest line that primes, tall the height of the last colour change. */
export function towerShape(lw: number, area: number, tall: number, brim: number) {
  const w = Math.sqrt((PRIME * GAP * lw) / area), b = w / 2 + 0.9 * lw, r = Math.min(RIB, b) / 2
  const i = Math.max(1, STEADY.findIndex(s => s[0] >= tall)), [[h0, d0], [h1, d1]] = [STEADY[i - 1], STEADY[i]]
  const tip = (Math.SQRT2 * Math.max(2 * b, d0 + ((tall - h0) / (h1 - h0)) * (d1 - d0)) + EXTRA) / (2 * Math.SQRT2)
  const rings = Math.round(brim / lw)
  /** The wall, or a brim ring o mm outside it. */
  const wall = (o = 0): Line => {
    const B = b + o, k = (r + o) / Math.SQRT2, q = tip + o / Math.SQRT2, e = Math.max(0, B - 2 * k)
    const p = ([[1, 1], [-1, 1], [-1, -1], [1, -1]] as const).flatMap(([x, y]): Line => {
      const c: Line = [[x * B, y * e], [x * (q + k), y * (q - k)], [x * (q - k), y * (q + k)], [x * e, y * B]]
      return x === y ? c : c.reverse()
    })
    return [...p, p[0]]
  }
  /** Lines to and fro inside the wall, at most gap apart, across the ones below. */
  const zigzag = (gap: number, across: boolean): Line => {
    const n = Math.max(2, Math.ceil(w / gap))
    return Array.from({ length: 2 * n }, (_, i): [number, number] => {
      const row = i >> 1, u = (row % 2 === i % 2 ? -1 : 1) * (w / 2), v = (row / (n - 1) - 0.5) * w
      return across ? [v, u] : [u, v]
    })
  }
  return {
    reach: tip + r / Math.SQRT2 + rings * lw * Math.SQRT2 + lw,
    /** What a layer lays down. A new colour is primed first, so the wall and the piece only get clean plastic. */
    layer: (j: number, change: boolean, bead: number): Line[] => j === 0
      ? [...Array.from({ length: rings }, (_, i) => wall((rings - i) * lw)), wall(), zigzag(lw, false)]
      : [zigzag(change ? (w * w * bead) / PRIME : 4 * GAP * lw, j % 2 === 1), wall()],
  }
}
