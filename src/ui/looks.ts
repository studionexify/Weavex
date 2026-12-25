import { type Color, type Design, type Pattern, type PatternType, type PuffType, type Shape, type Stitch, PUFFS, defaultDesign, presetShape } from '../engine/design.ts'
import { fitGlass } from '../engine/glass.ts'
import { type Motif, story } from './pictures.ts'

interface Look { label: string; shape: Shape; stitch: Partial<Stitch>; pattern: Partial<Pattern>; color: Partial<Color>; cast?: Motif[]; glass?: true }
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
/** Upright cords with a different colour on each side, so the piece changes as you walk round it. */
const cords = (label: string, shape: Shape, a: string, b: string, more: Partial<Stitch> = {}): Look => ({ label, shape, color: two(a, b), pattern: { type: 'all' }, stitch: { type: 'wave', count: Math.round(shape.width * 0.5), out: 1.8, width: 0.6, tall: 1, drift: 0, both: true, sides: 0.45, ...more } })
/** One whole-wall stitch whose columns travel: crossing, combed, bunched. */
const moves = (label: string, shape: Shape, color: Partial<Color>, stitch: Partial<Stitch>): Look => ({ label, shape, color, pattern: { type: 'all' }, stitch: { type: 'wave', width: 0.6, every: 1, tall: 1, drift: 0, ...stitch } })
const glass = (l: Look): Look => ({ ...l, glass: true })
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
  { label: 'Crossing and moiré', items: [
    moves('Fishing net', tube, one('#2f6f8f'), { count: 60, out: 2, cross: 14 }), moves('Crossed reeds', on('classic'), one('#c9a052'), { count: 54, out: 2.2, cross: 9 }), moves('Basket cross', on('planter'), one('#a8693c'), { type: 'bead', count: 64, out: 2.2, cross: 16 }), moves('Double helix', on('spindle'), two('#e8734a', '#2f4f7f'), { count: 48, out: 2, cross: 12 }),
    moves('Criss cross pavilion', on('pavilion'), two('#f0e6d2', '#8a3f5c'), { count: 60, out: 1.8, cross: 10 }), moves('Lattice lantern', on('lantern'), one('#f2c879'), { type: 'spike', count: 50, out: 2.4, cross: 18 }), moves('Moiré column', tube, one('#e9e6df'), { count: 84, out: 2.2, moire: 8 }), moves('Moiré egg', on('egg'), one('#d98a7b'), { count: 80, out: 2.2, moire: 6 }),
    moves('Moiré flame', on('swan'), melt('#5a1a2a', '#c23b2a', '#f08a3c', '#f8d98a'), { count: 72, out: 2.2, moire: 5, cross: 2 }), moves('Interference', on('monolith'), two('#1f2a44', '#e8dcc4'), { count: 72, out: 2, moire: 9 }), moves('Radio waves', on('hourglass'), two('#2a9d8f', '#f4a261'), { count: 70, out: 2, moire: 6, cross: 3 }), moves('Phase garden', on('lotus'), one('#7fa36b'), { count: 88, out: 1.8, moire: 8, cross: 4 }) ] },
  { label: 'Combed and flowing', items: [
    moves('Combed hair', on('classic'), one('#8a5a3c'), { count: 80, out: 1.8, stream: 2.4, streamCount: 4, streamUp: 1 }), moves('Zen garden', on('moonjar'), one('#e6dcc8'), { count: 96, out: 1.6, stream: 1.9, streamCount: 6, streamUp: 1.5 }), moves('Owl eyes', on('egg'), one('#b98a4a'), { count: 90, out: 1.8, stream: 4, streamCount: 6, streamUp: 2.5 }), moves('Willow', on('swan'), one('#6f9a5a'), { count: 72, out: 1.8, stream: 2.8, streamCount: 3, streamUp: 1.25, sway: 2 }),
    moves('Wind over dunes', on('pebble', { height: 110 }), melt('#c98a4a', '#e0b070', '#f0d4a0', '#faf0dc'), { count: 100, out: 1.6, stream: 3, streamCount: 4, streamUp: 1.5 }), moves('River delta', on('jar'), two('#2f7f9f', '#dfeee8'), { count: 72, out: 1.8, both: true, sides: 0.45, stream: 1.7, streamCount: 5, streamUp: 1.5 }), moves('Mermaid', on('trumpet'), two('#1fa08f', '#7a4fa0'), { count: 64, out: 1.8, both: true, sides: 0.45, stream: 1.9, streamCount: 4, streamUp: 2 }),
    moves('Driftwood', on('spindle'), one('#9a8a78'), { type: 'pulse', count: 34, out: 2, stream: 2.5, streamCount: 3, streamUp: 1.75 }), moves('Curtain', tube, one('#b03a4a'), { count: 60, out: 2.6, stream: 1.2, streamCount: 6, streamUp: 0.5 }), moves('Magnet lines', on('diamond'), one('#3a4a6a'), { count: 84, out: 1.6, stream: 2.5, streamCount: 4, streamUp: 1 }) ] },
  { label: 'Bunches and quilts', items: [
    moves('Tufted chair', on('pot'), one('#8a2f3f'), { count: 100, out: 3.4, bunch: 1, bunchCount: 9, bunchTurn: 0.35, bunchBoth: true }), moves('Quilted lamp', on('dome'), one('#f3dfb8'), { count: 130, out: 3, bunch: 0.95, bunchCount: 12, bunchTurn: 0.25, bunchBoth: true }), moves('Harlequin', on('jar'), two('#e0483a', '#f0d27a'), { count: 80, out: 2.6, both: true, sides: 0.4, bunch: 0.9, bunchCount: 7, bunchTurn: 0.6, bunchBoth: true }), moves('Pineapple', on('egg', { height: 165 }), melt('#7a5a1f', '#d89a2a', '#f0c040', '#6f9a3a'), { count: 90, out: 3.2, bunch: 1, bunchCount: 8, bunchTurn: 0.6, bunchBoth: true }),
    moves('Spiral shell', on('teardrop'), one('#f0c9b0'), { count: 84, out: 3.2, bunch: 1, bunchCount: 5, bunchTurn: 0.8 }), moves('Barber pole', tube, two('#c22f3b', '#f6efe6'), { count: 76, out: 2.6, both: true, sides: 0.4, bunch: 0.9, bunchCount: 4, bunchTurn: 1.2 }), moves('Whirl', on('goblet'), one('#4f8fb0'), { count: 84, out: 3, bunch: 1, bunchCount: 6, bunchTurn: -1 }), moves('Sheaves', on('hourglass'), one('#d8b45a'), { count: 80, out: 3.4, bunch: 1, bunchCount: 10 }),
    moves('Fish scale net', on('amphora'), one('#4a7f86'), { count: 72, out: 2.6, cross: 14, bunch: 0.7, bunchCount: 8, bunchTurn: 0.5, bunchBoth: true }), moves('Turning tide', on('bulb'), melt('#12304f', '#2f6f9f', '#8fc4d0', '#f2f4e8'), { count: 88, out: 2.6, moire: 5, bunch: 0.6, bunchCount: 5, bunchTurn: 0.7 }) ] },
  { label: 'Looped and looping', items: [
    moves('Keyhole lace', on('cylinder', { height: 160, width: 95 }), one('#f1ebe0'), { type: 'keyhole', count: 48, out: 3.6 }), moves('Mushroom gills', on('mushroom'), one('#c47a5a'), { type: 'keyhole', count: 72, out: 3.4, tall: 2, drift: 0.5 }), moves('Figure eights', on('jar'), one('#5f7f9f'), { type: 'eight', count: 44, out: 3.8 }), moves('Chain mail', on('gourd'), one('#8f959c'), { type: 'eight', count: 48, out: 3.6, tall: 2, drift: 0.5 }),
    moves('Breaking waves', on('bowl', { height: 95 }), melt('#0f3a5f', '#2f7fa8', '#9fd4dc', '#f7faf5'), { type: 'hook', count: 60, out: 3.4 }), moves('Rolling surf', on('classic'), two('#f2f5f2', '#2a6f97'), { type: 'hook', count: 48, out: 3, both: true, sides: 0.5 }), moves('Laurel', on('urn'), one('#5f7f45'), { type: 'leaf', count: 60, out: 3.8, tall: 2, drift: 0.5 }), moves('Leaf spiral', on('spindle'), melt('#28452f', '#4f7f4a', '#a0b85a', '#e8d27a'), { type: 'leaf', count: 40, out: 3.6, tall: 1, sway: 3 }),
    moves('Crown jewels', on('goblet'), one('#d8a93a'), { type: 'crown', count: 36, out: 3 }), moves('Heartbeat', on('monolith'), one('#c4364a'), { type: 'pulse', count: 30, out: 3.2 }), moves('Sound wave', on('reed', { width: 72 }), melt('#2a1f4f', '#6a3fa0', '#d05a9f', '#f8b07a'), { type: 'pulse', count: 24, out: 3, swell: 0.7, swellCount: 5 }), moves('Coral crown', on('corolla'), one('#ef7f6a'), { type: 'crown', count: 40, out: 2.8, moire: 4 }) ] },
  { label: 'Two-sided colour', items: [
    glass(cords('Moss and plum', on('diamond', { twist: 55 }), '#4fae5a', '#7b3fa0', { type: 'bead', count: 48, out: 2, width: 0.9 })), glass(cords('Ruby and sky', on('diamond', { height: 180, width: 118, twist: -55 }), '#d8323f', '#2f7fd0', { type: 'bead', count: 46, out: 2, width: 0.9 })),
    glass(cords('Swaying reeds', on('classic', { height: 200 }), '#4f8a5b', '#e0843a', { count: 40, out: 2.4, sway: 3, swayCount: 1 })), cords('Sunset spindle', on('spindle', { twist: 70 }), '#f08a3c', '#6b3f8f', { count: 56 }),
    cords('Teal twist', on('obelisk', { twist: 100 }), '#1f8f95', '#1f4f9a', { count: 44 }), cords('Peacock', on('swan'), '#1d8a7a', '#5a3a9a', { sway: 4, swayCount: 1.5 }), cords('Rose and slate', on('monolith', { swing: 14, swingCount: 1.5 }), '#e28a96', '#3f4f60', { count: 48 }),
    cords('Citrus', on('lotus'), '#f0c437', '#dd5a35', { count: 80, out: 1.4 }), cords('Night and day', on('moonjar'), '#f3ead8', '#22283f', { count: 60, out: 2.2 }), cords('Copper river', on('corolla'), '#c9713c', '#1f5f63', { count: 66, sway: 2 }),
    cords('Pixel cords', tube, '#e4b33f', '#8a2f4f', { type: 'zigzag', count: 34, out: 2.6, width: 0.5 }), cords('Mint choc', on('gourd'), '#a9dcc3', '#5a3a2c', { sway: -4, swayCount: 2 }) ] },
  { label: 'Sculpted', items: [
    glass(ribs('Terracotta drape', puffy('spindle', 'drape', { height: 240, width: 105 }), one('#c4683f'), { out: 0.7 })), ribs('White drape', puffy('trumpet', 'drape', { width: 125, puffAround: 9 }), one('#f3f0ea'), { out: 0.7 }), ribs('Ink drape', puffy('swan', 'drape', { puffAround: 13, puffOut: 8 }), one('#26304a'), { out: 0.7 }),
    ribs('Orange grain', puffy('plinth', 'grain'), one('#e8742c'), { out: 0.6 }), ribs('Red grain', puffy('spindle', 'grain', { puffAround: 7, puffUp: 4, puffOut: 5 }), one('#b8272d'), { out: 0.6 }), ribs('Navy grain', puffy('monolith', 'grain', { puffAround: 12, puffUp: 7, puffOut: 3.5, puffSize: 1.3 }), one('#22345e'), { out: 0.6 }), ribs('White contours', puffy('plinth', 'grain', { puffAround: 12, puffUp: 6, puffSize: 1.5 }), one('#f4f2ec'), { out: 0.6 }),
    ribs('Coral pearls', puffy('classic', 'pearls', { puffTurn: 0.3 }), melt('#1f4a52', '#e2725b', '#ea8f73', '#f4b59a')), ribs('Pearl column', puffy('cylinder', 'pearls', { height: 190, width: 95, puffAround: 14, puffUp: 13 }), one('#efe9df')), ribs('Dragon scales', puffy('diamond', 'lozenge'), one('#2f7d6b'), { out: 0.7 }), ribs('Pangolin', puffy('egg', 'lozenge', { puffAround: 14, puffUp: 10, puffOut: 6 }), one('#8f6a4a'), { out: 0.7 }),
    ribs('Blue cushions', puffy('cylinder', 'cushions', { height: 170, width: 105 }), one('#8a9bb0')), ribs('Plaited lamp', puffy('lantern', 'plait', { height: 180, width: 115 }), one('#ead9b8')), ribs('Turning fins', puffy('hourglass', 'fins'), one('#d9a441')), ribs('Ruffled collar', puffy('cone', 'ruffles', { height: 170, width: 125 }), one('#f0d3cf'), { out: 0.7 }) ] },
  { label: 'Classical', items: [
    glass({ ...folk('Greek pavilion', on('pavilion'), ['lady', 'pillar', 'amphora', 'lyre'], 'key', '#b8322a', '#f4ead8'), pattern: { type: 'image', size: 4, density: 0.5, also: 'key', how: 'edge', edge: 0.12 } }), glass(folk('Muses', on('cylinder', { height: 210, width: 100 }), ['lady', 'lyre'], 'key', '#1f2a44', '#e9dcc0')),
    folk('Black figure', on('amphora', { height: 230, width: 135 }), ['horse', 'lady', 'amphora'], 'key', '#1f1b1a', '#c8693a'), folk('Red figure', on('urn', { height: 180, width: 145 }), ['lyre', 'palmette'], 'key', '#c8693a', '#1f1b1a'), folk('Palmettes', on('classic'), ['palmette'], 'waves', '#2f5f8f', '#f2ead9'),
    folk('Temple', on('jar', { height: 200, width: 105 }), ['pillar', 'palmette'], 'zigzag', '#7a5a2c', '#f2e6cc'), folk('Horses', on('moonjar', { width: 155 }), ['horse'], 'key', '#f0e4cf', '#7d2b25'), glass(folk('Delft pavilion', on('pavilion', { height: 200, width: 140 }), ['amphora', 'flower', 'palmette'], 'diamonds', '#2450a4', '#f2f4f7')) ] },
  { label: 'New stitches', items: [
    yarn('Curly lamb', on('egg'), { type: 'curl', count: 64, out: 4, tall: 2, drift: 0.5 }, one('#f3ecdf')), yarn('Astrakhan', on('cup', { height: 130, width: 100 }), { type: 'curl', count: 56, out: 3.6, tall: 3, drift: 0.5 }, one('#3a3536')), yarn('Fringe', on('cone'), { type: 'fringe', count: 40, out: 3.4, tall: 2, drift: 0.25 }, melt('#7a2e3a', '#c9472f', '#f2b8a0', '#fdf1e1')),
    yarn('Bat wings', on('hourglass'), { type: 'cup', count: 36, out: 4, tall: 1, drift: 0, width: 0.6 }, one('#3c3550')), yarn('Stepped tower', on('monolith'), { type: 'stair', count: 28, out: 3, tall: 1, drift: 0 }, one('#c9a36a')), yarn('Ziggurat', on('obelisk'), { type: 'stair', count: 32, out: 2.6, tall: 6, drift: 0.5 }, one('#b8603c')),
    yarn('Serpent', on('spindle'), { type: 'wave', count: 40, out: 2.6, tall: 1, drift: 0, sway: 5, swayCount: 2 }, one('#4d7a4a')), yarn('Seaweed', on('swan'), { type: 'cup', count: 34, out: 3, tall: 1, drift: 0, sway: 4, swayCount: 1.5 }, melt('#123c3a', '#1f6f5f', '#6fae7a', '#d8e0a0')), yarn('Twisted knit', on('plinth', { twist: 60 }), { type: 'wave', count: 96, out: 1.6, tall: 1, drift: 0, slant: 1, flip: true, both: true }, two('#d9762b', '#2a211c'), { type: 'cable', size: 10 }),
    yarn('Woven square', on('obelisk'), { type: 'bead', count: 100, out: 1.3, tall: 1, drift: 0, both: true }, two('#8a5a33', '#1f1c1b'), { type: 'weave2', size: 6 }) ] },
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
  const next: Design = { ...d, name: l.label, shape: l.shape, stitch: { ...d.stitch, ...l.stitch }, pattern: { ...d.pattern, fade: 0, ...l.pattern }, color: { ...d.color, ...l.color }, print: now.print, glass: { ...now.glass, on: false } }
  if (l.glass) next.glass = fitGlass(next)
  if (l.cast) next.pattern.image = story(l.cast, next)
  // thick lines need wider gaps
  next.stitch.count = Math.min(next.stitch.count, Math.floor((Math.PI * l.shape.width) / (now.print.lw * (l.stitch.type === 'line' ? 1.6 : 2.6))))
  if (l.stitch.type === 'line') next.stitch.out = Math.round(now.print.lw * 7) / 10
  return next
}
