import { type Band, type Design, defaultDesign, presetShape } from './design.ts'
import { newPart } from './parts.ts'
import { PRINTERS, line } from './printers.ts'

/** Zones from the foot up, in mm, each with its own kind of work. A stitch size of 0 leaves a smooth wall. */
export const ZONES: { to: number; type: Band['type']; size: number; shows: string }[] = [
  { to: 5.5, type: 'plain', size: 0, shows: 'smooth wall, where each ring starts and ends' },
  { to: 11, type: 'bead', size: 1, shows: 'beads that come and go' },
  { to: 16, type: 'loop', size: 1.3, shows: 'loops that reach out over nothing' },
  { to: 24.5, type: 'plain', size: 0, shows: 'leaning wall with raised leaves' },
  { to: 31, type: 'zigzag', size: 0.9, shows: 'sharp corners, and rings of a second colour' },
  { to: 34, type: 'plain', size: 0, shows: 'neck and rim' },
]

// shortcut: TPU takes about an hour, and a 0.2 nozzle three quarters of one
/** One small piece with every kind of work the engines do, to print in under half an hour and photograph. It uses the printer, filaments and nozzle that are set. */
export function testPiece(now: Design): Design {
  const d = defaultDesign(), p = now.print, pr = PRINTERS[p.printer], tall = ZONES[ZONES.length - 1].to, shape = presetShape('cylinder'), thread = line(p.tip)
  const a = now.color.a, b = now.color.b === a ? (a + 1) % 4 : now.color.b
  const bands: Band[] = ZONES.map((z, i) => ({ id: i + 1, from: i ? ZONES[i - 1].to / tall : 0, to: z.to / tall, type: z.type, size: z.size, slot: null })), top = bands[4]
  // colour changes cost seconds with a nozzle for each colour, and minutes with one for all
  const rings = !pr.multi ? 0 : pr.flush ? 1 : 4, step = pr.flush ? 0 : 2 * thread.lh
  for (let i = 0; i < rings; i++) { const from = (26.5 + i * step) / tall; bands.push({ ...top, id: 10 + i, from, to: from + (pr.flush ? 2.4 : thread.lh * 0.98) / tall, slot: b }) }
  return {
    ...d, name: 'Weavex test',
    shape: { ...shape, height: tall, width: 48, pts: [0.88, 0.86, 0.86, 0.9, 1, 0.9, 0.82], parts: [{ ...newPart('gem', 0.1, 20.5 / tall), around: 9, size: 9, out: 2.4 }] },
    stitch: { ...d.stitch, count: 35, out: 1.2, width: 0.8, tall: 2, every: 1, drift: 0.5, sway: 1, lift: 0.6, liftCount: 3 },
    pattern: { ...d.pattern, type: 'checks', size: 5, fade: 0 }, color: { ...now.color, mode: 'solid', a, b }, bands,
    // a second ring inside shows how rings join, unless that would take more than half an hour
    print: { ...p, ...thread, loops: p.tip > 0.4 || p.flow < (pr.flush ? 11 : 10) ? 1 : 2, floor: 4, brim: 0, tower: true },
  }
}
