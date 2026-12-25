import type { PrinterId } from '../engine/design.ts'
import type { Machine } from '../engine/gcode.ts'

const files = import.meta.glob('./*.gcode', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
export const machine = (id: PrinterId): Machine =>
  ({ start: files[`./${id}.start.gcode`], change: files[`./${id}.change.gcode`], end: files[`./${id}.end.gcode`] })
