import { type Version, encode } from '../stitcher/pack.ts'
import { seat } from './candle.ts'
import { type Design, type Material, FLAME_SAFE } from './design.ts'
import { liner } from './glass.ts'
import { crown } from './lamp.ts'
import { join, makePart } from './path.ts'
import { line } from './printers.ts'
import { pieces } from './trophy.ts'

/** What goes into a design package for Nexify Stitcher. */

/** Nozzles that every printer in the Stitcher can take, and layer heights that suit them. */
export const LAYERS: [tip: number, lh: number[]][] = [[0.4, [0.2, 0.25, 0.3]], [0.6, [0.3, 0.4, 0.45]], [0.8, [0.4, 0.5, 0.6]]]
export const SIZES = [0.75, 1, 1.25, 1.5]
/** A piece made to fit something real keeps its size. */
export const fixed = (d: Design) => d.glass.on || !!d.candle || !!d.lamp
export const allowed = (d: Design): Material[] => d.candle?.flame ? FLAME_SAFE : ['PLA', 'PETG', 'TPU']

/** The same design k times as big: more stitches, each as big as before. */
export function resized(d: Design, k: number): Design {
  if (k === 1) return d
  const S = d.shape, T = d.stitch, of = <K extends string>(o: Record<K, number>, keys: K[]) => Object.fromEntries(keys.map(x => [x, o[x] * k]))
  return {
    ...d,
    shape: { ...S, ...of(S, ['height', 'width', 'ribDepth', 'puffOut']), parts: S.parts.map(p => ({ ...p, ...of(p, ['size', 'out', 'step']) })), trophy: S.trophy && { ...S.trophy, ...of(S.trophy, ['w', 'h']) } },
    // these are counted in stitches, so they grow along with the number around
    stitch: { ...T, count: Math.max(8, Math.round(T.count * k)), ...of(T, ['sway', 'cross', 'stream']) },
  }
}
/** The same design for another nozzle and layer height. A stitch keeps its height in mm, so it takes more or fewer layers. */
export function layered(d: Design, tip: number, lh: number): Design {
  const P = d.print; if (tip === P.tip && lh === P.lh) return d
  return { ...d, stitch: { ...d.stitch, tall: Math.max(1, Math.round((d.stitch.tall * P.lh) / lh)) }, print: { ...P, tip, lh, lw: tip === P.tip ? P.lw : line(tip).lw } }
}
/** Every piece of a design that prints by itself. */
export function partsOf(d: Design): [string, Design][] {
  const two = pieces(d), ring = d.candle?.seat ? seat(d, d.candle) : null
  return [...(two ? [['Body', two.body], ['Top', two.top]] as [string, Design][] : [['Piece', d]] as [string, Design][]),
    ...(d.glass.on ? [['Container', liner(d)]] as [string, Design][] : []), ...(ring ? [['Seat ring', ring]] as [string, Design][] : []), ...(d.lamp ? [['Crown', crown(d, d.lamp)]] as [string, Design][] : [])]
}

export interface Wish { layers: [tip: number, lh: number][]; sizes: number[]; materials: Material[] }
export type Order = Omit<Version, 'steady' | 'floor' | 'block'> & { design: Design }
export const orders = (d: Design, w: Wish): Order[] => w.sizes.flatMap(k => w.layers.flatMap(([tip, lh]) => {
  const whole = resized(d, k), made = layered(whole, tip, lh)
  return partsOf(made).map(([part, x]) => ({
    design: x, part, tall: Math.round(whole.shape.height), wide: Math.round(whole.shape.width), tip: x.print.tip, lh: x.print.lh, lw: x.print.lw, materials: w.materials, speed: x.print.speed, extra: x.stitch.extra, apart: x.shape.necks > 1 || x.shape.legs > 1,
    file: `${part} ${Math.round(whole.shape.height)}mm ${tip} nozzle ${lh} layer.nexify`.toLowerCase().replaceAll(' ', '-'),
  }))
}))

/** Makes one version. The path is drawn for a printer that changes colour by itself, with its purge tower, which the Stitcher leaves out for the others. Throws where the design cannot be printed at all. */
export function build({ design: d }: Order): { bytes: Uint8Array; steady: number; floor: number; block: number } {
  const at = { ...d, print: { ...d.print, printer: 'u1', speed: 1e4, flow: 1e6, types: d.print.types.map(() => null) } } satisfies Design, part = makePart(at), path = join(at, [part])
  const no = path.stats.warnings.find(w => w.level === 'stop' && !w.printer); if (no) throw new Error(no.text)
  return { bytes: encode(path), steady: path.stats.speed, floor: part.facts.floor, block: part.facts.block }
}
