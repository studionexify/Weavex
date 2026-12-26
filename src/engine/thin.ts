import type { Design } from './design.ts'
import { type Part, type Toolpath, TRAVEL, stats } from './path.ts'

/** A path to look at, never to print: points that no eye could miss are left out. */
export type Shown = Omit<Toolpath, 'flow'> & { floor: number; block: number }
export type Piece = Omit<Part, 'pos' | 'meta' | 'flow' | 'under'> & { pos: Float32Array; meta: Uint16Array }

/** Leaves out points that lie within `tol` mm of the line without them. Ends of layers, colours and travels stay, and points that `apart` tells from the last one kept. */
export function slim(P: Float32Array, M: Uint16Array, n: number, starts: Uint32Array, from: number, to: number, tol: number, apart: (i: number, last: number) => boolean) {
  const pos = new Float32Array(3 * n), meta = new Uint16Array(4 * n), layerStart = starts.slice(), far = tol * tol
  /** Whether the line bends here by itself. Points chosen by this are the same ones on every layer, so stitches line up. */
  const bends = (i: number) => {
    const ux = P[3 * i] - P[3 * i - 3], uy = P[3 * i + 1] - P[3 * i - 2], uz = P[3 * i + 2] - P[3 * i - 1], vx = P[3 * i + 3] - P[3 * i], vy = P[3 * i + 4] - P[3 * i + 1], vz = P[3 * i + 5] - P[3 * i + 2]
    return (uy * vz - uz * vy) ** 2 + (uz * vx - ux * vz) ** 2 + (ux * vy - uy * vx) ** 2 > 0.1 * far * ((ux + vx) ** 2 + (uy + vy) ** 2 + (uz + vz) ** 2)
  }
  let k = 0, a = 0, j = from
  for (let i = 0; i < n; i++) {
    let keep = i === n - 1 || i - a >= 12
    while (j <= to && starts[j] === i) { layerStart[j++] = k; keep = true }
    if (i && (M[4 * i + 2] !== M[4 * i - 2] || (M[4 * i + 1] === 65535) !== (M[4 * i - 3] === 65535) || apart(i, a) || (!keep && bends(i)))) keep = true
    if (!keep) {
      const x = P[3 * a], y = P[3 * a + 1], z = P[3 * a + 2], bx = P[3 * i + 3] - x, by = P[3 * i + 4] - y, bz = P[3 * i + 5] - z, L = bx * bx + by * by + bz * bz || 1e-9
      for (let q = a + 1; q <= i && !keep; q++) {
        const dx = P[3 * q] - x, dy = P[3 * q + 1] - y, dz = P[3 * q + 2] - z, t = (dx * bx + dy * by + dz * bz) / L
        keep = t < 0 || t > 1 || (dx - t * bx) ** 2 + (dy - t * by) ** 2 + (dz - t * bz) ** 2 > far
      }
    }
    if (!keep) continue
    pos[3 * k] = P[3 * i]; pos[3 * k + 1] = P[3 * i + 1]; pos[3 * k + 2] = P[3 * i + 2]
    for (let c = 0; c < 4; c++) meta[4 * k + c] = M[4 * i + c]
    k++; a = i
  }
  while (j <= to) layerStart[j++] = k
  return { pos: pos.slice(0, 3 * k), meta: meta.slice(0, 4 * k), layerStart, count: k }
}
export function thin({ pos, meta: M, flow, under, ...part }: Part, tol: number): Piece {
  const meta = M.slice(); for (const i of under) meta[4 * i + 2] = TRAVEL
  const { count: _, ...lines } = slim(pos, meta, flow.length, part.layerStart, part.from, part.to, tol, i => Math.abs(meta[4 * i] - meta[4 * i - 4]) > 32767)
  return { ...part, ...lines }
}

/** Puts the shares of a path to look at back together. */
export function gather(d: Design, parts: Piece[]): Shown {
  const [first] = parts, { L, floor, block } = first.facts, count = parts.reduce((a, p) => a + p.pos.length / 3, 0)
  const pos = new Float32Array(3 * count), meta = new Uint16Array(4 * count), layerStart = new Uint32Array(L + 1)
  let n = 0
  for (const p of parts) {
    pos.set(p.pos, 3 * n); meta.set(p.meta, 4 * n)
    for (let j = p.from; j <= p.to; j++) layerStart[j] = p.layerStart[j] + n
    n += p.pos.length / 3
  }
  return { pos, meta, count, layerStart, layerTop: first.layerTop, layerSlot: first.layerSlot, skip: first.skip, floor, block, stats: stats(d, parts) }
}

/** Copies about `most` points of the layers from `low` up to `high` into the arrays that `room` hands out. If there are more, whole layers are left out and the others stand in for them. */
export function fewer(s: Shown, most: number, room: (count: number) => { pos: Float32Array; meta: Uint16Array }, low = 0, high = s.layerTop.length) {
  const { layerStart: from, layerTop: top, floor, block, skip } = s, L = top.length, more = Math.max(1, Math.ceil((s.layerStart[high] - s.layerStart[low]) / most)), all = skip * more
  if (more === 1 && !low && high === L) { const to = room(s.count); to.pos.set(s.pos); to.meta.set(s.meta); return { count: s.count, layerStart: from, skip } }
  const stays = (j: number) => j >= low && j < high && (j < floor || (j - floor) % (block * all) < block), layerStart = new Uint32Array(L + 1)
  for (let j = 0; j < L; j++) layerStart[j + 1] = layerStart[j] + (stays(j) ? from[j + 1] - from[j] : 0)
  const to = room(layerStart[L])
  for (let j = 0; j < L; j++) if (layerStart[j + 1] > layerStart[j]) {
    const n = layerStart[j], i = j < floor ? 0 : (j - floor) % (block * all), at = (k: number) => top[Math.min(L - 1, j - i + i * k + k - 1)], up = j < floor ? 0 : at(all) - at(skip)
    to.pos.set(s.pos.subarray(3 * from[j], 3 * from[j + 1]), 3 * n); to.meta.set(s.meta.subarray(4 * from[j], 4 * from[j + 1]), 4 * n)
    if (up) for (let q = 3 * n + 2; q < 3 * layerStart[j + 1]; q += 3) to.pos[q] += up
  }
  return { count: layerStart[L], layerStart, skip: all }
}
