import { type Color, type Design, type Pattern, type PatternType, type PuffType, type Shape, type Stitch, PUFFS, defaultDesign, presetShape } from '../engine/design.ts'
import { type Motif, story } from './pictures.ts'

interface Look { label: string; shape: Shape; stitch: Partial<Stitch>; pattern: Partial<Pattern>; color: Partial<Color>; cast?: Motif[] }
const on = (preset: string, more: Partial<Shape> = {}): Shape => ({ ...presetShape(preset), ...more })
const puffy = (preset: string, puff: PuffType, more: Partial<Shape> = {}): Shape => ({ ...presetShape(preset), puff, ...PUFFS[puff].set, ...more })
const pal = (a: string, b: string, c = '#2b2b30', d = '#e8b84a') => ({ palette: [a, b, c, d] })
const one = (c: string): Partial<Color> => ({ mode: 'solid', a: 0, ...pal(c, '#f3ead2') })
const two = (a: string, b: string): Partial<Color> => ({ mode: 'duet', a: 0, b: 1, ...pal(a, b) })
const melt = (...p: string[]): Partial<Color> => ({ mode: 'sunset', palette: p })
const bars = (p: string[], h: number[]): Partial<Color> => ({ mode: 'stripes', palette: p, stripes: h.map((h, i) => ({ slot: i % 4, h })) })

/** Fine upright ribs that follow every raised form. */
const ribs = (label: string, shape: Shape, color: Partial<Color>, more: Partial<Stitch> = {}): Look => ({ label, shape, color, pattern: { type: 'all' }, stitch: { type: 'wave', count: Math.round(shape.width * 1.32), out: 1.4, width: 0.6, tall: 1, every: 1, drift: 0, ...more } })
/** Two colours in smooth lines that swell where they come out. */
const lines = (label: string, shape: Shape, type: PatternType, size: number, stretch: number, a: string, b: string, more: Partial<Pattern> = {}): Look => ({ label, shape, color: two(a, b), stitch: { type: 'line', count: 160, tall: 1, drift: 0, extra: 0.6 }, pattern: { type, size, stretch, density: 0.5, ...more } })
/** Two colours that both bead, in straight columns. */
const knit = (label: string, shape: Shape, type: PatternType, size: number, a: string, b: string, more: Partial<Pattern> = {}): Look => ({ label, shape, color: two(a, b), stitch: { type: 'bead', count: 144, out: 1.1, width: 0.9, tall: 1, drift: 0, both: true }, pattern: { type, size, density: 0.5, ...more } })
const folk = (label: string, shape: Shape, cast: Motif[], edge: PatternType, a: string, b: string): Look => ({ ...knit(label, shape, 'image', 4, a, b, { also: edge, how: 'edge', edge: 0.15 }), cast })
/** Loose stitches in one or more colours. */
const yarn = (label: string, shape: Shape, stitch: Partial<Stitch>, color: Partial<Color>, pattern: Partial<Pattern> = { type: 'all' }): Look => ({ label, shape, color, pattern, stitch: { every: 1, tall: 2, ...stitch } })

const lamp = on('lantern', { height: 180, width: 112 }), tube = on('cylinder', { height: 180, width: 90 })
/** Finished starting points. Each one opens as a normal design with every slider free. */
export const LOOK_GROUPS: { label: string; items: Look[] }[] = [
  { label: 'Shaded lines', items: [
    lines('Cloud lines', lamp, 'clouds', 11, 0.32, '#1f3f6e', '#efe8dc'), lines('Ikat lamp', on('lantern', { height: 185, width: 115 }), 'ikat', 20, 0.6, '#1d5a45', '#efe6d3'),
    lines('Smoke', on('moonjar'), 'smoke', 14, 0.7, '#33343b', '#ece7de'), lines('Dunes', on('bulb'), 'dunes', 13, 0.7, '#c9713f', '#f6e3c5'), lines('Lagoon', on('egg'), 'water', 12, 0.6, '#0f6b78', '#e6f1ea'),
    lines('Walnut', on('jar'), 'wood', 16, 1.6, '#5b3421', '#d9b384'), lines('Northern light', on('reed', { width: 75 }), 'aurora', 12, 1, '#1d7a63', '#1b2347'), lines('Contour map', on('pebble', { height: 120 }), 'contours', 12, 0.8, '#8a4b2c', '#f1e4cd'),
    lines('Soft rain', on('classic'), 'rain', 8, 1.4, '#46628a', '#eef0ee'), lines('Agate', on('teardrop'), 'agate', 9, 0.8, '#7b2f4b', '#f3dccf'), lines('Silk', on('amphora'), 'silk', 12, 1, '#a3364f', '#f6d9c8'),
    lines('Morning mist', on('goblet'), 'mist', 10, 0.5, '#6d8f86', '#f5efe2'), lines('Dashes', on('planter'), 'dashes', 8, 1, '#2b2b30', '#efe9dd'), lines('Marbled bowl', on('bowl'), 'marble', 9, 1, '#274b7a', '#f4efe6'),
    lines('Tide', on('gourd'), 'tide', 12, 0.8, '#1c4f86', '#d9ecef'), lines('Quilted clouds', puffy('lantern', 'quilt', { height: 160 }), 'clouds', 9, 0.6, '#b8452f', '#f4e4cf') ] },
  { label: 'Raised forms', items: [
    ribs('Pillow braid', puffy('cylinder', 'pillows', { height: 150, width: 100 }), one('#6f5bd6')), ribs('Bubble belts', puffy('cylinder', 'belts', { height: 125, width: 95 }), one('#e23fb4')),
    ribs('Drops', puffy('cylinder', 'drops', { height: 150, width: 100 }), one('#4a37c9')), ribs('Capsules', puffy('cylinder', 'capsules', { height: 150, width: 100 }), one('#1f4fe0')),
    ribs('Skull', puffy('totem', 'skull', { puffAt: 0.79, puffSize: 1.05 }), one('#d83a9c')), ribs('Face', puffy('egg', 'face', { height: 170, width: 125, puffAt: 0.52, puffSize: 1.2 }), one('#c98a5e')),
    ribs('Woven pot', puffy('planter', 'weave'), one('#c9a36a')), ribs('Artichoke', puffy('gourd', 'petals', { height: 170, width: 100 }), melt('#22403a', '#4f7a6b', '#94b49f', '#e8efd8')),
    ribs('Coral reef', puffy('moonjar', 'pebbles', { height: 150 }), one('#ff6f59')), ribs('Pine cone', puffy('egg', 'leaves', { height: 160 }), one('#8a5a3b')), ribs('Thistle', puffy('bulb', 'spikes', { height: 160, width: 105 }), melt('#2f5d50', '#5a8f7b', '#a86bb8', '#e39ad0')),
    ribs('Sea waves', puffy('cylinder', 'waves', { height: 160, width: 100 }), one('#1597a5')), ribs('Honey pot', puffy('pot', 'hexes'), one('#eaa92b')), ribs('Rope vase', puffy('classic', 'rope', { puffTurn: 0.4 }), one('#e4d3b0')),
    ribs('Shell vase', puffy('amphora', 'shells', { height: 190 }), one('#f1b8a8')), ribs('Column stack', puffy('cylinder', 'columns', { height: 170, width: 95 }), one('#3f9b6c')) ] },
  { label: 'Folk and knit', items: [
    folk('Folk vase', on('jar'), ['person', 'heart', 'bird', 'squirrel', 'leaf'], 'lace', '#f4e6d2', '#d9343f'), folk('Forest', on('jar'), ['deer', 'tree', 'squirrel', 'leaf'], 'fern', '#f1ead6', '#2f5d43'),
    folk('Cat house', tube, ['cat', 'house', 'heart'], 'hounds', '#f6ead7', '#31456b'), folk('Garden', on('planter'), ['flower', 'bird', 'leaf'], 'crosses', '#fbeedd', '#c25b7c'),
    folk('Fish pond', on('moonjar'), ['fish', 'star', 'fish'], 'key', '#eef4f2', '#1c6b8c'), knit('Nordic', on('lantern'), 'nordic', 8, '#f4efe4', '#8f2430'), knit('Snowflake', on('bell'), 'snow', 8, '#ffffff', '#2c4f82', { also: 'crosses', how: 'edge', edge: 0.12 }),
    knit('Reindeer', tube, 'reindeer', 8, '#f5ecdc', '#7a2e2a', { also: 'nordic', how: 'edge', edge: 0.18 }), knit('Greek vase', on('amphora'), 'key', 8, '#23201f', '#d98a4a'), knit('Tulip field', on('tulip'), 'tulips', 8, '#d9343f', '#f7e9cf'),
    knit('Tartan', on('planter'), 'tartan', 8, '#23423b', '#c9343c'), knit('Houndstooth', on('cup', { height: 120, width: 95 }), 'hounds', 8, '#222226', '#f1ece2'), knit('Lace', on('classic'), 'lace', 8, '#ffffff', '#c98fa1'), knit('Folk hearts', on('bulb'), 'folkheart', 8, '#fff1e0', '#c7363f'),
    knit('Butterflies', on('goblet'), 'butterfly', 8, '#f7c948', '#33416b'), knit('Mushroom wood', on('urn'), 'shrooms', 8, '#f4e5cf', '#a63d2f') ] },
  { label: 'Geometric', items: [
    knit('Cubes', on('cylinder', { width: 100, height: 150 }), 'cubes', 9, '#2b4c7e', '#f2e9d8'), knit('Honeycomb', on('moonjar'), 'honeycomb', 8, '#e8a92e', '#5a3818', { density: 0.6 }), knit('Herringbone', on('column', { ribs: 0 }), 'herring', 9, '#7d8c84', '#f3eee2'),
    knit('Argyle', on('jar'), 'argyle', 9, '#355c4b', '#eedfc4'), knit('Maze', on('planter'), 'maze', 7, '#1e1e22', '#f2eee6', { density: 0.35 }), knit('Loops', on('egg'), 'loops', 8, '#e05a47', '#fdeedd', { density: 0.4 }), knit('Targets', on('lantern'), 'targets', 9, '#d94f2b', '#f6ead4'),
    knit('Triangles', on('gem', { height: 170 }), 'triangles', 8, '#2f6f8f', '#f4e7cf'), knit('Pinwheels', on('cup', { height: 130, width: 110 }), 'pinwheel', 10, '#c2477f', '#fbe9ef'), knit('Fans', on('gourd'), 'fans', 8, '#1f4e79', '#f0ece0'),
    knit('Ogee', on('classic'), 'ogee', 10, '#6b3a6e', '#f3dfc9'), knit('Diamond net', on('hourglass'), 'net', 9, '#d8b04c', '#27313f', { density: 0.35 }) ] },
  { label: 'Beads and loops', items: [
    yarn('Sage scatter', on('cylinder'), { type: 'bead', count: 64, out: 2, tall: 3, drift: 0.25 }, two('#5f8f7b', '#f3ead2'), { type: 'scatter', density: 0.5, fade: -0.75 }), yarn('Loop fringe', on('bell'), { type: 'loop', count: 70, out: 3.5, tall: 3, drift: 0.5, grow: 0.5 }, one('#e8b84a')),
    yarn('Chunky knit', on('pot'), { type: 'arch', count: 44, out: 3, tall: 5, slant: 1.2, flip: true, drift: 0 }, one('#d9c3a3')), yarn('Bead waves', on('jar'), { type: 'bead', count: 72, out: 2.6, tall: 2, drift: 0.5 }, one('#3f7f8c'), { type: 'ripples', size: 8, density: 0.55 }),
    yarn('Pearl net', on('teardrop'), { type: 'bead', count: 84, out: 2.4, tall: 2, drift: 0.5 }, one('#f0e6da'), { type: 'net', size: 9, density: 0.4 }), yarn('Sea urchin', on('pebble', { height: 110 }), { type: 'spike', count: 60, out: 4, tall: 2, drift: 0.5, swell: 0.6, swellCount: 2 }, one('#5a3d7a')),
    yarn('Moss', on('dome'), { type: 'loop', count: 90, out: 2.6, tall: 2, drift: 0.4, jitter: 0.7 }, one('#6f8f3f')), yarn('Blocks', on('tower'), { type: 'block', count: 48, out: 2.2, tall: 4, drift: 0.5 }, one('#c65f3c'), { type: 'checks', size: 4 }),
    yarn('Starry night', on('moonjar'), { type: 'bead', count: 100, out: 1.8, tall: 2, drift: 0.5 }, two('#f5d565', '#1f2a55'), { type: 'stars', size: 8, density: 0.4 }), yarn('Leopard', on('classic'), { type: 'bead', count: 110, out: 1.5, tall: 1, drift: 0.5 }, two('#2a211c', '#d9a45c'), { type: 'leopard', size: 7, density: 0.45 }),
    yarn('Terrazzo', on('planter'), { type: 'bead', count: 110, out: 1.4, tall: 1, drift: 0.5 }, two('#d98a7b', '#f3eee6'), { type: 'terrazzo', size: 6, density: 0.4 }), yarn('Vines', on('amphora'), { type: 'bead', count: 104, out: 1.7, tall: 1, drift: 0.5 }, two('#3c6b47', '#f3ecd9'), { type: 'vines', size: 7, density: 0.4 }) ] },
  { label: 'Stripes and melts', items: [
    yarn('Striped mushroom', on('mushroom'), { type: 'wave', count: 60, out: 2.2, tall: 3, drift: 0.5 }, bars(['#c9472f', '#f3ead2', '#e8b84a', '#5f8f7b'], [14, 5, 8, 5, 10])), yarn('Sunset', on('bottle'), { type: 'wave', count: 96, out: 1.4, tall: 1, drift: 0 }, melt('#f4b942', '#e4572e', '#a8285a', '#3d1e6d')),
    yarn('Beehive', on('beehive'), { type: 'bead', count: 90, out: 1.6, tall: 2, drift: 0.5 }, bars(['#e8a92e', '#5a3818', '#f4d27a', '#8a5a24'], [12, 12])), yarn('Candy twist', on('ribbon'), { type: 'wave', count: 110, out: 1.2, tall: 1, drift: 0 }, bars(['#f6eef0', '#e23f66', '#f6eef0', '#f5a3b5'], [9, 9, 9, 9])),
    yarn('Deep sea', on('shellform'), { type: 'wave', count: 120, out: 1.2, tall: 1, drift: 0 }, melt('#0d2f4f', '#1c6f8c', '#5fb8b0', '#e9f3dc')), yarn('Pagoda', on('pagoda'), { type: 'zigzag', count: 110, out: 1.6, tall: 2, drift: 0.5 }, bars(['#b8322a', '#2a2a2e', '#d8b04c', '#7a1f1c'], [36, 6])),
    yarn('Cactus', on('cactus'), { type: 'spike', count: 66, out: 2.4, tall: 2, drift: 0, alt: 0.6 }, melt('#2f5d43', '#4d8a5c', '#7fb06a', '#e8c46a')), yarn('Totem stripes', on('stack'), { type: 'wave', count: 100, out: 1.3, tall: 1, drift: 0 }, bars(['#e07a3f', '#fdf1e1', '#30546b', '#f4b942'], [20, 18, 20, 18])) ] },
  { label: 'Necks and legs', items: [
    ribs('Two necks', on('twins'), one('#c96f4a')), ribs('Tripod', on('tripod'), one('#3b5b7a')), ribs('Three necks', on('trio'), melt('#7a2e3a', '#c9472f', '#f2b8a0', '#fdf1e1')), ribs('Five necks', on('candelabra'), one('#6f8f3f')),
    ribs('Four legs', on('stool'), one('#e8b84a')), ribs('Walker', on('walker'), one('#8d6bb8')), lines('Shaded twins', on('twins'), 'clouds', 12, 0.5, '#2f5d50', '#efe6d3'), lines('Striped tripod', on('tripod'), 'waves', 12, 0.7, '#b8452f', '#f4e4cf') ] },
]

/** Printer settings are kept. */
export function openLook(l: Look, now: Design): Design {
  const d = defaultDesign()
  const next: Design = { ...d, name: l.label, shape: l.shape, stitch: { ...d.stitch, ...l.stitch }, pattern: { ...d.pattern, fade: 0, ...l.pattern }, color: { ...d.color, ...l.color }, print: now.print }
  if (l.cast) next.pattern.image = story(l.cast, next)
  // thick lines need wider gaps
  next.stitch.count = Math.min(next.stitch.count, Math.floor((Math.PI * l.shape.width) / (now.print.lw * (l.stitch.type === 'line' ? 1.6 : 2.6))))
  if (l.stitch.type === 'line') next.stitch.out = Math.round(now.print.lw * 7) / 10
  return next
}
