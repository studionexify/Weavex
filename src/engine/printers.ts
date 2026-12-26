import { type Material, type Print, type PrinterId, MATERIALS } from './design.ts'

export interface Printer {
  name: string; note: string
  /** Usable width, depth and height in mm, and where the bed starts. */
  bed: [number, number, number]; origin: [number, number]
  slots: number
  /** Changes colour by itself. */
  multi: boolean
  /** Rough seconds per colour change. U1: 5 s swap plus priming (reviews measure about 10). Bambu: an estimate. */
  changeSeconds: number
  flavor: 'bambu' | 'klipper'
  modelId: string
  retract: number; toolRetract: number
  /** Filament left in the nozzle that a colour change has to push out, mm3. 0 where each colour has its own nozzle. */
  flush: number
  /** mm round the purge tower. */
  towerBrim: number
  bedType: string
  /** mm/s2 after the first layer. */
  accel: number
  /** Nozzle, bed and flow limit, from the owner's own sliced files. Others use MATERIALS. */
  heat: Partial<Record<Material, [number, number, number]>>
}
export const heat = (id: PrinterId, m: Material) => { const x = MATERIALS[m], [nozzle, bed, flow] = PRINTERS[id].heat[m] ?? [x.nozzle, x.bed, x.maxFlow]; return { nozzle, bed, flow } }
/** Where colour i sits, which filament it is, and that filament's heat and flow. */
export function spool(p: Print, i: number) {
  const own = PRINTERS[p.printer].multi, type = (own && p.types[i]) || p.material
  const set = type === p.material ? { nozzle: p.nozzle, bed: p.bed, flow: p.flow } : { ...heat(p.printer, type), flow: p.machines[`${p.printer}.${type}.flow`] ?? heat(p.printer, type).flow }
  return { at: own ? p.at[i] : i, type, ...MATERIALS[type], ...set }
}
/** A line that suits this nozzle. */
export const line = (tip: number) => ({ tip, lw: Math.round(tip * 150) / 100, lh: Math.round(tip * 75) / 100 })
/** Everything that changes with the printer or filament, with the limits the user set for that printer. */
export function setup(p: Print, printer: PrinterId, material: Material): Partial<Print> {
  const usual = heat(printer, material), tip = p.machines[`${printer}.tip`] ?? 0.4, wide = p.machines[`${printer}.wide`] ?? 2
  return { printer, material, ...usual, flow: p.machines[`${printer}.${material}.flow`] ?? usual.flow, wide, ...(tip === p.tip ? { lw: Math.min(p.lw, Math.round(tip * wide * 100) / 100) } : line(tip)) }
}
/** Sizes, heat and G-code match cubes sliced by the owner in BambuStudio and Snapmaker Orca (December 2026). */
export const PRINTERS: Record<PrinterId, Printer> = {
  u1: { name: 'Snapmaker U1', note: 'Four toolheads. Best for two-tone pieces.', bed: [270, 270, 270], origin: [0.5, 1], slots: 4, multi: true, changeSeconds: 10, flavor: 'klipper', modelId: 'Snapmaker U1', retract: 1.5, toolRetract: 10, flush: 0, towerBrim: 5, bedType: 'Textured PEI Plate', accel: 3000, heat: { PLA: [220, 65, 12] } },
  a1: { name: 'Bambu A1', note: 'Good for stripes. Each change flushes filament.', bed: [256, 256, 256], origin: [0, 0], slots: 4, multi: true, changeSeconds: 90, flavor: 'bambu', modelId: 'N2S', retract: 0.8, toolRetract: 2, flush: 92, towerBrim: 3, bedType: 'Textured PEI Plate', accel: 3000, heat: { PLA: [220, 65, 12], PETG: [255, 80, 8] } },
  p1s: { name: 'Bambu P1S', note: 'Good for stripes. Each change flushes filament.', bed: [256, 256, 250], origin: [0, 0], slots: 4, multi: true, changeSeconds: 100, flavor: 'bambu', modelId: 'C12', retract: 0.8, toolRetract: 2, flush: 107, towerBrim: 3, bedType: 'Textured PEI Plate', accel: 3000, heat: { PLA: [220, 55, 12], PETG: [255, 70, 12] } },
  n4m: { name: 'Neptune 4 Max', note: 'Big single-colour pieces, up to 476 mm tall.', bed: [420, 420, 480], origin: [0, 0], slots: 4, multi: false, changeSeconds: 180, flavor: 'klipper', modelId: 'Elegoo Neptune 4 Max', retract: 0.7, toolRetract: 0.7, flush: 0, towerBrim: 0, bedType: 'High Temp Plate', accel: 2000, heat: { PLA: [210, 60, 15] } },
}
