import type { PrinterId } from './design.ts'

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
}
/** Sizes and G-code come from the vendor profiles in OrcaSlicer and BambuStudio (December 2026). */
export const PRINTERS: Record<PrinterId, Printer> = {
  u1: { name: 'Snapmaker U1', note: 'Four toolheads. Best for two-tone pieces.', bed: [270, 270, 270], origin: [0.5, 1], slots: 4, multi: true, changeSeconds: 10, flavor: 'klipper', modelId: 'Snapmaker U1', retract: 1.5, toolRetract: 10, bedType: 'Textured PEI Plate' },
  a1: { name: 'Bambu A1', note: 'Good for stripes. Each change flushes filament.', bed: [256, 256, 256], origin: [0, 0], slots: 4, multi: true, changeSeconds: 90, flavor: 'bambu', modelId: 'N2S', retract: 0.8, toolRetract: 2, bedType: 'Textured PEI Plate' },
  p1s: { name: 'Bambu P1S', note: 'Good for stripes. Each change flushes filament.', bed: [256, 256, 250], origin: [0, 0], slots: 4, multi: true, changeSeconds: 100, flavor: 'bambu', modelId: 'C12', retract: 0.8, toolRetract: 2, bedType: 'Textured PEI Plate' },
  n4m: { name: 'Neptune 4 Max', note: 'Big single-colour pieces, up to 476 mm tall.', bed: [420, 420, 480], origin: [3, 3], slots: 4, multi: false, changeSeconds: 180, flavor: 'klipper', modelId: 'Elegoo Neptune 4 Max', retract: 0.8, toolRetract: 0.8, bedType: 'Textured PEI Plate' },
}
