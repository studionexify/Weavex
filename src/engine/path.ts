import { type Design, type StitchType, MATERIALS, clamp, hash, lerp, smooth, takesTurns } from './design.ts'
import { outlines, placeAround, plain, profile } from './shape.ts'
import { type Plan, plan } from './support.ts'
import { hugged, isRaised, outness } from './relief.ts'
import { mended, patternAt } from './pattern.ts'
import { baseOf, labelOf } from './materials.ts'
import { PRINTERS, heat, spool } from './printers.ts'
import { HIGH, LOGO_MAX, LOGO_MIN, WIDE, around, placeLogo } from './logo.ts'
import { bunchAt, cordsAt, forkAt, steadied, swayAt } from './motion.ts'
import { rising, waveAt } from './rise.ts'
import { room as glassRoom } from './glass.ts'
import { primeOf, towerShape } from './purge.ts'
import { TRAVEL, beadArea, cooled, flushed } from './bead.ts'
import { makeTrial } from './trial.ts'
import { tilted } from './tilt.ts'

export { TRAVEL, beadArea }

const TAU = Math.PI * 2
const frac = (x: number) => x - Math.floor(x)

/** Longest straight line along the wall within a stitch, mm. */
export const STRIDE = 1.6

export interface Toolpath {
  /** x,y,z per point, mm, piece centred on 0,0. */
  pos: Float32Array
  /** u, v, colour slot (or TRAVEL), outward push - 4 values per point. v = 65535 means "not part of the piece". */
  meta: Uint16Array
  /** Flow multiplier per point, for the segment that starts there. */
  flow: Float32Array
  count: number
  /** First point of each layer, plus the end. */
  layerStart: Uint32Array
  /** Height of the top of each layer, mm. */
  layerTop: Float32Array
  layerSlot: Uint8Array
  /** 1 for the real path. A preview holds one in this many layers, to be drawn that much taller. */
  skip: number
  stats: Stats
}
export interface Stats {
  layers: number; /** Wall speed in mm/s. */ speed: number; seconds: number; changes: number; spiral: boolean
  /** Filament printed, tower included, per colour. */
  grams: number[]; /** Of that, the purge tower. */ tower: number; /** Flushed by the printer on top, at colour changes. */ flush: number
  box: [number, number, number, number]; top: number
  /** Widest reach of the piece itself, without the wipe tower. */
  reach: number
  /** Thinnest layer, mm, and the steepest lean of the wall as printed, degrees. */
  thinnest: number; lean: number
  /** Height the piece needs to stand without supports, if it is too flat now. */
  needs: number
  /** Width of the logo underneath in mm, 0 if no foot can hold it, and how many times wider the piece must be then. */
  logo: number; widen: number
  /** Widest container that fits inside, mm, or null if there is none. */
  glass: number | null
  /** `printer`: another printer may do it. */
  warnings: { level: 'stop' | 'care'; text: string; printer?: true }[]
}

/** One stitch as [position along 0..1, push 0..1] points. It starts at the wall and ends where the next begins. */
export function stitchPoints(type: StitchType, width: number): [number, number][] {
  const n = (k: number, f: (t: number) => [number, number]) => Array.from({ length: k }, (_, i) => f(i / k))
  switch (type) {
    case 'plain': return [[0, 0], [0.5, 0]]
    case 'wave': return n(8, t => [t, (0.5 - 0.5 * Math.cos(TAU * t)) ** (0.35 / clamp(width, 0.1, 1) + 0.35)])
    case 'zigzag': return [[0, 0], [clamp(width, 0.15, 0.85), 1]]
    case 'bead': {
      const w = clamp(width, 0.2, 0.94), a = (1 - w) / 2
      return [[0, 0], ...Array.from({ length: 7 }, (_, i): [number, number] => {
        const h = (i / 6) * Math.PI
        return [a + w * (0.5 - 0.5 * Math.cos(h)), Math.sin(h) ** 0.7]
      })]
    }
    case 'block': { const a = (1 - clamp(width, 0.2, 0.85)) / 2; return [[0, 0], [a, 0], [a, 1], [1 - a, 1], [1 - a, 0]] }
    case 'spike': { const a = clamp(width, 0.2, 0.9) / 2; return [[0, 0], [0.5 - a, 0], [0.5 - a * 0.35, 0.25], [0.5, 1], [0.5 + a * 0.35, 0.25], [0.5 + a, 0]] }
    case 'shell': return n(9, t => [t, t < 0.82 ? (t / 0.82) ** (2.2 - 1.6 * clamp(width, 0.1, 1)) : 1 - (t - 0.82) / 0.18])
    case 'twin': return n(14, t => [t, t < 0.6 ? Math.sin((t / 0.6) * Math.PI) ** 0.8 : (0.35 + 0.5 * width) * Math.sin(((t - 0.6) / 0.4) * Math.PI) ** 0.8])
    case 'arch': { const w = clamp(width, 0.3, 0.94), a = (1 - w) / 2; return [[0, 0], ...Array.from({ length: 9 }, (_, i): [number, number] => { const x = i / 8; return [a + w * x, (1 - Math.abs(2 * x - 1)) ** 0.6] })] }
    case 'line': return [[0, 1]] // one point per stitch, so the push swells and sinks softly
    case 'curl': { const r = 0.14 + 0.16 * clamp(width, 0.2, 0.94); return [[0, 0], [0.4, 0.2], ...Array.from({ length: 11 }, (_, i): [number, number] => { const a = -Math.PI / 2 + (i / 10) * TAU; return [0.5 + r * Math.cos(a), 0.72 + 0.28 * Math.sin(a)] }), [0.6, 0.2]] }
    case 'cup': return n(9, t => [t, (1 - Math.abs(2 * t - 1)) ** (1 + 2.5 * clamp(width, 0.1, 1))])
    case 'fringe': return [[0, 0], [0.12, 1], [0.24, 0], [0.37, 0.5], [0.5, 0], [0.63, 0.5], [0.76, 0], [0.88, 0.5 + 0.4 * width]]
    case 'stair': return [[0, 0], [0.18, 0], [0.18, 0.5], [0.36, 0.5], [0.36, 1], [0.64, 1], [0.64, 0.5], [0.82, 0.5], [0.82, 0]]
    case 'keyhole': { const r = 0.16 + 0.2 * clamp(width, 0.2, 0.94); return [[0, 0], [0.42, 0], [0.42, 0.35], [0.5 - r, 0.6], [0.5 - r * 0.7, 0.92], [0.5, 1], [0.5 + r * 0.7, 0.92], [0.5 + r, 0.6], [0.58, 0.35], [0.58, 0]] }
    case 'eight': return [[0, 0], ...Array.from({ length: 15 }, (_, i): [number, number] => { const a = (i / 14) * TAU; return [0.5 + 0.38 * clamp(width, 0.2, 0.94) * Math.sin(2 * a), 0.5 - 0.5 * Math.cos(a)] })]
    case 'hook': { const c = 0.75 + 0.25 * clamp(width, 0.2, 0.94); return [[0, 0], [0.3, 0.25], [0.5, 0.7], [0.72, 1], [c, 0.86], [c - 0.03, 0.6], [0.8, 0.62], [0.72, 0.35], [0.78, 0]] }
    case 'leaf': { const w = 0.4 * clamp(width, 0.2, 0.94); return [[0, 0], ...Array.from({ length: 11 }, (_, i): [number, number] => { const q = i / 5, y = q < 1 ? q : 2 - q; return [0.5 + (q < 1 ? -1 : 1) * w * Math.sin(Math.PI * y ** 0.8), y] })] }
    case 'crown': return [[0, 0], [0.14, 0.4 + 0.4 * width], [0.32, 0.3], [0.5, 1], [0.68, 0.3], [0.86, 0.4 + 0.4 * width]]
    case 'pulse': return n(18, t => [t, Math.sin(3 * Math.PI * t) ** 2 * Math.sin(Math.PI * t) ** (2 - 1.7 * clamp(width, 0.1, 1))])
    case 'dovetail': { const w = 0.2 + 0.26 * clamp(width, 0.2, 0.94); return [[0, 0], [0.5 - w * 0.45, 0], [0.5 - w, 1], [0.5 + w, 1], [0.5 + w * 0.45, 0]] }
    case 'mushroom': { const r = 0.2 + 0.24 * clamp(width, 0.2, 0.94); return [[0, 0], [0.43, 0], [0.43, 0.52], [0.5 - r, 0.5], ...Array.from({ length: 7 }, (_, i): [number, number] => { const a = Math.PI * (1 - (i + 1) / 8); return [0.5 + r * Math.cos(a), 0.55 + 0.45 * Math.sin(a)] }), [0.5 + r, 0.5], [0.57, 0.52], [0.57, 0]] }
    case 'trefoil': { const r = 0.13 + 0.09 * clamp(width, 0.2, 0.94), lobe = (cx: number, cy: number, a0: number, a1: number) => Array.from({ length: 7 }, (_, i): [number, number] => { const a = lerp(a0, a1, i / 6); return [cx + r * Math.cos(a), cy + 0.2 * Math.sin(a)] }); return [[0, 0], [0.45, 0], ...lobe(0.5 - r * 1.35, 0.42, 5.2, 1.1), ...lobe(0.5, 0.79, 3.9, -0.8), ...lobe(0.5 + r * 1.35, 0.42, 2, -2.1), [0.55, 0]] }
    case 'heart': { const w = 0.2 + 0.26 * clamp(width, 0.2, 0.94); return [[0, 0], [0.48, 0], [0.5 - w * 0.6, 0.35], [0.5 - w, 0.66], [0.5 - w * 0.85, 0.9], [0.5 - w * 0.5, 1], [0.5 - w * 0.16, 0.9], [0.5, 0.68], [0.5 + w * 0.16, 0.9], [0.5 + w * 0.5, 1], [0.5 + w * 0.85, 0.9], [0.5 + w, 0.66], [0.5 + w * 0.6, 0.35], [0.52, 0]] }
    case 'castle': { const a = 0.5 - 0.44 * clamp(width, 0.3, 0.94), w = 1 - 2 * a, x = (q: number) => a + w * q; return [[0, 0], [a, 0], [a, 1], [x(0.3), 1], [x(0.3), 0.55], [x(0.7), 0.55], [x(0.7), 1], [1 - a, 1], [1 - a, 0]] }
    case 'comb': { const h = 0.45 + 0.5 * width; return [[0, 0], [0.06, 1], [0.2, 1], [0.26, 0.1], [0.36, 0.1], [0.42, h], [0.54, h], [0.6, 0.1], [0.68, 0.1], [0.73, h * 0.6], [0.83, h * 0.6], [0.88, 0]] }
    case 'scroll': { const r = 0.1 + 0.1 * clamp(width, 0.2, 0.94); return [[0, 0], [0.2, 0.12], [0.3, 0.5], [0.42, 0.88], [0.6, 1], [0.6 + r, 0.86], [0.6 + r * 0.8, 0.6], [0.6, 0.5], [0.6 - r * 0.8, 0.62], [0.6 - r * 0.2, 0.76], [0.6 + r * 0.25, 0.68], [0.7, 0.35], [0.82, 0.1]] }
    case 'coil': return n(22, t => { const big = t < 0.6, q = big ? t / 0.6 : (t - 0.6) / 0.4, k = big ? 1 : 0.4 + 0.3 * width; return [(big ? 0.6 * q : 0.6 + 0.4 * q) + (big ? 0.24 : 0.17) * (0.7 + 0.6 * width) * Math.sin(TAU * q), k * (0.5 - 0.5 * Math.cos(TAU * q))] })
    case 'tulip': { const w = 0.18 + 0.24 * clamp(width, 0.2, 0.94); return [[0, 0], [0.45, 0], [0.45, 0.25], [0.5 - w, 0.45], [0.5 - w, 0.98], [0.5 - w * 0.5, 0.68], [0.5, 1], [0.5 + w * 0.5, 0.68], [0.5 + w, 0.98], [0.5 + w, 0.45], [0.55, 0.25], [0.55, 0]] }
    case 'fishtail': { const w = 0.2 + 0.26 * clamp(width, 0.2, 0.94); return [[0, 0], [0.4, 0], [0.46, 0.4], [0.5 - w, 1], [0.5, 0.72], [0.5 + w, 1], [0.54, 0.4], [0.6, 0]] }
    case 'bolt': { const s = 0.1 + 0.14 * width; return [[0, 0], [0.3, 0], [0.5 + s, 0.42], [0.42, 0.5], [0.75, 1], [0.66, 0.5], [0.5 + s * 2, 0.42], [0.55, 0]] }
    case 'gem': { const w = 0.2 + 0.26 * clamp(width, 0.2, 0.94); return [[0, 0], [0.47, 0], [0.5 - w, 0.62], [0.5 - w * 0.55, 1], [0.5 + w * 0.55, 1], [0.5 + w, 0.62], [0.53, 0]] }
    case 'ripple': return n(20, t => [t, (0.5 - 0.5 * Math.cos(TAU * t)) * (0.72 + 0.28 * Math.cos(TAU * (3 + Math.round(2 * width)) * t))])
    case 'bell': { const w = 0.26 + 0.2 * clamp(width, 0.2, 0.94); return [[0, 0], [0.5 - w, 0.12], [0.5 - w * 0.62, 0.3], [0.5 - w * 0.5, 0.7], [0.5 - w * 0.25, 0.95], [0.5, 1], [0.5 + w * 0.25, 0.95], [0.5 + w * 0.5, 0.7], [0.5 + w * 0.62, 0.3], [0.5 + w, 0.12]] }
    case 'loop': return n(14, t => [t + ((1.2 + width * 2.4) / TAU) * Math.sin(TAU * t), 0.5 - 0.5 * Math.cos(TAU * t)])
  }
}

/** The same stitch with its corners cut round, as wide as the line can turn. Its two ends stay on the wall. */
export function rounded(unit: [number, number][], pitch: number, out: number, lw: number): [number, number][] {
  return unit.flatMap(([x, y], i): [number, number][] => {
    if (!i) return [[x, y]]
    const [a, b] = unit[i - 1], [c, d] = unit[i + 1] ?? [1, unit[0][1]], ax = (a - x) * pitch, ay = (b - y) * out, cx = (c - x) * pitch, cy = (d - y) * out, l = Math.hypot(ax, ay), m = Math.hypot(cx, cy)
    if (l < 0.05 || m < 0.05 || ax * cx + ay * cy < -0.75 * l * m) return [[x, y]]
    const f = Math.min(0.4, (0.6 * lw) / l), g = Math.min(0.4, (0.6 * lw) / m), p = [x + (a - x) * f, y + (b - y) * f], r = [x + (c - x) * g, y + (d - y) * g]
    return [[p[0], p[1]], [(p[0] + 2 * x + r[0]) / 4, (p[1] + 2 * y + r[1]) / 4], [r[0], r[1]]]
  })
}

const counted = new Map<string, number>()
/** How many lines stand side by side in one stitch, against the two of a plain wave. */
export function legsOf(type: StitchType, width: number) {
  const key = type + width; let n = type === 'line' ? 1 : counted.get(key)
  if (!n) {
    const unit = stitchPoints(type, width), over = (i: number, y: number) => (unit[i] ?? unit[0])[1] > y / 10 - 1e-3
    n = 0; for (let y = 1; y < 10; y++) for (let i = 0; i < unit.length; i++) if (over(i, y) !== over(i + 1, y)) n++
    if (counted.size > 200) counted.clear()
    counted.set(key, n = Math.max(1, n / 18))
  }
  return n
}

/** Colour slot of every layer, before band overrides. */
export function layerSlots(d: Design, { L: layers, H, mid }: Plan): Uint8Array {
  const c = d.color, out = new Uint8Array(layers)
  if (c.mode === 'solid') return out.fill(c.a)
  if (c.mode === 'duet') return out.map((_, j) => (j % 2 ? c.b : c.a))
  if (c.mode === 'blend') {
    let acc = 0.5
    return out.map((_, j) => { acc += smooth(0.06, 0.94, mid(j)); if (acc >= 1) { acc -= 1; return c.b } return c.a })
  }
  if (c.mode === 'sunset') {
    let acc = 0.5
    return out.map((_, j) => { const f = Math.min(mid(j), 0.9999) * 3, i = Math.floor(f); acc += smooth(0.1, 0.9, f - i); if (acc >= 1) { acc -= 1; return i + 1 } return i })
  }
  const total = c.stripes.reduce((s, x) => s + x.h, 0)
  if (!total) return out.fill(c.a)
  return out.map((_, j) => {
    if (c.mode === 'mosaic' && j % 2) return c.b
    let z = (mid(j) * H) % total
    for (const s of c.stripes) { if (z < s.h) return s.slot; z -= s.h }
    return c.stripes[0].slot
  })
}

// kept between calls, so a moving slider does not claim fresh memory every time
let spare = { pos: new Float32Array(3 << 16), meta: new Uint16Array(4 << 16), flow: new Float32Array(1 << 16) }
export class Points {
  pos = spare.pos; meta = spare.meta; flow = spare.flow; n = 0
  /** Plastic for this layer against a full-height one. */
  scale = 1
  add(x: number, y: number, z: number, u: number, v: number, slot: number, out: number, flow: number) {
    if (this.n === this.flow.length) {
      const g = <T extends Float32Array | Uint16Array>(a: T): T => { const b = new (a.constructor as any)(a.length * 2); b.set(a); return b }
      this.pos = g(this.pos); this.meta = g(this.meta); this.flow = g(this.flow); spare = { pos: this.pos, meta: this.meta, flow: this.flow }
    }
    const i = this.n++
    this.pos[3 * i] = x; this.pos[3 * i + 1] = y; this.pos[3 * i + 2] = z
    this.meta[4 * i] = (u - Math.floor(u)) * 65534; this.meta[4 * i + 1] = v; this.meta[4 * i + 2] = slot; this.meta[4 * i + 3] = clamp(out, 0, 1) * 65535
    this.flow[i] = flow * this.scale
  }
  copy(from: number, to: number) { this.pos.copyWithin(3 * to, 3 * from, 3 * from + 3); this.meta.copyWithin(4 * to, 4 * from, 4 * from + 4); this.flow[to] = this.flow[from] }
  travel() { if (this.n) this.meta[4 * (this.n - 1) + 2] = TRAVEL }
}

/** Even-odd fill of an outline, around any holes in it, with lines w wide and h high. edges = how wide the line on each outline is.
 *  Each zigzag runs on as long as it can, so the nozzle hardly ever has to cross a hole. */
function fill(p: Points, outlines: Float32Array[], edges: number[], z: number, w: number, h: number, angle: number, slot: number, flow = 1) {
  const c = Math.cos(angle), s = Math.sin(angle), step = w - h * (1 - Math.PI / 4) // lines have round sides, so they must overlap a little to leave no gaps
  let lo = Infinity, hi = -Infinity
  const turned = outlines.map((o, n) => {
    const m = o.length / 2, X = new Float32Array(m), Y = new Float32Array(m)
    for (let i = 0; i < m; i++) {
      X[i] = o[2 * i] * c + o[2 * i + 1] * s; Y[i] = -o[2 * i] * s + o[2 * i + 1] * c
      lo = Math.min(lo, Y[i]); hi = Math.max(hi, Y[i])
    }
    return { m, X, Y, inset: edges[n] / 2 + 0.2 * w }
  })
  const rows: { y: number; a: number; b: number; done: boolean }[][] = []
  for (let y = lo + (edges[0] + w) / 2; y < hi - edges[0] / 2; y += step) {
    const cut: [number, number][] = [], row: (typeof rows)[number] = []
    for (const { m, X, Y, inset } of turned) for (let i = 0, j = m - 1; i < m; j = i++) if ((Y[i] > y) !== (Y[j] > y)) {
      const dx = X[i] - X[j], dy = Y[i] - Y[j]
      cut.push([X[j] + ((y - Y[j]) / dy) * dx, inset / Math.max(0.6, Math.abs(dy) / Math.sqrt(dx * dx + dy * dy))]) // further along where the edge is met at a slant
    }
    cut.sort((a, b) => a[0] - b[0])
    for (let i = 0; i + 1 < cut.length; i += 2) { const a = cut[i][0] + cut[i][1], b = cut[i + 1][0] - cut[i + 1][1]; if (b - a > w / 2) row.push({ y, a, b, done: false }) }
    rows.push(row)
  }
  let x = 0, y = lo, left = rows.reduce((n, r) => n + r.length, 0)
  while (left) {
    // start the next patch at its lowest line, whichever is nearest
    let r = 0, best = Infinity, line = rows[0][0], back = false
    rows.forEach((row, n) => { for (const l of row) if (!l.done && !(n && rows[n - 1].some(u => !u.done && u.a < l.b && u.b > l.a))) for (const end of [false, true]) { const e = Math.hypot((end ? l.b : l.a) - x, l.y - y); if (e < best) { best = e; r = n; line = l; back = end } } })
    p.travel()
    for (;;) {
      const from = back ? line.b : line.a, to = back ? line.a : line.b
      line.done = true; left--
      p.add(from * c - line.y * s, from * s + line.y * c, z, 0, 0, slot, 0, flow); p.add(to * c - line.y * s, to * s + line.y * c, z, 0, 0, slot, 0, flow)
      x = to; y = line.y; back = !back
      const next = rows[++r]?.find(l => !l.done && l.a < line.b && l.b > line.a && Math.abs((back ? l.b : l.a) - x) < 4 * w)
      if (!next) break
      line = next
    }
  }
  p.travel()
}

/** The finest line this nozzle lays well, used around the logo. */
export const thinLine = (P: Design['print']) => Math.min(P.lw, P.tip * 1.1)
/** Clear space the logo needs inside the edge of the foot: the wall, a line round the logo, and a little air. */
export const logoMargin = (P: Design['print']) => P.lw + thinLine(P) + 0.6
export const logoSpot = ({ shape, print }: Pick<Design, 'shape' | 'print'>) => placeLogo(outlines(shape, print.lh / 2 / shape.height), logoMargin(print))

/** Everything about a path that is known before its lines are added up. */
type Facts = Pick<Stats, 'changes' | 'flush' | 'spiral' | 'box' | 'reach' | 'top' | 'thinnest' | 'lean' | 'needs' | 'logo' | 'widen'> &
  { tower: boolean; slots: number; L: number; floor: number; block: number; minPitch: number; lift: number; steady: number; where: number; eased: number | null; glass: { width: number; at: number } | null }
export interface Part { from: number; to: number; pos: Float32Array; meta: Uint16Array; flow: Float32Array; /** Points where the line is thinner than its layer: how much of the height is missing. */ low?: Map<number, number>; /** Points to draw elsewhere: where two narrow lines melt into one, that one is drawn. */ seenAt?: Map<number, [number, number]>; layerStart: Uint32Array; layerTop: Float32Array; layerSlot: Uint8Array; skip: number; sums: Sums; /** Its first and last point. */ ends: Pick<Toolpath, 'pos' | 'meta' | 'flow'>; facts: Facts }

export const makePath = (d: Design): Toolpath => join(d, [makePart(d)])

/** One share of the layers, so several processor cores can work on a path at once. Together the shares are exactly the whole path.
 *  With skip above 1 it is a quick preview, never to be printed: groups of layers are left out, and the others spread over their place. */
export function makePart(d: Design, share = 0, shares = 1, skip = 1): Part {
  if (d.shape.solid) return solidPart(d, share, shares)
  // one-line walls use the engine proven on the test prints of January 2027; walls with loops inside keep this one, as no print has proven that one's level rings and scarfs yet
  if (d.trial || d.print.loops < 2) return tilted(d, makeTrial(d, share, shares, skip))
  const { shape: S, print: P } = d, T = steadied(d), drawing = d.pattern.image && { ...d.pattern, image: mended(d.pattern, (Math.PI * S.width) / Math.max(1, Math.round(d.pattern.size / 4)), S.height) }, pattern = drawing || d.pattern
  const printer = PRINTERS[P.printer], lh = P.lh, lw = P.lw
  const layers = plan(d, skip > 1), { L, H, top, mid } = layers, plump = (h: number) => beadArea(lw, h) / beadArea(lw, lh)
  // as thick as asked for, which takes more layers where they are thin
  let floor = S.open ? 0 : Math.max(4, P.floor); while (floor && floor < L && top[floor - 1] < Math.max(4, P.floor) * lh - lh / 2) floor++
  floor = Math.min(floor, L - 2)
  // the lowest two layers leave the logo out, in a line as fine as the nozzle allows, and the ones above close it
  const thin = thinLine(P), thinFlow = beadArea(thin, lh) / beadArea(lw, lh), margin = logoMargin(P), logo = logoSpot(d), mark = logo.fits && !share && !d.shape.win?.flip && !S.open ? around(logo.width, thin / 2).sort((a, b) => a[0] - b[0]) : []
  const lc = Math.cos(logo.angle), ls = Math.sin(logo.angle)
  for (const o of mark) for (let i = 0; i < o.length; i += 2) { const x = o[i], y = o[i + 1]; o[i] = logo.x + x * lc - y * ls; o[i + 1] = logo.y + x * ls + y * lc }
  const slots = layerSlots(d, layers)
  const p = new Points(), layerStart = new Uint32Array(L + 1)
  const turns = takesTurns(d.color.mode), every = turns ? 2 : Math.max(1, T.every)
  const tall = every * Math.max(1, T.tall), rows = Math.max(1, Math.round(L / tall))
  const bandAt = (j: number) => { const v = mid(j); let hit = null; for (const b of d.bands) if (v >= b.from && v <= b.to) hit = b; return hit }
  for (let j = 0; j < L; j++) { const b = bandAt(j); if (b?.slot != null) slots[j] = b.slot }
  for (let j = 0; j < floor; j++) slots[j] = slots[floor]
  let changes = 0, last = 0, flush = 0, slim = lh
  for (let j = 1; j < L; j++) if (slots[j] !== slots[j - 1]) {
    changes++; last = j; slim = Math.min(slim, top[j] - top[j - 1])
    if (printer.flush) flush += flushed(d.color.palette[slots[j - 1]], d.color.palette[slots[j]], printer.flush)
  }
  // One unbroken line from the floor to the rim, wherever no colour takes turns and nothing splits. Everything else is made of level, closed rings.
  const spiral = S.necks < 2 && S.legs < 2 && !turns
  // as in a slicer, only prints that change colour by themselves get a tower, and it ends at the last change
  const tower = P.tower && changes && printer.multi ? towerShape(lw, beadArea(lw, slim), top[last], printer.towerBrim, primeOf(P)) : null
  let minPitch = Infinity
  const thinnest = Math.min(1, beadArea(Math.max(P.tip, lh), lh) / beadArea(lw, lh))
  const box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity]

  // the tower stands behind the piece on the left, where a round piece leaves room, so measure the piece first
  let corner = 0
  const fine = S.parts.length > 0 && skip === 1, looks = fine ? 160 : 40 // a single horn reaches furthest at one height only
  for (let i = 0; i <= looks; i++) for (const o of outlines(S, i / looks, fine ? 180 : 60)) for (let k = 0; k < o.length; k += 2) {
    box[0] = Math.min(box[0], o[k]); box[2] = Math.max(box[2], o[k]); box[1] = Math.min(box[1], o[k + 1]); box[3] = Math.max(box[3], o[k + 1])
    corner = Math.max(corner, Math.min(-o[k], o[k + 1]))
  }
  const grow = T.out * (1 + Math.abs(T.grow)) * Math.max(1, ...d.bands.map(b => b.size)) + lw
  box[0] -= grow; box[1] -= grow; box[2] += grow; box[3] += grow
  const reach = Math.max(-box[0], -box[1], box[2], box[3])
  const beside = tower ? corner + grow + 5 + tower.reach : 0

  const aspect = (Math.PI * S.width) / T.count / (tall * lh)
  // columns that gather and part, never so far that they would pass each other
  const K = Math.max(1, Math.round(T.streamCount)), widest = 0.75 / (TAU * K), cordsIn = (n: number) => cordsAt(T, T.count / n)
  const partAt = (t: number, cords: number) => clamp((T.stream * Math.cos(TAU * T.streamUp * t)) / cords, -widest, widest)
  const climbs = [1, Math.max(S.necks, S.legs)].map(n => { const cords = cordsIn(n); return { n, cords, rise: rising({ ...d, stitch: T }, layers, floor, cords, { most: widest * cords }) } })

  const puffs = isRaised(S), smoothWall: Design['shape'] = { ...S, puff: 'none', parts: [] }, single = S.necks < 2 && S.legs < 2
  const tinted = d.color.mode === 'duet' && d.color.raise && puffs && single
  // combed columns already move, and both at once could cross
  const hug = puffs && single && !T.stream ? T.hug : 0, bent = T.stream > 0 || hug > 0
  const cut = (i: number) => (i ? floor + Math.round(((L - floor) * i) / shares) : 0), from = cut(share), to = cut(share + 1)
  // whole groups stay together, so both colours and both kinds of row are still seen
  const block = T.tall > 1 ? every : 2 * every
  /** How far the columns of a row have moved along at height t, in turns. */
  const lean = (row: number, t: number, fine: number) => (T.sway * swayAt(T, t) + (row % 2 ? 1 : -1) * T.cross * t) / fine
  const forkIn = (row: number) => forkAt(T, Math.min(1, ((row + 0.5) * tall) / L))
  // Where a spiral has to stop: at a new colour, and to print the tower or the loops inside. It then runs on for a few stitches first, so the stops never line up.
  const cuts = (j: number) => P.loops > 1 || slots[j] !== slots[j - 1] || (!!tower && j <= last)
  /** Each turn of a spiral: where it starts, how many stitches more than one turn it takes, and how far its columns must shift to stand right for its row. */
  const begin = new Float64Array(L + 1), more = new Uint16Array(L), shifts = new Float64Array(L)
  if (spiral) for (let j = floor; j < L; j++) {
    const row = Math.floor(j / tall), fine = cordsAt(T, T.count), N = fine / forkIn(row).fewer, t = mid(j - 1), off = frac(row * T.drift) / N + lean(row, t, fine)
    if (j === floor) begin[j] = off
    const d = (off - begin[j]) * N; shifts[j] = (d - (tall > 1 ? Math.floor(d + 1e-3) : Math.ceil(d - 0.5))) / N
    if (j + 1 < L && cuts(j + 1)) more[j] = 1 + Math.floor(hash(j, 3, 7) * (P.loops > 1 && slots[j + 1] === slots[j] && !(tower && j < last) ? Math.max(1, 4 / ((TAU * profile(S, layers.at(t))) / N)) : 0.06 * N))
    begin[j + 1] = begin[j] + more[j] / N + shifts[j] + lean(row, mid(j), fine) - lean(row, t, fine)
  }
  // Rings close in a groove, where one stitch ends and the next begins, in another groove on every layer. Both ends are full lines that meet edge to edge, this many mm apart, as in the owner's sliced files.
  // Ends that thin out over each other do not print: the nozzle squeezes out a blob where it lands low, and the thin stretch after it stays hungry.
  const GAP = 0.15 * P.tip
  // a line pushed out beyond this from one layer to the next has nothing under it
  const hold = 0.65 * lw, slowly = (size: number) => clamp(size / (0.4 * lw), 5, (L - floor) / 3)
  // where stitches stand in straight columns, each one may only grow and shrink as fast as the layer below can carry it
  const straightUp = every === 1 && !turns && skip === 1 && T.drift % 1 === 0 && T.type !== 'line' && (T.bunch > 0 || T.net !== undefined || T.tie > 0 || d.pattern.type !== 'all'), grown = new Map<string, Float32Array>()
  for (let j = from; j < to; j++) {
    layerStart[j] = p.n
    if (skip > 1 && j && j < floor - 1) continue // floor layers that nobody can see
    let z1 = top[j]
    if (skip > 1 && j >= floor) { const i = (j - floor) % (block * skip); if (i >= block) continue; z1 = top[Math.min(L - 1, j - i + i * skip + skip - 1)]; if (!i) p.travel() }
    const t = mid(j), here = layers.at(t), z0 = top[j - 1] ?? 0, high = top[j] - z0, slot = slots[j], band = bandAt(j), V = Math.min(65534, Math.round(t * 65534))
    const type = band?.type ?? T.type, ledge = Math.max(0.1 * lw, hold - layers.shift(j)), wide = T.out * (band?.size ?? 1)
    const size = type === 'line' ? Math.min(wide, ledge) : wide, unit = stitchPoints(type, T.width), loopy = unit.some((q, i) => i > 0 && q[0] < unit[i - 1][0] - 1e-6)
    // more lines side by side need more room
    const legs = loopy ? 1 : legsOf(type, T.width)
    // stitches are spaced along the wall without its raised forms, so ribs run straight over them
    // a spiral starts each turn on the layer below and ends it on its own outline
    const climbing = spiral && j >= floor, under = climbing ? mid(j - 1) : t
    const loops = outlines(S, layers.at(under)), flat = puffs ? outlines(smoothWall, here, 360) : loops, row = Math.floor(j / tall), above = climbing ? outlines(S, here)[0] : null
    p.scale = plump(high)
    if (tower && j <= last) {
      p.travel()
      for (const line of tower.layer(j, slot !== slots[j - 1], beadArea(lw, high), top[j])) { for (const [x, y] of line) p.add(x - beside, y + beside, z1, 0, 65535, slot, 0, 1); p.travel() }
    }
    // necks and legs are printed there and back, so the nozzle crosses the gap once a layer, not twice
    for (let n = 0; n < loops.length; n++) {
      const k = j % 2 ? loops.length - 1 - n : n
      const o = loops[k], m = o.length / 2, e = flat[k]
      const len = new Float32Array(m + 1), nx = new Float32Array(m), ny = new Float32Array(m)
      for (let i = 0; i < m; i++) {
        const a = (i + 1) % m, b = (i + m - 1) % m
        len[i + 1] = len[i] + Math.sqrt((e[2 * a] - e[2 * i]) ** 2 + (e[2 * a + 1] - e[2 * i + 1]) ** 2)
        const dx = o[2 * a] - o[2 * b], dy = o[2 * a + 1] - o[2 * b + 1], q = Math.sqrt(dx * dx + dy * dy) || 1
        nx[i] = dy / q; ny[i] = -dx / q
      }
      const girth = len[m], { cords, rise: up } = climbs[loops.length > 1 ? 1 : 0], turn = TAU * K * T.streamTurn
      /** How far columns are combed sideways at height t. raw is a place around before that. */
      const combed = (raw: number, t: number) => (T.stream ? partAt(t, cords) * Math.sin(TAU * K * raw + turn * t) : hug ? (hug * hugged(S, angle(raw), t)) / girth : 0)
      /** How far off level the nozzle is at s around, and the plastic that takes. A spiral moves on from the layer below to its own. */
      const level = (s: number, raw: number, q = 1) => {
        if (!up.any) return [0, 1] as const
        const own = bent ? combed(raw, lerp(under, t, q)) : 0, h = (i: number) => up.height(i, s, bent ? raw + own - combed(raw, mid(i)) : raw), a = h(j - 1), b = lerp(a, h(j), q)
        return [b, clamp(1 + (b - (q < 1 ? lerp(h(j - 2), a, q) : a)) / high, 0.4, 1.6)] as const
      }
      const uncomb = (s: number) => { let raw = s; if (bent) for (let i = 0; i < 24; i++) raw = s - combed(raw, t); return raw }
      const corner = (s: number) => {
        const g = (s - Math.floor(s)) * girth; let a = 0, b = m
        while (b - a > 1) { const c = (a + b) >> 1; if (len[c] <= g) a = c; else b = c }
        return a
      }
      /** Angle around the middle of a place along the outline. */
      const angle = (s: number) => { const a = corner(s); return ((a + ((s - Math.floor(s)) * girth - len[a]) / (len[a + 1] - len[a] || 1)) / m) * TAU }
      let hint = 0, rise = 0 // how far a spiral has moved on towards the next layer's outline
      /** Point at distance s (in turns) along the outline, moved `out` mm outwards and `along` mm sideways. */
      const at = (s: number, out: number, along: number): [number, number] => {
        let g = (s * girth + along) % girth; if (g < 0) g += girth
        if (len[hint] > g) hint = 0
        while (hint < m - 1 && len[hint + 1] <= g) hint++
        const f = (g - len[hint]) / (len[hint + 1] - len[hint] || 1), a = hint, b = (hint + 1) % m
        const X = nx[a] + (nx[b] - nx[a]) * f, Y = ny[a] + (ny[b] - ny[a]) * f
        let x = o[2 * a] + (o[2 * b] - o[2 * a]) * f, y = o[2 * a + 1] + (o[2 * b + 1] - o[2 * a + 1]) * f
        if (above) { x += (above[2 * a] + (above[2 * b] - above[2 * a]) * f - x) * rise; y += (above[2 * a + 1] + (above[2 * b + 1] - above[2 * a + 1]) * f - y) * rise }
        return [x + X * out, y + Y * out]
      }
      /** How far the wall turns inwards between two places, in radians. */
      const bend = (s0: number, s1: number) => { const a = corner(s0), b = corner(s1); return Math.atan2(nx[b] * ny[a] - nx[a] * ny[b], nx[a] * nx[b] + ny[a] * ny[b]) }
      const on = j % every === 0, second = turns && !on, other = turns ? second : row % 2 === 1, extra = other ? T.moire : 0
      const fork = forkIn(row), fine = cordsAt(T, (T.count + extra) / loops.length), N = fine / fork.fewer, pitch = girth / N
      const cols = loops.length > 1 ? T.count : fine, shift = (frac(row * T.drift) + (turns ? (second ? 0.5 : -0.5) * T.sides : 0)) / N + (T.sway * swayAt(T, t) + (other ? 1 : -1) * T.cross * t) / fine
      const first = Math.floor(hash(j, 3, 7 + k) * N), steps = N + more[j], lap = spiral ? N / steps : 1, from0 = begin[j], base = spiral ? Math.round((from0 + shifts[j] - frac(row * T.drift) / N - lean(row, under, fine)) * N) : first
      const leaning = spiral ? lean(row, t, fine) - lean(row, under, fine) : 0
      // Rows a single layer high shift bit by bit all the way round. Taller ones do it over a few stitches, each a little wider so that none stands out, somewhere else in every row.
      const ease = Math.min(12, steps / 3), slip = tall > 1 && shifts[j] * N > 0.01 ? hash(row, 5, 11) * (steps - ease) : -1
      /** Place around, before combing, after y stitches of this ring. */
      const place0 = (y: number) => spiral ? from0 + y / N + (slip < 0 ? y / steps : smooth(slip, slip + ease, y)) * shifts[j] + lerp(0, leaning, y / steps) : shift + (first + y) / N
      const time = (y: number) => spiral ? lerp(under, t, y / steps) : t, comb = (raw: number, t0 = t) => raw + combed(raw, t0)
      const r0 = comb(place0(0), under), last = 1 - GAP / girth, base0 = skip > 1 ? z1 - high : z0
      const ring = (off: number, z: number, flow: number) => {
        const n = Math.max(120, m)
        for (let i = 0; i <= n; i++) { const s = Math.min(i / n, last) + hash(j, 3, 7 + k), [x, y] = at(s, off, 0); p.add(x, y, z, placeAround(k, s, loops.length), V, slot, 0, flow) }
        p.travel()
      }
      /** A plain ring further in. Corners too tight for it fold over themselves, so those points are left out. */
      const inner = (off: number) => {
        let cx = 0, cy = 0, room = Infinity
        for (let i = 0; i < m; i++) { cx += o[2 * i] / m; cy += o[2 * i + 1] / m }
        for (let i = 0; i < m; i++) room = Math.min(room, Math.hypot(o[2 * i] - cx, o[2 * i + 1] - cy))
        if (off > room - lw * 1.5) return
        const n = puffs || S.ribs || S.lobes ? 240 : 120, keep: number[] = []
        let [ax, ay] = at(r0 - 1 / n, 0, 0), [bx, by] = at(r0 - 1 / n, -off, 0)
        for (let i = 0; i < n; i++) {
          const [x, y] = at(r0 + i / n, 0, 0), [X, Y] = at(r0 + i / n, -off, 0)
          if ((x - ax) * (X - bx) + (y - ay) * (Y - by) > 0) keep.push(X, Y, frac(r0 + i / n))
          ax = x; ay = y; bx = X; by = Y
        }
        if (keep.length < 30) return
        const all = keep.length / 3, turn = spiral ? comb(place0(steps)) - r0 : 1
        for (let c = 0; c <= Math.round(all * turn); c++) {
          const i = 3 * (c % all), b = 3 * ((c + all - 1) % all), f = !spiral && c === all ? clamp(1 - GAP / (Math.hypot(keep[i] - keep[b], keep[i + 1] - keep[b + 1]) || 1), 0, 1) : 1, q = c / all / turn, [h, more] = level(keep[i + 2], uncomb(keep[i + 2]), spiral ? Math.min(1, q) : 1)
          p.add(lerp(keep[b], keep[i], f), lerp(keep[b + 1], keep[i + 1], f), (spiral ? base0 + high * Math.min(1, q) : z1) + h, placeAround(k, keep[i + 2], loops.length), V, slot, 0, more * lap)
        }
        p.travel()
      }
      if (!spiral || j <= floor || cuts(j)) p.travel()
      if (j === 0) for (let i = P.brim; i >= 1; i--) ring(i * lw, z1, 1)
      if (j < floor) {
        ring(0, z1, 1)
        const holes = j < 2 && k === logo.foot ? mark : [], angle = j % 2 ? Math.PI / 4 : -Math.PI / 4
        for (const h of holes) { for (let i = 0; i <= h.length; i += 2) p.add(h[i % h.length], h[(i + 1) % h.length], z1, 0, 0, slot, 0, thinFlow); p.travel() }
        // the layer that closes the logo hangs over it, where lines are round, so they only touch if they are narrow
        const w = holes.length ? thin : j === 2 && k === logo.foot && mark.length ? Math.min(thin, Math.max(P.tip * 0.9, high * 1.3)) : lw
        fill(p, [o, ...holes], [lw, ...holes.map(() => thin)], z1, w, high, angle, slot, beadArea(w, high) / beadArea(lw, high))
        continue
      }

      minPitch = Math.min(minPitch, pitch)
      const wall = j - floor
      // stitches grow in from the floor, and shrink where they would touch each other or a neighbouring neck
      const room = clamp((pitch / legs - lw) / (lw * 0.9), 0, 1) * clamp(wall / slowly(size), 0, 1) * lerp(spiral ? 0 : 0.5, 1, clamp((L - 1 - j) / slowly(size), 0, 1))
      // plain rings at foot and rim that the stitches grow out of
      const plainly = T.calm ? smooth(0, 1, t / T.calm) * smooth(0, 1, (1 - t) / T.calm) : 1
      const out = size * room * plainly * Math.max(0, 1 + T.grow * (2 * t - 1)) * (1 - T.swell * (0.5 + 0.5 * Math.cos(TAU * T.swellCount * t)))
      // rows that lean to and fro may not lean so far that their stitches end up over the gaps in one place and in line in another
      const leans = T.flip && !turns ? Math.min(1, ((T.drift % 1 ? 0.125 : 0.25) * pitch) / Math.max(0.01, Math.abs(T.slant) * out)) * T.slant : T.slant, slant = T.flip && row % 2 ? -leans : leans
      for (let i = P.loops - 1; i >= 1; i--) inner(i * lw * 0.92)
      // narrow at the split, so the pattern runs straight on from the body, then wider
      const apart = Math.min(S.necks > 1 ? Math.abs(here - S.neckAt) * S.height : Infinity, S.legs > 1 ? Math.abs(here - S.legAt) * S.height : Infinity), meltWide = 0.22 * clamp(apart / 25, 0.03, 1)
      // where stitches stand so close that their lines would overlap, the lines get thinner, or the plastic piles up
      const crowded = type !== 'line' && pitch < (loopy ? 6 : 4 * legs) * lw, slimmer: number[] = []
      // a loop shorter than a few lines has no room for a hole, so it opens up as it grows
      // where stitches grow from layer to layer it opens no faster than they do, or its sides would hang in the air
      const opens = loopy ? Math.max(0.6 * lw, straightUp ? pitch * Math.max(...unit.map(([x], i) => Math.abs(x - i / unit.length))) : 0) : 1
      const holeAt = (push: number) => clamp((push - 1.8 * lw) / opens, 0, 1)
      const slimBy = (shape: [number, number][], push: number) => {
        let long = 0
        for (let i = 0; i < shape.length; i++) { const [x, y] = shape[i], [X, Y] = shape[i + 1] ?? [1, 0]; long += Math.hypot((X - x) * pitch, (Y - y) * push) }
        return clamp((pitch * (push + lw)) / (long * lw), thinnest, 1)
      }
      /** How much of its full length stitch `col` wants in layer i, 0..1. The same whichever share asks. */
      const tint = (s: number, t: number) => smooth(0.12, 0.3, outness(S, angle(s), t))
      const wants = (i: number, col: number) => {
        let all = grown.get(`${i} ${k} ${N}`)
        if (!all) { all = new Float32Array(N).fill(-1); grown.set(`${i} ${k} ${N}`, all); if (grown.size > 400) grown.clear() }
        if (all[col] < 0) {
          const t = mid(i), row = Math.floor(i / tall), raw = (frac(row * T.drift) + col + 0.5) / N + (T.sway * swayAt(T, t) + (row % 2 ? 1 : -1) * T.cross * t) / fine
          const u = placeAround(k, frac(bent ? raw + combed(raw, t) : raw), loops.length)
          all[col] = (tinted ? tint(raw + (bent ? combed(raw, t) : 0), t) : patternAt(pattern, u, t, Math.floor(u * cols + 1e-6), row, cols, rows, aspect)) * bunchAt(T, u, t) * (T.tie ? 1 - T.tie * (0.5 - 0.5 * waveAt(T, u, t)) : 1)
        }
        return all[col]
      }
      /** The part of that it may have, so that it rests on the stitch below. */
      const carried = (col: number) => {
        const now = wants(j, col), step = hold / out; let most = now
        for (let i = 1; i * step < most; i++) most = Math.min(most, wants(Math.max(floor, j - i), col) + i * step, wants(Math.min(L - 1, j + i), col) + i * step)
        return now ? most / now : 1
      }
      const stride = (up.any ? STRIDE / 2 : STRIDE) * (skip > 1 ? 2 : 1)
      /** Long stretches get points in between, so the line follows the wall instead of cutting its curves. */
      const follow = (shape: [number, number][]) => loopy || pitch > 2 * stride ? shape.flatMap(([x, y], i): [number, number][] => {
        const [X, Y] = shape[i + 1] ?? [1, shape[0][1]], n = Math.ceil((Math.abs(X - x) * pitch) / stride - 0.01)
        return n > 1 ? Array.from({ length: n }, (_, q) => [lerp(x, X, q / n), lerp(y, Y, q / n)]) : [[x, y]]
      }) : shape
      const whole = follow(skip > 3 && unit.length > 7 ? unit.filter((_, i) => i % 2 === 0) : skip > 1 ? unit : rounded(unit, pitch, out, lw)), bare = follow([[0, 0], [0.5, 0]])
      let prior = 0 // how far round the last point was
      stitching: for (let c = 0; c < (spiral ? steps : N * last + 1); c++) {
        const col = (((base + c) % N) + N) % N, t0 = time(c + 0.5), look = straightUp ? t : t0, raw = place0(c + 0.5), centred = comb(raw, t0), su = frac(centred)
        const place = placeAround(k, su, loops.length), print = (u: number) => patternAt(pattern, u, look, Math.floor(u * cols + 1e-6), row, cols, rows, aspect)
        // a neck holds a slice of the pattern, so its two ends melt together on the hidden side, between the necks
        const melt = loops.length > 1 ? clamp((su - 0.5) / meltWide + 1, 0, 1) * Number(su < 0.5) : 0
        const strength = (tinted ? tint(centred, look) : melt ? lerp(print(place), print(frac(place - 1 / loops.length)), melt) : print(place)) * plain(S, angle(su), look)
        // inside a crease the stitches fan in towards each other, so they stop before they touch
        const fold = bend(comb(place0(c - 0.5), t0), comb(place0(c + 1.5), t0)) / 2, free = fold > 0.02 ? Math.max(0, pitch - lw * 1.1) / fold : Infinity
        const tight = T.stream ? clamp((pitch * (1 + partAt(t0, cords) * TAU * K * Math.cos(TAU * K * raw + turn * t0)) - lw) / (lw * 0.9), 0, 1) : 1
        const stands = puffs && single && (T.on || T.rough) ? outness(S, angle(centred), look) : 1
        const skinny = (T.on > 0 ? 1 - T.on * (1 - stands) : 1 + T.on * stands) * (1 - (puffs ? T.rough * stands * hash(col, j, 5) : 0))
        const reachOut = out * skinny * fork.draw * tight * bunchAt(T, place, look) * (T.tie ? 1 - T.tie * (0.5 - 0.5 * waveAt(T, place, look)) : 1) * (1 - T.jitter * hash(col + k * N, row, S.seed)) * (col % 2 ? 1 - T.alt : 1)
        // both colours stitch everywhere, side by side or crossing
        const even = T.sides > 0 || ((T.cross !== 0 || T.moire !== 0) && d.pattern.type === 'all'), merged = skip > 1 && turns && !even // a preview shows only the colour that will be in front, or its thick lines would hide the pattern
        const both = T.both || type === 'line' || even, push = merged ? (strength >= 0.5 ? strength : both ? 1 - strength : 0) : second ? (even ? strength : (both ? 1 : 0.5) * (1 - strength)) : on ? strength : 0
        const seen = !merged ? slot : strength >= 0.5 === on ? slot : slots[on ? Math.min(L - 1, j + 1) : j - 1]
        // creases are drawn darker, but not where two colours take turns: there this number tells which one is in front
        const deep = puffs && single && !turns ? 0.3 + 0.7 * outness(S, angle(centred), here) : 1
        let most = Math.min(reachOut * (straightUp && push && out > hold ? carried(col) : 1), free)
        if (push && (loops.length > 1 || S.necks > 1 || S.legs > 1)) { const [x, y] = at(centred, 0, 0); most *= splitRoom(x, y, push * most, loops, k) }
        // a stitch shorter than a line is wide holds on to nothing by its ends, so it lies on the layer below instead
        const far = push * most
        if (turns && type !== 'line' && far > ledge && far < lw) most *= lerp(ledge, far, (far - ledge) / (lw - ledge)) / far
        const straight = type !== 'line' && ((merged ? false : second ? !both : !on) || push === 0), wideOpen = loopy ? holeAt(push * most) : 1
        const shape: [number, number][] = straight ? [[0, 0], [0.5, 0]] : wideOpen < 1 ? unit.map(([x, y], i) => [lerp(i / unit.length, x, wideOpen), y]) : unit
        const share = push && crowded ? (slimmer[Math.round(push * most * 20)] ??= slimBy(shape, push * most)) : 1
        const path = shape === unit ? whole : straight ? bare : follow(shape)
        for (const [x, y] of path) {
          const q = (c + x) / (spiral ? steps : N), raw = place0(c + x), s = comb(raw, time(c + x)), w = second && !both && !merged ? push : push * y
          rise = spiral ? q : 1
          const off = second && !both && !merged ? Math.min(w * most, ledge) : w * most, [px, py] = at(s, off, off * slant)
          const [h, more] = level(s, raw, rise), z = (spiral ? base0 + high * q : z1) + h
          // a spiral thins out bit by bit on its way round
          // a turn that runs on past a full round climbs less on each round, so it needs less plastic
          if (spiral) p.scale = lap * plump(lerp(j ? z0 - (top[j - 2] ?? 0) : high, high, q))
          p.add(px, py, z, placeAround(k, s, loops.length), V, seen, w * deep, Math.max(0.03, (spiral && wall === 0 ? q : 1) * (1 + T.extra * w) * more * share))
          if (spiral) continue
          const n = p.n - 1
          // the ring closes right on its own start
          if (q >= last - 1e-6) {
            const f = clamp((last - prior) / (q - prior || 1), 0, 1)
            for (let i = 0; i < 3; i++) p.pos[3 * n + i] = lerp(p.pos[3 * n - 3 + i], p.pos[3 * n + i], f)
            p.meta[4 * n + 3] = lerp(p.meta[4 * n - 1], p.meta[4 * n + 3], f)
            break stitching
          }
          prior = q
        }
      }
      if (spiral && j + 1 < L && cuts(j + 1)) p.travel() // the next turn starts right here, not on the next layer: that may be in another share
      if (!spiral) p.travel()
      else if (j === L - 1) {
        // last turn of a spiral: go round once more, thinning out, to leave a level rim
        rise = 1
        for (let i = 0; i <= 120; i++) { const s = comb(place0(steps)) + i / 120, [x, y] = at(s, 0, 0); p.add(x, y, H + level(s, uncomb(s))[0], s, V, slot, 0, Math.max(0.05, 1 - i / 120)) }
        p.travel()
      }
    }
  }
  layerStart[to] = p.n
  if (to === L) p.travel()
  if (tower) { box[0] = Math.min(box[0], -beside - tower.reach); box[3] = Math.max(box[3], beside + tower.reach) }

  const pos = p.pos.slice(0, 3 * p.n), meta = p.meta.slice(0, 4 * p.n), flow = p.flow.slice(0, p.n), { most, steady } = climbs[0].rise
  return {
    from, to, pos, meta, flow, layerStart, layerTop: top, layerSlot: slots, skip, sums: tally(d, pos, meta, flow),
    ends: { pos: Float32Array.of(...pos.slice(0, 3), ...pos.slice(-3)), meta: Uint16Array.of(...meta.slice(0, 4), ...meta.slice(-4)), flow: Float32Array.of(...flow.slice(0, 1), ...flow.slice(-1)) },
    facts: {
      changes, flush, tower: !!tower, slots: new Set(slots).size, spiral, box, reach, top: H + most, L, floor, block, minPitch, lift: most, steady: steady(1), logo: logo.fits && !d.shape.win?.flip && !S.open ? logo.width : 0, widen: (LOGO_MIN / 2 + margin) / (logo.room / 2 + margin),
      thinnest: top.reduce((a, z, j) => Math.min(a, z - (top[j - 1] ?? 0)), Infinity), lean: layers.angle, where: layers.where, eased: layers.eased, needs: layers.needs, glass: d.glass.on && !share ? glassRoom(d, d.glass, skip > 1) : null,
    },
  }
}

/** Puts the shares, in order, back together. */
export function join(d: Design, parts: Part[]): Toolpath {
  const [first] = parts, count = parts.reduce((a, p) => a + p.flow.length, 0)
  let { pos, meta, flow, layerStart } = first
  if (parts.length > 1) {
    pos = new Float32Array(3 * count); meta = new Uint16Array(4 * count); flow = new Float32Array(count); layerStart = new Uint32Array(first.facts.L + 1)
    let n = 0
    for (const p of parts) {
      pos.set(p.pos, 3 * n); meta.set(p.meta, 4 * n); flow.set(p.flow, n)
      for (let j = p.from; j <= p.to; j++) layerStart[j] = p.layerStart[j] + n
      n += p.flow.length
    }
  }
  return { pos, meta, flow, count, layerStart, layerTop: first.layerTop, layerSlot: first.layerSlot, skip: first.skip, stats: stats(d, parts) }
}

/** What the shares, in order, come to as one print. */
export function stats(d: Design, parts: Pick<Part, 'sums' | 'ends' | 'facts'>[]): Stats {
  const sums: Sums = { seconds: 0, drawn: 0, slow: 0, aside: 0, primed: 0, grams: [0, 0, 0, 0] }
  let last: Part['ends'] | null = null
  for (const { sums: s, ends: e } of parts) {
    add(sums, s)
    if (!e.flow.length) continue
    if (last) add(sums, tally(d, Float32Array.of(...last.pos.slice(3), ...e.pos.slice(0, 3)), Uint16Array.of(...last.meta.slice(4), ...e.meta.slice(0, 4)), Float32Array.of(last.flow[1], e.flow[0]))) // from the last point of one share to the first of the next
    last = e
  }
  return judge(d, { ...parts[0].facts, minPitch: Math.min(...parts.map(p => p.facts.minPitch)) }, sums)
}

/** Shrinks a stitch near the narrow place where necks or legs meet. */
export function splitRoom(x: number, y: number, off: number, loops: Float32Array[], k: number) {
  if (off < 0.05) return 1
  let near = Infinity
  for (let i = 0; i < loops.length; i++) if (i !== k) {
    const o = loops[i]
    for (let q = 0; q < o.length; q += 6) near = Math.min(near, (o[q] - x) ** 2 + (o[q + 1] - y) ** 2)
  }
  near = Math.sqrt(near)
  if (loops.length === 1) near = Math.hypot(x - centre(loops[0], 0), y - centre(loops[0], 1)) * 1.2
  return clamp((near - off) / (3 * off), 0, 1)
}
const centres = new WeakMap<Float32Array, [number, number]>()
function centre(o: Float32Array, axis: 0 | 1) {
  let c = centres.get(o)
  if (!c) { c = [0, 0]; for (let i = 0; i < o.length; i += 2) { c[0] += o[i]; c[1] += o[i + 1] } c[0] /= o.length / 2; c[1] /= o.length / 2; centres.set(o, c) }
  return c[axis]
}


/** Speed of the plain line, mm/s, under the flow limit. Where a line is fatter, only that stretch goes slower. */
export const pace = (d: Design, flow = d.print.flow) => Math.min(d.print.speed, flow / beadArea(d.print.lw, d.print.lh))

interface Sums { seconds: number; drawn: number; /** The same, with the stretches that go slower counted longer. */ slow: number; aside: number; primed: number; grams: number[] }
const add = (a: Sums, b: Sums) => { a.seconds += b.seconds; a.drawn += b.drawn; a.slow += b.slow; a.aside += b.aside; a.primed += b.primed; b.grams.forEach((g, i) => { a.grams[i] += g }) }
/** Travel time, and how much line and plastic these points take. */
export function tally(d: Design, pos: Float32Array, meta: Uint16Array, flow: Float32Array): Sums {
  const grams = [0, 0, 0, 0], per = grams.map((_, i) => (beadArea(d.print.lw, d.print.lh) * spool(d.print, i).density * spool(d.print, i).ratio) / 1000)
  const full = (pace(d) * beadArea(d.print.lw, d.print.lh)) / d.print.flow
  let seconds = 0, drawn = 0, slow = 0, aside = 0, primed = 0
  for (let i = 0; i + 1 < flow.length; i++) {
    const l = Math.sqrt((pos[3 * i + 3] - pos[3 * i]) ** 2 + (pos[3 * i + 4] - pos[3 * i + 1]) ** 2 + (pos[3 * i + 5] - pos[3 * i + 2]) ** 2)
    const slot = meta[4 * i + 2]
    if (slot === TRAVEL) seconds += l / 300 + 0.3
    else {
      const g = l * per[slot] * flow[i]
      drawn += l; slow += l * Math.max(1, flow[i] * full); grams[slot] += g
      if (meta[4 * i + 1] === 65535) { aside += l; primed += g }
    }
  }
  return { seconds, drawn, slow, aside, primed, grams }
}

function judge(d: Design, m: Facts, { seconds, drawn, slow, aside, primed, grams }: Sums): Stats {
  const P = d.print, S = d.shape, mat = MATERIALS[P.material], printer = PRINTERS[P.printer]
  const spools = grams.map((_, i) => spool(P, i)).filter((_, i) => grams[i] > 0), types = [...new Set(spools.map(s => s.type))], bases = new Set(types.map(baseOf))
  const speed = Math.min(pace(d, Math.min(...spools.map(s => s.flow))), ...spools.map(s => s.top), (m.steady * (drawn - aside)) / m.L / P.loops) // the more line in a ring, the more time there is to move up and down
  seconds = (seconds + slow / cooled(speed, drawn / m.L)) * 1.12 + m.changes * printer.changeSeconds + 300
  const warnings: Stats['warnings'] = [], stop = (text: string, printer?: true) => warnings.push({ level: 'stop', text, ...(printer && { printer }) }), care = (text: string) => warnings.push({ level: 'care', text })
  const w = m.box[2] - m.box[0], h = m.box[3] - m.box[1], [bw, bd, bh] = printer.bed
  if (w > bw - 6 || h > bd - 6) stop(`${Math.round(Math.max(w, h))} mm wide is too big for the ${printer.name} bed${m.tower ? ' with its purge tower' : ''}. Make it narrower.`, true)
  // a lamp in parts is checked part by part, by the lamp's own fit
  if (m.top > bh - 4 && !(d.lamp && d.lamp.kind !== 'pendant' && d.lamp.parts > 1 && !S.win)) stop(`${Math.round(m.top)} mm is too tall for the ${printer.name}. Its limit is ${bh - 4} mm.`, true)
  if (m.changes && !printer.multi && m.changes > 12) stop(`${m.changes} colour changes by hand is too many for the ${printer.name}. Use one colour or a few wide stripes.`, true)
  else if (m.changes && !printer.multi) care(`The ${printer.name} will pause ${m.changes === 1 ? 'once' : `${m.changes} times`} for you to swap the filament.`)
  if (m.slots > printer.slots && printer.multi) stop(`The ${printer.name} holds ${printer.slots} colours.`, true)
  if (bases.has('PLA') && bases.has('PETG')) care('PLA and PETG hardly stick to each other, so the piece can split where they meet. Use one type for all colours.')
  if (bases.has('TPU') && printer.flavor === 'bambu' && m.changes) care('Ordinary TPU is too soft for the AMS to feed. Use one made for the AMS.')
  const wears = types.filter(t => 'hard' in MATERIALS[t]).map(labelOf).join(' and '), grainy = types.filter(t => 'grains' in MATERIALS[t]).map(labelOf).join(' and ')
  if (wears) care(`${wears} wears out a brass nozzle. Use a hardened steel one.`)
  if (grainy && P.tip < 0.4) care(`${grainy} can block a ${P.tip} mm nozzle. Use 0.4 mm or larger.`)
  if (m.changes > 40 && printer.changeSeconds > 60) care(`${m.changes} colour changes add about ${Math.round((m.changes * printer.changeSeconds) / 3600)} hours here. The Snapmaker U1 is much faster at this.`)
  if (!m.logo && !S.win?.flip && !S.open) stop(`The foot is too small for the Nexify logo, which is at least ${LOGO_MIN} mm wide. Make the piece about ${Math.ceil(S.width * m.widen * 1.03)} mm wide.`)
  if (m.glass) {
    const r = m.glass, wide = d.glass.width
    if (r.width < wide) care(`The container inside is ${Math.round(wide)} mm wide, but only ${Math.floor(r.width)} mm fits, because of the wall ${Math.round(r.at)} mm up. Make it narrower, or the piece wider.`)
  }
  const { lean: angle, where, eased, needs } = m
  if (needs) stop(`This shape is too wide and flat to print without supports. Make it about ${needs} mm tall, or narrower.`)
  else if (eased !== null) care(`The wall around ${Math.round(eased)} mm up was too steep to hold itself, so it is spread over more height. The outlines stay the same.`)
  if (angle > 50 && !needs && d.stitch.out > 0 && d.stitch.type !== 'plain') care(`The wall leans ${Math.round(angle)}° around ${Math.round(where)} mm up. It holds itself, but stitches that reach out there may droop.`)
  if (P.lw * (1 + d.stitch.extra) > P.tip * 3.1) care('The lines swell to more than three times the nozzle. Lower "Extra plastic", or fit a bigger nozzle.')
  else if (P.lw > P.tip * 2.05) care(`A ${P.lw.toFixed(2)} mm line is more than twice the ${P.tip} mm nozzle. The edges may not press down well.`)
  const usual = heat(P.printer, P.material).flow
  if (P.flow > usual * 1.5) care(`The flow limit is well above the usual ${usual} mm³/s for ${labelOf(P.material)}. If the line gets thin or the motor clicks, lower it.`)
  if (m.lift > 2) care('Waves this high can touch the fan duct around the nozzle. Check the space on your printer first.')
  if (m.minPitch < P.lw * 1.35 && d.stitch.type !== 'plain') care('The stitches are crowded at the narrowest part, so they flatten there. Use fewer around.')
  if (d.stitch.type === 'line' && takesTurns(d.color.mode) && d.stitch.out > P.lw * 0.75) care(`The smooth line moves ${d.stitch.out.toFixed(1)} mm between layers, so a ${P.lw.toFixed(2)} mm line barely rests on the one below. Keep "How far out" under ${(P.lw * 0.75).toFixed(1)} mm.`)
  const across = (Math.PI * S.width * 2 ** Math.abs(d.stitch.fork)) / d.stitch.count
  if (across > 14 && d.stitch.out > P.lw && !['plain', 'line'].includes(d.stitch.type) && (takesTurns(d.color.mode) || d.stitch.drift % 1 || d.stitch.every > 1)) care(`Some stitches are ${Math.round(across)} mm wide and hang between their two ends. Use more around${d.stitch.fork ? ', or fewer splits' : ''}, so they do not droop.`)
  if (d.stitch.out > 5 && d.stitch.type !== 'plain') care('Stitches this long will droop. That can look good, but test a short piece first.')
  if (S.legs > 1 && !P.brim) care('Separate legs hold the bed better with a brim.')
  return { layers: m.L, speed, seconds, changes: m.changes, tower: primed, flush: (m.flush * mat.density) / 1000, grams, spiral: m.spiral, box: m.box, reach: m.reach, top: m.top, thinnest: m.thinnest, lean: angle, needs, logo: m.logo, widen: m.widen, glass: m.glass?.width ?? null, warnings }
}

/** Grows (out > 0) or shrinks an outline by out mm along each corner's middle direction. Fine for the smooth, round outlines fitted parts are made of. */
export function offset(o: Float32Array, out: number): Float32Array {
  const m = o.length / 2, r = new Float32Array(o.length)
  let area = 0; for (let i = 0, j = m - 1; i < m; j = i++) area += o[2 * j] * o[2 * i + 1] - o[2 * i] * o[2 * j + 1]
  const turn = area > 0 ? 1 : -1 // outward is to the right of the way round
  for (let i = 0; i < m; i++) {
    const a = (i + m - 1) % m, b = (i + 1) % m
    const ax = o[2 * i] - o[2 * a], ay = o[2 * i + 1] - o[2 * a + 1], bx = o[2 * b] - o[2 * i], by = o[2 * b + 1] - o[2 * i + 1]
    const la = Math.hypot(ax, ay) || 1, lb = Math.hypot(bx, by) || 1
    let nx = ay / la + by / lb, ny = -ax / la - bx / lb; const ln = Math.hypot(nx, ny) || 1; nx /= ln; ny /= ln
    const k = clamp(1 / Math.max(0.5, nx * (ay / la) + ny * (-ax / la)), 1, 2) // keep the wall even at corners
    r[2 * i] = o[2 * i] + turn * nx * out * k; r[2 * i + 1] = o[2 * i + 1] + turn * ny * out * k
  }
  return r
}

/** A fitted part: walls round every outline and hole, then solid lines between, layer by layer, with the logo left out of the lowest two. */
function solidPart(d: Design, share: number, shares: number): Part {
  const S = d.shape, P = d.print, { stages } = S.solid!, lh = P.lh, lw = P.lw, H = Math.max(...stages.map(s => s.to))
  const L = Math.max(2, Math.round(H / lh)), top = Float32Array.from({ length: L }, (_, j) => ((j + 1) * H) / L), from = Math.floor((L * share) / shares), to = Math.floor((L * (share + 1)) / shares)
  const walls = Math.max(2, P.loops), slot = d.color.a, slots = new Uint8Array(L).fill(slot)
  const thin = thinLine(P), thinFlow = beadArea(thin, lh) / beadArea(lw, lh), margin = logoMargin(P), base = stages[0], logo = solidLogo([base.outer, ...base.holes], margin)
  const mark = logo.fits && !share ? around(logo.width, thin / 2).sort((a, b) => a[0] - b[0]) : []
  const lc = Math.cos(logo.angle), ls = Math.sin(logo.angle)
  for (const o of mark) for (let i = 0; i < o.length; i += 2) { const x = o[i], y = o[i + 1]; o[i] = logo.x + x * lc - y * ls; o[i + 1] = logo.y + x * ls + y * lc }
  const p = new Points(), layerStart = new Uint32Array(L + 1), box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const st of stages) for (let i = 0; i < st.outer.length; i += 2) { box[0] = Math.min(box[0], st.outer[i]); box[1] = Math.min(box[1], st.outer[i + 1]); box[2] = Math.max(box[2], st.outer[i]); box[3] = Math.max(box[3], st.outer[i + 1]) }
  const line = (o: Float32Array, z: number, flow: number) => { for (let i = 0; i <= o.length; i += 2) p.add(o[i % o.length], o[(i + 1) % o.length], z, 0, 0, slot, 0, flow); p.travel() }
  for (let j = from; j < to; j++) {
    layerStart[j] = p.n
    const z = top[j], here = z - lh / 2, st = stages.find(s => here >= s.from && here < s.to) ?? stages[stages.length - 1]
    // inside walls first, so the outside one is laid against them and stays true to size
    let outer = st.outer, holes = st.holes
    for (const piece of [st, ...(st.islands ?? [])]) {
      const rings: Float32Array[] = []
      for (let w = 0; w < walls; w++) { rings.push(offset(piece.outer, -(w + 0.5) * lw), ...piece.holes.map(h => offset(h, (w + 0.5) * lw))) }
      for (const r of rings.reverse()) line(r, z, 1)
      outer = offset(piece.outer, -(walls - 0.5) * lw); holes = piece.holes.map(h => offset(h, (walls - 0.5) * lw))
      const logoHoles = j < 2 && piece === base ? mark : []
      for (const h of logoHoles) line(h, z, thinFlow)
      fill(p, [outer, ...holes, ...logoHoles], [lw, ...holes.map(() => lw), ...logoHoles.map(() => thin)], z, lw, lh, j % 2 ? Math.PI / 4 : -Math.PI / 4, slot)
    }
  }
  layerStart[to] = p.n
  p.travel()
  const pos = p.pos.slice(0, 3 * p.n), meta = p.meta.slice(0, 4 * p.n), flow = p.flow.slice(0, p.n)
  return {
    from, to, pos, meta, flow, layerStart, layerTop: top, layerSlot: slots, skip: 1, sums: tally(d, pos, meta, flow),
    ends: { pos: Float32Array.of(...pos.slice(0, 3), ...pos.slice(-3)), meta: Uint16Array.of(...meta.slice(0, 4), ...meta.slice(-4)), flow: Float32Array.of(...flow.slice(0, 1), ...flow.slice(-1)) },
    facts: {
      changes: 0, flush: 0, tower: false, slots: 1, spiral: false, box, reach: Math.max(-box[0], -box[1], box[2], box[3]), top: H, L, floor: L, block: 1, minPitch: Infinity, lift: 0, steady: 1e9,
      logo: logo.fits ? logo.width : 0, widen: 1.2, thinnest: H / L, lean: 0, where: 0, eased: null, needs: 0, glass: null,
    },
  }
}

/** Where the logo goes on a part's foot, clear of its edge and every hole: tried at the middle and all round it. */
export function solidLogo(outlines: Float32Array[], margin: number) {
  const [o] = outlines
  let cx = 0, cy = 0, R = 0; for (let i = 0; i < o.length; i += 2) { cx += o[i]; cy += o[i + 1] } cx /= o.length / 2; cy /= o.length / 2
  for (let i = 0; i < o.length; i += 2) R = Math.max(R, Math.hypot(o[i] - cx, o[i + 1] - cy))
  const inside = (x: number, y: number) => outlines.reduce((n, q) => { let c = false; for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) if ((q[i + 1] > y) !== (q[j + 1] > y) && x < q[j] + ((y - q[j + 1]) / (q[i + 1] - q[j + 1])) * (q[i] - q[j])) c = !c; return n + (c ? 1 : 0) }, 0) === 1
  let best = { x: cx, y: cy, angle: 0, width: 0 }
  for (let ring = 0; ring <= 6; ring++) for (let a = 0; a < (ring ? 24 : 1); a++) {
    const x = cx + (R * ring * Math.cos((a * Math.PI) / 12)) / 7, y = cy + (R * ring * Math.sin((a * Math.PI) / 12)) / 7
    if (!inside(x, y)) continue
    for (let q = 0; q < 12; q++) {
      const angle = (q * Math.PI) / 12, c = Math.cos(angle), s = Math.sin(angle); let room = Infinity
      for (const k of outlines) for (let i = 0; i < k.length; i += 2) { const u = k[i] - x, v = k[i + 1] - y; room = Math.min(room, Math.max(Math.abs(u * c + v * s) - margin, (Math.abs(v * c - u * s) - margin) * (WIDE / HIGH))) }
      if (2 * room > best.width) best = { x, y, angle, width: 2 * room }
    }
  }
  return { ...best, fits: best.width >= LOGO_MIN, width: Math.max(LOGO_MIN, Math.min(LOGO_MAX, best.width * 0.7)) }
}
