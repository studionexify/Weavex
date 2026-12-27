import { type Design, clamp, lerp, smooth, takesTurns } from '../engine/design.ts'
import { bunchAt, steadied, swayAt } from '../engine/motion.ts'
import { waveAt } from '../engine/rise.ts'
import { patternAt } from '../engine/pattern.ts'
import { isRaised, outness } from '../engine/relief.ts'
import { outlines, placeAround } from '../engine/shape.ts'

export const TW = 330, TH = 300
const rgb = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))

/** A quick picture of a design: its outlines from foot to rim, coloured by pattern and lit from the left. */
export function paintThumb(d: Design): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = TW; c.height = TH
  const g = c.getContext('2d')!, S = d.shape, C = d.color, pal = C.palette.map(rgb), turns = takesTurns(C.mode)
  const fine = isRaised(S), rows = fine ? 120 : 90, tilt = 0.24, k = Math.min((TH - 24) / (S.height + S.width * tilt * 1.2), (TW - 20) / (S.width * 1.3)), step = ((S.height * k) / rows) + 0.9
  const cols = d.stitch.count, up = S.height / d.print.lh / Math.max(1, d.stitch.tall * (turns ? 2 : 1)), aspect = (Math.PI * S.width) / cols / (S.height / up)
  const total = C.stripes.reduce((s, x) => s + x.h, 0) || 1
  const stripe = (z: number) => { z %= total; for (const s of C.stripes) { if (z < s.h) return pal[s.slot]; z -= s.h } return pal[C.a] }
  const base = (t: number) => {
    if (C.mode === 'sunset') { const i = Math.min(2, Math.floor(t * 3)), f = t * 3 - i; return pal[i].map((x, q) => lerp(x, pal[i + 1][q], f)) }
    if (C.mode === 'blend') return pal[C.a].map((x, q) => lerp(x, pal[C.b][q], smooth(0.06, 0.94, t)))
    return C.mode === 'stripes' || C.mode === 'mosaic' ? stripe(t * S.height) : pal[C.a]
  }
  const T = steadied(d), across = Math.round(cols / 5), cord = (u: number, t: number, dir: number) => Math.abs(Math.cos(Math.PI * (across * u + (dir * T.cross * t) / 2.5)))
  const motion = (u: number, t: number) => (0.72 + 0.28 * bunchAt(T, u, t)) * (1 - 0.3 * T.tie * (0.5 - 0.5 * waveAt(T, u, t))) * (T.cross ? 0.62 + 0.42 * Math.sqrt(cord(u, t, 1) * cord(u, t, -1)) : 1) * (T.moire ? 0.86 + 0.14 * Math.cos(2 * Math.PI * (T.moire * u + 2 * T.cross * t)) : 1) * (T.stream ? 0.9 + 0.12 * Math.cos(2 * Math.PI * Math.round(T.streamCount) * u) * Math.cos(2 * Math.PI * T.streamUp * t + 2 * Math.PI * T.streamTurn * t) : 1)
  // columns show as ribs of light and shade, fainter the finer they are, and bricks where rows are set off
  const deep = d.stitch.type === 'line' ? 0 : 0.42 * clamp(d.stitch.out / 2.5, 0, 1) * clamp((150 - cols) / 70, 0, 1), around = deep ? Math.round(clamp(cols * 4, 160, 420)) : 160
  const rib = (u: number, t: number, j: number) => 1 - deep * bunchAt(T, u, t) * (0.5 + 0.5 * Math.cos(2 * Math.PI * (cols * u - T.sway * swayAt(T, t) - Math.floor(j / 3) * (T.drift % 1))))
  let prev: Float32Array[] = []
  for (let j = 0; j <= rows; j++) {
    const t = j / rows, z = TH - 12 - S.width * tilt * k * 0.55 - t * S.height * k, tone = base(t), loops = outlines(S, t, around)
    // the far side first, so the inside of the rim shows behind the front
    for (const front of [false, true]) loops.forEach((o, q) => {
      const m = o.length / 2, was = prev[q]?.length === o.length ? prev[q] : o
      for (let i = 0; i < m; i++) {
        const a = (i + 1) % m, dx = o[2 * a] - o[2 * i], dy = o[2 * a + 1] - o[2 * i + 1], l = Math.hypot(dx, dy) || 1, nx = dy / l, ny = -dx / l
        if (ny < 0.03 !== front) continue
        const lean = (((o[2 * i] - was[2 * i]) * nx + (o[2 * i + 1] - was[2 * i + 1]) * ny) * rows) / S.height
        const u = placeAround(q, i / m, loops.length) , side = turns && d.stitch.sides > 0, s = turns && T.cross && d.pattern.type === 'all' ? smooth(-0.3, 0.3, cord(u, t, -1) - cord(u, t, 1)) : side ? smooth(-0.7, 0.7, nx) : front && C.raise && C.mode === 'duet' && fine ? smooth(0.12, 0.3, outness(S, (i / m) * 2 * Math.PI, t)) : front ? patternAt(d.pattern, u, t, Math.floor(u * cols), Math.floor(t * up), cols, Math.round(up), aspect) : 0
        const light = front ? clamp(0.72 - 0.42 * nx - 0.12 * ny - 0.42 * lean, 0.3, 1.25) * (turns ? 1 : 0.8 + 0.2 * s) * motion(u, t) * (deep ? rib(u, t, j) : 1) : 0.5
        const mix = turns ? s : 1, [r, gg, b] = tone.map((x, e) => clamp(lerp(pal[C.b][e], x, mix) * light, 0, 255) | 0)
        g.fillStyle = `rgb(${r},${gg},${b})`
        const x = TW / 2 + o[2 * i] * k, w = dx * k
        g.fillRect(Math.min(x, x + w) - 0.3, z - o[2 * i + 1] * k * tilt - step, Math.abs(w) + 0.9, step + 0.6)
      }
    })
    prev = loops
  }
  return c
}

const queue: (() => void)[] = []
let running = false
const next = () => { const f = queue.shift(); if (!f) { running = false; return } f(); setTimeout(next) }
/** One picture per task, so typing, dragging and scrolling always get in between. Returns a way to cancel. */
export function later(f: () => void) {
  queue.push(f); if (!running) { running = true; setTimeout(next) }
  return () => { const i = queue.indexOf(f); if (i >= 0) queue.splice(i, 1) }
}
