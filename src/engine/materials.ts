import type { Material } from './design.ts'

export const MATERIALS: Record<Material, { nozzle: number; bed: number; density: number; maxFlow: number; fan: number; tg: number; hottest: number }> = {
  PLA: { nozzle: 220, bed: 60, density: 1.24, maxFlow: 12, fan: 255, tg: 45, hottest: 240 },
  // shiny PLA melts slower and needs more heat, or its layers do not hold on to each other. From the slicers' own silk profiles.
  Silk: { nozzle: 230, bed: 60, density: 1.32, maxFlow: 7.5, fan: 255, tg: 45, hottest: 240 },
  PETG: { nozzle: 245, bed: 75, density: 1.27, maxFlow: 9, fan: 110, tg: 70, hottest: 270 },
  TPU: { nozzle: 228, bed: 40, density: 1.21, maxFlow: 3, fan: 200, tg: 30, hottest: 250 },
}
export const KINDS = Object.keys(MATERIALS) as Material[]
/** What a printer calls this filament. */
export const plain = (m: Material) => (m === 'Silk' ? 'PLA' : m)
