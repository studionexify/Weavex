import { type Color, type Design, type Pattern, type PuffType, type Shape, type Stitch, PUFFS, defaultDesign, presetShape } from '../engine/design.ts'
import { story } from './pictures.ts'

interface Look { label: string; shape: Shape; stitch: Partial<Stitch>; pattern?: Partial<Pattern>; color: Partial<Color>; picture?: boolean }
const puffy = (preset: string, puff: PuffType, more: Partial<Shape>): Shape => ({ ...presetShape(preset), puff, ...PUFFS[puff].set, ...more })
/** Fine upright ribs that follow every raised form. */
const ribs = (count: number): Partial<Stitch> => ({ type: 'wave', count, out: 1.4, width: 0.6, tall: 1, every: 1, drift: 0 })
const one = (c: string): Partial<Color> => ({ mode: 'solid', a: 0, palette: [c, '#f3ead2', '#2b2b30', '#e8b84a'] })
const two = (a: string, b: string): Partial<Color> => ({ mode: 'duet', a: 0, b: 1, palette: [a, b, '#2b2b30', '#e8b84a'] })
const all: Partial<Pattern> = { type: 'all' }

/** Finished starting points. Each one opens as a normal design with every slider free. */
export const LOOKS: Look[] = [
  { label: 'Folk vase', shape: presetShape('jar'), stitch: { type: 'bead', count: 144, out: 1.1, width: 0.9, tall: 1, drift: 0, both: true }, pattern: { type: 'image', size: 4, also: 'lace', how: 'edge', edge: 0.16 }, color: two('#f4e6d2', '#d9343f'), picture: true },
  { label: 'Cloud lines', shape: { ...presetShape('lantern'), height: 180 }, stitch: { type: 'line', count: 160, out: 0.45, tall: 1, drift: 0 }, pattern: { type: 'clouds', size: 13, stretch: 0.45, density: 0.5, fade: 0 }, color: two('#1f3f6e', '#efe8dc') },
  { label: 'Ikat lamp', shape: { ...presetShape('lantern'), height: 185, width: 115 }, stitch: { type: 'line', count: 160, out: 0.45, tall: 1, drift: 0 }, pattern: { type: 'ikat', size: 20, stretch: 0.6, density: 0.5, fade: 0 }, color: two('#1d5a45', '#efe6d3') },
  { label: 'Pillow braid', shape: puffy('cylinder', 'pillows', { height: 150, width: 100 }), stitch: ribs(132), pattern: all, color: one('#6f5bd6') },
  { label: 'Bubble belts', shape: puffy('cylinder', 'belts', { height: 125, width: 95 }), stitch: ribs(128), pattern: all, color: one('#e23fb4') },
  { label: 'Drops', shape: puffy('cylinder', 'drops', { height: 150, width: 100 }), stitch: ribs(132), pattern: all, color: one('#4a37c9') },
  { label: 'Capsules', shape: puffy('cylinder', 'capsules', { height: 150, width: 100 }), stitch: ribs(132), pattern: all, color: one('#1f4fe0') },
  { label: 'Skull', shape: puffy('totem', 'skull', { puffAt: 0.79, puffSize: 1.05 }), stitch: ribs(128), pattern: all, color: one('#d83a9c') },
  { label: 'Face', shape: puffy('egg', 'face', { height: 170, width: 125, puffAt: 0.52, puffSize: 1.2 }), stitch: ribs(140), pattern: all, color: one('#c98a5e') },
  { label: 'Woven pot', shape: puffy('planter', 'weave', {}), stitch: ribs(150), pattern: all, color: one('#c9a36a') },
  { label: 'Artichoke', shape: puffy('gourd', 'petals', { height: 170, width: 100 }), stitch: ribs(120), pattern: all, color: { mode: 'sunset', palette: ['#22403a', '#4f7a6b', '#94b49f', '#e8efd8'] } },
  { label: 'Quilted clouds', shape: puffy('lantern', 'quilt', { height: 160 }), stitch: { type: 'line', count: 160, out: 0.45, tall: 1, drift: 0 }, pattern: { type: 'clouds', size: 9, stretch: 0.6, density: 0.5, fade: 0 }, color: two('#b8452f', '#f4e4cf') },
]

/** Printer settings are kept. */
export function openLook(l: Look, now: Design): Design {
  const d = defaultDesign()
  const next: Design = { ...d, name: l.label, shape: l.shape, stitch: { ...d.stitch, ...l.stitch }, pattern: { ...d.pattern, fade: 0, ...l.pattern }, color: { ...d.color, ...l.color }, print: now.print }
  if (l.picture) next.pattern.image = story(['person', 'heart', 'bird', 'squirrel', 'leaf'], next)
  // thick lines need wider gaps
  next.stitch.count = Math.min(next.stitch.count, Math.floor((Math.PI * l.shape.width) / (now.print.lw * (l.stitch.type === 'line' ? 1.6 : 2.6))))
  if (l.stitch.type === 'line') next.stitch.out = Math.round(now.print.lw * 7) / 10
  return next
}
