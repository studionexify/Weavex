import { clamp, hash } from './design.ts'

const TAU = Math.PI * 2, frac = (x: number) => x - Math.floor(x), odd = (i: number) => ((i % 2) + 2) % 2, tri = (x: number) => Math.abs(frac(x) - 0.5) * 2
/** Soft noise 0..1 that closes after n cells around. */
export function soft(x: number, y: number, n: number, seed: number) {
  const i = Math.floor(x), j = Math.floor(y), e = (f: number) => f * f * (3 - 2 * f), f = e(x - i), g = e(y - j), w = (i: number) => ((i % n) + n) % n
  const a = hash(w(i), j, seed), b = hash(w(i + 1), j, seed), c = hash(w(i), j + 1, seed), d = hash(w(i + 1), j + 1, seed)
  return (a + (b - a) * f) * (1 - g) + (c + (d - c) * f) * g
}

/** One spot on the wall. y counts tiles up; wide(k) is how many cells k tiles wide go around, always whole. */
export interface Spot { u: number; v: number; y: number; row: number; seed: number; wide: (k: number) => number }
/** Fewer than three cells around would leave flat rings. */
const some = (s: Spot, w: number) => Math.max(3, s.wide(w))
const noise = (s: Spot, w: number, h: number, more = 0) => soft(s.u * some(s, w), s.y / h, some(s, w), s.seed + more)
const bold = (n: number) => clamp((n - 0.5) * 1.7 + 0.5, 0, 1)
/** Offsets from the middle of a square cell k tiles wide, every other row half a cell along. */
const cell = (s: Spot, k: number) => { const Y = s.y / k, r = Math.floor(Y); return [frac(s.u * s.wide(k) + odd(r) / 2) - 0.5, frac(Y) - 0.5, r] as const }
/** Nearest and second nearest of one random point per cell, and a number for the nearest. */
function stones(s: Spot, k: number) {
  const n = s.wide(k), X = s.u * n, Y = s.y / k
  let a = 9, b = 9, id = 0
  for (let r = Math.floor(Y) - 1; r <= Math.floor(Y) + 1; r++) for (let i = Math.floor(X) - 1; i <= Math.floor(X) + 1; i++) {
    const c = ((i % n) + n) % n, d = Math.hypot(X - i - 0.15 - 0.7 * hash(c, r, s.seed), Y - r - 0.15 - 0.7 * hash(c, r, s.seed + 9))
    if (d < a) { b = a; a = d; id = hash(c, r, s.seed + 4) } else if (d < b) b = d
  }
  return [a, b, id] as const
}

/**
 * Patterns as fields: a spot is stitched where the value is under "How many".
 * The number is how gently it turns from one to the other; 0 is a hard edge.
 */
export const FIELDS = {
  // soft, made for the smooth line
  waves: [4, s => tri(s.y / 3 + 0.22 * Math.sin(TAU * s.u * s.wide(4)))],
  smoke: [4, s => { const n = some(s, 1.6); return bold(soft(s.u * n + 2.4 * noise(s, 3, 2, 1), s.y / 1.1 + 2 * noise(s, 2.6, 2, 2), n, s.seed)) }],
  dunes: [2.2, s => frac(s.y / 4 + 1.5 * noise(s, 6, 5))],
  water: [3, s => tri(4 * noise(s, 4, 2.4))],
  contours: [4, s => tri(6 * noise(s, 7, 6))],
  aurora: [3, s => bold(noise(s, 0.9, 8))],
  rain: [3, s => frac(s.y / 7 + hash(Math.floor(frac(s.u) * s.wide(0.4)), 3, s.seed))],
  wood: [3, s => tri(s.u * s.wide(2.4) + 3.2 * noise(s, 5, 10))],
  dusk: [1.6, s => tri(s.y / 6)],
  breeze: [3, s => { const n = some(s, 2); return bold(soft(s.u * n + s.y / 2.2, s.y / 1.8, n, s.seed)) }],
  shimmer: [2.4, s => (tri(s.u * s.wide(6) + s.y / 8) + tri(s.u * s.wide(6) - s.y / 8)) / 2],
  feather: [3, s => tri(s.y / 3 + 0.8 * tri(s.u * s.wide(3.5)))],
  mist: [2, s => clamp(0.6 * bold(noise(s, 4, 2)) + 0.4 * s.v, 0, 1)],
  dashes: [4, s => bold(soft(s.u * some(s, 2.5), s.row + 0.5, some(s, 2.5), s.seed))],
  pools: [3, s => { const [x, y] = cell(s, 5); return frac(2.4 * Math.hypot(x, y) + 0.5 * noise(s, 4, 3)) }],
  tide: [3, s => clamp(0.5 * tri(s.y / 5) + 0.5 * tri(s.y / 2 + 0.3 * Math.sin(TAU * s.u * s.wide(5))), 0, 1)],
  silk: [2.4, s => tri(s.u * s.wide(5) + s.y / 6 + 1.6 * noise(s, 6, 5))],
  agate: [3, s => { const [a, b] = stones(s, 6); return frac((b - a) * 3) }],
  // optical: made to move as you walk past
  optic: [0, s => 0.497 + 0.5 * Math.sin(Math.PI * (s.u * 2 * s.wide(4) + 0.8 * Math.sin(TAU * s.u * s.wide(12)))) * Math.sin(Math.PI * (s.y / 2 + 0.8 * Math.sin((TAU * s.y) / 12)))],
  ribbonwave: [0, s => tri(s.u * s.wide(2) + 0.9 * Math.sin((TAU * s.y) / 8) * Math.sin(TAU * s.u * s.wide(10)))],
  vortex: [0, s => { const [x, y] = cell(s, 6); return tri((3 * Math.atan2(y, x)) / TAU + 2.4 * Math.hypot(x, y)) }],
  guilloche: [0, s => { const X = TAU * s.u * s.wide(4), Y = s.y / 3; return clamp(2.6 * Math.min(tri(Y + 0.35 * Math.sin(X)), tri(Y - 0.35 * Math.sin(X)), tri(Y + 0.35 * Math.cos(X))), 0, 1) }],
  celtic: [0, s => { const x = frac(s.u * s.wide(4)) - 0.5, p = (TAU * s.y) / 7; return clamp(5 * Math.min(Math.abs(x - 0.3 * Math.sin(p)), Math.abs(x - 0.3 * Math.sin(p + TAU / 3)), Math.abs(x - 0.3 * Math.sin(p + (2 * TAU) / 3))), 0, 1) }],
  interfere: [0, s => { const X = Math.sin(TAU * s.u * s.wide(6)); return 0.497 + 0.5 * Math.sin(TAU * (s.y / 2.4 + 0.8 * X)) * Math.sin(TAU * (s.y / 3 - 0.8 * X)) }],
  kilim: [0, s => { const [x, y] = cell(s, 6); return tri((Math.floor(Math.abs(x) * 12) + Math.floor(Math.abs(y) * 12)) / 7 + 0.08) }],
  burst: [0, s => { const [x, y] = cell(s, 5); return clamp(Math.hypot(x, y) / (0.3 + 0.42 * Math.abs(Math.cos(4 * Math.atan2(y, x)))), 0, 1) }],
  zebra: [0, s => tri(s.y / 3 + 0.35 * tri(s.u * s.wide(6)) + 2.4 * noise(s, 5, 5))],
  flames: [0, s => clamp(frac(s.y / 7 + 0.4 * noise(s, 3, 4)) * (0.55 + 0.9 * tri(s.u * s.wide(2.5) + 0.25 * Math.sin((TAU * s.y) / 3.5))), 0, 1)],
  halftone: [0, s => { const [x, y] = cell(s, 2); return clamp((1.5 * Math.hypot(x, y)) / (0.55 + 0.45 * Math.sin((TAU * s.y) / 14)), 0, 1) }],
  lightning: [0, s => tri(s.u * s.wide(3) + 0.5 * tri(s.y / 1.7) + 0.45 * tri(s.y / 6))],
  // geometry
  triangles: [0, s => { const Y = s.y / 2; return (tri(s.u * s.wide(2) + odd(Math.floor(Y)) / 2) + frac(Y)) / 2 }],
  herring: [0, s => { const X = s.u * 2 * s.wide(3); return frac(s.y / 1.6 + (odd(Math.floor(X)) ? 1 : -1) * frac(X)) }],
  argyle: [0, s => Math.abs(tri(s.u * s.wide(3)) + tri(s.y / 4) - 1)],
  nested: [0, s => frac((tri(s.u * s.wide(5)) + tri(s.y / 5)) * 1.5)],
  net: [0, s => Math.min(tri(s.u * s.wide(2.4) + s.y / 2.4), tri(s.u * s.wide(2.4) - s.y / 2.4))],
  grid: [0, s => Math.min(tri(s.u * s.wide(2)), tri(s.y / 2))],
  zigzag: [0, s => tri(s.y / 2 + 0.8 * tri(s.u * s.wide(2.5)))],
  steps: [0, s => frac((Math.floor(s.u * 4 * s.wide(4)) + s.y) / 4)],
  maze: [0, s => { const X = s.u * s.wide(1.4), Y = s.y / 1.4, x = frac(X), y = frac(Y); return clamp(1.3 * (hash(Math.floor(X) % s.wide(1.4), Math.floor(Y), s.seed) < 0.5 ? Math.abs(x - y) : Math.abs(x + y - 1)), 0, 1) }],
  loops: [0, s => { const X = s.u * s.wide(2), Y = s.y / 2, y = frac(Y), f = frac(X), x = hash(Math.floor(X) % s.wide(2), Math.floor(Y), s.seed) < 0.5 ? f : 1 - f; return clamp(2.4 * Math.min(Math.abs(Math.hypot(x, y) - 0.5), Math.abs(Math.hypot(1 - x, 1 - y) - 0.5)), 0, 1) }],
  targets: [0, s => { const [x, y] = cell(s, 4); return frac(3.2 * Math.hypot(x, y)) }],
  pinwheel: [0, s => { const [x, y] = cell(s, 3); return frac((4 * Math.atan2(y, x)) / TAU + 1.2 * Math.hypot(x, y)) }],
  cubes: [0, s => {
    const X = s.u * s.wide(3), Y = s.y / 3 / 0.866
    let best = 9, k = 0
    for (const q of [Math.floor(Y), Math.floor(Y) + 1]) { const x = frac(X + odd(q) / 2 + 0.5) - 0.5, y = (Y - q) * 0.866, d = Math.hypot(x, y); if (d < best) { best = d; k = Math.floor(3 * frac((Math.atan2(y, x) / TAU) + 0.25)) } }
    return [0.1, 0.45, 0.8][k]
  }],
  pills: [0, s => { const Y = s.y / 1.4, x = Math.abs(frac(s.u * s.wide(3) + odd(Math.floor(Y)) / 2) - 0.5) * 2; return clamp(1.7 * Math.hypot(Math.max(0, x - 0.5), frac(Y) - 0.5), 0, 1) }],
  ogee: [0, s => { const X = s.u * 2 * s.wide(2), f = frac(X); return clamp(1.7 * Math.abs((odd(Math.floor(X)) ? 1 - f : f) - 0.5 - 0.42 * Math.sin((Math.PI * s.y) / 2)), 0, 1) }],
  circles: [0, s => { const X = s.u * s.wide(2.5), Y = s.y / 2.5; let f = 1; for (const a of [0, 1]) for (const b of [0, 1]) f = Math.min(f, 5.5 * Math.abs(Math.hypot(frac(X) - a, frac(Y) - b) - 0.7)); return f }],
  weave2: [0, s => { const X = s.u * 2 * s.wide(3), Y = s.y / 1.5, over = odd(Math.floor(X) + Math.floor(Y)); return over ? tri(Y) : tri(X) }],
  stitches: [0, s => { const X = s.u * 2 * s.wide(1.6), f = frac(X); return tri(s.y / 1.1 + (odd(Math.floor(X)) ? f : 1 - f) * 0.9) }],
  // nature and little things
  stars: [0, s => { const [x, y] = cell(s, 3); return clamp(2.1 * Math.hypot(x, y) * (1 - 0.42 * Math.sin(5 * Math.atan2(y, x))), 0, 1) }],
  daisies: [0, s => { const [x, y] = cell(s, 3), r = Math.hypot(x, y); return r < 0.08 ? 1 : clamp((1.25 * r) / (0.62 + 0.38 * Math.cos(6 * Math.atan2(y, x))), 0, 1) }],
  moons: [0, s => { const [x, y] = cell(s, 3), r = Math.hypot(x, y); return clamp(Math.max(1.5 * r, 1 - 2 * Math.hypot(x - 0.17, y - 0.07)), 0, 1) }],
  fans: [0, s => { const X = s.u * s.wide(3), Y = s.y / 1.5; for (const q of [Math.floor(Y) - 1, Math.floor(Y)]) { const e = Math.hypot(frac(X + odd(q) / 2) - 0.5, (Y - q) / 2) * 2; if (e < 1.08) return frac(e * 2.7) } return 0.99 }],
  teardrops: [0, s => { const [x, y] = cell(s, 2.5), t = 0.5 - y; return clamp((0.62 * Math.abs(x)) / (0.55 * t ** 1.1 * Math.sqrt(1 - t) + 1e-3), 0, 1) }],
  pebbles: [0, s => { const [a, b] = stones(s, 2.2); return 1 - clamp(1.7 * (b - a), 0, 1) }],
  crackle: [0, s => { const [a, b] = stones(s, 3); return clamp(1.5 * (b - a), 0, 1) }],
  terrazzo: [0, s => { const [a, b, id] = stones(s, 1.6); return b - a < 0.1 ? 1 : id }],
  leopard: [0, s => { const [a, , id] = stones(s, 2.6); return clamp(3.4 * Math.abs(a - 0.36) + 0.35 * tri(id * 3 + 2 * noise(s, 1.2, 1.2)), 0, 1) }],
  bubbles: [0, s => {
    const n = s.wide(2), X = s.u * n, Y = s.y / 2
    let f = 1
    for (let r = Math.floor(Y) - 1; r <= Math.floor(Y) + 1; r++) for (let i = Math.floor(X) - 1; i <= Math.floor(X) + 1; i++) {
      const c = ((i % n) + n) % n; f = Math.min(f, Math.hypot(X - i - 0.2 - 0.6 * hash(c, r, s.seed), Y - r - 0.2 - 0.6 * hash(c, r, s.seed + 9)) / (0.35 + 0.65 * hash(c, r, s.seed + 5)))
    }
    return f
  }],
  confetti: [0, s => { const [x, y, r] = cell(s, 1.6), c = Math.floor(frac(s.u) * s.wide(1.6) + odd(r) / 2) % s.wide(1.6), a = Math.PI * hash(c, r, s.seed), p = x * Math.cos(a) + y * Math.sin(a), q = y * Math.cos(a) - x * Math.sin(a); return clamp(1.5 * Math.max(Math.abs(p), 2.4 * Math.abs(q)), 0, 1) }],
  barcode: [0, s => { const n = s.wide(0.5), c = Math.floor(frac(s.u) * n), long = 5 + 9 * hash(c, 2, s.seed); return hash(c, Math.floor(s.y / long + hash(c, 7, s.seed)), s.seed) }],
  gems: [0, s => { const [x, y] = cell(s, 4), a = Math.abs(x) * 2, b = Math.abs(y) * 2, d = a + b; return d > 0.94 ? 1 : a < 0.05 || b < 0.05 || Math.abs(d - 0.6) < 0.05 ? 0.9 : 0.1 + 0.5 * d }],
  rays: [0, s => { const x = frac(s.u * s.wide(8)) - 0.5, y = frac(s.y / 9) + 0.08; return y < 0.1 ? 1 : Math.hypot(x * 1.6, y) < 0.3 ? 0.1 : tri((7 * Math.atan2(x, y)) / Math.PI) }],
  ladder: [0, s => { const X = s.u * 2 * s.wide(6.4), x = Math.abs(frac(X) - 0.5), y = tri(s.y / 1.8 + 0.5 * odd(Math.floor(X))); return x > 0.36 ? 1 : x > 0.24 ? 0.1 : y }],
  orbit: [0, s => { const [x, y] = cell(s, 5), r = (a: number) => { const c = Math.cos(a), q = Math.sin(a); return Math.abs(Math.hypot((x * c + y * q) / 0.46, (y * c - x * q) / 0.17) - 1) }; return Math.hypot(x, y) < 0.08 ? 0 : clamp(2.2 * Math.min(r(0), r(TAU / 6), r(-TAU / 6)), 0, 1) }],
  drips: [0, s => { const n = s.wide(1.3), c = Math.floor(frac(s.u) * n), x = Math.abs(frac(s.u * n) - 0.5) * 2, e = 0.15 + 0.7 * hash(c, 1, s.seed), y = (s.v - e) * 14; return y > 0 ? clamp(x * 0.8, 0, 1) : clamp(Math.hypot(x * 0.62, y * 0.62), 0, 1) }],
  // a drop whose tip curls over to one side, drawn as nested lines
  paisley: [0, s => { const [x, y, r] = cell(s, 5), X = odd(r) ? -x : x, q = clamp((y + 0.2) / 0.62, 0, 1), d = Math.hypot(X + 0.1 - 0.42 * q ** 2.2, y < -0.2 ? y + 0.2 : 0) / (0.3 * (1 - q) ** 0.7 + 0.02); return d > 1 || q === 1 ? 1 : d > 0.72 ? 0.12 : d > 0.45 ? 0.55 + 0.35 * d : 0.1 + 0.4 * d }],
  eyes: [0, s => { const [x, y] = cell(s, 3), in_ = 0.34 * (1 - (2.1 * x) ** 2) - Math.abs(y), r = Math.hypot(x, y); return in_ < 0 ? 1 : clamp(Math.min(in_ / 0.17, r < 0.09 ? 0.1 : Math.abs(r - 0.2) / 0.07), 0.08, 0.95) }],
  grass: [0, s => { const n = s.wide(0.35), c = Math.floor(frac(s.u) * n); return clamp((0.9 * frac(s.y / 6)) / (0.3 + 0.7 * hash(c, Math.floor(s.y / 6), s.seed)), 0, 1) }],
  vines: [0, s => {
    const X = s.u * s.wide(3), Y = s.y / 4, x = frac(X) - 0.5 - 0.2 * Math.sin(TAU * Y), h = Y * 4, side = odd(Math.floor(h)) ? 1 : -1, f = frac(h) - 0.5
    return clamp(Math.min(5 * Math.abs(x), 2.1 * Math.hypot((x - side * 0.2) * 1.3, (f - side * (x - side * 0.2)) * 0.7)), 0, 1)
  }],
  shells: [0, s => { const [x, y] = cell(s, 3), a = Math.atan2(x, y + 0.42), r = Math.hypot(x, y + 0.42); return r > 0.86 || Math.abs(a) > 0.95 ? 1 : 0.15 + 0.7 * tri(a * 2.6) }],
} satisfies Record<string, [number, (s: Spot) => number]>

/** Small drawings that repeat, one mark per stitch at size 8. */
export const TILES = {
  hounds: ['####....', '####...#', '####..#.', '####.#..', '..######', '.#..####', '#...####', '....####'],
  key: ['##########', '..........', '#########.', '#.......#.', '#.#####.#.', '#.#...#.#.', '#.#.###.#.', '#.#.....#.', '#.#######.', '..........'],
  nordic: ['.......#.......', '..#...###...#..', '.###..###..###.', '..###..#..###..', '...###.#.###...', '....###.###....', '.##..##.##..##.', '#####..#..#####', '.##..##.##..##.', '....###.###....', '...###.#.###...', '..###..#..###..', '.###..###..###.', '..#...###...#..', '.......#.......', '...............'],
  crosses: ['...#....', '...#....', '.#####..', '...#....', '...#....', '........', '.......#', '........'],
  lace: ['#..##..#..##..', '.#.#.#..#.#.#.', '..##..##..##..', '###.#.##.#.###', '...#.#..#.#...', '.##..#..#..##.', '#..#..##..#..#', '#.#..####..#.#', '..#.#.##.#.#..', '.#..#....#..#.', '#.##..##..##.#', '....#.##.#....', '##.#..##..#.##', '..............'],
  fern: ['.....#.....', '....###....', '..#.###.#..', '.##..#..##.', '..##.#.##..', '#...###...#', '##...#...##', '.##..#..##.', '..##.#.##..', '....###....', '.....#.....', '.....#.....', '...........'],
  snow: ['......#......', '....#.#.#....', '..#..###..#..', '..##..#..##..', '#..##.#.##..#', '.#..##.##..#.', '####.###.####', '.#..##.##..#.', '#..##.#.##..#', '..##..#..##..', '..#..###..#..', '....#.#.#....', '......#......', '.............'],
  tulips: ['.#..#..#...', '.##.#.##...', '.#######...', '.#######...', '..#####....', '....#......', '.#..#..#...', '.##.#.##...', '..#####....', '....#......', '...........'],
  birds: ['..............', '...##.........', '..####......#.', '.##.##....###.', '#######.#####.', '..##########..', '..#########...', '...#######....', '....#####.....', '.....#.#......', '.....#.#......', '..............'],
  cats: ['.#...#......', '.##.##....#.', '.#####.....#', '.#.#.#.....#', '.#####....##', '..######.##.', '..########..', '..#######...', '..#.#.#.#...', '..#.#.#.#...', '............', '............'],
  fishes: ['...............', '....#####....#.', '..#########.##.', '.##.##########.', '.#############.', '..#########.##.', '....#####....#.', '...............', '...............'],
  shrooms: ['...#####....', '..##.####...', '.####.####..', '.#.#####.#..', '.#########..', '....###.....', '....###.....', '....###.....', '...#####....', '............'],
  trees: ['.....#......', '....###.....', '...#####....', '....###.....', '...#####....', '..#######...', '...#####....', '..#######...', '.#########..', '.....#......', '.....#......', '............'],
  butterfly: ['.##.....##...', '####.#.####..', '#####.#####..', '.#########...', '...#####.....', '.#########...', '.###.#.###...', '..#.....#....', '.............', '.............'],
  bows: ['##.....##...', '####.####...', '#########...', '####.####...', '##.#.#.##...', '..##.##.....', '..#...#.....', '............'],
  cable: ['.##....##.#.', '..##..##..#.', '...####...#.', '....##....#.', '...####...#.', '..##..##..#.', '.##....##.#.', '.##....##.#.'],
  seed: ['##..', '##..', '..##', '..##'],
  ribbing: ['###.', '###.', '###.', '##..', '#.#.', '.##.'],
  folkheart: ['..##...##....', '.####.####...', '####.#.####..', '###.###.###..', '####.#.####..', '.####.####...', '..#######....', '...##.##.....', '....###......', '.....#.......', '.............'],
  reindeer: ['#.#.#.........', '#.#.#.........', '.###..........', '..#...........', '.###..........', '####........#.', '..##########..', '..##########..', '..#########...', '..##....##....', '..#.#...#.#...', '..#.#...#.#...', '..............', '..............'],
  waveblock: ['####....', '.####...', '..####..', '...####.', '....####', '#....###', '##....##', '###....#'],
  tartan: ['##.##.......', '##.##.......', '............', '##.##..#.#.#', '##.##.#.#.#.', '............', '##.##.......', '#.#.#.#.#.#.', '.#.#.#.#.#.#'],
  arrows: ['.....#......', '....###.....', '...##.##....', '..##...##...', '.##..#..##..', '.#..###..#..', '...##.##....', '..##...##...', '.....#......', '.....#......', '............'],
  suns: ['......#......', '..#...#...#..', '...#.....#...', '.....###.....', '....#####....', '##..#####..##', '....#####....', '.....###.....', '...#.....#...', '..#...#...#..', '......#......', '.............', '.............'],
}
