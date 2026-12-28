import type { Design } from './design.ts'
import { type Loaded, type Machine, writeGcode } from './gcode.ts'
import type { Toolpath } from './path.ts'
import { PRINTERS, spool } from './printers.ts'
import { fileName } from './project.ts'

export const spoolsIn = (d: Design): Loaded[] => [0, 1, 2, 3].map(i => ({ ...spool(d.print, i), color: d.color.palette[i].toUpperCase() }))
export function makeGcode(d: Design, path: Toolpath, tpl: Machine): string {
  const blocked = path.stats.warnings.find(w => w.level === 'stop')
  if (blocked) throw new Error(blocked.text)
  const { print: P, shape: S } = d
  return writeGcode({ name: fileName(d), printer: PRINTERS[P.printer], tip: P.tip, lw: P.lw, lh: P.lh, spools: spoolsIn(d), apart: S.necks > 1 || S.legs > 1, shift: [0, 0] }, path, tpl)
}
