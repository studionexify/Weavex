// Stlnex: a design made ready for the photo studio, as it looks once printed.
import { type Mesh, build } from './mesh.ts'
import type { Model } from './model.ts'

/** The piece as it leaves the printer. A slicer turns a vase-mode skin into one thin wall, open on top. */
export const printed = (m: Model): Model => m.wall === 'skin' && m.kind !== 'shade'
  ? { ...m, wall: 'solid', thick: 0.8, zig: { ...m.zig, count: 0 }, deforms: m.deforms.map(d => ({ ...d, holes: false })), textures: m.textures.map(d => ({ ...d, holes: false })), paint: { ...m.paint, inside: -1 } } : m
export const printedMesh = (m: Model, cell: number, most: number) => build(printed(m), cell, most)

/** Every corner on its own, with a normal that is smooth over gentle bends and sharp at edges over about 50 degrees. Standing the way it is used: a lamp shade is turned back over. */
export function corners(m: Mesh, exact = false) {
  const { pos, tri } = m, n = tri.length, F = n / 3, V = pos.length / 3, face = new Float32Array(n), unit = new Float32Array(n)
  const from = new Uint32Array(V + 1), at = new Uint32Array(n), up = m.flipped ? -1 : 1, lift = m.flipped ? m.box[2] : 0
  for (let f = 0; f < F; f++) {
    const a = 3 * tri[3 * f], b = 3 * tri[3 * f + 1], c = 3 * tri[3 * f + 2], ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2]
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1
    face.set([x, y, z], 3 * f); unit[3 * f] = x / l; unit[3 * f + 1] = y / l; unit[3 * f + 2] = z / l // the larger a face, the more it counts
  }
  for (let q = 0; q < n; q++) from[tri[q] + 1]++
  for (let v = 0; v < V; v++) from[v + 1] += from[v]
  const next = from.slice(); for (let q = 0; q < n; q++) at[next[tri[q]]++] = (q / 3) | 0
  const place = new Float32Array(n * 3), normal = exact ? new Float32Array(n * 3) : new Int8Array(n * 3), k = exact ? 1 : 127, tone = new Uint8Array(n); let reach = 0
  for (let q = 0; q < n; q++) {
    const v = tri[q], f = 3 * ((q / 3) | 0); let x = 0, y = 0, z = 0
    for (let k = from[v]; k < from[v + 1]; k++) { const g = 3 * at[k]; if (unit[f] * unit[g] + unit[f + 1] * unit[g + 1] + unit[f + 2] * unit[g + 2] > 0.64) { x += face[g]; y += face[g + 1]; z += face[g + 2] } }
    const l = Math.hypot(x, y, z) || 1
    if (exact) { normal[3 * q] = x / l; normal[3 * q + 1] = (up * y) / l; normal[3 * q + 2] = (up * z) / l } else { normal[3 * q] = Math.round((k * x) / l); normal[3 * q + 1] = Math.round((k * up * y) / l); normal[3 * q + 2] = Math.round((k * up * z) / l) }
    place[3 * q] = pos[3 * v]; place[3 * q + 1] = up * pos[3 * v + 1]; place[3 * q + 2] = lift + up * pos[3 * v + 2]; tone[q] = m.slot[(q / 3) | 0]
    reach = Math.max(reach, Math.hypot(pos[3 * v], pos[3 * v + 1]))
  }
  return { place, normal, tone, reach }
}
