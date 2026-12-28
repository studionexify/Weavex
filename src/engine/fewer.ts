import type { Shown } from './thin.ts'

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
