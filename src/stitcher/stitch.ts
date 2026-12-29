import { MATERIALS, type Material, baseOf, labelOf } from '../engine/materials.ts'
import { heatOn } from '../engine/printers.ts'
import { type Job, type Loaded, type Machine, type Printed, writeGcode } from '../engine/gcode.ts'
import { TRAVEL, beadArea, cooled } from '../engine/bead.ts'
import type { Pack, Path, Version } from './pack.ts'
import { HEAT, type StitchPrinter } from './printers.ts'

export interface Choice {
  printer: StitchPrinter; material: Material; nozzle: number; bed: number
  /** The place of each design colour, 0..3, and the filament in each place. Colours that share a place print as one. */
  at: number[]; loaded: string[]; /** The filament in each place where that is not `material`. */ types: (Material | null)[]
  shift: [number, number]
}
export interface Plan { job: Job; path: Printed; code: Machine; grams: number[]; changes: number; tower: boolean; /** The piece and its tower on the bed, mm. */ box: number[]; reach: number; stops: string[] }

/** The path as this printer needs it: colours that share a place joined, and no purge tower where nothing is purged. */
export function suit(p: Path, at: number[], multi: boolean): { path: Path; changes: number; used: number[] } {
  const as = at.map(a => at.indexOf(a)), L = p.layerSlot.length, layerSlot = p.layerSlot.map(s => as[s]); let changes = 0
  for (let j = 1; j < L; j++) if (layerSlot[j] !== layerSlot[j - 1]) changes++
  const used = [...new Set(layerSlot)].sort(), keep = multi && changes > 0, n = p.flow.length
  let k = 0; const pos = new Float32Array(3 * n), meta = new Uint16Array(4 * n), flow = new Float32Array(n), layerStart = new Uint32Array(L + 1)
  for (let j = 0; j < L; j++) {
    for (let i = p.layerStart[j]; i < p.layerStart[j + 1]; i++) {
      if (!keep && p.meta[4 * i + 1] === 65535) continue
      pos.set(p.pos.subarray(3 * i, 3 * i + 3), 3 * k); meta.set(p.meta.subarray(4 * i, 4 * i + 4), 4 * k); if (meta[4 * k + 2] !== TRAVEL) meta[4 * k + 2] = as[meta[4 * k + 2]]
      flow[k++] = p.flow[i]
    }
    layerStart[j + 1] = k
  }
  return { path: { pos: pos.slice(0, 3 * k), meta: meta.slice(0, 4 * k), flow: flow.slice(0, k), layerStart, layerTop: p.layerTop, layerSlot }, changes, used }
}
export type Suited = ReturnType<typeof suit> & { box: number[]; reach: number; top: number; tower: boolean; long: number[]; travel: number }
/** Size and length of a path. Slow enough to do once and keep. */
export function measure(s: ReturnType<typeof suit>): Suited {
  const { pos, meta, flow } = s.path, box = [Infinity, Infinity, -Infinity, -Infinity], long = [0, 0, 0, 0, 0, 0]; let reach = 0, top = 0, travel = 0, tower = false
  for (let i = 0; i < flow.length; i++) {
    const x = pos[3 * i], y = pos[3 * i + 1]; box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); top = Math.max(top, pos[3 * i + 2])
    if (meta[4 * i + 1] === 65535) tower = true; else reach = Math.max(reach, Math.hypot(x, y))
    if (i + 1 === flow.length) break
    const l = Math.hypot(pos[3 * i + 3] - x, pos[3 * i + 4] - y, pos[3 * i + 5] - pos[3 * i + 2]), slot = meta[4 * i + 2]
    if (slot === TRAVEL) travel += l / 300 + 0.3; else { long[slot] += l * flow[i]; long[4] += l; long[5] += l * Math.max(1, flow[i]) }
  }
  return { ...s, box, reach, top, tower, long, travel }
}

/** How far the piece can move from the middle of the bed: left, right, front, back. Null if it does not fit. */
export function room(v: Version, s: Suited, pr: StitchPrinter): [number, number, number, number] | null {
  const [w, d] = pr.bed, wide = s.box[2] - s.box[0] + v.lw, deep = s.box[3] - s.box[1] + v.lw, x = (w - wide) / 2 - 4, back = (d - deep) / 2 - 4, front = pr.front - (d - deep) / 2
  return x < 0 || back < front ? null : [-x, x, front, back]
}
/** Only filaments the seller allows, and that stick to the main one. */
export const mixes = (v: Version, main: Material) => v.materials.filter(m => baseOf(m) === baseOf(main))
export const typeAt = (v: Version, c: Pick<Choice, 'printer' | 'material' | 'types'>, place: number): Material => { const t = c.printer.multi && c.types[place]; return t && mixes(v, c.material).includes(t) ? t : c.material }
export function plan(pack: Pack, v: Version, s: Suited, c: Choice): Plan {
  const pr = c.printer, tip = pr.tips.includes(v.tip) ? v.tip : pr.tips[0], { printer, code } = pr.fitted(tip), type = (place: number) => typeAt(v, c, place)
  // shortcut: a 0.2 nozzle melts about 2 mm3/s whatever the printer, use each profile's own number if such small nozzles sell
  const flowOf = (m: Material) => { const { flow } = heatOn(pr.heat, m); return v.tip < 0.3 ? Math.min(2, flow) : flow }
  const area = beadArea(v.lw, v.lh), kinds = s.used.map(i => type(c.at[i])), speed = Math.min(pr.speed, v.steady, ...kinds.map(m => Math.min(flowOf(m) / area, MATERIALS[m].top)))
  const { top } = s, layers = s.path.layerTop.length
  const spools = [0, 1, 2, 3].map((i): Loaded => { const m = type(c.at[i]); return { type: m, ...MATERIALS[m], ...(m === c.material ? { nozzle: c.nozzle } : heatOn(pr.heat, m)), bed: c.bed, flow: flowOf(m), at: c.at[i], color: c.loaded[c.at[i]].toUpperCase() } })
  // every place once: the ones left over go to the colours that do not print
  const free = [0, 1, 2, 3].filter(a => !s.used.some(i => spools[i].at === a)); spools.forEach((x, i) => { if (!s.used.includes(i)) { x.at = free.shift()!; x.color = c.loaded[x.at].toUpperCase(); x.type = type(x.at) } })
  const seconds = (s.travel + s.long[5] / cooled(speed, s.long[4] / layers)) * 1.12 + s.changes * pr.changeSeconds + 300, stops: string[] = []
  const [w, d, h] = printer.bed, [ox, oy] = printer.origin, box = s.box.map((b, i) => b + (i % 2 ? oy + d / 2 - (s.box[1] + s.box[3]) / 2 + c.shift[1] : ox + w / 2 - (s.box[0] + s.box[2]) / 2 + c.shift[0]))
  const fits = room(v, s, pr), out = (k: number, low: number, high: number) => c.shift[k] < low - 0.01 || c.shift[k] > high + 0.01
  if (!pr.tips.includes(v.tip)) stops.push(`No ${v.tip} mm nozzle for the ${pr.name}.`)
  if (!fits) stops.push(`Too wide for the ${pr.name}. Its bed is ${Math.floor(w)} × ${Math.floor(d)} mm.`)
  else if (out(0, fits[0], fits[1]) || out(1, fits[2], fits[3])) stops.push('Too close to the edge of the bed.')
  else if (hits(s.path.pos, box, s.box, printer.ban)) stops.push('Too close to the front left corner, where the printer cuts filament.')
  if (top > h - 4) stops.push(`Too tall for the ${pr.name}. Its limit is ${Math.floor(h - 4)} mm.`)
  if (!pr.multi && s.changes > 12) stops.push(`${s.changes} colour changes by hand are too many. Print it in one colour.`)
  const heat = HEAT[c.material]; if (!(c.nozzle >= heat.nozzle[0] && c.nozzle <= heat.nozzle[1] && c.bed >= heat.bed[0] && c.bed <= heat.bed[1])) stops.push(`This heat is not safe for ${labelOf(c.material)}.`)
  return {
    job: { name: pack.name, printer, tip: v.tip, lw: v.lw, lh: v.lh, spools, apart: v.apart, shift: c.shift }, code, box, reach: s.reach, stops, changes: s.changes, tower: s.tower, grams: s.long.slice(0, 4).map((l, i) => (l * area * spools[i].density * spools[i].ratio) / 1000),
    path: { ...s.path, stats: { box: s.box as [number, number, number, number], speed, layers, seconds, top } },
  }
}
function hits(pos: Float32Array, box: number[], from: number[], ban?: [number, number]) {
  if (!ban || box[0] >= ban[0] + 1 || box[1] >= ban[1] + 1) return false
  const dx = box[0] - from[0], dy = box[1] - from[1]
  for (let i = 0; i < pos.length; i += 3) if (pos[i] + dx < ban[0] + 1 && pos[i + 1] + dy < ban[1] + 1) return true
  return false
}
export function stitch(p: Plan): string { if (p.stops.length) throw new Error(p.stops[0]); return writeGcode(p.job, p.path, p.code) }

const n = (v: number) => String(Math.round(v * 100) / 100)
/** Printer, design, nozzle, layer, then the rest: what people look for when they pick a file at the printer. */
export const nameOf = (pack: Pack, v: Version, c: Choice, used: number[]) =>
  [c.printer.name, pack.name, `${n(v.tip)} nozzle`, `${n(v.lh)} layer`, `${Math.round(v.tall)}mm`, [...new Set(used.map(i => labelOf(typeAt(v, c, c.at[i]))))].join(' and ').replaceAll('/', ' '), ...(new Set(pack.versions.map(x => x.part)).size > 1 ? [v.part] : [])].join('-').replace(/[\\/:*?"<>|]/g, '') + (c.printer.flavor === 'bambu' ? '.gcode.3mf' : '.gcode')
