import type { Design, Print, PrinterId } from './design.ts'
import { type Material, MATERIALS } from './materials.ts'

export interface Printer {
  name: string; note: string
  /** Usable width, depth and height in mm, and where the bed starts. */
  bed: [number, number, number]; origin: [number, number]
  /** A corner at the origin where nothing may print: the cutter of some Bambu printers. */
  ban?: [number, number]
  slots: number
  /** Changes colour by itself. */
  multi: boolean
  /** Rough seconds per colour change. U1: 5 s swap plus priming (reviews measure about 10). Bambu: an estimate. */
  changeSeconds: number
  flavor: 'bambu' | 'klipper'
  modelId: string
  retract: number; toolRetract: number
  /** Normal print speed, mm/s: the outer wall speed of the owner's sliced files. */
  speed: number
  /** mm/s when not printing. */
  travel: number
  /** Filament left in the nozzle that a colour change has to push out, mm3. 0 where each colour has its own nozzle. */
  flush: number
  /** Filament a new colour prints on the purge tower first, mm3. The slicers never go below 15 and use 45 unless told otherwise. */
  prime: number
  /** mm round the purge tower. */
  towerBrim: number
  bedType: string
  /** mm/s2 after the first layer. */
  accel: number
  /** Nozzle, bed and flow limit, from the owner's own sliced files. Others use MATERIALS. */
  heat: Partial<Record<Material, [number, number, number]>>
}
export function heatOn(own: Printer['heat'], m: Material) {
  const x: (typeof MATERIALS)[Material] & { as?: string } = MATERIALS[m]
  // a closed printer keeps its bed cooler for every filament of that kind
  const [nozzle, bed, flow] = own[m] ?? own[x.as as Material] ?? [x.nozzle, Math.min(x.bed, own[x.base]?.[1] ?? 99), x.maxFlow]
  return { nozzle, bed, flow }
}
export const heat = (id: PrinterId, m: Material) => heatOn(PRINTERS[id].heat, m)
/** Where colour i sits, which filament it is, and that filament's heat and flow. */
export function spool(p: Print, i: number) {
  const own = PRINTERS[p.printer].multi, type = (own && p.types[i]) || p.material
  const set = type === p.material ? { nozzle: p.nozzle, bed: p.bed, flow: p.flow } : { ...heat(p.printer, type), flow: p.machines[`${p.printer}.${type}.flow`] ?? heat(p.printer, type).flow }
  return { at: own ? p.at[i] : i, type, ...MATERIALS[type], ...set }
}
/** A line that suits this nozzle. */
export const line = (tip: number) => ({ tip, lw: Math.round(tip * 150) / 100, lh: Math.round(tip * 75) / 100 })
/** The printer's normal speed, unless the user set another for it. */
export const speedOf = (p: Pick<Print, 'machines'>, printer: PrinterId) => p.machines[`${printer}.speed`] ?? PRINTERS[printer].speed
/** Everything that changes with the printer or filament, with the limits the user set for that printer. */
export function setup(p: Print, printer: PrinterId, material: Material): Partial<Print> {
  const usual = heat(printer, material), tip = p.machines[`${printer}.tip`] ?? 0.4, wide = p.machines[`${printer}.wide`] ?? 2
  return { printer, material, ...usual, speed: speedOf(p, printer), flow: p.machines[`${printer}.${material}.flow`] ?? usual.flow, wide, ...(tip === p.tip ? { lw: Math.min(p.lw, Math.round(tip * wide * 100) / 100) } : line(tip)) }
}
/** Sizes, heat and G-code match cubes sliced by the owner in BambuStudio and Snapmaker Orca (December 2026). */
export const PRINTERS: Record<PrinterId, Printer> = {
  u1: { name: 'Snapmaker U1', note: 'Four toolheads. Best for two-tone pieces.', bed: [270, 270, 270], origin: [0.5, 1], slots: 4, multi: true, changeSeconds: 10, flavor: 'klipper', modelId: 'Snapmaker U1', retract: 1.5, toolRetract: 10, flush: 0, speed: 200, travel: 500, prime: 20, towerBrim: 6, bedType: 'Textured PEI Plate', accel: 3000, heat: { PLA: [220, 65, 12], Silk: [230, 65, 10] } },
  a1: { name: 'Bambu A1', note: 'Good for stripes. Each change flushes filament.', bed: [256, 256, 256], origin: [0, 0], slots: 4, multi: true, changeSeconds: 90, flavor: 'bambu', modelId: 'N2S', retract: 0.8, toolRetract: 2, flush: 92, speed: 200, travel: 500, prime: 20, towerBrim: 6, bedType: 'Textured PEI Plate', accel: 3000, heat: { PLA: [220, 65, 12], PETG: [255, 80, 8], Silk: [230, 65, 7.5] } },
  p1s: { name: 'Bambu P1S', note: 'Good for stripes. Each change flushes filament.', bed: [256, 256, 250], origin: [0, 0], slots: 4, multi: true, changeSeconds: 100, flavor: 'bambu', modelId: 'C12', ban: [18, 28], retract: 0.8, toolRetract: 2, flush: 107, speed: 200, travel: 500, prime: 20, towerBrim: 6, bedType: 'Textured PEI Plate', accel: 3000, heat: { PLA: [220, 55, 12], PETG: [255, 70, 12], Silk: [230, 55, 7.5] } },
  n4m: { name: 'Neptune 4 Max', note: 'Big single-colour pieces, up to 476 mm tall.', bed: [420, 420, 480], origin: [0, 0], slots: 4, multi: false, changeSeconds: 180, flavor: 'klipper', modelId: 'Elegoo Neptune 4 Max', retract: 0.7, toolRetract: 0.7, flush: 0, speed: 120, travel: 300, prime: 20, towerBrim: 0, bedType: 'High Temp Plate', accel: 2000, heat: { PLA: [210, 60, 15] } },
}

/** Sets the filament of every colour. The heat settings are for `material`, so it stays one that is really printed. */
export function fill(p: Print, types: Material[], used: number[]): Partial<Print> {
  const now = used.map(i => types[i]), main = !now.length || now.includes(p.material) ? p.material : now[0]
  return { ...(main !== p.material && setup(p, p.printer, main)), types: types.map(t => (t === main ? null : t)) }
}

/** A filament loaded in the printer. */
export interface Spool { color: string; type: Material }
/** What sits in each place of the printer, going by the design. */
export const places = (d: Design): Spool[] => [0, 1, 2, 3].map(at => { const i = d.print.at.indexOf(at); return { color: d.color.palette[i].toLowerCase(), type: spool(d.print, i).type } })
/** Whether the design shows the colours that are loaded. */
export const inStep = (d: Design, loaded: Spool[]) => d.color.palette.every((c, i) => c.toLowerCase() === loaded[d.print.at[i]].color)
/** The design in the colours that are loaded, each kept in its place. What the printer really lays down. */
export const dyed = (d: Design, loaded: Spool[]): Design => ({ ...d, color: { ...d.color, palette: d.print.at.map(p => loaded[p].color) } })
/** Gives every colour the filament type of its place, and leaves the colours alone. */
export function wear(d: Design, loaded: Spool[]): Design {
  const types = d.print.at.map(p => loaded[p].type)
  return types.every((t, i) => t === spool(d.print, i).type) ? d : { ...d, print: { ...d.print, ...fill(d.print, types, usedBy(d)) } }
}
/** The colours a design prints with. */
export function usedBy({ color: c, bands }: Design) {
  const striped = c.mode === 'stripes' || c.mode === 'mosaic'
  return [...new Set([...(c.mode === 'sunset' ? [0, 1, 2, 3] : c.mode === 'solid' ? [c.a] : c.mode === 'stripes' ? [] : c.mode === 'mosaic' ? [c.b] : [c.a, c.b]), ...(striped ? c.stripes.map(s => s.slot) : []), ...bands.flatMap(b => b.slot ?? [])])]
}

/** OKLab, where equal steps look equally different. */
function lab(hex: string) {
  const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })
  const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0815 * b), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b)
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s]
}
/** The design in the loaded filaments: each colour goes to the place whose filament looks most like it, no place twice. */
export function match(d: Design, loaded: Spool[]): Design {
  const c = d.color, used = usedBy(d)
  const want = c.palette.map(lab), have = loaded.map(s => lab(s.color))
  const off = want.map((w, i) => have.map(h => w.reduce((t, x, k) => t + (x - h[k]) ** 2, 0) * (used.includes(i) ? 1 : 0.001)))
  let at = d.print.at, least = Infinity
  for (let n = 0; n < 256; n++) {
    const q = [n & 3, (n >> 2) & 3, (n >> 4) & 3, n >> 6]; if (new Set(q).size < 4) continue
    const sum = q.reduce((t, place, i) => t + off[i][place], 0); if (sum < least) { least = sum; at = q }
  }
  return { ...d, color: { ...c, palette: at.map(p => loaded[p].color) }, print: { ...d.print, ...fill(d.print, at.map(p => loaded[p].type), used), at } }
}
