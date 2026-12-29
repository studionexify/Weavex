import { type Base, type Material, baseOf } from './materials.ts'
import { TRAVEL } from './path.ts'
import { type Shown, slim } from './thin.ts'

export type Lines = Pick<Shown, 'pos' | 'meta' | 'layerStart' | 'count'>
/** How far a loop of soft plastic hangs before it is hard. PLA sets fastest. */
const SOFT: Record<Base, number> = { PLA: 1, PETG: 1.3, TPU: 1.5 }
/** Where a stitch comes back to the wall the nozzle presses it onto the layer below, and the wall itself always rests on something. */
const HELD = 0.22 * 65535
/** Width and height of the bead at a point, as shares of the usual, in one number. */
const pack = (wide: number, tall: number) => (Math.min(255, Math.round(wide * 64)) << 8) | Math.min(255, Math.round(tall * 64))

/**
 * Where the plastic really ends up, for pictures only. The nozzle can turn on the spot but the thread behind it cannot:
 * - it trails the nozzle, so every corner becomes a curve, and a wider one where nothing below holds the thread;
 * - as much plastic comes out as before, so where the thread takes the short way round it gets thicker: a blob;
 * - a loop with nothing under it hangs down, the more the longer it is, until it lands on what is there already.
 */
export function settle(s: Shown, { lw, lh, material }: { lw: number; lh: number; material: Material }): Lines {
  const { pos: P, meta: M, layerTop: top, layerStart: from } = s, L = top.length, step = lw * 0.35, hang = 0.09 * SOFT[baseOf(material)]
  // the height of the plastic so far, seen from above
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (let i = 0; i < s.count; i++) if (M[4 * i + 1] !== 65535) { const x = P[3 * i], y = P[3 * i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  const cell = lw / 3, W = Math.ceil((x1 - x0) / cell) + 7, H = Math.ceil((y1 - y0) / cell) + 7, ground = new Float32Array(W * H), at = (x: number, y: number) => (Math.round((y - y0) / cell) + 3) * W + Math.round((x - x0) / cell) + 3
  // a line rests on another as long as they overlap by a third
  const under = (x: number, y: number) => { const c = at(x, y); return Math.max(ground[c], ground[c - 1], ground[c + 1], ground[c - W], ground[c + W]) }
  let cap = s.count * 3 + 4096, out = new Float32Array(3 * cap), info = new Uint16Array(4 * cap), len = new Float32Array(cap), air = new Uint8Array(cap), n = 0
  const add = (x: number, y: number, z: number, i: number, push: number, l: number, free: number) => {
    if (n === cap) { cap *= 2; const a = new Float32Array(3 * cap), b = new Uint16Array(4 * cap), c = new Float32Array(cap), d = new Uint8Array(cap); a.set(out); b.set(info); c.set(len); d.set(air); out = a; info = b; len = c; air = d }
    out[3 * n] = x; out[3 * n + 1] = y; out[3 * n + 2] = z; info[4 * n + 1] = M[4 * i + 1]; info[4 * n + 2] = M[4 * i + 2]; info[4 * n + 3] = push; len[n] = l; air[n++] = free
  }
  const layerStart = new Uint32Array(L + 1), round = Math.sqrt((4 / Math.PI) * lw * lh)
  let fx = 0, fy = 0, fz = 0, going = false // the end of the thread that has just landed
  for (let j = 0; j < L; j++) {
    const first = layerStart[j] = n, h = top[j] - (top[j - 1] ?? 0)
    for (let i = from[j]; i < from[j + 1]; i++) {
      const hidden = M[4 * i + 1] === 65535, last = i + 1 >= s.count
      if (hidden || last || M[4 * i + 2] === TRAVEL) { // the thread is let go: it ends under the nozzle
        if (!hidden || !n || info[4 * n - 3] !== 65535) add(P[3 * i], P[3 * i + 1], P[3 * i + 2], i, M[4 * i + 3], step, 0)
        going = false; continue
      }
      const ax = P[3 * i], ay = P[3 * i + 1], az = P[3 * i + 2], bx = P[3 * i + 3], by = P[3 * i + 4], bz = P[3 * i + 5], l = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2 + (bz - az) ** 2), k = Math.max(1, Math.ceil(l / step)), ds = l / k
      if (!going) { fx = ax; fy = ay; fz = az; going = true; add(fx, fy, fz, i, M[4 * i + 3], step, 0) }
      const held = 1 - Math.exp(-ds / (lw * 0.38)), loose = 1 - Math.exp(-ds / (lw * 0.95)), pa = M[4 * i + 3], pb = M[4 * i + 7]
      for (let q = 1; q <= k; q++) {
        const t = q / k, nx = ax + (bx - ax) * t, ny = ay + (by - ay) * t, nz = az + (bz - az) * t, push = pa + (pb - pa) * t, free = j > 0 && push > HELD && nz - under(fx, fy) > h * 1.6 ? 1 : 0, f = free ? loose : held
        const dx = (nx - fx) * f, dy = (ny - fy) * f, dz = (nz - fz) * f, went = Math.sqrt(dx * dx + dy * dy + dz * dz)
        fx += dx; fy += dy; fz += dz
        add(fx, fy, fz, i, push, ds / Math.max(went, ds * 0.35), free) // plastic per millimetre of thread
      }
    }
    // loops in the air sink, most in the middle, and stop where they touch
    for (let i = first; i < n; i++) {
      let wide = 1, tall = 1
      if (air[i]) {
        let e = i, span = 0; while (e < n && air[e]) { span += Math.hypot(out[3 * e] - out[3 * e - 3], out[3 * e + 1] - out[3 * e - 2]); e++ }
        // what counts is how far it reaches out from its two ends; a straight line between them is pulled tight and hangs little
        const p = Math.max(first, i - 1), z = Math.min(e, n - 1), cx = out[3 * z] - out[3 * p], cy = out[3 * z + 1] - out[3 * p + 1], cl = Math.hypot(cx, cy); let reach = 0
        for (let q = i; q < e; q++) { const dx = out[3 * q] - out[3 * p], dy = out[3 * q + 1] - out[3 * p + 1]; reach = Math.max(reach, cl > lw ? Math.abs(dx * cy - dy * cx) / cl : Math.hypot(dx, dy)) }
        const loose = span > 40 ? 0 : Math.max(0, Math.min(1, (reach / (span || 1) - 0.1) / 0.15)), half = Math.min(Math.max(reach * 1.1 * loose, Math.min(span * 0.1, 1.2)), 8) // out and back again is loose, along the wall, or all the way round it, is tight
        let went = 0
        for (let q = i; q < e; q++) {
          went += Math.hypot(out[3 * q] - out[3 * q - 3], out[3 * q + 1] - out[3 * q - 2])
          const r = half * Math.sin((Math.PI * went) / (span || 1)), floor = ground[at(out[3 * q], out[3 * q + 1])] + h * 0.9, z = out[3 * q + 2], low = z - (hang * r * r) / (1 + 0.15 * r)
          if (low <= floor) { out[3 * q + 2] = Math.min(z, floor); air[q] = 0 } else out[3 * q + 2] = low
          // in the air the thread is round, not pressed flat
          const fat = Math.sqrt(Math.min(2.2, (len[q - 1] + len[q] + (len[q + 1] || 1)) / 3)), mix = Math.min(1, r / lw) * (low > floor ? 1 : 0.4)
          info[4 * q] = pack(fat * (1 + (round / lw - 1) * mix), fat * (1 + (round / (lh * 1.3) - 1) * mix))
        }
        i = e - 1; continue
      }
      if (i > first) wide = Math.min(1.7, (len[i - 1] + len[i] + (i + 1 < n ? len[i + 1] : 1)) / 3)
      info[4 * i] = pack(wide, tall)
    }
    for (let i = first; i < n; i++) if (info[4 * i + 1] !== 65535) {
      const c = at(out[3 * i], out[3 * i + 1]), z = out[3 * i + 2]
      for (let y = -W; y <= W; y += W) for (let x = -1; x <= 1; x++) if (ground[c + y + x] < z) ground[c + y + x] = z
    }
  }
  layerStart[L] = n
  return { pos: out, meta: info, layerStart, count: n }
}

const swells = (m: Uint16Array) => (i: number, a: number) => Math.abs((m[4 * i] >> 8) - (m[4 * a] >> 8)) > 9
/** A copy for the picture with at most `most` points, and a lighter one to set the scene with. */
export function real(s: Shown, print: { lw: number; lh: number; material: Material }, most: number): { fine: Lines; draft: Lines } {
  const all = settle(s, print), pick = (l: Lines, tol: number) => slim(l.pos, l.meta, l.count, l.layerStart, 0, s.layerTop.length, tol, swells(l.meta))
  let tol = 0.045, fine = pick(all, tol)
  while (fine.count > most && tol < 0.08) fine = pick(all, tol *= 1.3) // a looser fit than this bends the stitches
  return { fine, draft: pick(fine, Math.max(0.15, tol)) }
}
