import { type Pattern, PAINT, clamp, hash } from './design.ts'
import { FIELDS, TILES, soft } from './fields.ts'

export const isTile = (t: Pattern['type']) => t in TILES

/**
 * How strongly to stitch (0..1) one stitch. u is around the piece, v is up it (0..1),
 * cols/rows are the stitch counts, so whole stitches switch on and off.
 * aspect is how much wider than tall one stitch is, so hearts and dots keep their proportions.
 */
export function patternAt(p: Pattern, u: number, v: number, col: number, row: number, cols: number, rows: number, aspect = 1): number {
  const paint = p.paint
  if (paint) {
    const m = paint[Math.min(PAINT - 1, Math.floor(v * PAINT)) * PAINT + Math.min(PAINT - 1, Math.floor(u * PAINT))]
    if (m) return m === 1 ? 1 : 0
  }
  if (p.turn) { u = frac(u + p.turn * v); col = Math.floor(u * cols) }
  let k = one(p, p.type, u, v, col, row, cols, rows, aspect)
  if (p.also !== 'none' && p.how === 'edge') { if (v < p.edge || v > 1 - p.edge) k = one({ ...p, size: p.type === 'image' ? 8 : p.size }, p.also, u, v, col, row, cols, rows, aspect) }
  else if (p.also !== 'none') {
    const b = one(p, p.also, u, v, col, row, cols, rows, aspect)
    k = p.how === 'add' ? Math.max(k, b) : p.how === 'cut' ? Math.min(k, b) : Math.abs(k - b)
  }
  return p.invert ? 1 - k : k
}

/** The picture without what is too small to print: gaps in a drawing under 4 mm both across and up close, and scraps under 5 mm cut off by the rim or the foot go. */
export function mended({ image, density }: Pattern, wide: number, tall: number): Pattern['image'] {
  if (!image) return image
  const { w, h } = image, old = image.data, data = old.slice(), dx = wide / w, dy = tall / h
  // the soft edges, which stitch only part of the way, belong to the gap or the scrap
  for (const scraps of [true, false]) for (let x = 0; x < w; x++) for (let y = 0; y < h;) {
    const on = (x: number, y: number) => old[y * w + x] < (density + (scraps ? 0.125 : -0.125)) * 255, top = y, dark = on(x, y)
    while (y < h && on(x, y) === dark) y++
    if (dark !== scraps) continue
    const cut = top === 0 || y === h, mm = (y - top) * dy
    if (dark ? !cut || mm >= 5 : cut || mm >= 4) continue
    for (let q = top; q < y; q++) {
      if (dark) { data[q * w + x] = 255; continue }
      let a = 1, b = 1 // to the drawing on either side, as the picture meets itself round the piece
      while (a * dx < 4 && !on((x + w - a) % w, q)) a++
      while (b * dx < 4 && !on((x + b) % w, q)) b++
      if ((a + b - 1) * dx < 4) data[q * w + x] = old[q * w + ((x + w - a) % w)]
    }
  }
  return { w, h, data }
}

const frac = (x: number) => x - Math.floor(x)

function one(p: Pattern, type: Pattern['type'], u: number, v: number, col: number, row: number, cols: number, rows: number, aspect: number): number {
  const many = clamp(p.density + p.fade * (v - 0.5), 0, 1)
  const around = Math.max(1, Math.round(cols / p.size)) // whole tiles around, so the pattern closes
  const up = Math.max(1, Math.round(rows / p.size / p.stretch))
  // the drawn motifs: x and y count tiles, X tiles go around
  const wide = (n: number) => Math.max(1, Math.round(around / n)), y = (v * rows) / p.size / p.stretch / aspect, r = Math.floor(y), odd = ((r % 2) + 2) % 2
  let k = 1
  if (type in FIELDS) {
    const [gentle, f] = FIELDS[type as keyof typeof FIELDS], x = f({ u, v, y, row, seed: p.seed, wide })
    return gentle ? clamp((many - x) * gentle + 0.5, 0, 1) : x < many ? 1 : 0
  }
  const tile = (TILES as Partial<Record<Pattern['type'], string[]>>)[type]
  if (tile) {
    const w = tile[0].length, h = tile.length, turns = Math.max(1, Math.round(((cols / w) * 8) / p.size)), cell = cols / turns / w // stitches per mark
    const x = Math.floor(frac(u * turns) * w), line = h - 1 - Math.floor(frac((v * rows) / aspect / cell / p.stretch / h) * h)
    return tile[line][x] === '#' ? 1 : 0
  }
  switch (type) {
    case 'all': k = 1; break
    case 'scatter': k = hash(col, row, p.seed) < many ? 1 : 0; break
    case 'blocks': k = hash(Math.floor(u * around), Math.floor(v * up), p.seed) < many ? 1 : 0; break
    case 'streaks': {
      const x = (((u + v * p.angle) % 1) + 1) % 1
      const lane = Math.floor(x * Math.max(1, Math.round(cols / 2)))
      k = hash(lane, Math.floor(v * (up / 3) + hash(lane, 9, p.seed) * 7), p.seed) < many ? 1 : 0
      break
    }
    case 'bands': k = (v * up) / 2 % 1 < many ? 1 : 0; break
    case 'diamonds': {
      const x = Math.abs(((u * around / 2) % 1) - 0.5) * 2, h = Math.abs(((v * up / 2) % 1) - 0.5) * 2
      k = (x + h) / 2 < many ? 1 : 0
      break
    }
    case 'ripples': {
      const w = Math.max(1, Math.round(around / 4))
      k = 0.5 + 0.5 * Math.sin(Math.PI * 2 * (v * up / 3 + 0.35 * Math.sin(Math.PI * 2 * w * u))) < many ? 1 : 0
      break
    }
    case 'fade': k = clamp(0.5 + (many - 0.5) * 2 + (v - 0.5) * 1.6, 0, 1); break
    case 'image': {
      const m = p.image
      if (!m) break
      const repeat = Math.max(1, Math.round(p.size / 4))
      const x = Math.floor(((u * repeat) % 1) * m.w), line = Math.floor((1 - v) * (m.h - 1e-6))
      k = clamp((1 - m.data[line * m.w + x] / 255 - (1 - p.density)) * 4 + 0.5, 0, 1)
      break
    }
    // one field runs from separate dots, through checks at half, to a net of holes
    case 'checks': k = Math.cos(Math.PI * u * 2 * wide(2)) * Math.cos(Math.PI * y) > 1 - 2 * many ? 1 : 0; break
    case 'dots': k = Math.hypot(frac(u * around + odd / 2) - 0.5, frac(y) - 0.5) < 0.62 * Math.sqrt(many) ? 1 : 0; break
    case 'spiral': k = frac(u * wide(3) + y / 3) < many ? 1 : 0; break
    case 'chevron': k = frac(y / 3 + Math.abs(frac(u * wide(4)) - 0.5) * 1.6) < many ? 1 : 0; break
    case 'honeycomb': {
      const X = u * wide(2), Y = y / 2 / 0.866
      let near = 1
      for (const q of [Math.floor(Y), Math.floor(Y) + 1]) {
        const dx = Math.abs(frac(X + (((q % 2) + 2) % 2) / 2 + 0.5) - 0.5), dy = Math.abs(Y - q) * 0.866
        near = Math.min(near, Math.max(dx, dx / 2 + dy * 0.866))
      }
      k = near < 0.52 * Math.sqrt(many) ? 1 : 0
      break
    }
    case 'bricks': {
      const gap = (1 - many) * 0.4, x = frac(u * wide(2) + odd / 2) * 2, h = frac(y)
      k = x > gap && h > gap ? 1 : 0
      break
    }
    case 'hearts': {
      const s = 2.6 / (0.7 + 0.6 * many), w = wide(2), h = y / 2, q = Math.floor(h)
      const x = (frac(u * w + (((q % 2) + 2) % 2) / 2) - 0.5) * s, z = (frac(h) - 0.5) * s + 0.1, c = x * x + z * z - 1
      k = c * c * c - x * x * z * z * z < 0 ? 1 : 0
      break
    }
    case 'leaves': {
      const h = y / 2, q = Math.floor(h), f = frac(h), lean = ((q % 2) + 2) % 2 ? 0.7 : -0.7
      k = Math.abs(frac(u * around + (f - 0.5) * lean) - 0.5) < 0.62 * Math.sqrt(many) * Math.sin(Math.PI * f) ? 1 : 0
      break
    }
    case 'scales': {
      const X = u * wide(2), Y = y
      // the lowest row whose arc covers this spot is in front
      let near = 2
      for (const q of [Math.floor(Y) - 1, Math.floor(Y)]) {
        const e = Math.hypot(frac(X + (((q % 2) + 2) % 2) / 2) - 0.5, (Y - q) / 2) * 2
        if (e < 1.08) { near = e; break }
      }
      k = near < 1.08 && near > 1.05 - many * 0.9 ? 1 : 0
      break
    }
    case 'peaks': k = Math.abs(frac(u * wide(2)) - 0.5) < (1 - frac(y / 2)) * many ? 1 : 0; break
    case 'panels': k = Math.abs(frac(u * around + 0.5) - 0.5) < many / 2 ? 1 : 0; break // stitched, with plain strips between
    case 'plaid': k = (frac(u * wide(3)) < many ? 0.5 : 0) + (frac(y / 3) < many ? 0.5 : 0); break
    case 'basket': {
      const w = 2 * wide(4), x = u * w, h = y / 2
      k = frac((Math.floor(x) + Math.floor(h)) % 2 ? x * 2 : h * 2) < many ? 1 : 0
      break
    }
    case 'clouds': {
      const n = wide(1.2), x = u * n, z = y / 1.2
      k = clamp((0.66 * soft(x, z, n, p.seed) + 0.34 * soft(x * 3, z * 2.6, n * 3, p.seed + 1) - 1 + many) * 2.6 + 0.5, 0, 1)
      break
    }
    case 'ikat': { // diamonds whose every row has slipped a little
      const x = Math.abs(frac(u * wide(2) + (hash(row, 2, p.seed) - 0.5) * 0.24) - 0.5) * 2, z = Math.abs(frac(y / 3) - 0.5) * 2, ring = Math.abs(frac(x + z) - 0.5) * 2
      k = clamp((many - ring) * 3 + 0.5, 0, 1)
      break
    }
    case 'marble': {
      const h = (i: number) => hash(i, 5, p.seed) * 6.283, a = u * 6.283185, z = v * 6.283
      const f = Math.sin(a + 0.9 * z + h(1)) + 0.7 * Math.sin(2 * a - 1.4 * z + h(2)) + 0.5 * Math.sin(3 * a + 2.3 * z + h(3)) + 0.3 * Math.sin(5 * a - 3 * z + h(4))
      k = frac(f * clamp(8 / p.size, 0.3, 4)) < many ? 1 : 0
      break
    }
  }
  return k
}
