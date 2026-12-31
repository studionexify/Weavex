// Stlnex's drawn settings: a graph from foot to rim, the cross-section seen from above, and a pad to draw a pattern on.
import { type PointerEvent, useEffect, useRef, useState } from 'react'
import { clamp } from '../engine/clamp.ts'
import { curveAt, ringAt, sectionAt, shapeAt } from '../stlnex/mesh.ts'
import { type Model, type Section, TILE } from '../stlnex/model.ts'
import { motif } from '../stlnex/remix.ts'
import { Icon, Slider, Toggle } from './controls.tsx'

const W = 300, H = 96, PAD = 12, r2 = (v: number) => Math.round(v * 100) / 100
/** Where a press is, in the units of the drawing. */
const spot = (e: PointerEvent<SVGSVGElement>) => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse()); return [p.x, p.y] }
const line = (c: number[], min: number, max: number) => Array.from({ length: 61 }, (_, i) => `${(PAD + (i / 60) * (W - 2 * PAD)).toFixed(1)},${(H - PAD - ((clamp(curveAt(c, i / 60), min, max) - min) / (max - min)) * (H - 2 * PAD)).toFixed(1)}`).join(' ')

/** A value from foot to rim: drag a point, or draw across all of them in one go. */
export function Curve({ label, value, min = 0, max = 1, ready, onChange }: { label: string; value: number[]; min?: number; max?: number; ready: [string, number[]][]; onChange: (v: number[]) => void }) {
  const n = value.length - 1, x = (i: number) => PAD + (i / n) * (W - 2 * PAD), y = (v: number) => H - PAD - ((v - min) / (max - min)) * (H - 2 * PAD)
  const draw = (e: PointerEvent<SVGSVGElement>) => { const [px, py] = spot(e), i = clamp(Math.round(((px - PAD) / (W - 2 * PAD)) * n), 0, n), v = r2(clamp(min + ((H - PAD - py) / (H - 2 * PAD)) * (max - min), min, max)); if (value[i] !== v) onChange(value.map((o, k) => k === i ? v : o)) }
  return <div className="curve" role="group" aria-label={label}>
    <b>{label}</b>
    <svg viewBox={`0 0 ${W} ${H}`} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); draw(e) }} onPointerMove={e => { if (e.buttons) draw(e) }}>
      <line x1={PAD} x2={W - PAD} y1={y(clamp(0, min, max))} y2={y(clamp(0, min, max))} />
      <polyline points={line(value, min, max)} />
      {value.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={7} tabIndex={0} role="slider" aria-label={`${label}, ${Math.round((i / n) * 100)}% up`} aria-valuemin={min} aria-valuemax={max} aria-valuenow={v}
        onKeyDown={e => { const d = ({ ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 } as Record<string, number>)[e.key]; if (d) { e.preventDefault(); onChange(value.map((o, k) => k === i ? r2(clamp(o + d * 0.05 * (max - min), min, max)) : o)) } }} />)}
      <text x={PAD} y={H - 1}>Foot</text><text x={W - PAD} y={H - 1} textAnchor="end">Rim</text>
    </svg>
    <div className="shapes" role="group" aria-label={`${label}, ready ones`}>{ready.map(([name, c]) => <button key={name} aria-label={name} title={name} aria-pressed={c.join() === value.join()} onClick={() => onChange(c)}><svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none"><polyline points={line(c, min, max)} /></svg></button>)}</div>
  </div>
}
export const AMOUNTS: [string, number[]][] = [['Even', [1, 1, 1, 1, 1]], ['Rising', [0, 0.25, 0.5, 0.75, 1]], ['Falling', [1, 0.75, 0.5, 0.25, 0]], ['Middle', [0, 0.6, 1, 0.6, 0]], ['Ends', [1, 0.5, 0, 0.5, 1]], ['Pulses', [0.1, 1, 0.1, 1, 0.1]]]
export const RUNS: [string, number[]][] = [['Steady', [0, 0.25, 0.5, 0.75, 1]], ['Late', [0, 0.05, 0.2, 0.5, 1]], ['Early', [0, 0.5, 0.8, 0.95, 1]], ['There and back', [0, 0.5, 1, 0.5, 0]], ['To and fro', [0, 1, 0, 1, 0]], ['In the middle', [0, 0, 0.5, 1, 1]]]
export const BENDS: [string, number[]][] = [['Straight', [0, 0, 0, 0, 0]], ['Bow', [0, 0.08, 0.12, 0.08, 0]], ['S', [0, 0.1, 0, -0.1, 0]], ['Lean', [0, 0.05, 0.1, 0.15, 0.2]], ['Hook', [0, 0, 0.04, 0.14, 0.26]], ['Sway', [0, 0.1, -0.1, 0.1, -0.1]]]

/** The cross-section from above. Every repeat is the same, so a point can be dragged in any of them. */
export function Ring({ m, onChange }: { m: Model; onChange: (ring: number[]) => void }) {
  const S = 200, C = S / 2, R = 68, n = m.ring.length, at = (a: number, r: number) => [C + R * r * Math.cos(a), C - R * r * Math.sin(a)]
  const draw = (e: PointerEvent<SVGSVGElement>) => {
    const [x, y] = spot(e), a = Math.atan2(C - y, x - C), i = ((Math.round(((a * m.repeat) / (2 * Math.PI)) * n) % n) + n) % n, side = sectionAt(m, a) / ringAt(m.ring, (a * m.repeat) / (2 * Math.PI)), v = r2(clamp(Math.hypot(x - C, y - C) / R / side, 0.4, 1.3))
    if (m.ring[i] !== v) onChange(m.ring.map((o, k) => k === i ? v : o))
  }
  return <svg className="ring" viewBox={`0 0 ${S} ${S}`} role="group" aria-label="Seen from above" onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); draw(e) }} onPointerMove={e => { if (e.buttons) draw(e) }}>
    <circle className="base" cx={C} cy={C} r={R} />
    <polygon points={Array.from({ length: 360 }, (_, i) => { const a = (i / 180) * Math.PI; return at(a, sectionAt(m, a)).map(v => v.toFixed(1)).join() }).join(' ')} />
    {m.ring.map((v, i) => { const a = ((i / n) * 2 * Math.PI) / m.repeat, [x, y] = at(a, sectionAt(m, a)); return <circle key={i} cx={x} cy={y} r={m.repeat > 4 ? 3.5 : 6} tabIndex={0} role="slider" aria-label={`Point ${i + 1} seen from above`} aria-valuemin={0.4} aria-valuemax={1.3} aria-valuenow={v}
      onKeyDown={e => { const d = ({ ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 } as Record<string, number>)[e.key]; if (d) { e.preventDefault(); onChange(m.ring.map((o, k) => k === i ? r2(clamp(o + d * 0.03, 0.4, 1.3)) : o)) } }} /> })}
  </svg>
}
/** A small cross-section from numbers. */
export const SectionArt = ({ s }: { s: Section }) => <svg viewBox="0 0 48 48" aria-hidden="true" className="line"><polygon points={Array.from({ length: 180 }, (_, i) => { const a = (i / 90) * Math.PI, r = 21 * shapeAt(s, a); return `${(24 + r * Math.cos(a)).toFixed(1)},${(24 - r * Math.sin(a)).toFixed(1)}` }).join(' ')} /></svg>
/** A small cross-section, for the ready ones. */
export const RingArt = ({ ring, repeat }: { ring: number[]; repeat: number }) => <svg viewBox="0 0 48 48" aria-hidden="true" className="line"><polygon points={Array.from({ length: 120 }, (_, i) => { const a = (i / 60) * Math.PI, r = 20 * ringAt(ring, (a * repeat) / (2 * Math.PI)); return `${(24 + r * Math.cos(a)).toFixed(1)},${(24 - r * Math.sin(a)).toFixed(1)}` }).join(' ')} /></svg>
export const OutlineArt = ({ pts }: { pts: number[] }) => { const side = Array.from({ length: 25 }, (_, i) => [17 * curveAt(pts, i / 24), 44 - (i / 24) * 40]); return <svg viewBox="0 0 48 48" aria-hidden="true" className="line"><polygon points={[...side.map(([x, y]) => `${(24 + x).toFixed(1)},${y.toFixed(1)}`), ...side.reverse().map(([x, y]) => `${(24 - x).toFixed(1)},${y.toFixed(1)}`)].join(' ')} /></svg> }

/** One repeat of a pattern, drawn by hand, taken from a picture or rolled. */
export function Pad({ tile, holes, onChange, say }: { tile: string; holes: boolean; onChange: (tile: string) => void; say: (s: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null), file = useRef<HTMLInputElement>(null), now = useRef(new Uint8Array()), last = useRef<number[] | null>(null), [size, setSize] = useState(3), [rub, setRub] = useState(false), [twin, setTwin] = useState(true)
  const paint = () => { const g = ref.current!.getContext('2d')!, d = g.createImageData(TILE, TILE); now.current.forEach((v, i) => { d.data.set([138, 47, 116, 25 + 230 * (v / 9)], 4 * i) }); g.putImageData(d, 0, 0) }
  useEffect(() => { now.current = Uint8Array.from(tile, Number); paint() }, [tile])
  const done = (t = now.current) => onChange(Array.from(t).join(''))
  const dab = (x: number, y: number) => {
    const r = size / 2
    for (const [cx, cy] of twin ? [[x, y], [TILE - x, y], [x, TILE - y], [TILE - x, TILE - y]] : [[x, y]]) for (let j = Math.floor(cy - r); j <= cy + r; j++) for (let i = Math.floor(cx - r); i <= cx + r; i++) if (Math.hypot(i + 0.5 - cx, j + 0.5 - cy) <= r + 0.2) now.current[((j + TILE) % TILE) * TILE + ((i + TILE) % TILE)] = rub ? 0 : 9
  }
  const draw = (e: PointerEvent<HTMLCanvasElement>) => {
    const b = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * TILE, y = ((e.clientY - b.top) / b.height) * TILE, [px, py] = last.current ?? [x, y], n = Math.ceil(Math.hypot(x - px, y - py) * 2) || 1
    for (let i = 1; i <= n; i++) dab(px + ((x - px) * i) / n, py + ((y - py) * i) / n)
    last.current = [x, y]; paint()
  }
  const load = async (f?: File) => {
    if (!f) return
    try {
      const b = await createImageBitmap(f), c = document.createElement('canvas'); c.width = c.height = TILE; const g = c.getContext('2d', { willReadFrequently: true })!, k = Math.min(b.width, b.height)
      g.fillStyle = '#fff'; g.fillRect(0, 0, TILE, TILE); g.imageSmoothingQuality = 'high'; g.drawImage(b, (b.width - k) / 2, (b.height - k) / 2, k, k, 0, 0, TILE, TILE); b.close()
      const d = g.getImageData(0, 0, TILE, TILE).data, dark = Array.from({ length: TILE * TILE }, (_, i) => 255 - (0.3 * d[4 * i] + 0.59 * d[4 * i + 1] + 0.11 * d[4 * i + 2])), lo = Math.min(...dark), hi = Math.max(...dark)
      if (hi - lo < 8) return say('This picture is all one shade. Pick one with light and dark parts.')
      done(Uint8Array.from(dark, v => Math.round((9 * (v - lo)) / (hi - lo))))
    } catch { say('This file could not be opened as a picture.') }
  }
  return <div className="pad">
    <canvas ref={ref} width={TILE} height={TILE} aria-label="Drawing pad: one repeat of your pattern" role="img" onPointerDown={e => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); last.current = null; draw(e) }} onPointerMove={e => { if (e.buttons && last.current) draw(e) }} onPointerUp={() => { if (last.current) { last.current = null; done() } }} onPointerCancel={() => { last.current = null; now.current = Uint8Array.from(tile, Number); paint() }} />
    <div className="pad-tools" role="group" aria-label="Drawing tools">
      <button aria-pressed={!rub} onClick={() => setRub(false)}><Icon name="brush" />Draw</button><button aria-pressed={rub} onClick={() => setRub(true)}><Icon name="close" />Erase</button>
      <button onClick={() => onChange(motif(Math.floor(Math.random() * 1e6), holes))}><Icon name="dice" />Surprise</button><button onClick={() => file.current!.click()}><Icon name="picture" />Picture</button>
      <button onClick={() => done(now.current.map(v => 9 - v))}><Icon name="mix" />Swap</button><button onClick={() => onChange('0'.repeat(TILE * TILE))}><Icon name="bin" />Clear</button>
    </div>
    <input ref={file} type="file" accept="image/*" hidden aria-label="Picture for the pattern" onChange={e => { load(e.target.files?.[0]); e.target.value = '' }} />
    <Slider label="Brush" value={size} min={1} max={10} onChange={setSize} /><Toggle label="Mirror while drawing" on={twin} onChange={setTwin} />
  </div>
}
