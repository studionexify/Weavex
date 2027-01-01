import { type Design, type Join, type Lamp, type LampKind, type Mount, type Stage, clamp, defaultDesign, presetShape } from './design.ts'
import { outlines } from './shape.ts'
import { pieces, plugged } from './trophy.ts'
import { PRINTERS } from './printers.ts'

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
export const LAMP_KINDS: { id: LampKind; label: string; join: Join }[] = [
  { id: 'pendant', label: 'Pendant', join: 'tube' }, { id: 'table', label: 'Table or desk', join: 'tube' }, { id: 'floor', label: 'Floor', join: 'socket' },
  { id: 'sconce', label: 'Wall sconce', join: 'plate' }, { id: 'lantern', label: 'Lantern', join: 'ring' },
]
export const JOINS: { id: Join; label: string }[] = [
  { id: 'tube', label: 'M10 tube and nuts' }, { id: 'socket', label: 'Rod socket, grub screw' }, { id: 'plate', label: 'Flat plate, screws' }, { id: 'ring', label: 'Ring frame' },
]
/** Tube or rod width each join starts with, mm. */
export const ROD: Record<Join, number> = { tube: 10, socket: 16, plate: 10, ring: 10 }
/** The foot plate's collar that centres the shade, the socket that grips a rod, and its grub screw hole (M4, tapped by the screw). */
const SEAT = { collar: 8, wall: 3, socket: 22, sock: 5, grub: 3.4 }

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
export const lampFit = (d: Design, l: Lamp): LampFit => (l.kind === 'pendant' ? pendantFit(d, l) : standFit(shadeOf(d), l))
/** The part the shade hangs on or stands on: a pendant's crown plate, or every other lamp's foot plate. */
export const crown = (d: Design, l: Lamp): Design => (l.kind === 'pendant' ? crownPlate(d, l) : footPlate(shadeOf(d), l))

function pendantFit(d: Design, l: Lamp): LampFit {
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
function crownPlate(d: Design, l: Lamp): Design {
  const R = pendantFit(d, l).plate / 2, hole = holeOf(l) / 2, stages: Stage[] = []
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

/** The hole the metal or the holder goes through: a standing lamp's tube or rod, else the holder's own fit. */
const middle = (l: Lamp) => (l.join === 'tube' || l.join === 'socket' ? l.rod + HOLE : holeOf(l))
/** How high the holder's top stands over the plate, where the bulb begins: on the tube or rod, in a cup or on a nipple, or through the plate with its ring screwed on top. */
const holderTop = (l: Lamp) => (l.join === 'tube' || l.join === 'socket' ? l.rise + l.length : l.mount === 'ring' ? 15 : l.length)
const footOuter = (d: Design) => { let r = 0; for (const o of outlines(d.shape, 0, 120)) for (let k = 0; k < o.length; k += 2) r = Math.max(r, Math.hypot(o[k], o[k + 1])); return r + d.print.lw / 2 }
/** What a standing lamp's plate needs to know of its shade, in mm: how tall it is, the least room inside between two heights, how far out its foot reaches, and the tallest piece the printer makes (Infinity when none is known). Gcodnex and Stlnex shades both give one. */
export interface Shade { name: string; height: number; inner: (z0: number, z1: number) => number; outer: number; top: number; print: Design['print']; color: Design['color'] }
export function shadeOf(d: Design): Shade {
  const H = d.shape.height
  return {
    name: d.name, height: H, outer: footOuter(d), top: PRINTERS[d.print.printer].bed[2] - 4, print: d.print, color: d.color,
    inner: (z0, z1) => { let r = Infinity; for (let i = 0, n = Math.max(1, Math.ceil((z1 - z0) / 3)); i <= n; i++) r = Math.min(r, inside(d, clamp(z0 + ((z1 - z0) * i) / n, 0, H) / H)); return r },
  }
}
/** The fewest parts, each but the last with its plug on top, that a printer this tall makes of a shade this tall; 5 for more than four. */
export const partsFor = (height: number, top: number) => { if (height <= top) return 1; for (let n = 2; n <= 4; n++) if (height / n + 24 <= top) return n; return 5 }
const hubOf = (l: Lamp) => (l.join === 'socket' ? middle(l) / 2 + SEAT.sock : l.join !== 'tube' && l.mount === 'snap' ? l.body / 2 + CUP.wall : middle(l) / 2 + 3)

/** A standing lamp: the shade stands on the plate, round a collar that fits inside its foot, the holder points up, and the bulb sits inside the shade. */
export function standFit(s: Shade, l: Lamp): LampFit {
  const H = s.height, say: string[] = [], collar = s.inner(0, 0) - 0.4, hub = hubOf(l), foot = s.outer
  const plate = l.join === 'ring' ? l.ring / 2 + l.wire / 2 : foot + 3
  const b0 = holderTop(l), b1 = b0 + l.bulbL, bulbRoom = s.inner(Math.min(b0, H), Math.min(b1, H)) - l.bulbD / 2
  if (bulbRoom < BULB_AIR) say.push(`The bulb comes within ${Math.max(0, Math.floor(bulbRoom))} mm of the weave. It needs ${BULB_AIR} mm of air: widen the shade or use a smaller bulb.`)
  if (b1 > H - 5) say.push(`The bulb stands ${Math.ceil(b1 - H + 5)} mm too high and shows above the rim. Make the shade taller, lower the holder or use a shorter bulb.`)
  if (collar - SEAT.wall < hub + 4) say.push('The shade\'s foot is too narrow for the collar and the hub. Widen the foot.')
  if (l.join === 'ring') {
    if (plate < foot + 2) say.push(`The ring frame (${Math.round(l.ring)} mm) is smaller than the shade's foot. It needs at least ${Math.ceil(2 * (foot + 2) - l.wire)} mm.`)
    if (l.ring / 2 - l.wire / 2 - 0.5 < hub + 4) say.push('The ring frame is too small for the hub.')
  }
  if (l.join === 'plate' && (l.spacing / 2 - l.screw / 2 < hub + 2 || l.spacing / 2 + l.screw / 2 > collar - SEAT.wall - 2)) say.push(`The screws must sit between the hub and the collar: ${Math.ceil(2 * (hub + 2) + l.screw)} to ${Math.floor(2 * (collar - SEAT.wall - 2) - l.screw)} mm apart.`)
  const need = partsFor(H, s.top), printer = s.top < Infinity ? `the ${PRINTERS[s.print.printer].name}` : 'the printer'
  if (need > 4) say.push(`The shade is too tall for ${printer} even in four parts. Make it lower.`)
  else if (need > Math.round(l.parts)) say.push(`The shade is too tall for ${printer} in ${l.parts === 1 ? 'one piece' : `${l.parts} parts`}. Print it in ${need} parts.`)
  return { plate: 2 * plate, rest: 0, bulbRoom, ok: !say.length, say }
}

/** A ring with a slot through its wall at angle 0, for a grub screw: one outline, as the slot joins the bore to the outside. */
function slotted(R: number, r: number, w: number, n = 96) {
  const a = Math.asin(Math.min(0.99, w / R)), b = Math.asin(Math.min(0.99, w / r)), pts: number[] = []
  for (let i = 0; i <= n; i++) { const t = a + ((2 * Math.PI - 2 * a) * i) / n; pts.push(R * Math.cos(t), R * Math.sin(t)) }
  for (let i = 0; i <= n; i++) { const t = 2 * Math.PI - b - ((2 * Math.PI - 2 * b) * i) / n; pts.push(r * Math.cos(t), r * Math.sin(t)) }
  return Float32Array.from(pts)
}

/** The foot plate, printed flat side down: for a ring frame a 45 degree cone first that seats in the ring, then the plate with the middle hole, screw holes and windows, then the collar that centres the shade, beside the socket or cup that holds the rod or holder. */
export function footPlate(s: Shade, l: Lamp): Design {
  const f = standFit(s, l), R = f.plate / 2, lh = s.print.lh, collar = s.inner(0, 0) - 0.4, mid = middle(l) / 2, holes = [circle(mid)]
  if (l.join === 'plate') for (const s of [-1, 1]) holes.push(circle((l.screw + HOLE) / 2, 48, (s * l.spacing) / 2, 0))
  if (l.spider) {
    const hub = hubOf(l) + 4, rim = collar - SEAT.wall - 3, wide = 44 / rim, thin = 14 / rim
    if (rim - hub > 12) for (let k = 0; k < 3; k++) holes.push(window(hub, rim, (k * 2 * Math.PI) / 3 + (k ? thin : wide) / 2, ((k + 1) * 2 * Math.PI) / 3 - (k === 2 ? wide : thin) / 2))
  }
  const stages: Stage[] = []
  let z = 0
  if (l.join === 'ring') {
    const r0 = l.ring / 2 - l.wire / 2 - 0.5, n = Math.max(1, Math.ceil((R - r0) / lh))
    for (let i = 0; i < n; i++, z += lh) stages.push({ from: z, to: z + lh, outer: circle(Math.min(R, r0 + (i + 1) * lh)), holes })
  }
  stages.push({ from: z, to: z + l.thick, outer: circle(R), holes }); z += l.thick
  // above the plate: the collar, and in the middle the socket with its grub screw hole, or the cup
  const centre = l.join === 'socket' ? { tall: SEAT.socket, R: mid + SEAT.sock } : l.join !== 'tube' && l.mount === 'snap' ? { tall: CUP.tall, R: l.body / 2 - SQUEEZE / 2 + CUP.wall } : null
  const inner = l.join === 'socket' ? mid : l.body / 2 - SQUEEZE / 2, grubAt = z + SEAT.socket / 2, g = SEAT.grub / 2
  const cuts = [z, z + SEAT.collar, ...(centre ? [z + centre.tall] : [])]
  if (l.join === 'socket') for (let q = grubAt - g; q < grubAt + g; q += lh) cuts.push(q)
  cuts.push(grubAt + g)
  const at = [...new Set(cuts.map(c => Math.round(c * 1000) / 1000))].filter(c => c >= z).sort((a, b) => a - b)
  for (let i = 0; i + 1 < at.length; i++) {
    const a = at[i], b = at[i + 1], m = (a + b) / 2, pieces: { outer: Float32Array; holes: Float32Array[] }[] = []
    if (m < z + SEAT.collar) pieces.push({ outer: circle(collar), holes: [circle(collar - SEAT.wall)] })
    if (centre && m < z + centre.tall) {
      const dz = m - grubAt, w = l.join === 'socket' && Math.abs(dz) < g ? Math.sqrt(g * g - dz * dz) : 0
      pieces.push(w > 0.2 ? { outer: slotted(centre.R, inner, w), holes: [] } : { outer: circle(centre.R), holes: [circle(inner)] })
    }
    if (pieces.length) stages.push({ from: a, to: b, ...pieces[0], islands: pieces.slice(1) })
  }
  const base = defaultDesign()
  return {
    ...base, name: `${s.name} foot plate${l.spider ? ' spider' : ''}`, section: 'lamp',
    shape: { ...presetShape('cylinder'), width: 2 * R, height: stages[stages.length - 1].to, solid: { stages } },
    color: { ...s.color, mode: 'solid' }, print: { ...s.print, loops: clamp(s.print.loops, 2, 4) },
  }
}

/** What is taken off the plug's outline so it slides into the next part's foot with about 0.3 mm to spare, mm: the lines lie a little outside the outline. */
const PART_FIT = 0.7
/** A standing shade in parts, from the foot up: each but the last ends in a plug the next slides over, so the joint sits in a course of the weave. None for one part or a pendant. */
export function lampParts(d: Design, l: Lamp): Design[] | null {
  const n = l.kind === 'pendant' ? 1 : clamp(Math.round(l.parts), 1, 4)
  if (n < 2) return null
  const H = d.shape.height
  return Array.from({ length: n }, (_, i) => ({
    ...d, name: `${d.name} part ${i + 1} of ${n}`,
    shape: i === n - 1 ? { ...d.shape, height: H - (i * H) / n, win: { from: i / n, to: 1, whole: H, flip: false, plug: 0, rs: 0, ramp: 0 } } : plugged(d, i / n, ((i + 1) * H) / n, PART_FIT, true),
  }))
}
/** The fewest parts each of which the printer can make. */
export const partsNeeded = (d: Design) => partsFor(d.shape.height, PRINTERS[d.print.printer].bed[2] - 4)
/** The pieces a design prints as, beside its fitted parts: a trophy's body and top, a tall lamp's parts, or the design itself. */
export function printsAs(d: Design): Design[] {
  const two = pieces(d)
  return two ? [two.body, two.top] : (d.lamp && lampParts(d, d.lamp)) || [d]
}

/**
 * A quick print that proves the foot plate's fits on the real metal, before the whole plate: a 3 mm disc with the M10 tube hole,
 * two screw holes at the set width, and in the middle a shorter rod socket with its grub screw hole, all at the sizes set for this lamp. Under 30 minutes.
 */
export function fitTest(d: Design | Shade, l: Lamp): Design {
  const rod = (l.join === 'socket' ? l.rod : ROD.socket) + HOLE, sock = rod / 2 + SEAT.sock, tube = (l.join === 'tube' ? l.rod : ROD.tube) + HOLE, screw = l.screw + HOLE
  const tx = sock + 3 + tube / 2, sx = sock + 3 + screw / 2, R = Math.max(tx + tube / 2, Math.hypot(sx, screw) + screw / 2) + 4, thick = 3
  const holes = [circle(rod / 2), circle(tube / 2, 64, -tx, 0), ...[-1, 1].map(s => circle(screw / 2, 48, sx, s * screw))]
  const stages: Stage[] = [{ from: 0, to: thick, outer: circle(R), holes }]
  const tall = 14, g = SEAT.grub / 2, at = thick + tall / 2, lh = d.print.lh, cuts = [thick, ...Array.from({ length: Math.ceil((2 * g) / lh) }, (_, i) => at - g + i * lh), at + g, thick + tall]
  for (let i = 0; i + 1 < cuts.length; i++) {
    const a = cuts[i], b = cuts[i + 1], dz = (a + b) / 2 - at, w = Math.abs(dz) < g ? Math.sqrt(g * g - dz * dz) : 0
    stages.push({ from: a, to: b, ...(w > 0.2 ? { outer: slotted(sock, rod / 2, w), holes: [] } : { outer: circle(sock), holes: [circle(rod / 2)] }) })
  }
  return { ...defaultDesign(), name: `${d.name} fit test`, section: 'lamp', shape: { ...presetShape('cylinder'), width: 2 * R, height: thick + tall, solid: { stages } }, color: { ...d.color, mode: 'solid' }, print: { ...d.print, loops: 2 } }
}
