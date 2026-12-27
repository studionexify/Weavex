import { type Design, type Lamp, type Mount, type Stage, clamp, defaultDesign, presetShape } from './design.ts'
import { outlines } from './shape.ts'

/** Nominal holder sizes in mm, from the Lumos holder library. Real parts vary by supplier, so every size can be changed. */
export const HOLDERS = {
  E27: { label: 'E27', skirt: 40, body: 40, length: 60, nipple: 10, cable: 10, bulbD: 60, bulbL: 85 },
  E14: { label: 'E14', skirt: 28, body: 28, length: 45, nipple: 10, cable: 10, bulbD: 35, bulbL: 75 },
  B22: { label: 'B22', skirt: 37, body: 36, length: 55, nipple: 10, cable: 10, bulbD: 60, bulbL: 85 },
} as const
export type HolderId = keyof typeof HOLDERS
export const MOUNTS: { id: Mount; label: string }[] = [
  { id: 'ring', label: 'Shade-ring clamp' }, { id: 'nipple', label: 'M10 nipple and nut' }, { id: 'snap', label: 'Snap cup' },
]
/** FDM fits, as in Lumos: holes come out this much small, and a press fit squeezes by this much. */
const HOLE = 0.2, SQUEEZE = 0.2
/** Air an LED bulb keeps from the weave. */
export const BULB_AIR = 10
const CUP = { wall: 3, tall: 16 }

const circle = (r: number, n = 96, x = 0, y = 0) => Float32Array.from({ length: 2 * n }, (_, i) => (i % 2 ? y + r * Math.sin((Math.PI * 2 * (i >> 1)) / n) : x + r * Math.cos((Math.PI * 2 * (i >> 1)) / n)))
/** A window between two spokes: the ring between r0 and r1 from angle a to b, its corners rounded off by the polygon's density. */
function window(r0: number, r1: number, a: number, b: number, n = 32) {
  const pts: number[] = []
  // the straight sides get points too, so anything placed by its distance to the outline (the logo) sees them
  const side = (t: number, from: number, to: number) => { for (let i = 1; i < 12; i++) { const r = from + ((to - from) * i) / 12; pts.push(r * Math.cos(t), r * Math.sin(t)) } }
  for (let i = 0; i <= n; i++) { const t = a + ((b - a) * i) / n; pts.push(r1 * Math.cos(t), r1 * Math.sin(t)) }
  side(b, r1, r0)
  for (let i = n; i >= 0; i--) { const t = a + ((b - a) * i) / n; pts.push(r0 * Math.cos(t), r0 * Math.sin(t)) }
  side(a, r0, r1)
  return Float32Array.from(pts)
}

/** The shade's inside, mm from the axis: narrowest at each height, from the foot up to z. */
function inside(d: Design, t: number) {
  const wall = d.print.lw / 2 + (d.print.loops - 1) * d.print.lw * 0.92
  let r = Infinity
  for (const o of outlines(d.shape, t, 120)) for (let k = 0; k < o.length; k += 2) r = Math.min(r, Math.hypot(o[k], o[k + 1]) - wall)
  return r
}

export type LampFit = { plate: number; rest: number; bulbRoom: number; ok: boolean; say: string[] }
/** How the crown plate meets this shade: it goes in from the open foot and rises until the narrowing top stops it, l.lip mm below the rim. The bulb hangs below it. */
export function lampFit(d: Design, l: Lamp): LampFit {
  const H = d.shape.height, rest = H - l.lip, at = (z: number) => inside(d, clamp(z, 0, H) / H)
  const R = at(rest) - 0.3, say: string[] = [], hole = holeOf(l)
  let below = Infinity, bulbRoom = Infinity
  const bulbFrom = rest - (l.mount === 'snap' ? CUP.tall : 0) - l.length, bulbTo = bulbFrom - l.bulbL
  for (let i = 0; i <= 60; i++) {
    const z = (rest * i) / 60, r = at(z)
    below = Math.min(below, r)
    if (z <= bulbFrom && z >= bulbTo) bulbRoom = Math.min(bulbRoom, r - l.bulbD / 2)
  }
  if (below < R - 0.2) say.push(`The shade narrows below where the crown plate rests, so the plate cannot pass up from the foot. Give it a smoother top.`)
  if (at(Math.min(H, rest + 10)) > R - 1) say.push('The top does not narrow enough to hold the crown plate. Narrow the top, or set the plate deeper.')
  if (2 * at(H) < hole + 6) say.push(`The top opening (${Math.floor(2 * at(H))} mm) is too small for the cord and holder fittings.`)
  if (bulbRoom < BULB_AIR) say.push(`The bulb comes within ${Math.max(0, Math.floor(bulbRoom))} mm of the weave. It needs ${BULB_AIR} mm of air: widen the shade or use a smaller bulb.`)
  if (bulbTo < -10) say.push(`The bulb hangs ${Math.round(-bulbTo)} mm below the shade. Make the shade taller to hide it.`)
  return { plate: 2 * R, rest, bulbRoom, ok: !say.length, say }
}

const holeOf = (l: Lamp) => (l.mount === 'ring' ? l.skirt + HOLE : l.mount === 'nipple' ? l.nipple + HOLE : l.cable + HOLE)

/** The crown plate: a disc that the holder fits through, with windows when it is a spider, and for a snap cup a ring that grips the holder's body. */
export function crown(d: Design, l: Lamp): Design {
  const R = lampFit(d, l).plate / 2, hole = holeOf(l) / 2, stages: Stage[] = []
  const holes = [circle(hole)]
  if (l.spider) {
    // three spokes; the first is wide enough to carry the logo, the others just strong
    const hub = Math.max(hole + 8, l.mount === 'snap' ? l.body / 2 + CUP.wall + 4 : 0), rim = R - 7, wide = 44 / rim, thin = 14 / rim
    if (rim - hub > 12) for (let k = 0; k < 3; k++) {
      const a = (k * 2 * Math.PI) / 3 + (k ? thin : wide) / 2, b = ((k + 1) * 2 * Math.PI) / 3 - (k === 2 ? wide : thin) / 2
      holes.push(window(hub, rim, a, b))
    }
  }
  stages.push({ from: 0, to: l.thick, outer: circle(R), holes })
  if (l.mount === 'snap') {
    const grip = l.body / 2 - SQUEEZE / 2
    stages.push({ from: l.thick, to: l.thick + CUP.tall, outer: circle(grip + CUP.wall), holes: [circle(grip)] })
  }
  const b = defaultDesign()
  return {
    ...b, name: `${d.name} crown${l.spider ? ' spider' : ''}`, section: 'lamp',
    shape: { ...presetShape('cylinder'), width: 2 * R, height: stages[stages.length - 1].to, solid: { stages } },
    color: { ...d.color, mode: 'solid' }, print: { ...d.print, loops: clamp(d.print.loops, 2, 4) },
  }
}
