import { type Band, type Design, defaultDesign, presetShape } from './design.ts'
import { newPart } from './parts.ts'
import { line } from './printers.ts'

/** Zones from the foot up, in mm, each with its own kind of work. A stitch size of 0 leaves a smooth wall. */
export const ZONES: { to: number; type: Band['type']; size: number; shows: string }[] = [
  { to: 5.5, type: 'plain', size: 0, shows: 'smooth wall: no ring may show where it starts' },
  { to: 11, type: 'bead', size: 1, shows: 'beads that come and go' },
  { to: 16, type: 'loop', size: 1.3, shows: 'loops that reach out over nothing' },
  { to: 24.5, type: 'plain', size: 0, shows: 'leaning wall with raised gems' },
  { to: 31, type: 'zigzag', size: 0.9, shows: 'sharp corners' },
  { to: 34, type: 'plain', size: 0, shows: 'neck and rim' },
]

// shortcut: TPU takes about an hour, and a 0.2 nozzle three quarters of one
/** One small piece with every kind of work the engines do, to print in under half an hour and photograph. It uses the printer, filaments and nozzle that are set. */
export function testPiece(now: Design): Design {
  const d = defaultDesign(), p = now.print, tall = ZONES[ZONES.length - 1].to, shape = presetShape('cylinder'), thread = line(p.tip)
  const bands: Band[] = ZONES.map((z, i) => ({ id: i + 1, from: i ? ZONES[i - 1].to / tall : 0, to: z.to / tall, type: z.type, size: z.size, slot: null }))
  return {
    ...d, name: 'Weavex test', trial: true,
    shape: { ...shape, height: tall, width: 48, pts: [0.88, 0.86, 0.86, 0.9, 1, 0.9, 0.82], parts: [{ ...newPart('gem', 0.1, 20.5 / tall), around: 9, size: 9, out: 2.4 }] },
    stitch: { ...d.stitch, count: 35, out: 1.2, width: 0.8, tall: 2, every: 1, drift: 0.5, sway: 1, lift: 0.6, liftCount: 3 },
    pattern: { ...d.pattern, type: 'checks', size: 5, fade: 0 }, color: { ...now.color, mode: 'solid' }, bands,
    // One line from the floor to the rim, twice as wide as the nozzle, or narrower where that would take more than half an hour. With a second loop the nozzle has to go in and out once a layer, and every one of those joins leaves a mark on both sides of the wall.
    print: { ...p, ...thread, lw: Math.round(p.tip * Math.min(p.tip > 0.4 || p.flow < 11 ? 1.5 : 2, p.wide) * 100) / 100, loops: 1, floor: 5, // a fifth layer, as two do not close smoothly over the logo
      brim: 0, tower: true },
  }
}

const REACH = [2, 4, 6, 8, 10]
/** Stitches that reach out 2, 4, 6, 8 and 10 mm side by side, and raised forms that ask for 10 mm, to see on a real print where each one starts to droop. */
export function extremePiece(now: Design): Design {
  const d = testPiece(now), tall = 44, wide = 42, rows: [Band['type'], number][] = [['loop', 5], ['zigzag', 14], ['bead', 23]], w = 500, h = 440, data = new Uint8Array(w * h).fill(255)
  // a fifth of the way round for each reach, most of it stitched: the shade of the picture is how far out they go
  for (let y = 0; y < h; y++) { const z = tall - (y + 0.5) / 10; if (rows.some(r => z > r[1] && z < r[1] + 6.5)) for (let x = 0; x < w; x++) { const f = (x / w) * 5, k = Math.floor(f); if (f - k < 0.72) data[y * w + x] = Math.round((0.625 - 0.025 * REACH[k]) * 255) } }
  const from = [0, 12.75, 21.75, tall]
  return {
    ...d, name: 'Weavex extremes', shape: { ...d.shape, height: tall, width: wide, pts: d.shape.pts.map(() => 1), parts: (['horn', 'ball', 'cube', 'gem', 'leaf'] as const).map((kind, i) => ({ ...newPart(kind, (i + 0.36) / 5, (tall - 7.3) / tall), size: 13, out: 10 })) },
    stitch: { ...d.stitch, count: 29, out: 10, sway: 0, lift: 0 }, pattern: { ...d.pattern, type: 'image', density: 0.5, size: 4, image: { w, h, data } }, color: { ...d.color, mode: 'solid' },
    bands: rows.map(([type], i) => ({ id: i + 1, type, from: from[i] / tall, to: from[i + 1] / tall, size: 1, slot: null })),
  }
}

/** A plain round wall whose layers start to lean 10 mm up and lean more on every lap, to 75% thicker on one side and 75% thinner on the other at the rim.
 *  The rim comes out about 25 mm higher on one side, and the steepest the line climbs is about 28°, so the photo shows where the nozzle or its fan first touches the piece. A band of beads shows stitches on leaning layers. */
export function tiltPiece(now: Design): Design {
  const d = testPiece(now), tall = 44, from = 10
  const bands: Band[] = [[0, 20, 'plain', 0], [20, 28, 'bead', 1], [28, tall, 'plain', 0]].map(([a, b, type, size], i) => ({ id: i + 1, from: (a as number) / tall, to: (b as number) / tall, type: type as Band['type'], size: size as number, slot: null }))
  return { ...d, name: 'Weavex non-planar', shape: { ...d.shape, height: tall, width: 48, pts: d.shape.pts.map(() => 1), parts: [] }, bands, tilt: { from, ramp: tall - from, most: 0.75 } }
}
