import { type Pattern, PAINT, clamp, hash } from './design.ts'

/**
 * How strongly to stitch (0..1) one stitch. u is around the piece, v is up it (0..1),
 * cols/rows are the stitch counts, so whole stitches switch on and off.
 */
export function patternAt(p: Pattern, u: number, v: number, col: number, row: number, cols: number, rows: number): number {
  const paint = p.paint
  if (paint) {
    const m = paint[Math.min(PAINT - 1, Math.floor(v * PAINT)) * PAINT + Math.min(PAINT - 1, Math.floor(u * PAINT))]
    if (m) return m === 1 ? 1 : 0
  }
  const many = clamp(p.density + p.fade * (v - 0.5), 0, 1)
  const around = Math.max(1, Math.round(cols / p.size)) // whole tiles around, so the pattern closes
  const up = Math.max(1, Math.round(rows / p.size))
  let k = 1
  switch (p.type) {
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
      const x = Math.abs(((u * around / 2) % 1) - 0.5) * 2, y = Math.abs(((v * up / 2) % 1) - 0.5) * 2
      k = (x + y) / 2 < many ? 1 : 0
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
      const x = Math.floor(((u * repeat) % 1) * m.w), y = Math.floor((1 - v) * (m.h - 1e-6))
      k = clamp((1 - m.data[y * m.w + x] / 255 - (1 - p.density)) * 4 + 0.5, 0, 1)
      break
    }
  }
  return p.invert ? 1 - k : k
}
