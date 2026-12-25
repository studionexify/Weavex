import { type Material, type PrinterId, MATERIALS } from './design.ts'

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
  bedType: string
  /** mm/s2 after the first layer. */
  accel: number
  /** Nozzle and bed, from the owner's own sliced files. Others use MATERIALS. */
  heat: Partial<Record<Material, [number, number]>>
}
export const heat = (id: PrinterId, m: Material) => { const [nozzle, bed] = PRINTERS[id].heat[m] ?? [MATERIALS[m].nozzle, MATERIALS[m].bed]; return { nozzle, bed } }
/** Sizes, heat and G-code match cubes sliced by the owner in BambuStudio and Snapmaker Orca (December 2026). */
export const PRINTERS: Record<PrinterId, Printer> = {
  u1: { name: 'Snapmaker U1', note: 'Four toolheads. Best for two-tone pieces.', bed: [270, 270, 270], origin: [0.5, 1], slots: 4, multi: true, changeSeconds: 10, flavor: 'klipper', modelId: 'Snapmaker U1', retract: 1.5, toolRetract: 10, bedType: 'Textured PEI Plate', accel: 3000, heat: { PLA: [220, 65] } },
  a1: { name: 'Bambu A1', note: 'Good for stripes. Each change flushes filament.', bed: [256, 256, 256], origin: [0, 0], slots: 4, multi: true, changeSeconds: 90, flavor: 'bambu', modelId: 'N2S', retract: 0.8, toolRetract: 2, bedType: 'Textured PEI Plate', accel: 3000, heat: { PLA: [220, 65], PETG: [255, 80] } },
  p1s: { name: 'Bambu P1S', note: 'Good for stripes. Each change flushes filament.', bed: [256, 256, 250], origin: [0, 0], slots: 4, multi: true, changeSeconds: 100, flavor: 'bambu', modelId: 'C12', retract: 0.8, toolRetract: 2, bedType: 'Textured PEI Plate', accel: 3000, heat: { PLA: [220, 55], PETG: [255, 70] } },
  n4m: { name: 'Neptune 4 Max', note: 'Big single-colour pieces, up to 476 mm tall.', bed: [420, 420, 480], origin: [0, 0], slots: 4, multi: false, changeSeconds: 180, flavor: 'klipper', modelId: 'Elegoo Neptune 4 Max', retract: 0.7, toolRetract: 0.7, bedType: 'High Temp Plate', accel: 2000, heat: { PLA: [210, 60] } },
}
