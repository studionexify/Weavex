// The wall engine proven on the test prints of January 2027: one line from floor to rim, a foot under the stitches, long stitches stacked straight, joins hidden in scarfs and stitches. Every one-line wall and every test print uses it.
// shortcut: walls with loops inside still use makePart in path.ts, as their level rings and scarfs here were never printed; once a print proves them, this takes its place and path.ts loses its copy.
import { type Design, clamp, hash, lerp, smooth, takesTurns } from './design.ts'
import { outlines, placeAround, plain } from './shape.ts'
import { plan } from './support.ts'
import { hugged, isRaised, outness } from './relief.ts'
import { mended, patternAt } from './pattern.ts'
import { PRINTERS } from './printers.ts'
import { LOGO_MIN, around } from './logo.ts'
import { bunchAt, cordsAt, forkAt, steadied, swayAt } from './motion.ts'
import { rising, waveAt } from './rise.ts'
import { room as glassRoom } from './glass.ts'
import { primeOf, towerShape } from './purge.ts'
import { beadArea, flushed } from './bead.ts'
import { type Part, STRIDE, rounded, legsOf, layerSlots, Points, thinLine, logoMargin, splitRoom, tally, stitchPoints, logoSpot } from './path.ts'

const TAU = Math.PI * 2
const frac = (x: number) => x - Math.floor(x)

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
    return { m, X, Y, inset: edges[n] / 2 + 0.1 * w }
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

/** One share of the layers, so several processor cores can work on a path at once. Together the shares are exactly the whole path.
 *  With skip above 1 it is a quick preview, never to be printed: groups of layers are left out, and the others spread over their place. */
export function makeTrial(d: Design, share = 0, shares = 1, skip = 1): Part {
  // A strand longer than a few mm hangs down unless it lies on the one below, so long stitches stand straight above each other. Seen on the extremes print of December 2026: 2 mm held, 6 mm and more fell.
  const LONG = 3, FREE = 1.5, long = !takesTurns(d.color.mode) && d.stitch.out * Math.max(1, ...d.bands.map(b => b.size)) > LONG
  const { shape: S, print: P } = d, T = long ? { ...steadied(d), drift: 0 } : steadied(d), drawing = d.pattern.image && { ...d.pattern, image: mended(d.pattern, (Math.PI * S.width) / Math.max(1, Math.round(d.pattern.size / 4)), S.height) }, pattern = drawing || d.pattern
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
  const p = new Points(), layerStart = new Uint32Array(L + 1), low = new Map<number, number>() // points where the line is thinner than its layer: how much of the height is missing
  const seenAt = new Map<number, [number, number]>()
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
  // With loops inside, every layer is a level ring too: the line has to go inside once a layer, and level rings can hide that in a scarf.
  const spiral = S.necks < 2 && S.legs < 2 && !turns && P.loops < 2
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
  // where a spiral has to stop: at a new colour, and to print the tower
  const stops = (j: number) => slots[j] !== slots[j - 1] || (!!tower && j <= last)
  /** How far a stitch at place s would reach out, 0..1. */
  const stitched = (j: number, s: number, N: number, k = 0, of = 1) => {
    const t = mid(j), row = Math.floor(j / tall), band = bandAt(j), u = placeAround(k, frac(s), of), cols = of > 1 ? T.count : N
    if (tinted) return 1
    if ((band?.type ?? T.type) === 'line' || T.out * (band?.size ?? 1) === 0) return 0
    const v = patternAt(pattern, u, t, Math.floor(u * cols + 1e-6), row, cols, rows, aspect)
    return (turns && j % every ? 1 - v : v) * bunchAt(T, u, t) * (T.tie ? 1 - T.tie * (0.5 - 0.5 * waveAt(T, u, t)) : 1) * plain(S, frac(s) * TAU, t)
  }
  const seats = new Map<string, number>()
  /** Where the stitches of a layer hide the join of a ring best, in turns, or -1 on a plain layer. Each layer takes another place than the one below, as stacked joins leave a slit, but not far away, as long hops leave hairs. */
  const ownSeat = (j: number, k: number, of: number) => {
    const key = `${j} ${k} ${of}`; let seat = seats.get(key)
    if (seat === undefined) {
      const row = Math.floor(j / tall), second = turns && j % every !== 0, other = turns ? second : row % 2 === 1, fine = cordsAt(T, (T.count + (other ? T.moire : 0)) / of), N = fine / forkIn(row).fewer
      const shift = (frac(row * T.drift) + (turns ? (second ? 0.5 : -0.5) * T.sides : 0)) / N + (T.sway * swayAt(T, mid(j)) + (other ? 1 : -1) * T.cross * mid(j)) / fine
      const all = Array.from({ length: N }, (_, c) => Math.min(stitched(j, shift + (c - 0.5) / N, N, k, of), stitched(j, shift + (c + 0.5) / N, N, k, of))), best = Math.max(...all), good = all.flatMap((v, c) => v >= 0.9 * best || v * T.out * (bandAt(j)?.size ?? 1) > 1.2 ? [c] : [])
      seats.set(key, seat = best < 0.2 ? -1 : frac(shift + good[(j * (good.length > 5 ? 3 : 1) + Math.floor(j / good.length)) % good.length] / N))
    }
    return seat
  }
  /** Each turn of a spiral: where it starts, how many stitches more than one turn it takes, and how far its columns must shift to stand right for its row. */
  const begin = new Float64Array(L + 1), more = new Uint16Array(L), shifts = new Float64Array(L)
  if (spiral) for (let j = floor; j < L; j++) {
    const row = Math.floor(j / tall), fine = cordsAt(T, T.count), N = fine / forkIn(row).fewer, t = mid(j - 1), off = frac(row * T.drift) / N + lean(row, t, fine)
    if (j === floor) begin[j] = off
    const d = (off - begin[j]) * N; shifts[j] = (d - (tall > 1 ? Math.floor(d + 1e-3) : Math.ceil(d - 0.5))) / N
    if (j + 1 < L && stops(j + 1)) more[j] = 1 + Math.floor(hash(j, 3, 7) * 0.06 * N) // it runs on for a few stitches before a stop, so they never line up
    begin[j + 1] = begin[j] + more[j] / N + shifts[j] + lean(row, mid(j), fine) - lean(row, t, fine)
  }
  // Rings close in a groove, where one stitch ends and the next begins, in another groove on every layer. Both ends are full lines that meet edge to edge, this many mm apart, as in the owner's sliced files.
  // Ends that thin out over each other do not print: the nozzle squeezes out a blob where it lands low, and the thin stretch after it stays hungry.
  const GAP = 0.15 * P.tip
  // With a loop inside, the wall starts and stops on that loop, TAIL mm away from the fold, so the outside never shows a join. The two legs of the fold stand FOLD mm to each side of it, and need this share of a full line.
  const TAIL = 2.5, FOLD = 0.5 * lw, LEG = 0.55, step = 0.92 * lw
  // Wherever this many mm of plain wall are free, the outer line is closed by a scarf instead: it begins as a wedge that rises over that length, and ends thinning out over that wedge.
  // It is laid before the loop inside, or the low nozzle would plough through that. The loop inside starts where the outer line ended and goes round once.
  // From there the next layer runs straight on: up by LOW of a layer, at least TAIL further along on the loop's line, thin, to the next free place, and out to its own wedge. So the wall is one line without a stop, and its scarfs climb around the piece.
  const SCARF = [12, 7], LOW = 0.1, REACHES = 55
  /** How many loops have room inside an outline. */
  const loopsIn = (o: Float32Array, most: number) => {
    const m = o.length / 2; let cx = 0, cy = 0, room = Infinity
    for (let i = 0; i < m; i++) { cx += o[2 * i] / m; cy += o[2 * i + 1] / m }
    for (let i = 0; i < m; i++) room = Math.min(room, Math.hypot(o[2 * i] - cx, o[2 * i + 1] - cy))
    return clamp(Math.floor((room - 1.5 * lw) / step), 0, most)
  }
  type Scarf = { /** Where it starts, and how long it is, in turns. */ at: number; long: number; /** How far before it the nozzle lands, or comes from the layer below. */ lead: number; /** Whether the line of the layer below runs on into it. */ runs: boolean }
  const scarfs = new Map<number, (Scarf | null)[]>([[0, []]])
  /** The scarf of ring k in layer j, or null where stitches leave no room for one. Each follows from the one below, so every share finds the same. */
  const scarfOf = (j: number, k: number): Scarf | null => {
    for (let i = scarfs.size; i <= j; i++) {
      const t = mid(i), loops = outlines(S, layers.at(t)), flat = puffs ? outlines(smoothWall, layers.at(t), 360) : loops, row = Math.floor(i / tall), second = turns && i % every !== 0, other = turns ? second : row % 2 === 1
      const fine = cordsAt(T, (T.count + (other ? T.moire : 0)) / loops.length), N = fine / forkIn(row).fewer, shift = (frac(row * T.drift) + (turns ? (second ? 0.5 : -0.5) * T.sides : 0)) / N + (T.sway * swayAt(T, t) + (other ? 1 : -1) * T.cross * t) / fine
      scarfs.set(i, loops.map((o, k) => {
        if (!loopsIn(o, i < floor ? 1 : P.loops - 1)) return null
        const e = flat[k], m = e.length / 2, len = [0]; for (let c = 0; c < m; c++) len.push(len[c] + Math.hypot(e[(2 * c + 2) % (2 * m)] - e[2 * c], e[(2 * c + 3) % (2 * m)] - e[2 * c + 1]))
        const girth = len[m], angle = (s: number) => { let c = 0; const g = frac(s) * girth; while (len[c + 1] < g) c++; return ((c + (g - len[c]) / (len[c + 1] - len[c] || 1)) / m) * TAU }
        const busy = i < floor ? [] : Array.from({ length: N }, (_, c) => stitched(i, shift + (c + 0.5) / N, N, k, loops.length) > 0), any = busy.includes(true)
        const under = scarfs.get(i - 1)![k], tail = Math.min(TAIL / girth, 0.2), end = under ? under.at + under.long : hash(1, 9, 3 + k)
        // it starts where a stitch does, or on a plain layer where the line has a point: so points stand above each other, and stitches and ridges stay in line
        const grid = N * (any ? 1 : 2 * Math.max(1, Math.ceil((0.5 * girth) / N / (climbs[loops.length > 1 ? 1 : 0].rise.any ? STRIDE / 2 : STRIDE) - 0.01))), step = 1 / grid
        const begin = shift + Math.ceil((end + tail - shift) * grid - 1e-6) / grid
        let best: Scarf | null = null, least = Infinity; const free: number[] = []
        const goes = !!under && loops.length === 1 && scarfs.get(i - 1)!.length === 1 && i > floor && P.loops === 2 && !bent && slots[i] === slots[i - 1] && !(tower && i <= last)
        // a short scarf close by is better than a long one that the line cannot run on to
        for (const [mm, far] of [[SCARF[0], REACHES], [SCARF[1], REACHES], [SCARF[0], girth], [SCARF[1], girth]]) {
          const long = Math.min(mm, 0.15 * girth) / girth
          for (let s = begin; (s - begin) * girth < Math.min(far, girth); s += step) {
            let bad = 0
            if (any) for (let c = Math.round((s - shift) * N); c < (s + long - shift) * N - 1e-6; c++) if (busy[((c % N) + N) % N]) bad = Infinity
            if (puffs) for (let q = 0; q <= 6 && bad <= least; q++) bad += Math.max(0, outness(S, angle(s + (long * q) / 6), t) - 0.02)
            if (!bad) free.push(s)
            if (bad < least) { least = bad; best = { at: frac(s), long, lead: s - end, runs: false } }
          }
          if (free.length) break
        }
        if (best) {
          // the very next place if that is free, so the scarfs climb evenly, or else any free place in reach, so they never stand in a column
          if (free.length && !(goes && (free[0] - begin) * girth < 6)) { const s = free[Math.floor(hash(i, 9, 3 + k) * free.length)]; best.at = frac(s); best.lead = s - end }
          best.runs = goes && best.lead * girth < REACHES + 9
          if (!best.runs) best.lead = tail
        }
        return best
      }))
    }
    return scarfs.get(j)![k] ?? null
  }
  // a line pushed out beyond this from one layer to the next has nothing under it
  const hold = 0.65 * lw, slowly = (size: number) => clamp(size / (long ? lw : 0.4 * lw), 5, (L - floor) / 3)
  // where stitches stand in straight columns, each one may only grow and shrink as fast as the layer below can carry it
  const straightUp = every === 1 && !turns && skip === 1 && T.drift % 1 === 0 && T.type !== 'line' && (long || T.bunch > 0 || T.net !== undefined || T.tie > 0 || d.pattern.type !== 'all'), grown = new Map<string, Float32Array>()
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
      const joint = spiral || skip > 1 || !j ? null : scarfOf(j, k), slope = joint?.long ?? 0, hang = joint?.at ?? -1, own = spiral || skip > 1 || joint ? -1 : ownSeat(j, k, loops.length)
      const seat = joint ? hang : own, at1 = frac(seat - shift) * N, first = seat >= 0 ? (Math.abs(at1 - Math.round(at1)) < 1e-4 ? Math.round(at1) : at1) % N : Math.floor(hash(j, 3, 7 + k) * N), steps = N + more[j], lap = spiral ? N / steps : 1, from0 = begin[j], base = spiral ? Math.round((from0 + shifts[j] - frac(row * T.drift) / N - lean(row, under, fine)) * N) : first
      const leaning = spiral ? lean(row, t, fine) - lean(row, under, fine) : 0
      // Rows a single layer high shift bit by bit all the way round. Taller ones do it over a few stitches, each a little wider so that none stands out, somewhere else in every row.
      const ease = Math.min(12, steps / 3), slip = tall > 1 && shifts[j] * N > 0.01 ? hash(row, 5, 11) * (steps - ease) : -1
      /** Place around, before combing, after y stitches of this ring. */
      const place0 = (y: number) => spiral ? from0 + y / N + (slip < 0 ? y / steps : smooth(slip, slip + ease, y)) * shifts[j] + lerp(0, leaning, y / steps) : shift + (first + y) / N
      const time = (y: number) => spiral ? lerp(under, t, y / steps) : t, comb = (raw: number, t0 = t) => raw + combed(raw, t0)
      const r0 = comb(place0(0), under), inside = loopsIn(o, P.loops - 1), scarf = hang >= 0 ? slope : 0, last = scarf ? 1 + scarf : inside ? 1 : 1 - GAP / girth, base0 = skip > 1 ? z1 - high : z0
      const fold = FOLD / girth, tail = Math.min(TAIL / girth, 0.2)
      /** Loop i, further in, from place a to place b at one height. Corners too tight for it fold over themselves, so those points are left out. */
      const loop = (i: number, a: number, b: number, z: number, q: number, flow = 1) => {
        const n = Math.max(1, Math.round(Math.abs(b - a) * (puffs || S.ribs || S.lobes ? 240 : 120))); let ax = 0, ay = 0, bx = 0, by = 0
        for (let c = 0; c <= n; c++) {
          const s = lerp(a, b, c / n), [x, y] = at(s, 0, 0), [X, Y] = at(s, -i * step, 0), [h, more] = level(s, uncomb(s), q)
          if (!c || (x - ax) * (X - bx) + (y - ay) * (Y - by) > 0) p.add(X, Y, z + h, placeAround(k, s, loops.length), V, slot, 0, more * flow)
          ax = x; ay = y; bx = X; by = Y
        }
      }
      /** The last line laid turns into one leg of the fold. */
      const leg = () => { p.flow[p.n - 1] *= LEG }
      /** Comes to the start of the scarf on the line of the inside loop, as low and thin as the scarf starts, so the loop fits over it later. */
      const lead = (s: number, z: number) => { const n = p.n; loop(1, s - joint!.lead, s, z - (1 - LOW) * high, 1, LOW); for (let i = n; i < p.n; i++) low.set(i, 1 - LOW) }
      /** How much lower the nozzle is, and how full the line, at q turns into a ring closed by a scarf. */
      const wedge = (q: number) => q < scarf ? [(1 - LOW) * high * (1 - q / scarf), Math.max(0.05, LOW + (1 - LOW) * (q / scarf))] : [0, q > 1 - 1e-6 ? Math.max(0.03, (1 - LOW) * (1 - (q - 1) / scarf)) : 1]
      const ring = (off: number, z: number, flow: number) => {
        const hide = off === 0 && loopsIn(o, 1), sloped = hide && scarf > 0, end = sloped ? last : hide ? 1 : 1 - GAP / girth, n = Math.max(120, m), from = sloped ? hang : hash(j, 3, 7 + k)
        if (sloped) lead(from, z); else if (hide) loop(1, from + fold, from + fold, z, 1, LEG)
        for (let i = 0; i <= n * end + 1; i++) { const q = Math.min(i / n, end), s = q + from, [x, y] = at(s, off, 0), [drop, full] = sloped ? wedge(q) : [0, 1]; if (full < 1) low.set(p.n, 1 - full); p.add(x, y, z - drop, placeAround(k, s, loops.length), V, slot, 0, flow * full); if (q === end) break }
        if (sloped) loop(1, from + scarf, from + scarf - tail, z, 1, 0.05) // the floor fills this place, so the nozzle only runs dry here
        else if (hide) { leg(); loop(1, from - fold, from - fold - tail, z, 1, 0.05) }
        p.travel()
      }
      let on1 = false // whether the next layer runs on from this one
      if (spiral ? j <= floor || stops(j) : !joint?.runs) p.travel()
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
      if (inside) {
        for (let i = inside; i > 1; i--) { loop(i, r0, r0 - 1 + GAP / girth, z1, 1); p.travel() }
        if (scarf) lead(r0, z1); else { loop(1, r0 - fold - tail, r0 - 1 + fold, z1, 1); leg() }
      }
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
        const now = wants(j, col); let most = now
        // a long stitch reaches a line's width further than the one below it, and may end at once at the top
        const step = (long ? lw : hold) / out
        for (let i = 1; i * step < most; i++) most = Math.min(most, wants(Math.max(floor, j - i), col) + i * step, long ? 1 : wants(Math.min(L - 1, j + i), col) + i * step)
        return now ? most / now : 1
      }
      const stride = (up.any ? STRIDE / 2 : STRIDE) * (skip > 1 ? 2 : 1)
      /** Long stretches get points in between, so the line follows the wall instead of cutting its curves. */
      const follow = (shape: [number, number][]) => loopy || pitch > 2 * stride ? shape.flatMap(([x, y], i): [number, number][] => {
        const [X, Y] = shape[i + 1] ?? [1, shape[0][1]], n = Math.ceil((Math.abs(X - x) * pitch) / stride - 0.01)
        return n > 1 ? Array.from({ length: n }, (_, q) => [lerp(x, X, q / n), lerp(y, Y, q / n)]) : [[x, y]]
      }) : shape
      const whole = follow(skip > 3 && unit.length > 7 ? unit.filter((_, i) => i % 2 === 0) : skip > 1 ? unit : rounded(unit, pitch, out, lw)), bare = follow([[0, 0], [0.5, 0]])
      const lower = !straightUp && !turns && !tinted && type !== 'line' && skip === 1 && row * tall > floor ? row * tall - 1 : 0, below = lower ? (bandAt(lower)?.size ?? 1) / (band?.size || 1) : 0
      let prior = 0 // how far round the last point was
      const stitchAt = (c: number) => {
        const col = Math.floor((((base + c) % N) + N) % N), t0 = time(c + 0.5), look = straightUp ? t : t0, raw = place0(c + 0.5), centred = comb(raw, t0), su = frac(centred)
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
        // the lowest row of a raised patch has nothing under it, so it only reaches out part of the way for the next row to rest on
        const bearing = lower && push * reachOut > 2 * hold ? (2 * hold + reachOut * below * patternAt(pattern, place, mid(lower), Math.floor(place * cols + 1e-6), row - 1, cols, rows, aspect)) / push : Infinity
        let most = Math.min(bearing, reachOut * (straightUp && push && out > hold ? carried(col) : 1), free)
        if (push && (loops.length > 1 || S.necks > 1 || S.legs > 1)) { const [x, y] = at(centred, 0, 0); most *= splitRoom(x, y, push * most, loops, k) }
        // a stitch shorter than a line is wide holds on to nothing by its ends, so it lies on the layer below instead
        const far = push * most
        if (turns && type !== 'line' && far > ledge && far < lw) most *= lerp(ledge, far, (far - ledge) / (lw - ledge)) / far
        const straight = type !== 'line' && ((merged ? false : second ? !both : !on) || push === 0), wideOpen = loopy ? holeAt(push * most) : 1
        const shape: [number, number][] = straight ? [[0, 0], [0.5, 0]] : wideOpen < 1 ? unit.map(([x, y], i) => [lerp(i / unit.length, x, wideOpen), y]) : unit
        const share = push && crowded ? (slimmer[Math.round(push * most * 20)] ??= slimBy(shape, push * most)) : 1
        let path = shape === unit ? whole : straight ? bare : follow(shape)
        // Where a long strand only touches the wall at a point, the nozzle pulls it off again as it turns. So it runs along the wall for a bit, pressed into the loop inside.
        if (long && !straight && far > FREE / 2) { const e = Math.min(0.2, 0.7 / pitch) * Math.min(1, (2 * far) / FREE - 1), /* eased in as the stitch grows, or the loop would step sideways off the one below */ y0 = inside ? (-0.2 * lw) / far : 0; path = [[0, y0], [e, y0], ...path.slice(1).map(([x, y]): [number, number] => [e + (1 - 2 * e) * x, y]), [1 - e, y0]] }
        const tip = Math.max(0, ...path.map(([, y]) => y)) // how far the stitch's own shape leaves the wall: nothing for a plain one
        return { path, straight, far, reach: push * reachOut, flat: tip < 0.05, most, push, share, seen, deep, both, merged, rests: bearing < reachOut }
      }
      const known = new Map<number, ReturnType<typeof stitchAt>>(), stitch = (c: number) => { let s = known.get(c); if (!s) known.set(c, s = stitchAt(c)); return s }
      // With no loop inside, the wall would stand open behind the stitches. So where a patch of them starts, the line first goes along the wall to the end of the patch and back, in two narrower lines, and then stitches onto that.
      // The test prints proved a foot under every stitch, all of which grew to reach at least 1 mm. A stitch that never reaches as far as the foot is wide would only be pushed out over nothing: it closes the wall by itself.
      const half = Math.max(lw / 2, 0.9 * P.tip), foot = 2 * half - 0.15 * lw, covers = (c: number) => { if (!spiral || skip > 1 || c >= steps) return false; const s = stitch(c); return !s.straight && !s.flat && s.far > 0.6 * lw && s.reach > foot }
      const along = (from: number, to: number, off: number) => {
        // points as far apart along the wall as anywhere else, also where a raised form makes it bulge out
        const xy = (x: number) => at(comb(place0(x), time(x)), off, 0), m = 2 * Math.max(1, Math.ceil((Math.abs(to - from) * pitch) / stride)), xs = [from]
        let [ax, ay] = xy(from), run = 0
        const walk = (x: number, last: boolean) => { const [bx, by] = xy(x); run += Math.hypot(bx - ax, by - ay); ax = bx; ay = by; if (run >= stride * 0.999 || last) { xs.push(x); run = 0 } }
        for (let i = 1; i <= m; i++) {
          const x0 = lerp(from, to, (i - 1) / m), x1 = lerp(from, to, i / m), [bx, by] = xy(x1), fine = Math.ceil(Math.hypot(bx - ax, by - ay) / (stride / 2)) // finer only where the wall bulges
          for (let f = 1; f <= fine; f++) walk(lerp(x0, x1, f / fine), i === m && f === fine)
        }
        for (const x of xs) {
          const q = clamp(x / steps, 0, 1), raw = place0(x), s = comb(raw, time(x)), [px, py] = at(s, off, 0), [h, more] = level(s, raw, q)
          p.scale = lap * plump(lerp(j ? z0 - (top[j - 2] ?? 0) : high, high, q)); seenAt.set(p.n, at(s, 0, 0)); // the two melt into one wall, and are drawn as one line
          p.add(px, py, base0 + high * q + h, placeAround(k, s, loops.length), V, slot, 0, Math.max(0.03, (more * half) / lw))
        }
      }
      let covered = 0
      stitching: for (let c = 0; c < (spiral ? steps : N * last + 1); c++) {
        const { path, most: sole, push, share, seen, deep, both, merged, far } = stitch(c)
        if (c >= covered && covers(c)) { covered = c + 1; while (covers(covered)) covered++; along(c, covered + (0.3 * lw) / pitch, (half - lw) / 2); along(covered, c, (3 * half - lw) / 2) }
        const step = c < covered ? foot * Math.min(1, 0.35 + (0.65 * (far - 0.6 * lw)) / (3 * hold)) : 0, most = step ? Math.max(0.4 * sole, sole - step / push) : sole // the foot counts as part of the reach; a stitch that keeps more of its own on top of it steps out over nothing where the foot begins
        for (const [x, y] of path) {
          const q = (c + x) / (spiral ? steps : N), raw = place0(c + x), s = comb(raw, time(c + x)), w = second && !both && !merged ? push : push * y
          rise = spiral ? q : 1
          const [drop, full] = scarf ? wedge(q) : [0, 1]
          const off = second && !both && !merged ? Math.min(w * most, ledge) : step + w * most, [px, py] = at(s, off, (off - step) * slant)
          const [h, more] = level(s, raw, rise), z = (spiral ? base0 + high * q : z1) + h - drop * more
          // a spiral thins out bit by bit on its way round
          // a turn that runs on past a full round climbs less on each round, so it needs less plastic
          if (spiral) p.scale = lap * plump(lerp(j ? z0 - (top[j - 2] ?? 0) : high, high, q))
          const thick = spiral && wall === 0 ? q : full; if (thick < 1) low.set(p.n, 1 - thick)
          p.add(px, py, z, placeAround(k, s, loops.length), V, seen, Math.max(0, w) * deep, Math.max(0.03, (spiral && wall === 0 ? q : 1) * (1 + T.extra * Math.max(0, w)) * more * share * full))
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
      rise = 1
      if (scarf) {
        on1 = j < L - 1 && !!scarfOf(j + 1, 0)?.runs
        const full = r0 + scarf + 1 - (on1 ? 0 : GAP / girth), over = Math.max(r0 + scarf, r0 + 1 - joint!.lead)
        // the step inside is made without plastic
        p.flow[p.n - 1] = 0.03; low.set(p.n - 1, 1); low.set(p.n, 1); loop(1, r0 + scarf, r0 + scarf, z1, 1, 0.03); loop(1, r0 + scarf, over, z1, 1); loop(1, over, r0 + 1, z1, 1, 1 - LOW); loop(1, r0 + 1, full, z1, 1) // less where the thin line already lies
      } else if (inside) { leg(); loop(1, r0 - fold, r0 - fold - tail + GAP / girth, z1, 1) }
      if (spiral ? j < L - 1 && stops(j + 1) : !on1) p.travel()
      if (spiral && j === L - 1) {
        // last turn of a spiral: go round once more, thinning out, to leave a level rim
        for (let i = 0, end = comb(place0(steps)); i <= 120; i++) { const s = end + i / 120, [x, y] = at(s, 0, 0); p.add(x, y, H + level(s, uncomb(s))[0], s, V, slot, 0, Math.max(0.05, 1 - i / 120)) }
        p.travel()
      }
    }
  }
  layerStart[to] = p.n
  if (to === L) p.travel()
  if (tower) { box[0] = Math.min(box[0], -beside - tower.reach); box[3] = Math.max(box[3], beside + tower.reach) }

  const pos = p.pos.slice(0, 3 * p.n), meta = p.meta.slice(0, 4 * p.n), flow = p.flow.slice(0, p.n), { most, steady } = climbs[0].rise
  return {
    from, to, pos, meta, flow, low, seenAt, layerStart, layerTop: top, layerSlot: slots, skip, sums: tally(d, pos, meta, flow),
    ends: { pos: Float32Array.of(...pos.slice(0, 3), ...pos.slice(-3)), meta: Uint16Array.of(...meta.slice(0, 4), ...meta.slice(-4)), flow: Float32Array.of(...flow.slice(0, 1), ...flow.slice(-1)) },
    facts: {
      changes, flush, tower: !!tower, slots: new Set(slots).size, spiral, box, reach, top: H + most, L, floor, block, minPitch, lift: most, steady: steady(1), logo: logo.fits && !d.shape.win?.flip && !S.open ? logo.width : 0, widen: (LOGO_MIN / 2 + margin) / (logo.room / 2 + margin),
      thinnest: top.reduce((a, z, j) => Math.min(a, z - (top[j - 1] ?? 0)), Infinity), lean: layers.angle, where: layers.where, eased: layers.eased, needs: layers.needs, glass: d.glass.on && !share ? glassRoom(d, d.glass, skip > 1) : null,
    },
  }
}
