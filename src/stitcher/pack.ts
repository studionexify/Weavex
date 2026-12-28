import { deflateSync, inflateSync, strFromU8, unzipSync } from 'fflate'
import type { Material } from '../engine/design.ts'
import type { Printed } from '../engine/gcode.ts'
import { TRAVEL } from '../engine/bead.ts'

/**
 * The design package: a zip that Weavex writes and Nexify Stitcher reads.
 * It holds design.json, picture.png and one toolpath per version, without any printer code, heat or place on a bed.
 */
export interface Version {
  file: string; /** Which piece of the design, for those printed in several. */ part: string
  /** Size of the whole design, mm. */ tall: number; wide: number
  tip: number; lh: number; lw: number; materials: Material[]
  /** Top speed, mm/s, extra plastic in the fattest line, and the speed at which the nozzle can still rise and fall in time. */
  speed: number; extra: number; steady: number
  /** Several necks or legs. */ apart: boolean
  /** Solid layers, and rows that belong together when a view leaves some out. */ floor: number; block: number
}
export interface Pack { stitcher: 1; name: string; /** Up to four, as in the paths. */ colors: string[]; versions: Version[] }
export type Path = Omit<Printed, 'stats'>

const STEP = 0.002, FLOW = 4096
const MOST = 256 << 20, POINTS = 12_000_000, LAYERS = 20_000

/** One path as bytes, squeezed: whole numbers, each as the difference from the last. Its length before that stands in front. */
export function encode({ pos, meta, flow, layerStart, layerTop, layerSlot }: Path): Uint8Array {
  const n = flow.length, L = layerTop.length, out = new Uint8Array(16 + 15 * L + 26 * n); let at = 0
  const put = (v: number) => { while (v > 127) { out[at++] = (v & 127) | 128; v >>>= 7 } out[at++] = v }
  const row = (count: number, value: (i: number) => number) => { let last = 0; for (let i = 0; i < count; i++) { const v = Math.round(value(i)), d = v - last; put(d < 0 ? -2 * d - 1 : 2 * d); last = v } }
  put(n); put(L)
  row(L, j => layerStart[j + 1]); row(L, j => layerTop[j] / STEP); for (let j = 0; j < L; j++) out[at++] = layerSlot[j]
  // colour or travel, what the line is, and how far it stands out, for shading
  for (let i = 0; i < n; i++) out[at++] = (meta[4 * i + 2] === TRAVEL ? 4 : meta[4 * i + 2]) | (meta[4 * i + 1] === 65535 ? 2 : meta[4 * i + 1] ? 1 : 0) << 3 | (meta[4 * i + 3] >> 13) << 5
  for (let k = 0; k < 3; k++) row(n, i => pos[3 * i + k] / STEP)
  row(n, i => flow[i] * FLOW)
  const z = deflateSync(out.subarray(0, at), { level: 6 }), all = new Uint8Array(z.length + 4)
  new DataView(all.buffer).setUint32(0, at); all.set(z, 4); return all
}

const broken = () => new Error('This design file is damaged. Download the package again.')
export function decode(z: Uint8Array): Path {
  const size = z.length > 4 ? new DataView(z.buffer, z.byteOffset).getUint32(0) : 0; if (!size || size > MOST) throw broken()
  let b = new Uint8Array(size), at = 0
  try { b = inflateSync(z.subarray(4), { out: b }) as typeof b } catch { throw broken() }
  const get = () => { let v = 0, k = 1; for (;;) { const x = b[at++]; if (x === undefined || k > 2 ** 35) throw broken(); v += (x & 127) * k; if (x < 128) return v; k *= 128 } }
  const row = (count: number, set: (i: number, v: number) => void) => { let last = 0; for (let i = 0; i < count; i++) { const z = get(); last += z % 2 ? -(z + 1) / 2 : z / 2; set(i, last) } }
  const n = get(), L = get(); if (!n || !L || n > POINTS || L > LAYERS || n > b.length) throw broken()
  const pos = new Float32Array(3 * n), meta = new Uint16Array(4 * n), flow = new Float32Array(n), layerStart = new Uint32Array(L + 1), layerTop = new Float32Array(L), layerSlot = new Uint8Array(L)
  row(L, (j, v) => { if (v < layerStart[j] || v > n) throw broken(); layerStart[j + 1] = v }); if (layerStart[L] !== n) throw broken()
  row(L, (j, v) => { layerTop[j] = v * STEP })
  for (let j = 0; j < L; j++) if ((layerSlot[j] = b[at++]) > 3) throw broken()
  for (let i = 0; i < n; i++) {
    const f = b[at++], slot = f & 7, kind = (f >> 3) & 3; if (f === undefined || slot > 4 || kind > 2) throw broken()
    meta[4 * i + 1] = [0, 1, 65535][kind]; meta[4 * i + 2] = slot === 4 ? TRAVEL : slot; meta[4 * i + 3] = (f >> 5) * 9362
  }
  for (let k = 0; k < 3; k++) row(n, (i, v) => { if (Math.abs(v * STEP) > 1000) throw broken(); pos[3 * i + k] = v * STEP })
  row(n, (i, v) => { if (v < 0 || v > 20 * FLOW) throw broken(); flow[i] = v / FLOW })
  return { pos, meta, flow, layerStart, layerTop, layerSlot }
}

const open = (zip: Uint8Array, name: string) => {
  let files: Record<string, Uint8Array>
  // a file never takes more room than its label says, so a trick zip cannot fill the memory
  try { files = unzipSync(zip, { filter: f => { if (f.name !== name) return false; if (f.originalSize > MOST) throw broken(); return true } }) } catch { throw new Error('This is not a design package. Import the zip file as you downloaded it.') }
  return files[name] as Uint8Array | undefined
}
/** Reads what is in a package. Anything may be in a file that people upload, so every value is checked. */
export function readPack(zip: Uint8Array): Pack {
  const raw = open(zip, 'design.json'), no = new Error('This is not a design package from Weavex.'); let p: any
  try { p = JSON.parse(strFromU8(raw!)) } catch { throw no }
  if (p?.stitcher !== 1) { if (p?.stitcher > 1) throw new Error('This package needs a newer Nexify Stitcher.'); throw no }
  const num = (v: any, low: number, high: number) => { if (typeof v !== 'number' || !(v >= low && v <= high)) throw no; return v }
  const text = (v: any) => { const s = typeof v === 'string' ? v.replace(/[^\p{L}\p{N} _.()'+]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) : ''; if (!s) throw no; return s }
  if (!Array.isArray(p.colors) || !Array.isArray(p.versions) || !p.versions.length || p.versions.length > 1000 || p.colors.length !== 4 || !p.colors.every((c: any) => /^#[0-9a-f]{6}$/i.test(c))) throw no
  return {
    stitcher: 1, name: text(p.name), colors: p.colors,
    versions: p.versions.map((v: any): Version => {
      if (typeof v?.file !== 'string' || !Array.isArray(v.materials)) throw no
      const materials = (['PLA', 'PETG', 'TPU'] as Material[]).filter(m => v.materials.includes(m)); if (!materials.length) throw no
      return { file: v.file, part: text(v.part), tall: num(v.tall, 1, 1000), wide: num(v.wide, 1, 1000), tip: num(v.tip, 0.1, 2), lh: num(v.lh, 0.03, 1.6), lw: num(v.lw, 0.1, 4), materials, speed: num(v.speed, 1, 500), extra: num(v.extra, 0, 5), steady: num(v.steady, 0.1, 1e12), apart: v.apart === true, floor: num(v.floor, 0, 20000), block: num(v.block, 1, 20000) }
    }),
  }
}
export const readPath = (zip: Uint8Array, file: string) => { const b = open(zip, file); if (!b) throw broken(); return decode(b) }
