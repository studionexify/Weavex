import { type Design, type StitchType, MATERIALS, clamp, hash, lerp, smooth, takesTurns } from './design.ts'
import { outlines, placeAround } from './shape.ts'
import { type Plan, plan } from './support.ts'
import { relief } from './relief.ts'
import { mended, patternAt } from './pattern.ts'
import { PRINTERS, heat, spool } from './printers.ts'
import { LOGO_MIN, around, placeLogo } from './logo.ts'
import { bunchAt, cordsAt, forkAt, steadied, swayAt } from './motion.ts'
import { rising, waveAt } from './rise.ts'
import { room as glassRoom } from './glass.ts'
import { flushed, towerShape } from './purge.ts'

const TAU = Math.PI * 2
const frac = (x: number) => x - Math.floor(x)
/** Marks a point whose following segment is a travel move, not plastic. */
export const TRAVEL = 255

/** Longest straight line along the wall within a stitch, mm. */
const STRIDE = 1.6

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
  warnings: { level: 'stop' | 'care'; text: string }[]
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
    case 'loop': return n(14, t => [t + ((1.2 + width * 2.4) / TAU) * Math.sin(TAU * t), 0.5 - 0.5 * Math.cos(TAU * t)])
  }
}

const counted = new Map<string, number>()
/** How many lines stand side by side in one stitch, against the two of a plain wave. */
function legsOf(type: StitchType, width: number) {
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
function layerSlots(d: Design, { L: layers, H, mid }: Plan): Uint8Array {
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
class Points {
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
const thinLine = (P: Design['print']) => Math.min(P.lw, P.tip * 1.1)
/** Clear space the logo needs inside the edge of the foot: the wall, a line round the logo, and a little air. */
const logoMargin = (P: Design['print']) => P.lw + thinLine(P) + 0.6
export const logoSpot = ({ shape, print }: Pick<Design, 'shape' | 'print'>) => placeLogo(outlines(shape, print.lh / 2 / shape.height), logoMargin(print))

/** Everything about a path that is known before its lines are added up. */
type Facts = Pick<Stats, 'changes' | 'flush' | 'spiral' | 'box' | 'reach' | 'top' | 'thinnest' | 'lean' | 'needs' | 'logo' | 'widen'> &
  { tower: boolean; slots: number; L: number; floor: number; block: number; minPitch: number; lift: number; steady: number; where: number; eased: number | null; glass: { width: number; at: number } | null }
export interface Part { from: number; to: number; pos: Float32Array; meta: Uint16Array; flow: Float32Array; layerStart: Uint32Array; layerTop: Float32Array; layerSlot: Uint8Array; skip: number; sums: Sums; /** Its first and last point. */ ends: Pick<Toolpath, 'pos' | 'meta' | 'flow'>; facts: Facts }

export const makePath = (d: Design): Toolpath => join(d, [makePart(d)])

/** One share of the layers, so several processor cores can work on a path at once. Together the shares are exactly the whole path.
 *  With skip above 1 it is a quick preview, never to be printed: groups of layers are left out, and the others spread over their place. */
export function makePart(d: Design, share = 0, shares = 1, skip = 1): Part {
  const { shape: S, print: P } = d, T = steadied(d), drawing = d.pattern.image && { ...d.pattern, image: mended(d.pattern, (Math.PI * S.width) / Math.max(1, Math.round(d.pattern.size / 4)), S.height) }, pattern = drawing || d.pattern
  const printer = PRINTERS[P.printer], lh = P.lh, lw = P.lw
  const layers = plan(d, skip > 1), { L, H, top, mid } = layers, plump = (h: number) => beadArea(lw, h) / beadArea(lw, lh)
  // as thick as asked for, which takes more layers where they are thin
  let floor = Math.max(4, P.floor); while (floor < L && top[floor - 1] < Math.max(4, P.floor) * lh - lh / 2) floor++
  floor = Math.min(floor, L - 2)
  // the lowest two layers leave the logo out, in a line as fine as the nozzle allows, and the ones above close it
  const thin = thinLine(P), thinFlow = beadArea(thin, lh) / beadArea(lw, lh), margin = logoMargin(P), logo = logoSpot(d), mark = logo.fits ? around(logo.width, thin / 2).sort((a, b) => a[0] - b[0]) : []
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
  // A spiral meets itself one layer higher, so it only has no join where every layer is alike. Everything else is made of level, closed rings.
  const spiral = S.necks < 2 && S.legs < 2 && P.loops < 2 && !turns && !changes && !d.bands.length && tall === 1 && T.drift % 1 === 0 && !T.flip && !T.sway && !T.cross && !T.moire && !T.stream && !T.bunch && !T.fork && !T.climb && !(T.lift && (T.liftTurn || T.liftBeat)) && !(T.tie && (T.liftTurn || T.liftBeat))
  // as in a slicer, only prints that change colour by themselves get a tower, and it ends at the last change
  const tower = P.tower && changes && printer.multi ? towerShape(lw, beadArea(lw, slim), top[last], printer.towerBrim) : null
  let minPitch = Infinity
  const thinnest = Math.min(1, beadArea(Math.max(P.tip, lh), lh) / beadArea(lw, lh))
  const box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity]

  // the tower stands behind the piece on the left, where a round piece leaves room, so measure the piece first
  let corner = 0
  for (let i = 0; i <= 40; i++) for (const o of outlines(S, i / 40, 60)) for (let k = 0; k < o.length; k += 2) {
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
  const partAt = (j: number, cords: number) => clamp((T.stream * Math.cos(TAU * T.streamUp * mid(j))) / cords, -widest, widest)
  const climbs = [1, Math.max(S.necks, S.legs)].map(n => { const cords = cordsIn(n); return { n, cords, rise: rising({ ...d, stitch: T }, layers, floor, cords, { most: widest * cords }) } })

  const puffs = S.puff !== 'none' && S.puffOut > 0, smoothWall: Design['shape'] = { ...S, puff: 'none' }
  const cut = (i: number) => (i ? floor + Math.round(((L - floor) * i) / shares) : 0), from = cut(share), to = cut(share + 1)
  // whole groups stay together, so both colours and both kinds of row are still seen
  const block = T.tall > 1 ? every : 2 * every
  // Every ring fades in on top of the last layer and fades out over its own start, and the next one begins where it ended.
  // So the nozzle never stops on the wall, which would leave a pit there. The places wander, so they never line up either.
  const lap = Math.min(0.2, (12 * Math.max(S.necks, S.legs)) / (Math.PI * S.width)), begins = (j: number) => (j * P.loops + 0.8 * hash(j, 3, 7)) * lap
  // a line pushed out beyond this from one layer to the next has nothing under it
  const hold = 0.65 * lw, slowly = (size: number) => clamp(size / (0.4 * lw), 5, (L - floor) / 3)
  // where stitches stand in straight columns, each one may only grow and shrink as fast as the layer below can carry it
  const straightUp = every === 1 && !turns && skip === 1 && T.drift % 1 === 0 && T.type !== 'line' && (T.bunch > 0 || T.tie > 0 || d.pattern.type !== 'all'), grown = new Map<string, Float32Array>()
  for (let j = from; j < to; j++) {
    layerStart[j] = p.n
    let z1 = top[j]
    if (skip > 1 && j >= floor) { const i = (j - floor) % (block * skip); if (i >= block) continue; z1 = top[Math.min(L - 1, j - i + i * skip + skip - 1)] }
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
    const begin = spiral ? 0 : begins(j)
    if (tower && j <= last) {
      p.travel()
      for (const line of tower.layer(j, slot !== slots[j - 1], beadArea(lw, high))) { for (const [x, y] of line) p.add(x - beside, y + beside, z1, 0, 65535, slot, 0, 1); p.travel() }
    }
    for (let k = 0; k < loops.length; k++) {
      const o = loops[k], m = o.length / 2, e = flat[k]
      const len = new Float32Array(m + 1), nx = new Float32Array(m), ny = new Float32Array(m)
      for (let i = 0; i < m; i++) {
        const a = (i + 1) % m, b = (i + m - 1) % m
        len[i + 1] = len[i] + Math.sqrt((e[2 * a] - e[2 * i]) ** 2 + (e[2 * a + 1] - e[2 * i + 1]) ** 2)
        const dx = o[2 * a] - o[2 * b], dy = o[2 * a + 1] - o[2 * b + 1], q = Math.sqrt(dx * dx + dy * dy) || 1
        nx[i] = dy / q; ny[i] = -dx / q
      }
      const girth = len[m], { cords, rise: up } = climbs[loops.length > 1 ? 1 : 0], part = T.stream ? partAt(j, cords) : 0, was = T.stream ? partAt(j - 1, cords) : 0, turn = TAU * K * T.streamTurn, phase = turn * t, before = turn * mid(j - 1)
      /** How far off level the nozzle is at s around, and the plastic that takes. raw is s before the columns were combed. */
      const level = (s: number, raw: number) => {
        if (!up.any) return [0, 1] as const
        const h = up.height(j, s, raw)
        return [h, clamp(1 + (h - up.height(j - 1, s, raw + part * Math.sin(TAU * K * raw + phase) - was * Math.sin(TAU * K * raw + before))) / high, 0.4, 1.6)] as const
      }
      const uncomb = (s: number) => { let raw = s; if (part) for (let i = 0; i < 24; i++) raw = s - part * Math.sin(TAU * K * raw + phase); return raw }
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
      const corner = (s: number) => {
        const g = (s - Math.floor(s)) * girth; let a = 0, b = m
        while (b - a > 1) { const c = (a + b) >> 1; if (len[c] <= g) a = c; else b = c }
        return a
      }
      /** How far the wall turns inwards between two places, in radians. */
      const bend = (s0: number, s1: number) => { const a = corner(s0), b = corner(s1); return Math.atan2(nx[b] * ny[a] - nx[a] * ny[b], nx[a] * nx[b] + ny[a] * ny[b]) }
      /** Plastic and height at q turns into a ring that overlaps its start by `over` turns. */
      const fade = (q: number, over: number) => (q < over ? Math.max(0.1, q / over) : q > 1 ? Math.max(0.03, 1 - (q - 1) / over) : 1), dip = (q: number, over: number) => high * (up.any ? 0.3 : 0.85) * clamp(1 - q / over, 0, 1)
      const ring = (off: number, z: number, flow: number) => {
        const n = Math.max(120, m), over = j ? lap : 0
        for (let i = 0; i <= Math.ceil(n * (1 + over)); i++) { const q = i / n, s = q + begin, [x, y] = at(s, off, 0); p.add(x, y, over ? z - dip(q, over) : z, placeAround(k, s, loops.length), V, slot, 0, over ? flow * fade(q, over) : flow) }
        p.travel()
      }
      /** A plain ring further in. Corners too tight for it fold over themselves, so those points are left out. */
      const inner = (off: number, begin: number) => {
        let cx = 0, cy = 0, room = Infinity
        for (let i = 0; i < m; i++) { cx += o[2 * i] / m; cy += o[2 * i + 1] / m }
        for (let i = 0; i < m; i++) room = Math.min(room, Math.hypot(o[2 * i] - cx, o[2 * i + 1] - cy))
        if (off > room - lw * 1.5) return
        const n = puffs || S.ribs || S.lobes ? 240 : 120, keep: number[] = []
        let [ax, ay] = at(begin - 1 / n, 0, 0), [bx, by] = at(begin - 1 / n, -off, 0)
        for (let i = 0; i < n; i++) {
          const [x, y] = at(begin + i / n, 0, 0), [X, Y] = at(begin + i / n, -off, 0)
          if ((x - ax) * (X - bx) + (y - ay) * (Y - by) > 0) keep.push(X, Y, frac(begin + i / n))
          ax = x; ay = y; bx = X; by = Y
        }
        if (keep.length < 30) return
        const all = keep.length / 3
        for (let c = 0; c <= Math.round(all * (1 + lap)); c++) { const i = 3 * (c % all), q = c / all, [h, more] = level(keep[i + 2], uncomb(keep[i + 2])); p.add(keep[i], keep[i + 1], z1 + h - dip(q, lap), placeAround(k, keep[i + 2], loops.length), V, slot, 0, more * fade(q, lap)) }
        p.travel()
      }
      if (!spiral || j <= floor) p.travel()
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

      const on = j % every === 0, second = turns && !on, other = turns ? second : row % 2 === 1, extra = other ? T.moire : 0
      const fork = forkAt(T, Math.min(1, ((row + 0.5) * tall) / L)), fine = cordsAt(T, (T.count + extra) / loops.length), N = fine / fork.fewer, pitch = girth / N
      minPitch = Math.min(minPitch, pitch)
      const wall = j - floor
      // stitches grow in from the floor, and shrink where they would touch each other or a neighbouring neck
      const room = clamp((pitch / legs - lw) / (lw * 0.9), 0, 1) * clamp(wall / slowly(size), 0, 1) * lerp(spiral ? 0 : 0.5, 1, clamp((L - 1 - j) / slowly(size), 0, 1))
      const out = size * room * Math.max(0, 1 + T.grow * (2 * t - 1)) * (1 - T.swell * (0.5 + 0.5 * Math.cos(TAU * T.swellCount * t)))
      const slant = T.flip && row % 2 ? -T.slant : T.slant
      for (let i = P.loops - 1; i >= 1; i--) inner(i * lw * 0.92, begin - i * lap)
      // narrow at the split, so the pattern runs straight on from the body, then wider
      const apart = Math.min(S.necks > 1 ? Math.abs(here - S.neckAt) * S.height : Infinity, S.legs > 1 ? Math.abs(here - S.legAt) * S.height : Infinity), meltWide = 0.22 * clamp(apart / 25, 0.03, 1)
      const cols = loops.length > 1 ? T.count : fine, shift = (frac(row * T.drift) + (turns ? (second ? 0.5 : -0.5) * T.sides : 0)) / N + (T.sway * swayAt(T, t) + (other ? 1 : -1) * T.cross * t) / fine, open = p.n
      // the ring may start and end in the middle of a stitch, exactly where the ring before and the next one do
      const r0 = spiral ? 0 : uncomb(begin), over = spiral ? 0 : uncomb(begins(j + 1) - (P.loops - 1) * lap) - r0, first = spiral ? 0 : Math.floor((r0 - shift) * N) - 1, last = 1 + over
      let prior = 0, begun = spiral // how far round the last point was, and whether the ring has begun
      /** Moves point I along its line to point K, to exactly q turns. qi and qk say where the two are. */
      const trim = (I: number, K: number, qi: number, qk: number, q: number) => {
        const f = clamp((q - qi) / (qk - qi || 1), 0, 1)
        for (let x = 0; x < 3; x++) p.pos[3 * I + x] += (p.pos[3 * K + x] - p.pos[3 * I + x]) * f
        p.meta[4 * I + 3] += (p.meta[4 * K + 3] - p.meta[4 * I + 3]) * f; p.meta[4 * I] = frac(placeAround(k, comb(r0 + q), loops.length)) * 65534
      }
      const comb = part ? (s: number) => s + part * Math.sin(TAU * K * s + phase) : (s: number) => s
      // where stitches stand so close that their lines would overlap, the lines get thinner, or the plastic piles up
      const crowded = type !== 'line' && pitch < (loopy ? 6 : 4 * legs) * lw, slimmer: number[] = []
      // a loop shorter than a few lines has no room for a hole, so it opens up as it grows
      const holeAt = (push: number) => clamp(push / (0.6 * lw) - 3, 0, 1)
      const slimBy = (shape: [number, number][], push: number) => {
        let long = 0
        for (let i = 0; i < shape.length; i++) { const [x, y] = shape[i], [X, Y] = shape[i + 1] ?? [1, 0]; long += Math.hypot((X - x) * pitch, (Y - y) * push) }
        return clamp((pitch * (push + lw)) / (long * lw), thinnest, 1)
      }
      /** How much of its full length stitch `col` wants in layer i, 0..1. The same whichever share asks. */
      const wants = (i: number, col: number) => {
        let all = grown.get(`${i} ${k} ${N}`)
        if (!all) { all = new Float32Array(N).fill(-1); grown.set(`${i} ${k} ${N}`, all); if (grown.size > 400) grown.clear() }
        if (all[col] < 0) {
          const t = mid(i), row = Math.floor(i / tall), raw = (frac(row * T.drift) + col + 0.5) / N + (T.sway * swayAt(T, t) + (row % 2 ? 1 : -1) * T.cross * t) / fine
          const u = placeAround(k, frac(T.stream ? raw + partAt(i, cords) * Math.sin(TAU * K * raw + turn * t) : raw), loops.length)
          all[col] = patternAt(pattern, u, t, Math.floor(u * cols), row, cols, rows, aspect) * bunchAt(T, u, t) * (T.tie ? 1 - T.tie * (0.5 - 0.5 * waveAt(T, u, t)) : 1)
        }
        return all[col]
      }
      /** The part of that it may have, so that it rests on the stitch below. */
      const carried = (col: number) => {
        const now = wants(j, col), step = hold / out; let most = now
        for (let i = 1; i * step < most; i++) most = Math.min(most, wants(Math.max(floor, j - i), col) + i * step, wants(Math.min(L - 1, j + i), col) + i * step)
        return now ? most / now : 1
      }
      /** Long stretches get points in between, so the line follows the wall instead of cutting its curves. */
      const follow = (shape: [number, number][]) => loopy || pitch > 2 * STRIDE ? shape.flatMap(([x, y], i): [number, number][] => {
        const [X, Y] = shape[i + 1] ?? [1, shape[0][1]], n = Math.ceil((Math.abs(X - x) * pitch) / STRIDE - 0.01)
        return n > 1 ? Array.from({ length: n }, (_, q) => [lerp(x, X, q / n), lerp(y, Y, q / n)]) : [[x, y]]
      }) : shape
      const whole = follow(unit), bare = follow([[0, 0], [0.5, 0]])
      stitching: for (let c = 0; c < (spiral ? N : N * (1 + over) + 3); c++) {
        const col = (((first + c) % N) + N) % N, raw = shift + (col + 0.5) / N, centred = comb(raw), su = frac(centred)
        const place = placeAround(k, su, loops.length), print = (u: number) => patternAt(pattern, u, spiral ? lerp(under, t, (c + 0.5) / N) : t, Math.floor(u * cols), row, cols, rows, aspect)
        // a neck holds a slice of the pattern, so its two ends melt together on the hidden side, between the necks
        const melt = loops.length > 1 ? clamp((su - 0.5) / meltWide + 1, 0, 1) * Number(su < 0.5) : 0
        const strength = melt ? lerp(print(place), print(frac(place - 1 / loops.length)), melt) : print(place)
        // inside a crease the stitches fan in towards each other, so they stop before they touch
        const fold = bend(comb(shift + (col - 0.5) / N), comb(shift + (col + 1.5) / N)) / 2, free = fold > 0.02 ? Math.max(0, pitch - lw * 1.1) / fold : Infinity
        const tight = part ? clamp((pitch * (1 + part * TAU * K * Math.cos(TAU * K * raw + phase)) - lw) / (lw * 0.9), 0, 1) : 1
        const reachOut = out * fork.draw * tight * bunchAt(T, place, t) * (T.tie ? 1 - T.tie * (0.5 - 0.5 * waveAt(T, place, t)) : 1) * (1 - T.jitter * hash(col + k * N, row, S.seed)) * (col % 2 ? 1 - T.alt : 1)
        // both colours stitch everywhere, side by side or crossing
        const even = T.sides > 0 || ((T.cross !== 0 || T.moire !== 0) && d.pattern.type === 'all')
        const both = T.both || type === 'line' || even, push = second ? (even ? strength : (both ? 1 : 0.5) * (1 - strength)) : on ? strength : 0
        // creases are drawn darker
        const deep = puffs && S.necks < 2 && S.legs < 2 ? 0.3 + 0.7 * clamp(relief(S, (corner(centred) / m) * TAU, here) / (S.puffOut * 0.8), 0, 1) : 1
        let most = Math.min(reachOut * (straightUp && push && out > hold ? carried(col) : 1), free)
        if (push && (loops.length > 1 || S.necks > 1 || S.legs > 1)) { const [x, y] = at(centred, 0, 0); most *= splitRoom(x, y, push * most, loops, k) }
        // a stitch shorter than a line is wide holds on to nothing by its ends, so it lies on the layer below instead
        const far = push * most
        if (turns && type !== 'line' && far > ledge && far < lw) most *= lerp(ledge, far, (far - ledge) / (lw - ledge)) / far
        const straight = type !== 'line' && ((second ? !both : !on) || push === 0), wideOpen = loopy ? holeAt(push * most) : 1
        const shape: [number, number][] = straight ? [[0, 0], [0.5, 0]] : wideOpen < 1 ? unit.map(([x, y], i) => [lerp(i / unit.length, x, wideOpen), y]) : unit
        const share = push && crowded ? (slimmer[Math.round(push * most * 20)] ??= slimBy(shape, push * most)) : 1
        const path = shape === unit ? whole : straight ? bare : follow(shape)
        for (const [x, y] of path) {
          const raw = shift + (spiral ? col + x : first + c + x) / N, s = comb(raw), w = second && !both ? push : push * y, q = (c + x + first) / N + shift - r0
          const edge = !spiral && (q < over || q > 1)
          const ramp = spiral ? clamp(s, 0, 1) : 1
          rise = ramp
          const off = second && !both ? Math.min(w * most, ledge) : w * most, [px, py] = at(s, off, off * slant)
          const [h, more] = level(s, raw), z = (spiral ? (skip > 1 ? z1 - high : z0) + high * ramp : edge ? z1 - dip(q, over) : z1) + h
          // a spiral thins out bit by bit on its way round
          if (spiral) p.scale = plump(lerp(j ? z0 - (top[j - 2] ?? 0) : high, high, ramp))
          const grown = spiral && wall === 0 ? ramp : 1
          p.add(px, py, z, placeAround(k, s, loops.length), V, slot, w * deep, Math.max(0.03, grown * (1 + T.extra * w) * more * share * (edge ? fade(q, over) : 1)))
          if (spiral) continue
          // the ring opens and closes in the middle of a line, exactly on its own start
          const n = p.n - 1
          if (!begun && q > 0) { begun = true; trim(n - 1, n, prior, q, 0) } else if (!begun) { p.copy(n, open); p.n = open + 1 }
          if (q >= last) { trim(n, n - 1, q, prior, last); break stitching }
          prior = q
        }
      }
      if (!spiral) p.travel()
      else if (j === L - 1) {
        // last turn of a spiral: go round once more, thinning out, to leave a level rim
        rise = 1
        for (let i = 0; i <= 120; i++) { const [x, y] = at(i / 120, 0, 0); p.add(x, y, H + level(i / 120, i / 120)[0], i / 120, V, slot, 0, Math.max(0.05, 1 - i / 120)) }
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
      changes, flush, tower: !!tower, slots: new Set(slots).size, spiral, box, reach, top: H + most, L, floor, block, minPitch, lift: most, steady: steady(1), logo: logo.fits ? logo.width : 0, widen: (LOGO_MIN / 2 + margin) / (logo.room / 2 + margin),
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
  const sums: Sums = { seconds: 0, drawn: 0, aside: 0, primed: 0, grams: [0, 0, 0, 0] }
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
function splitRoom(x: number, y: number, off: number, loops: Float32Array[], k: number) {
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

/** Cross-section of a printed line, mm2. */
export const beadArea = (lw: number, lh: number) => (lw - lh) * lh + Math.PI * (lh / 2) ** 2

/** Print speed that keeps even the fattest line under the flow limit, mm/s. */
export const pace = (d: Design, flow = d.print.flow) => Math.min(d.print.speed, flow / (beadArea(d.print.lw, d.print.lh) * (1 + d.stitch.extra)))

interface Sums { seconds: number; drawn: number; aside: number; primed: number; grams: number[] }
const add = (a: Sums, b: Sums) => { a.seconds += b.seconds; a.drawn += b.drawn; a.aside += b.aside; a.primed += b.primed; b.grams.forEach((g, i) => { a.grams[i] += g }) }
/** Travel time, and how much line and plastic these points take. */
function tally(d: Design, pos: Float32Array, meta: Uint16Array, flow: Float32Array): Sums {
  const grams = [0, 0, 0, 0], per = grams.map((_, i) => (beadArea(d.print.lw, d.print.lh) * spool(d.print, i).density) / 1000)
  let seconds = 0, drawn = 0, aside = 0, primed = 0
  for (let i = 0; i + 1 < flow.length; i++) {
    const l = Math.sqrt((pos[3 * i + 3] - pos[3 * i]) ** 2 + (pos[3 * i + 4] - pos[3 * i + 1]) ** 2 + (pos[3 * i + 5] - pos[3 * i + 2]) ** 2)
    const slot = meta[4 * i + 2]
    if (slot === TRAVEL) seconds += l / 200 + 0.3
    else {
      const g = l * per[slot] * flow[i]
      drawn += l; grams[slot] += g
      if (meta[4 * i + 1] === 65535) { aside += l; primed += g }
    }
  }
  return { seconds, drawn, aside, primed, grams }
}

function judge(d: Design, m: Facts, { seconds, drawn, aside, primed, grams }: Sums): Stats {
  const P = d.print, S = d.shape, mat = MATERIALS[P.material], printer = PRINTERS[P.printer]
  const spools = grams.map((_, i) => spool(P, i)).filter((_, i) => grams[i] > 0), types = new Set(spools.map(s => s.type))
  const speed = Math.min(pace(d, Math.min(...spools.map(s => s.flow))), (m.steady * (drawn - aside)) / m.L / P.loops) // the more line in a ring, the more time there is to move up and down
  seconds = (seconds + drawn / speed) * 1.12 + m.changes * printer.changeSeconds + 300
  const warnings: Stats['warnings'] = [], stop = (text: string) => warnings.push({ level: 'stop', text }), care = (text: string) => warnings.push({ level: 'care', text })
  const w = m.box[2] - m.box[0], h = m.box[3] - m.box[1], [bw, bd, bh] = printer.bed
  if (w > bw - 6 || h > bd - 6) stop(`${Math.round(Math.max(w, h))} mm wide is too big for the ${printer.name} bed${m.tower ? ' with its purge tower' : ''}. Make it narrower.`)
  if (m.top > bh - 4) stop(`${Math.round(m.top)} mm is too tall for the ${printer.name}. Its limit is ${bh - 4} mm.`)
  if (m.changes && !printer.multi && m.changes > 12) stop(`${m.changes} colour changes by hand is too many for the ${printer.name}. Use one colour or a few wide stripes.`)
  else if (m.changes && !printer.multi) care(`The ${printer.name} will pause ${m.changes === 1 ? 'once' : `${m.changes} times`} for you to swap the filament.`)
  if (m.slots > printer.slots && printer.multi) stop(`The ${printer.name} holds ${printer.slots} colours.`)
  if (types.has('PLA') && types.has('PETG')) care('PLA and PETG hardly stick to each other, so the piece can split where they meet. Use one type for all colours.')
  if (types.has('TPU') && printer.flavor === 'bambu' && m.changes) care('Ordinary TPU is too soft for the AMS to feed. Use one made for the AMS.')
  if (m.changes > 40 && printer.changeSeconds > 60) care(`${m.changes} colour changes add about ${Math.round((m.changes * printer.changeSeconds) / 3600)} hours here. The Snapmaker U1 is much faster at this.`)
  if (!m.logo) stop(`The foot is too small for the Nexify logo, which is at least ${LOGO_MIN} mm wide. Make the piece about ${Math.ceil(S.width * m.widen * 1.03)} mm wide.`)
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
  if (P.flow > usual * 1.5) care(`The flow limit is well above the usual ${usual} mm³/s for ${P.material}. If the line gets thin or the motor clicks, lower it.`)
  if (m.lift > 2) care('Waves this high can touch the fan duct around the nozzle. Check the space on your printer first.')
  if (m.minPitch < P.lw * 1.35 && d.stitch.type !== 'plain') care('The stitches are crowded at the narrowest part, so they flatten there. Use fewer around.')
  if (d.stitch.type === 'line' && takesTurns(d.color.mode) && d.stitch.out > P.lw * 0.75) care(`The smooth line moves ${d.stitch.out.toFixed(1)} mm between layers, so a ${P.lw.toFixed(2)} mm line barely rests on the one below. Keep "How far out" under ${(P.lw * 0.75).toFixed(1)} mm.`)
  const across = (Math.PI * S.width * 2 ** Math.abs(d.stitch.fork)) / d.stitch.count
  if (across > 14 && d.stitch.out > P.lw && !['plain', 'line'].includes(d.stitch.type) && (takesTurns(d.color.mode) || d.stitch.drift % 1 || d.stitch.every > 1)) care(`Some stitches are ${Math.round(across)} mm wide and hang between their two ends. Use more around${d.stitch.fork ? ', or fewer splits' : ''}, so they do not droop.`)
  if (d.stitch.out > 5 && d.stitch.type !== 'plain') care('Stitches this long will droop. That can look good, but test a short piece first.')
  if (S.legs > 1 && !P.brim) care('Separate legs hold the bed better with a brim.')
  return { layers: m.L, speed, seconds, changes: m.changes, tower: primed, flush: (m.flush * mat.density) / 1000, grams, spiral: m.spiral, box: m.box, reach: m.reach, top: m.top, thinnest: m.thinnest, lean: angle, needs, logo: m.logo, widen: m.widen, glass: m.glass?.width ?? null, warnings }
}
