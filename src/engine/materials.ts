/** What the plastic is made of. It decides what sticks to what, how it is cooled and what a printer calls it. */
export type Base = 'PLA' | 'PETG' | 'TPU'
interface Filament {
  label: string; group: string; base: Base
  /** Usual heat, and the lowest and highest nozzle heat that is safe. */
  nozzle: number; bed: number; coolest: number; hottest: number
  /** Most plastic a second, mm3, and the fastest its maker prints it, mm/s. */
  maxFlow: number; top: number
  density: number; fan: number; tg: number
  /** Share of the plastic a line would take by its size: it spreads when it is pressed down, so a little less is enough. */
  ratio: number
  /** Same plastic as this one, so it takes that one's numbers on each printer. */
  as?: string
  /** Grains in it wear a brass nozzle out, or block a nozzle finer than 0.4 mm. */
  hard?: true; grains?: true
}
const pla = { group: 'Special PLA', base: 'PLA' as const, nozzle: 220, bed: 60, coolest: 190, hottest: 240, maxFlow: 12, top: 200, density: 1.24, fan: 255, tg: 45, ratio: 0.98 }
// shiny PLA melts slower and needs more heat, or its layers do not hold on to each other. Flow from the slicers' own silk profiles.
const silk = { ...pla, group: 'Silk PLA', nozzle: 230, coolest: 210, maxFlow: 7.5, top: 100, density: 1.32 }
const petg = { group: 'PETG', base: 'PETG' as const, nozzle: 245, bed: 75, coolest: 220, hottest: 270, maxFlow: 9, top: 300, density: 1.27, fan: 110, tg: 70, ratio: 0.95 }
const filaments = <K extends string>(all: Record<K, Filament>) => all
/**
 * Every filament on offer. Heat, speed and wear are what Numakers says of each (product pages and slicer profiles, December 2026).
 * Flow is theirs up to 15 mm3/s, which keeps a visible wall clean. Where they give none it is the slicers' number for that kind.
 * The names of the keys are in saved designs and packages, so they stay.
 */
export const MATERIALS = filaments({
  PLA: { ...pla, label: 'PLA', group: 'PLA' },
  PLAplus: { ...pla, label: 'PLA+', group: 'PLA', ratio: 1, maxFlow: 15, top: 250, density: 1.25 },
  Matte: { ...pla, label: 'PLA Matte', group: 'PLA', maxFlow: 15, top: 250, density: 1.32 },
  Silk: { ...silk, label: 'PLA Silk' },
  TriSilk: { ...silk, label: 'Dual/Tri-Color Silk', as: 'Silk' },
  Rainbow: { ...silk, label: 'PLA Silk Rainbow', as: 'Silk' },
  Metallic: { ...pla, label: 'PLA Metallic', top: 150, density: 1.25 },
  Starlight: { ...pla, label: 'PLA Starlight', top: 150, density: 1.26, hard: true, grains: true },
  Glow: { ...pla, label: 'PLA Glow in the Dark', density: 1.26, hard: true, grains: true },
  Stone: { ...pla, label: 'PLA Stone', density: 1.22, hard: true, grains: true },
  Wood: { ...pla, label: 'PLA Wood', nozzle: 215, coolest: 205, maxFlow: 10, density: 1.21, grains: true },
  PETG: { ...petg, label: 'PETG' },
  PETGHS: { ...petg, label: 'PETG-HS', nozzle: 250, bed: 70, maxFlow: 15, density: 1.28 },
  PETGClear: { ...petg, label: 'PETG Translucent', bed: 70, maxFlow: 8, density: 1.25, fan: 90 },
  PETGCF: { ...petg, label: 'PETG-CF', nozzle: 250, bed: 70, coolest: 230, maxFlow: 11.5, top: 150, density: 1.25, fan: 90, hard: true, grains: true },
  TPU: { label: 'TPU', group: 'Flexible', base: 'TPU', nozzle: 228, bed: 40, coolest: 200, hottest: 250, maxFlow: 3, top: 50, density: 1.21, fan: 200, tg: 30, ratio: 1 },
})
export type Material = keyof typeof MATERIALS
export const KINDS = Object.keys(MATERIALS) as Material[]
export const labelOf = (m: Material) => MATERIALS[m].label
export const baseOf = (m: Material): Base => MATERIALS[m].base
/** For a list to pick from. */
export const REELS = KINDS.map(id => ({ id, label: labelOf(id), group: MATERIALS[id].group }))
/** What a printer calls this filament. */
export const plain = (m: Material) => (m === 'PETGCF' ? 'PETG-CF' : baseOf(m))
