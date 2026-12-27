import { type Part, type Shape, clamp, hash, smooth } from './design.ts'

const TAU = Math.PI * 2, { max, min, abs, hypot, sqrt, sin, cos, atan2, PI } = Math
const dome = (d2: number) => (d2 < 1 ? sqrt(1 - d2) : 0)
const ball = (x: number, y: number, cx: number, cy: number, rx: number, ry = rx) => dome(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2)
/** A round bar from a to b, r thick at the start and q at the end. */
const rod = (x: number, y: number, ax: number, ay: number, bx: number, by: number, r: number, q = r) => {
  const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1), w = r + (q - r) * t
  return dome(((x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2) / (w * w))
}
/** Bars through all these points. */
const line = (x: number, y: number, r: number, ...p: number[]) => { let k = 0; for (let i = 0; i + 3 < p.length; i += 2) k = max(k, rod(x, y, p[i], p[i + 1], p[i + 2], p[i + 3], r)); return k }
/** How far inside a form with these corners. Below 0 is outside. */
const poly = (x: number, y: number, ...p: number[]) => {
  let d = Infinity, inside = false
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const ax = p[j], ay = p[j + 1], ex = p[i] - ax, ey = p[i + 1] - ay, t = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey), 0, 1)
    d = min(d, (x - ax - t * ex) ** 2 + (y - ay - t * ey) ** 2)
    if (p[i + 1] > y !== ay > y && x < ((ax - p[i]) * (y - p[i + 1])) / (ay - p[i + 1]) + p[i]) inside = !inside
  }
  return inside ? sqrt(d) : -sqrt(d)
}
/** Rises softly from the edge over a width e, then stays level. */
const soft = (d: number, e = 0.25) => (d > 0 ? sqrt(1 - (1 - min(1, d / e)) ** 2) : 0)
/** Straight slope up from the edge. */
const roof = (d: number, e: number) => clamp(d / e, 0, 1)
const box = (x: number, y: number, w: number, h: number) => min(w - abs(x), h - abs(y))
/** Angle from straight up, and petals: n of them, out to r, with a groove between each two. */
const up = (x: number, y: number) => atan2(x, y)
const petals = (x: number, y: number, n: number, r: number, deep = 0.45) => dome((hypot(x, y) / (r * (1 - deep + deep * abs(cos((n * up(x, y)) / 2))))) ** 2)
const cut = (x: number, w: number) => 1 - Math.exp(-((x / w) ** 2))
const leaf = (x: number, y: number, w: number) => { const q = clamp((y + 1) / 2, 0, 1), e = w * sin(PI * q ** 0.8); return e > 0.01 ? dome((x / e) ** 2) : 0 }
/** A leaf that starts at a point, l long, turned a from upright. */
const twig = (x: number, y: number, ax: number, ay: number, l: number, a: number, w = 0.4) => { const c = cos(a), s = sin(a), X = x - ax, Y = y - ay, v = (X * s + Y * c) / l; return v > 0 && v < 1 ? leaf((X * c - Y * s) / l, 2 * v - 1, w) : 0 }
const star = (x: number, y: number, n: number, r: number, deep: number) => { const a = abs(((up(x, y) * n) / TAU + 0.5) - Math.floor((up(x, y) * n) / TAU + 0.5) - 0.5) * 2; return 1 - hypot(x, y) / (r * (1 - deep * a)) }
/** An upright horn: out slowly along its underside, furthest near the tip. */
const horn = (x: number, y: number, w: number) => { const q = clamp((y + 1) / 2, 0, 1), e = w * 2.6 * q ** 0.5 * (1 - q) ** 0.85; return e > 0.01 ? dome((x / e) ** 2) ** 0.7 * (q < 0.7 ? 0.15 + 0.85 * (q / 0.7) ** 1.3 : 1 - 0.8 * ((q - 0.7) / 0.3) ** 1.4) : 0 }

type Form = (x: number, y: number) => number
/** Everything that can be put on a wall, drawn in a box from -1 to 1 with y up. 1 is furthest out, below 0 goes in. Then its usual size and reach in mm. */
const ALL = {
  // horns and spikes
  horn: ['Horn', (x, y) => horn(x, y, 0.42), 44, 20], claw: ['Claw', (x, y) => horn(x + 0.45 * (y + 0.6) ** 2 * 0.5 - 0.2, y, 0.36), 44, 16], tusk: ['Tusk', (x, y) => horn(x, y, 0.2), 64, 16],
  thorn: ['Thorn', (x, y) => clamp(1 - hypot(x, y), 0, 1), 22, 10], fang: ['Fang', (x, y) => horn(x, -y, 0.42), 36, 12], quill: ['Quills', (x, y) => max(horn(x * 2.2, y * 1.2 + 0.2, 0.3), 0.85 * horn((x - 0.5 - 0.2 * y) * 2.4, y * 1.5 + 0.4, 0.3), 0.85 * horn((x + 0.5 + 0.2 * y) * 2.4, y * 1.5 + 0.4, 0.3)), 34, 13],
  fin: ['Side fin', (x, y) => soft(0.17 - abs(x), 0.17) ** 0.5 * sqrt(max(0, 1 - y * y)), 60, 22], shark: ['Shark fin', (x, y) => soft(0.17 - abs(x), 0.17) ** 0.5 * (y < 0.45 ? (0.5 + y / 2 + 0.275) ** 1.5 : max(0, 1 - (y - 0.45) / 0.55) ** 0.6), 50, 20], plate: ['Dragon plate', (x, y) => soft(0.2 - abs(x), 0.2) ** 0.5 * clamp(1 - abs(y - 0.1) / (y > 0.1 ? 0.9 : 1.1), 0, 1), 44, 20],
  antler: ['Antler', (x, y) => max(line(x, y, 0.13, 0, -1, -0.05, -0.2, -0.35, 0.3, -0.3, 0.85), line(x, y, 0.11, -0.05, -0.2, 0.45, 0.2, 0.5, 0.75), line(x, y, 0.1, -0.33, 0.25, -0.75, 0.55), line(x, y, 0.1, 0.47, 0.3, 0.8, 0.45)), 56, 7],
  // balls and drops
  ball: ['Ball', (x, y) => ball(x, y, 0, 0, 0.98), 24, 10], tear: ['Teardrop', (x, y) => { const q = clamp((y + 1) / 2, 0, 1), w = 1.9 * q ** 0.5 * (1 - q); return w > 0.01 ? (w / 0.73) * dome((x / w) ** 2) : 0 }, 36, 11], drip: ['Drip', (x, y) => max(ball(x, y, 0, -0.62, 0.36), 0.75 * rod(x, y, 0, -0.5, 0, 1, 0.2, 0.3)), 48, 8],
  capsule: ['Capsule', (x, y) => rod(x, y, 0, -0.62, 0, 0.62, 0.36), 44, 9], bean: ['Bean', (x, y) => rod(x, y - 0.35 * x * x, -0.5, -0.1, 0.5, -0.1, 0.45), 26, 8], donut: ['Donut', (x, y) => dome(((hypot(x, y) - 0.62) / 0.36) ** 2), 32, 8],
  button: ['Button', (x, y) => soft(0.97 - hypot(x, y), 0.18) * (0.72 + 0.28 * smooth(0.62, 0.75, hypot(x, y))) - 0.5 * max(ball(x, y, 0.2, 0.2, 0.14), ball(x, y, -0.2, 0.2, 0.14), ball(x, y, 0.2, -0.2, 0.14), ball(x, y, -0.2, -0.2, 0.14)), 30, 5], terrace: ['Stepped disc', (x, y) => Math.ceil(clamp(1 - hypot(x, y), 0, 1) * 3.2) / 4, 46, 9],
  dent: ['Thumb dent', (x, y) => -((0.5 + 0.5 * cos(PI * min(1, hypot(x, y)))) ** 0.8), 34, 7], berry: ['Berry', (x, y) => { let k = 0; for (const [a, b] of [[0, 0], [0.5, 0.1], [-0.5, 0.1], [0.25, 0.52], [-0.25, 0.52], [0.27, -0.4], [-0.27, -0.4], [0, -0.75]]) k = max(k, (1 - 0.35 * hypot(a, b)) * ball(x, y, a, b, 0.3)); return k }, 34, 9],
  bubbles: ['Three bubbles', (x, y) => max(ball(x, y, -0.35, -0.3, 0.6), 0.75 * ball(x, y, 0.5, 0.15, 0.42), 0.5 * ball(x, y, -0.05, 0.65, 0.28)), 36, 11], crater: ['Crater', (x, y) => { const r = hypot(x, y); return dome(((r - 0.72) / 0.27) ** 2) - 0.6 * smooth(0.6, 0.2, r) }, 36, 6], beads: ['Bead string', (x, y) => { let k = 0; for (let i = -2; i < 3; i++) k = max(k, ball(x, y, 0, i * 0.4, 0.21)); return k }, 56, 6],
  // plants
  leaf: ['Leaf', (x, y) => leaf(x, y, 0.52) * (1 - 0.45 * Math.exp(-((x / 0.05) ** 2)) - 0.25 * (abs(sin(9 * (y - abs(x) * 0.9))) < 0.25 ? 1 : 0)), 38, 6], monstera: ['Monstera', (x, y) => { const a = up(x, y + 0.35), r = hypot(x, y + 0.35), R = 1.02 * (0.72 + 0.4 * cos(a / 2) ** 2) * (abs(a) > 2.8 ? 0.5 : 1); return soft(R - r, 0.3) * (r > 0.42 ? 1 - 0.95 * (cos(5.5 * a) < -0.72 ? 1 : 0) : 1) * (1 - 0.4 * Math.exp(-((x / 0.05) ** 2))) }, 50, 6],
  sprig: ['Sprig', (x, y) => { let k = 0.7 * rod(x, y, 0, -1, 0, 0.6, 0.07); k = max(k, twig(x, y, 0, 0.35, 0.65, 0)); for (let i = 0; i < 4; i++) k = max(k, twig(x, y, 0, -0.75 + i * 0.36, 0.72 - i * 0.07, 0.95), twig(x, y, 0, -0.57 + i * 0.36, 0.7 - i * 0.07, -0.95)); return k }, 60, 5], fern: ['Fern', (x, y) => { let k = 0.8 * rod(x, y, 0, -1, 0, 0.95, 0.07, 0.03); for (let i = 0; i < 7; i++) { const b = -0.8 + i * 0.25, l = 0.75 - i * 0.08; k = max(k, rod(abs(x), y, 0, b, l * 0.8, b + l * 0.45, 0.1, 0.05)) } return k }, 60, 5],
  wheat: ['Wheat', (x, y) => { let k = 0.6 * rod(x, y, 0, -1, 0, 0, 0.07); for (let i = 0; i < 5; i++) k = max(k, twig(abs(x), y, 0.02, -0.35 + i * 0.24, 0.42, 0.55, 0.5)); return max(k, twig(x, y, 0, 0.55, 0.45, 0, 0.5)) }, 60, 6], tulip: ['Tulip', (x, y) => max(0.6 * rod(x, y, 0, -1, 0, 0, 0.07), twig(x, y, 0, 0, 0.98, 0, 0.42), 0.85 * twig(x, y, -0.08, 0, 0.9, -0.35, 0.36), 0.85 * twig(x, y, 0.08, 0, 0.9, 0.35, 0.36), 0.7 * twig(x, y, 0, -0.9, 0.9, 0.6, 0.24)), 56, 6],
  blossom: ['Blossom', (x, y) => max(petals(x, y, 5, 0.98) * (0.55 + 0.45 * smooth(0, 0.7, hypot(x, y))), 0.95 * ball(x, y, 0, 0, 0.2)), 36, 6], daisy: ['Daisy', (x, y) => { const r = hypot(x, y); return r < 0.27 ? 0.75 + 0.25 * ball(x, y, 0, 0, 0.27) : r < 0.98 ? abs(cos(6.5 * up(x, y))) ** 0.6 * soft(0.98 - r, 0.2) * 0.8 : 0 }, 38, 6],
  rose: ['Rose', (x, y) => { const r = hypot(x, y); return r < 0.98 ? soft(0.98 - r, 0.2) * (0.62 + 0.38 * sin(3 * up(x, y) + 13 * sqrt(r)) + 0.15 * (1 - r)) / 1.1 : 0 }, 36, 8], sunflower: ['Sunflower', (x, y) => { const r = hypot(x, y), a = up(x, y); return r < 0.45 ? 0.7 + 0.3 * abs(sin(14 * x) * sin(14 * y)) : r < 0.98 ? clamp(1 - abs(((a * 8) / PI) - Math.round((a * 8) / PI)) * 1.7, 0, 1) ** 0.6 * soft(0.98 - r, 0.35) : 0 }, 48, 6],
  lotus: ['Lotus', (x, y) => { let k = 0; for (const a of [-1.25, 1.25, -0.8, 0.8, -0.4, 0.4, 0]) k = max(k, (1 - 0.35 * abs(a)) * twig(x, y, 0, -0.75, 1.6 - 0.35 * abs(a), a, 0.36)); return k }, 46, 8], mushroom: ['Mushroom', (x, y) => max(0.75 * rod(x, y, 0, -0.8, 0, 0.1, 0.24, 0.17), y > -0.05 ? ball(x, y, 0, -0.05, 0.92, 0.95) * soft(y + 0.05, 0.12) : 0), 36, 10],
  acorn: ['Acorn', (x, y) => max(ball(x, y, 0, -0.25, 0.5, 0.75), y > 0.1 ? ball(x, y, 0, 0.1, 0.68, 0.5) : 0, 0.6 * rod(x, y, 0, 0.5, 0.1, 0.95, 0.09)), 34, 10], clover: ['Clover', (x, y) => max(petals(x, y - 0.15, 4, 0.82, 0.6), 0.6 * rod(x, y, 0, 0, 0.18, -0.98, 0.08)), 34, 5], cactus: ['Cactus', (x, y) => max(rod(x, y, 0, -1, 0, 0.7, 0.28), 0.8 * line(x, y, 0.16, 0, -0.25, 0.62, -0.2, 0.68, 0.4), 0.8 * line(x, y, 0.16, 0, 0.05, -0.6, 0.1, -0.66, 0.6)) * (0.86 + 0.14 * cos(26 * x)), 52, 8],
  palm: ['Palm', (x, y) => { let k = 0.75 * rod(x, y, 0.05, -1, 0, 0.3, 0.12, 0.08); for (const a of [-2, -1.3, -0.6, 0.1, 0.8, 1.5, 2.2]) k = max(k, twig(x, y, 0, 0.28, 0.72, a, 0.26)); return k }, 60, 6], pear: ['Pear', (x, y) => max(ball(x, y, 0, -0.35, 0.62), 0.9 * ball(x, y, 0, 0.12, 0.42, 0.62), 0.5 * rod(x, y, 0, 0.6, 0.12, 0.98, 0.07)), 36, 11],
  cherry: ['Cherries', (x, y) => max(ball(x, y, -0.45, -0.5, 0.42), ball(x, y, 0.45, -0.35, 0.42), 0.4 * line(x, y, 0.06, -0.4, -0.2, 0.15, 0.9), 0.4 * line(x, y, 0.06, 0.42, -0.05, 0.15, 0.9), 0.5 * twig(x, y, 0.15, 0.85, 0.7, 1.9)), 34, 8], grapes: ['Grapes', (x, y) => { let k = 0.5 * twig(x, y, 0, 0.55, 0.6, 1.2, 0.5); for (let r = 0; r < 5; r++) for (let i = 0; i < 5 - r; i++) k = max(k, ball(x, y, (i - (4 - r) / 2) * 0.33, 0.45 - r * 0.32, 0.2)); return k }, 46, 8],
  // animals and sea
  shell: ['Shell', (x, y) => { const r = hypot(x, y + 0.85), a = atan2(x, y + 0.85); return abs(a) < 0.95 ? soft(1.72 - r, 0.25) * soft(0.95 - abs(a), 0.2) * (0.35 + 0.65 * min(1, r)) * (0.7 + 0.3 * cos(a * 17)) : 0 }, 40, 9], snail: ['Snail', (x, y) => { const r = hypot(x - 0.12, y - 0.15), a = atan2(y - 0.15, x - 0.12); return max(soft(0.72 - r, 0.3) * (0.7 + 0.3 * cos(a + 14 * r)), 0.6 * line(x, y, 0.17, 0.85, -0.72, -0.55, -0.72, -0.78, -0.25), 0.4 * line(x, y, 0.06, -0.8, -0.2, -0.95, 0.15)) }, 40, 9],
  starfish: ['Starfish', (x, y) => roof(star(x, y, 5, 1, 0.62), 0.55) ** 0.6 * (0.9 + 0.1 * cos(24 * hypot(x, y))), 38, 7], fish: ['Fish', (x, y) => max(ball(x, y, -0.15, 0, 0.72, 0.46) * (0.88 + 0.12 * cos(20 * x + 8 * abs(y))), 0.7 * soft(poly(x, y, 0.35, 0, 0.95, 0.5, 0.8, 0, 0.95, -0.5), 0.2), 0.6 * twig(x, y, -0.2, 0.3, 0.55, 0.7)) - 0.5 * ball(x, y, -0.6, 0.1, 0.08), 40, 7],
  turtle: ['Turtle', (x, y) => max(ball(x, y, 0, 0, 0.6, 0.7) * (0.82 + 0.18 * min(1, abs(sin(7 * x + 3.5 * y)) + abs(sin(7 * x - 3.5 * y)) - 0.3)), 0.6 * ball(x, y, 0, 0.78, 0.2, 0.24), 0.5 * ball(abs(x), y, 0.62, 0.45, 0.3, 0.17), 0.5 * ball(abs(x), y, 0.55, -0.5, 0.24, 0.17)), 40, 9], octopus: ['Octopus', (x, y) => { let k = ball(x, y, 0, 0.45, 0.48, 0.52); for (const i of [0.12, 0.42, 0.75]) k = max(k, 0.7 * line(abs(x), y, 0.1, i * 0.5, 0.1, i, -0.45, i * 0.75 + 0.05, -0.75, i + 0.14, -0.95)); return k - 0.4 * ball(abs(x), y, 0.17, 0.35, 0.09) }, 46, 9],
  butterfly: ['Butterfly', (x, y) => { const X = abs(x); return max(0.85 * ball(X * 0.8 - y * 0.6, X * 0.6 + y * 0.8, 0.06, 0.62, 0.36, 0.56), 0.7 * ball(X * 0.8 + y * 0.6, X * 0.6 - y * 0.8, 0.02, 0.45, 0.3, 0.42), 0.9 * rod(x, y, 0, -0.5, 0, 0.35, 0.09), 0.4 * line(X, y, 0.05, 0.02, 0.35, 0.25, 0.8)) }, 42, 6], bird: ['Bird', (x, y) => max(ball(x, y, 0, -0.1, 0.55, 0.42), 0.9 * ball(x, y, -0.5, 0.35, 0.3), 0.6 * soft(poly(x, y, -0.75, 0.42, -1, 0.28, -0.72, 0.22), 0.1), 0.65 * soft(poly(x, y, 0.3, -0.05, 0.98, 0.3, 0.9, -0.05, 0.4, -0.35), 0.15), 0.98 * twig(x, y, -0.25, -0.05, 0.85, 1.75, 0.42)), 38, 7],
  owl: ['Owl', (x, y) => max(ball(x, y, 0, -0.1, 0.66, 0.88), 0.8 * soft(poly(abs(x), y, 0.15, 0.6, 0.62, 0.95, 0.6, 0.3), 0.15)) - 0.35 * dome(((hypot(abs(x) - 0.27, y - 0.3) - 0.2) / 0.08) ** 2) + 0.2 * ball(x, y, 0, 0.08, 0.1, 0.16), 44, 9], cat: ['Cat', (x, y) => max(ball(x, y, 0, -0.1, 0.8, 0.7), 0.8 * soft(poly(abs(x), y, 0.2, 0.4, 0.72, 0.95, 0.76, 0.1), 0.2)) - 0.45 * ball(abs(x), y, 0.32, 0.05, 0.12, 0.16) + 0.15 * ball(x, y, 0, -0.2, 0.1, 0.07) - 0.3 * line(abs(x), y, 0.05, 0, -0.32, 0.18, -0.42), 40, 8],
  bear: ['Bear', (x, y) => max(ball(x, y, 0, -0.12, 0.82, 0.78), 0.75 * dome(((hypot(abs(x) - 0.62, y - 0.58) - 0.12) / 0.24) ** 2), 0.95 * ball(x, y, 0, -0.35, 0.36, 0.28) + 0.15 * ball(x, y, 0, -0.22, 0.12, 0.08)) - 0.4 * ball(abs(x), y, 0.32, 0.1, 0.1), 40, 9], bunny: ['Bunny', (x, y) => max(ball(x, y, 0, -0.42, 0.6, 0.55), 0.8 * rod(abs(x), y, 0.22, 0, 0.36, 0.8, 0.2, 0.17) - 0.3 * rod(abs(x), y, 0.24, 0.15, 0.35, 0.72, 0.08)) - 0.4 * ball(abs(x), y, 0.24, -0.32, 0.08) + 0.15 * ball(x, y, 0, -0.5, 0.08), 42, 9],
  paw: ['Paw', (x, y) => max(ball(x, y, 0, -0.35, 0.58, 0.5), ball(abs(x), y, 0.27, 0.58, 0.22, 0.32), ball(abs(x), y, 0.74, 0.2, 0.2, 0.28)), 30, 6], feather: ['Feather', (x, y) => max(leaf(x - 0.12 * y * y, max(-1, y * 1.15 + 0.15), 0.42) * (0.72 + 0.28 * abs(sin(11 * (y - 1.2 * abs(x))))), 0.95 * rod(x - 0.12 * y * y, y, 0, -1, 0, 0.8, 0.05, 0.02)), 48, 5], ladybird: ['Ladybird', (x, y) => max(ball(x, y, 0, -0.12, 0.74, 0.8) * (0.6 + 0.4 * cut(x, 0.06)) - 0.3 * max(ball(abs(x), y, 0.36, 0.15, 0.13), ball(abs(x), y, 0.42, -0.4, 0.13)), 0.6 * ball(x, y, 0, 0.72, 0.36, 0.26)), 26, 8],
  // shapes
  heart: ['Heart', (x, y) => { const a = x * 1.18, z = y * 1.15 + 0.12, c = a * a + z * z - 1; return clamp(-(c * c * c - a * a * z * z * z), 0, 1) ** 0.35 }, 32, 8], star: ['Star', (x, y) => roof(star(x, y, 5, 1, 0.55), 1) ** 0.8, 34, 8], star4: ['Sparkle', (x, y) => clamp(1 - abs(x) ** 0.6 - abs(y) ** 0.6, 0, 1) ** 0.8, 50, 9], gem: ['Gem', (x, y) => clamp(1.9 * poly(x, y, 0, -0.95, 0.9, 0.25, 0.55, 0.75, -0.55, 0.75, -0.9, 0.25), 0, 1), 34, 9],
  pyramid: ['Pyramid', (x, y) => clamp(1 - max(abs(x), abs(y)), 0, 1), 32, 11], pit: ['Pyramid with a pit', (x, y) => { const m = max(abs(x), abs(y)); return m > 0.36 ? clamp((1 - m) / 0.6, 0, 1) : 1 - 0.8 * smooth(0.36, 0.1, m) }, 38, 10], cube: ['Cube', (x, y) => { const h = max(abs(x) * 1.155, abs(x) * 0.577 + abs(y)); return h > 1 ? 0 : min(1, 1.1 - max(-y * 0.75 + abs(x) * 0.2, y * 0.35 - abs(x) * 0.6, 0)) * soft(1 - h, 0.08) }, 36, 9],
  hex: ['Hexagon', (x, y) => soft(1 - max(abs(x) * 1.155, abs(x) * 0.577 + abs(y)), 0.16), 32, 6], cross: ['Plus', (x, y) => soft(max(box(x, y, 0.32, 0.95), box(x, y, 0.95, 0.32)), 0.2), 30, 6], arch: ['Rainbow', (x, y) => { const r = y > -0.6 ? hypot(x, y + 0.6) : abs(x); return y < -0.98 ? 0 : r < 1 ? abs(sin(3 * PI * r)) ** 0.6 * (r > 0.2 ? 1 : 0) : 0 }, 40, 6],
  moon: ['Moon', (x, y) => soft(min(0.95 - hypot(x, y), hypot(x - 0.42, y - 0.18) - 0.72), 0.3), 34, 7], sun: ['Sun', (x, y) => max(ball(x, y, 0, 0, 0.5), 0.7 * roof(star(x, y, 12, 1, 0.38), 0.3)), 42, 7], bolt: ['Bolt', (x, y) => roof(poly(x, y, 0.25, 0.98, -0.55, -0.1, -0.05, -0.1, -0.3, -0.98, 0.58, 0.18, 0.08, 0.18, 0.55, 0.98), 0.2), 38, 7], cloud: ['Cloud', (x, y) => max(ball(x, y, -0.1, 0.12, 0.52), ball(x, y, 0.42, 0, 0.42), ball(x, y, -0.58, -0.08, 0.38), 0.9 * rod(x, y, -0.6, -0.25, 0.55, -0.25, 0.28)), 40, 8],
  snow: ['Snowflake', (x, y) => { let k = 0; for (let i = 0; i < 6; i++) { const a = (i * PI) / 3, X = x * cos(a) - y * sin(a), Y = x * sin(a) + y * cos(a); k = max(k, rod(X, Y, 0, 0, 0, 0.95, 0.09), rod(abs(X), Y, 0, 0.5, 0.26, 0.76, 0.08)) } return k }, 40, 4.5], spiral: ['Spiral', (x, y) => { const r = hypot(x, y); return r < 0.98 ? (0.5 + 0.5 * cos(atan2(y, x) - 15 * r)) * soft(0.98 - r, 0.2) : 0 }, 40, 6], gear: ['Gear', (x, y) => { const r = hypot(x, y); return soft(0.84 + 0.14 * Math.tanh(4 * cos(9 * up(x, y))) - r, 0.12) * smooth(0.22, 0.34, r) }, 38, 6],
  arrow: ['Arrow', (x, y) => soft(max(poly(x, y, 0, 0.95, 0.72, 0.1, -0.72, 0.1), box(x, y + 0.4, 0.27, 0.58)), 0.18), 34, 6], crown: ['Crown', (x, y) => max(soft(poly(x, y, -0.8, -0.65, 0.8, -0.65, 0.95, 0.5, 0.45, 0, 0, 0.75, -0.45, 0, -0.95, 0.5), 0.15) * 0.8, ball(x, y, 0, 0.78, 0.16), ball(abs(x), y, 0.88, 0.55, 0.13)), 36, 7], knot: ['Knot', (x, y) => { let k = 0; for (let i = 0; i < 72; i++) { const a = (i / 72) * TAU, X = 0.42 * (sin(a) + 1.25 * sin(2 * a)), Y = 0.42 * (cos(a) - 1.25 * cos(2 * a)); k = max(k, (0.8 + 0.2 * cos(3 * a)) * ball(x, y, X, Y, 0.17)) } return k }, 40, 7],
  note: ['Music note', (x, y) => max(ball(x + 0.25 * y, y, -0.6, -0.66, 0.32, 0.26), ball(x + 0.25 * y, y, 0.4, -0.5, 0.32, 0.26), 0.7 * line(x, y, 0.09, -0.2, -0.6, -0.2, 0.7, 0.72, 0.88, 0.72, -0.45), 0.8 * soft(poly(x, y, -0.25, 0.7, 0.78, 0.92, 0.78, 0.6, -0.25, 0.38), 0.1)), 36, 6], anchor: ['Anchor', (x, y) => max(rod(x, y, 0, -0.8, 0, 0.6, 0.11), dome(((hypot(x, y - 0.75) - 0.15) / 0.09) ** 2), rod(x, y, -0.4, 0.38, 0.4, 0.38, 0.09), y < -0.05 ? dome(((hypot(x, y + 0.05) - 0.74) / 0.12) ** 2) : 0, 0.9 * soft(poly(abs(x), y, 0.5, -0.12, 0.92, 0.18, 0.95, -0.3), 0.1)), 44, 6],
  // faces and fun
  face: ['Mask', (x, y) => 0.75 * dome((x / 0.78) ** 2 + y * y) + 0.35 * rod(x, y, 0, 0.35, 0, -0.12, 0.07, 0.16) - 0.4 * ball(abs(x), y, 0.32, 0.22, 0.17, 0.09) + 0.2 * ball(x, y, 0, -0.45, 0.24, 0.09) + 0.12 * ball(abs(x), y, 0.32, 0.42, 0.22, 0.07), 56, 11], skull: ['Skull', (x, y) => max(ball(x, y, 0, 0.2, 0.82, 0.75), 0.85 * soft(box(x, y + 0.55, 0.46, 0.4), 0.25)) - 0.75 * ball(abs(x), y, 0.33, 0.12, 0.22, 0.24) - 0.6 * ball(x, y, 0, -0.22, 0.1, 0.15) - (y < -0.5 && y > -0.92 && abs(x) < 0.42 ? 0.25 * abs(cos(12 * x)) ** 8 : 0), 48, 10],
  eye: ['Eye', (x, y) => max(0.7 * soft(0.55 * (1 - x * x) - abs(y), 0.2), 0) + (abs(y) < 0.5 * (1 - x * x) ? 0.3 * ball(x, y, 0, 0, 0.32) - 0.35 * ball(x, y, 0, 0, 0.12) : 0), 40, 7], lips: ['Lips', (x, y) => max(ball(abs(x), y, 0.3, 0.16, 0.6, 0.26), ball(x, y, 0, -0.26, 0.72, 0.32)) * cut(y + 0.02 - 0.05 * cos(3 * x), 0.06), 40, 9], smile: ['Smile', (x, y) => soft(0.98 - hypot(x, y), 0.25) * 0.85 - 0.45 * ball(abs(x), y, 0.33, 0.28, 0.12, 0.18) - (y < 0 ? 0.45 * dome(((hypot(x, y) - 0.58) / 0.1) ** 2) * smooth(1.25, 1, abs(atan2(x, -y))) : 0), 36, 6],
  ghost: ['Ghost', (x, y) => { const k = y > 0.15 ? 0.7 - hypot(x, (y - 0.15) * 0.88) : min(0.7 - abs(x), y + 0.82 + 0.14 * cos(13.5 * x)); return soft(k, 0.35) - 0.55 * ball(abs(x), y, 0.24, 0.3, 0.12, 0.17) - 0.4 * ball(x, y, 0, -0.08, 0.1, 0.14) }, 42, 9], pumpkin: ['Pumpkin', (x, y) => max(ball(x, y, 0, -0.12, 0.95, 0.75) * (0.78 + 0.22 * abs(cos(5 * Math.asin(clamp(x / 0.95, -1, 1))))), 0.7 * rod(x, y, 0, 0.5, 0.15, 0.92, 0.13)), 40, 11], moustache: ['Moustache', (x, y) => { const X = abs(x); return max(ball(X, y, 0.25, 0, 0.32, 0.24), 0.8 * rod(X, y, 0.3, -0.02, 0.68, -0.1, 0.2, 0.13), 0.6 * rod(X, y, 0.68, -0.1, 0.93, 0.14, 0.13, 0.05)) }, 44, 7],
  bow: ['Bow', (x, y) => max(0.9 * twig(abs(x), y, 0.05, 0.1, 0.95, 1.4, 0.55), 0.6 * soft(poly(abs(x), y, 0.03, 0.05, 0.25, 0.05, 0.62, -0.85, 0.3, -0.7), 0.12), ball(x, y, 0, 0.1, 0.2, 0.22)), 40, 7], hand: ['Hand', (x, y) => max(0.9 * soft(box(x, y + 0.42, 0.42, 0.42), 0.3), rod(x, y, -0.33, -0.1, -0.4, 0.55, 0.13), rod(x, y, -0.1, -0.1, -0.12, 0.8, 0.13), rod(x, y, 0.13, -0.1, 0.15, 0.75, 0.13), rod(x, y, 0.34, -0.1, 0.42, 0.45, 0.12), rod(x, y, -0.35, -0.6, -0.8, -0.05, 0.14)), 42, 6],
  // strips and trims
  rib: ['Upright bar', (x, y) => dome((x / 0.12) ** 2) * soft(1 - abs(y), 0.15), 120, 7], vine: ['Vine', (x, y) => { const s = 0.22 * sin(2 * PI * y); let k = 0.75 * dome(((x - s) / 0.05) ** 2); for (let i = 0; i < 6; i++) { const b = -0.85 + i * 0.3; k = max(k, twig(x, y, 0.22 * sin(2 * PI * b), b, 0.36, i % 2 ? 1 : -1, 0.42)) } return k }, 120, 5], braid: ['Braid', (x, y) => { let k = 0; for (let i = 0; i < 3; i++) { const p = TAU * (1.5 * y + i / 3); k = max(k, dome(((x - 0.12 * sin(p)) / 0.1) ** 2) * (0.72 + 0.28 * cos(2 * p))) } return k * soft(1 - abs(y), 0.08) }, 120, 7],
  chain: ['Chain', (x, y) => { let k = 0; for (let i = 0; i < 5; i++) { const Y = (y + 0.8 - i * 0.4) / 0.27; k = max(k, i % 2 ? 0.9 * rod(x, y, 0, -0.95 + i * 0.4, 0, -0.65 + i * 0.4, 0.06) : dome(((hypot(x / 0.16, Y) - 0.72) / 0.36) ** 2)) } return k }, 120, 6], swag: ['Garland', (x, y) => { const s = 0.75 * x * x - 0.55; let k = 0.7 * dome(((y - s) / 0.12) ** 2) * (abs(x) < 0.98 ? 1 : 0); for (const c of [-0.95, -0.55, -0.18, 0.18, 0.55, 0.95]) k = max(k, ball(x, y, c, 0.75 * c * c - 0.55, 0.2)); return k }, 60, 6], lace: ['Lace edge', (x, y) => { const r = hypot(x, y - 0.6); return y < 0.6 ? max(dome(((r - 0.85) / 0.13) ** 2), 0.8 * dome(((r - 0.5) / 0.11) ** 2)) : 0.8 * soft(1 - y, 0.1) * soft(y - 0.6 + 0.1, 0.1) }, 34, 4],
  zip: ['Zip', (x, y) => max(0.6 * soft(0.2 - abs(x), 0.05), abs(x) < 0.12 ? (sin(38 * y + (x > 0 ? PI : 0)) > 0 ? 1 : 0.6) : 0) * soft(1 - abs(y), 0.05), 100, 5], stitch: ['Stitched seam', (x, y) => { let k = 0.5 * dome((x / 0.05) ** 2); for (let i = 0; i < 6; i++) k = max(k, rod(x, y, -0.16, -0.88 + i * 0.32, 0.16, -0.72 + i * 0.32, 0.06)); return k }, 90, 4.5], step: ['Stairs', (x, y) => (abs(x) < 0.98 && abs(y) < 1 ? (Math.ceil((1 - abs(y)) * 4) / 4) * soft(0.98 - abs(x), 0.1) : 0), 40, 9], column: ['Pillar', (x, y) => max(0.75 * soft(box(x, y, 0.24, 0.78), 0.08) * (0.8 + 0.2 * abs(cos(20 * x))), soft(box(x, abs(y) - 0.88, 0.36, 0.1), 0.06)), 110, 6],
  window: ['Arched window', (x, y) => { const d = y > 0.3 ? 0.62 - hypot(x, y - 0.3) : min(0.62 - abs(x), y + 0.95); return dome(((d - 0.06) / 0.13) ** 2) - 0.7 * smooth(0.14, 0.24, d) + (d > 0.12 ? 0.5 * max(dome((x / 0.06) ** 2), dome(((y - 0.1) / 0.06) ** 2)) : 0) }, 52, 6],
} satisfies Record<string, [string, Form, number, number]>
export type PartKind = keyof typeof ALL
export const PARTS = ALL as Record<PartKind, [label: string, form: Form, size: number, out: number]>
export const PART_GROUPS: { label: string; items: PartKind[] }[] = [
  { label: 'Horns and spikes', items: ['horn', 'claw', 'tusk', 'thorn', 'fang', 'quill', 'fin', 'shark', 'plate', 'antler'] },
  { label: 'Balls and drops', items: ['ball', 'tear', 'drip', 'capsule', 'bean', 'donut', 'button', 'terrace', 'dent', 'berry', 'bubbles', 'crater', 'beads'] },
  { label: 'Plants', items: ['leaf', 'monstera', 'sprig', 'fern', 'wheat', 'tulip', 'blossom', 'daisy', 'rose', 'sunflower', 'lotus', 'mushroom', 'acorn', 'clover', 'cactus', 'palm', 'pear', 'cherry', 'grapes'] },
  { label: 'Animals and sea', items: ['shell', 'snail', 'starfish', 'fish', 'turtle', 'octopus', 'butterfly', 'bird', 'owl', 'cat', 'bear', 'bunny', 'paw', 'feather', 'ladybird'] },
  { label: 'Shapes', items: ['heart', 'star', 'star4', 'gem', 'pyramid', 'pit', 'cube', 'hex', 'cross', 'arch', 'moon', 'sun', 'bolt', 'cloud', 'snow', 'spiral', 'gear', 'arrow', 'crown', 'knot', 'note', 'anchor'] },
  { label: 'Faces and fun', items: ['face', 'skull', 'eye', 'lips', 'smile', 'ghost', 'pumpkin', 'moustache', 'bow', 'hand'] },
  { label: 'Strips and trims', items: ['rib', 'vine', 'braid', 'chain', 'swag', 'lace', 'zip', 'stitch', 'step', 'column', 'window'] },
]

/** One element where it is dropped, u around and t up. */
export const newPart = (kind: PartKind, u: number, t: number): Part => ({ kind, u, t, size: PARTS[kind][2], out: PARTS[kind][3], wide: 1, turn: 0, full: 0.5, around: 1, rows: 1, step: PARTS[kind][2] * 1.1, shift: 0.5, arc: 1, grow: 0, mix: 0, flip: false })

export interface Spot { a: number; z: number; size: number; turn: number; flip: boolean }
/** Every copy of an element: angle around, mm up, mm tall. */
export function spots(p: Part, height: number): Spot[] {
  const out: Spot[] = []
  for (let r = 0; r < p.rows; r++) for (let i = 0; i < p.around; i++) {
    const h = (k: number) => hash(i, r * 7 + k, 31) - 0.5, up = p.rows > 1 ? r / (p.rows - 1) - 0.5 : 0
    const along = p.arc < 1 ? (i - (p.around - 1) / 2) * (p.arc / Math.max(1, p.around - 1)) + ((r % 2) * p.shift * p.arc) / Math.max(1, p.around - 1) : (i + (r % 2) * p.shift) / p.around
    out.push({ a: (p.u + along + (p.mix * h(1) * 0.7) / p.around) * TAU, z: p.t * height + (r - (p.rows - 1) / 2) * p.step + p.mix * h(2) * p.step * 0.6, size: p.size * max(0.15, 1 + p.grow * up * 1.4) * (1 + p.mix * h(3) * 0.8), turn: ((p.turn + p.mix * h(4) * 80) * PI) / 180, flip: p.flip && (i + r) % 2 === 1 })
  }
  return out
}

/** The element at a place on the wall, u around and t up, counted from the last one added, or -1. */
export function touched(s: Shape, u: number, t: number, radius: number): number {
  for (let i = s.parts.length - 1; i >= 0; i--) for (const c of spots(s.parts[i], s.height)) {
    const d = u - c.a / TAU, x = (d - Math.round(d)) * TAU * radius, y = t * s.height - c.z, C = cos(c.turn), S = sin(c.turn), half = max(6, c.size / 2)
    if (abs(x * C + y * S) < max(6, half * s.parts[i].wide * 0.8) && abs(y * C - x * S) < half) return i
  }
  return -1
}

/** The same decoration for a piece of another size: as many around and up as fit it as well as before. */
export function refit(from: Shape, to: Shape): Pick<Shape, 'parts' | 'puffAround' | 'puffUp'> {
  const w = to.width / from.width, h = to.height / from.height, n = (x: number, k: number, most: number) => (x > 1 ? clamp(Math.round(x * k), 2, most) : x)
  return { puffAround: n(from.puffAround, w, 24), puffUp: n(from.puffUp, h, 20), parts: from.parts.map(p => { const tall = p.size > from.height * 0.5 ? h : min(1, 1.6 * h, 1.6 * w); return { ...p, size: p.size * tall, step: p.step * tall, around: p.arc < 1 ? p.around : n(p.around, w / tall, 40), rows: n(p.rows, h / tall, 30) } }) }
}

/** Each drawing worked out once, finer than any wall can show, and read from there. */
const CELLS = 160, drawn = new Map<PartKind, Float32Array>()
function stampOf(kind: PartKind) {
  let g = drawn.get(kind)
  if (!g) { const f = PARTS[kind][1], n = CELLS + 1; drawn.set(kind, g = Float32Array.from({ length: n * n }, (_, i) => f((2 * (i % n)) / CELLS - 1, (2 * Math.floor(i / n)) / CELLS - 1))) }
  return g
}

/** Pushes of all elements, mm, on a grid of n around and rows + 1 up. Where some overlap, the furthest out wins. Out in the first list, in in the second. */
export function press(s: Shape, n: number, rows: number, radius: ArrayLike<number>): [Float32Array, Float32Array] {
  const out = new Float32Array(n * (rows + 1)), into = new Float32Array(n * (rows + 1)), dz = s.height / rows
  for (const p of s.parts) {
    const g = stampOf(p.kind), bulk = 2 ** (1 - 2 * p.full)
    for (const c of spots(p, s.height)) {
      const half = c.size / 2, far = half * hypot(1, p.wide), C = cos(c.turn), S = sin(c.turn), reach = (p.out * c.size) / p.size
      for (let j = max(0, Math.ceil((c.z - far) / dz)); j <= min(rows, Math.floor((c.z + far) / dz)); j++) {
        const y = j * dz - c.z, per = (radius[j] * TAU) / n, mid = (c.a / TAU) * n, wide = min(n / 2, far / per)
        for (let i = Math.ceil(mid - wide); i < mid + wide; i++) {
          const x = (i - mid) * per * (c.flip ? -1 : 1), X = (x * C + y * S) / half / p.wide, Y = (y * C - x * S) / half
          if (abs(X) > 1 || abs(Y) > 1) continue
          const gx = ((X + 1) * CELLS) / 2, gy = ((Y + 1) * CELLS) / 2, x0 = min(CELLS - 1, Math.floor(gx)), y0 = min(CELLS - 1, Math.floor(gy)), e = gx - x0, h = gy - y0, w = y0 * (CELLS + 1) + x0
          const k = (g[w] * (1 - e) + g[w + 1] * e) * (1 - h) + (g[w + CELLS + 1] * (1 - e) + g[w + CELLS + 2] * e) * h; if (!k) continue
          const v = Math.sign(k) * abs(k) ** bulk * reach, q = j * n + (((i % n) + n) % n)
          if (v > out[q]) out[q] = v; else if (v < into[q]) into[q] = v
        }
      }
    }
  }
  return [out, into]
}
