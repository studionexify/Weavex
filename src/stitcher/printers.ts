import { KINDS, MATERIALS, type Material, baseOf } from '../engine/materials.ts'
import type { Machine } from '../engine/gcode.ts'
import type { Printer } from '../engine/printers.ts'
import data from './machines.json' with { type: 'json' }

export type StitchPrinter = Printer & { id: string; group: string; tested: boolean; tips: number[]; /** Strip at the front where the printer draws its own lines, mm. */ front: number; /** For one nozzle size. */ fitted: (tip: number) => { printer: Printer; code: Machine } }
type Heat = Partial<Record<Material, [number, number, number]>>
const A1: Heat = { PLA: [220, 65, 12], PETG: [255, 80, 8], Silk: [230, 65, 7.5], TPU: [228, 40, 3] }, P1: Heat = { PLA: [220, 55, 12], PETG: [255, 70, 12], Silk: [230, 55, 7.5], TPU: [228, 40, 3] }, N4: Heat = { PLA: [210, 60, 15], PETG: [240, 70, 9], Silk: [230, 60, 7.5], TPU: [228, 40, 3] }

const bambu = (heat: Heat, flush: number, front: number) => ({ group: 'Bambu Lab', multi: true, changeSeconds: 95, flavor: 'bambu' as const, flush, speed: 200, travel: 500, towerBrim: 6, bedType: 'Textured PEI Plate', accel: 3000, heat, front })
const neptune = { group: 'Elegoo', multi: false, changeSeconds: 180, flavor: 'klipper' as const, flush: 0, speed: 120, travel: 300, towerBrim: 0, bedType: 'High Temp Plate', accel: 2000, heat: N4, front: 4 }
const LIST: [keyof typeof data.machines, string, boolean, Omit<typeof neptune, 'flavor' | 'heat'> & { flavor: Printer['flavor']; heat: Heat }][] = [
  ['a1', 'Bambu A1', true, bambu(A1, 92, 4)], ['a1m', 'Bambu A1 mini', false, bambu(A1, 92, 4)], ['p1s', 'Bambu P1S', true, bambu(P1, 107, 14)], ['p1p', 'Bambu P1P', false, bambu(P1, 107, 14)], ['x1c', 'Bambu X1 Carbon', false, bambu(P1, 107, 14)],
  ['u1', 'Snapmaker U1', true, { group: 'Snapmaker', multi: true, changeSeconds: 10, flavor: 'klipper', flush: 0, speed: 200, travel: 500, towerBrim: 6, bedType: 'Textured PEI Plate', accel: 3000, heat: { PLA: [220, 65, 12], PETG: [245, 75, 9], Silk: [230, 65, 10], TPU: [228, 40, 3] }, front: 5 }],
  ['n4', 'Elegoo Neptune 4', false, neptune], ['n4pro', 'Elegoo Neptune 4 Pro', false, neptune], ['n4plus', 'Elegoo Neptune 4 Plus', false, neptune], ['n4m', 'Elegoo Neptune 4 Max', true, neptune],
]
/** The owner's four printers and close relatives. Sizes, limits and code come from OrcaSlicer (see machines.json and NOTICE.md), heat from the owner's own sliced files where there are any. */
export const PRINTERS: StitchPrinter[] = LIST.map(([id, name, tested, rest]) => {
  const m = data.machines[id] as { modelId: string; origin: number[]; bed: number[]; ban?: number[]; starts: string[]; tips: Record<string, { start: number; retract: number; toolRetract: number }>; change: string; end: string; layer?: string }
  const printer: Printer = { ...rest, name, note: '', bed: m.bed as Printer['bed'], origin: m.origin as Printer['origin'], ban: m.ban as Printer['ban'], slots: rest.multi ? 4 : 1, modelId: m.modelId, prime: 20, retract: 0, toolRetract: 0 }
  return { ...printer, id, group: rest.group, tested, front: rest.front, tips: Object.keys(m.tips).map(Number), fitted: tip => { const t = m.tips[tip.toFixed(1)]; return { printer: { ...printer, retract: t.retract, toolRetract: t.toolRetract }, code: { start: m.starts[t.start], change: m.change, end: m.end, layer: m.layer } } } }
})

/** Safe heat for each filament: lowest, highest. The bed too. */
const BEDS = { PLA: [40, 70], PETG: [60, 90], TPU: [25, 60] } as const
export const HEAT = Object.fromEntries(KINDS.map(m => [m, { nozzle: [MATERIALS[m].coolest, MATERIALS[m].hottest], bed: BEDS[baseOf(m)] }])) as unknown as Record<Material, { nozzle: [number, number]; bed: [number, number] }>
