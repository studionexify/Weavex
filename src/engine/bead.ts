/** What the path, the purge tower and the G-code writer all need to know about a line of plastic. */

/** Marks a point whose following segment is a travel move, not plastic. */
export const TRAVEL = 255
/** Cross-section of a printed line, mm2. */
export const beadArea = (lw: number, lh: number) => (lw - lh) * lh + Math.PI * (lh / 2) ** 2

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
