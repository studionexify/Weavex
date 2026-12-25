import { type Design, PAINT, PATTERNS, STITCHES, clamp, defaultDesign } from './design.ts'
import { PRINTERS, heat } from './printers.ts'

const pack = (a: Uint8Array) => { let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s) }
const unpack = (s: unknown, n: number) => {
  if (typeof s !== 'string') return null
  try { const b = Uint8Array.from(atob(s), c => c.charCodeAt(0)); return b.length === n ? b : null } catch { return null }
}

export const toJSON = (d: Design) => ({
  ...d, pattern: { ...d.pattern, paint: d.pattern.paint && pack(d.pattern.paint), image: d.pattern.image && { ...d.pattern.image, data: pack(d.pattern.image.data) } },
})

/** Reads a saved project. Anything missing or of the wrong kind falls back to a safe value. */
export function fromJSON(raw: any): Design {
  if (!raw || raw.v !== 1 || !raw.shape || !raw.stitch) throw new Error('This file is not a Weavex design.')
  const d = defaultDesign() as any
  for (const part of ['shape', 'stitch', 'pattern', 'color', 'print'] as const) for (const k in d[part]) {
    const v = raw[part]?.[k], was = d[part][k]
    if (typeof v === typeof was && was !== null && !Array.isArray(was) && (typeof v !== 'number' || Number.isFinite(v))) d[part][k] = v
  }
  if (typeof raw.name === 'string') d.name = raw.name.slice(0, 60)
  if (Array.isArray(raw.shape.pts) && raw.shape.pts.length === 7 && raw.shape.pts.every(Number.isFinite)) d.shape.pts = raw.shape.pts.map((x: number) => clamp(x, 0.1, 1.6))
  const S = d.shape
  S.height = clamp(S.height, 20, 476); S.width = clamp(S.width, 20, 416)
  for (const k of ['necks', 'legs', 'bulges', 'sides', 'lobes']) S[k] = clamp(Math.round(S[k]), 0, 24)
  S.ribs = clamp(Math.round(S.ribs), 0, 60); S.ribDepth = clamp(S.ribDepth, 0, 6); S.swingCount = clamp(S.swingCount, 0.5, 6)
  S.necks = clamp(S.necks, 1, 6); S.legs = clamp(S.legs, 1, 6)
  d.stitch.count = clamp(Math.round(d.stitch.count), 6, 400); d.stitch.every = clamp(Math.round(d.stitch.every), 1, 12); d.stitch.tall = clamp(Math.round(d.stitch.tall), 1, 20)
  d.pattern.size = clamp(d.pattern.size, 1, 60)
  const P = d.print
  P.tip = clamp(P.tip, 0.2, 1.2); P.wide = clamp(P.wide, 1, 3); P.flow = clamp(P.flow, 1, 60)
  P.lh = clamp(P.lh, 0.06, P.tip * 0.8); P.lw = clamp(P.lw, P.tip, P.tip * P.wide); P.speed = clamp(P.speed, 5, 200); P.floor = clamp(Math.round(P.floor), 0, 12); P.brim = clamp(Math.round(P.brim), 0, 20)
  P.nozzle = clamp(P.nozzle, 180, 270); P.bed = clamp(P.bed, 0, 90)
  const def = defaultDesign()
  if (!(P.printer in PRINTERS)) P.printer = def.print.printer
  if (!['PLA', 'PETG', 'TPU'].includes(P.material)) P.material = 'PLA'
  if (typeof raw.print?.flow !== 'number') P.flow = heat(P.printer, P.material).flow // saved before the limit could be changed
  P.machines = {}
  for (const [k, v] of Object.entries(raw.print?.machines ?? {})) {
    const m = /^(\w+)\.(?:(tip)|(wide)|(PLA|PETG|TPU)\.flow)$/.exec(k)
    if (m && m[1] in PRINTERS && typeof v === 'number' && Number.isFinite(v)) P.machines[k] = m[2] ? clamp(v, 0.2, 1.2) : m[3] ? clamp(v, 1, 3) : clamp(v, 1, 60)
  }
  if (!STITCHES.some(s => s[0] === d.stitch.type)) d.stitch.type = 'bead'
  if (!PATTERNS.some(s => s[0] === d.pattern.type)) d.pattern.type = 'all'
  if (!PATTERNS.some(s => s[0] === d.pattern.also)) d.pattern.also = 'none'
  if (!['add', 'cut', 'swap'].includes(d.pattern.how)) d.pattern.how = 'cut'
  d.pattern.stretch = clamp(d.pattern.stretch, 0.25, 4)
  if (!['solid', 'stripes', 'duet', 'blend', 'mosaic', 'sunset'].includes(d.color.mode)) d.color.mode = 'solid'
  const slot = (x: any) => clamp(Math.round(Number(x) || 0), 0, 3)
  d.color.a = slot(d.color.a); d.color.b = slot(d.color.b)
  if (Array.isArray(raw.color?.palette) && raw.color.palette.length === 4 && raw.color.palette.every((c: any) => /^#[0-9a-f]{6}$/i.test(c))) d.color.palette = [...raw.color.palette]
  if (Array.isArray(raw.color?.stripes) && raw.color.stripes.length) d.color.stripes = raw.color.stripes.slice(0, 24).map((s: any) => ({ slot: slot(s?.slot), h: clamp(Number(s?.h) || 5, 0.5, 200) }))
  if (Array.isArray(raw.bands)) d.bands = raw.bands.slice(0, 24).map((b: any, id: number) => ({
    id, from: clamp(Number(b?.from) || 0, 0, 1), to: clamp(Number(b?.to) || 0, 0, 1), size: clamp(Number(b?.size ?? 1) || 0, 0, 3),
    type: STITCHES.some(s => s[0] === b?.type) ? b.type : null, slot: b?.slot == null ? null : slot(b.slot),
  }))
  d.pattern.paint = unpack(raw.pattern?.paint, PAINT * PAINT)
  const m = raw.pattern?.image
  if (m && m.w > 0 && m.h > 0 && m.w * m.h <= 262144) { const data = unpack(m.data, m.w * m.h); if (data) d.pattern.image = { w: m.w, h: m.h, data } }
  return d
}
