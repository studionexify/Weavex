import { type ReactNode, memo, useEffect, useId, useRef, useState } from 'react'
import { type Design, type Pattern, type PatternType, type PuffType, type Shape, type StitchType, PATTERNS, PUFFS, clamp, presetShape } from '../engine/design.ts'
import { isTile, patternAt } from '../engine/pattern.ts'
import { stitchPoints } from '../engine/path.ts'
import { form, isSingle } from '../engine/relief.ts'
import { outlines, profile } from '../engine/shape.ts'
import { TH, TW, later, paintThumb } from './thumb.ts'

const round = (v: number, step: number) => Number((Math.round(v / step) * step).toFixed(4))

/** A slider drawn as yarn: the part you have pulled is wavy, the rest hangs straight. */
export function Slider({ label, value, min, max, step = 1, unit = '', scale = 1, home, onChange }: {
  label: string; value: number; min: number; max: number; step?: number; unit?: string
  /** Shown value = value x scale. */
  scale?: number; home?: number; onChange: (v: number) => void
}) {
  const id = useId(), f = clamp((value - min) / (max - min), 0, 1)
  const shown = String(round(value * scale, step * scale))
  const [text, setText] = useState<string | null>(null)
  const take = () => { if (text !== null) { const v = Number(text.replace(',', '.')); if (text.trim() && Number.isFinite(v)) onChange(clamp(v / scale, min, max)); setText(null) } }
  return (
    <div className="slider" style={{ '--f': f } as any}>
      <label htmlFor={id}>{label}</label>
      <span className="value">
        <input id={`${id}n`} aria-label={`${label}, exact value`} inputMode="decimal" value={text ?? shown} size={Math.max(2, (text ?? shown).length)}
          onChange={e => setText(e.target.value)} onFocus={e => { setText(shown); e.target.select() }} onBlur={take}
          onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setText(null) }} />{unit}
      </span>
      <div className="yarn">
        <i className="rest" /><i className="pulled" /><i className="knob" />
        <input id={id} type="range" min={min} max={max} step={step} value={value} aria-valuetext={`${shown}${unit}`}
          onChange={e => onChange(Number(e.target.value))} onDoubleClick={() => home !== undefined && onChange(home)}
          title={home !== undefined ? 'Double-click to reset' : undefined} />
      </div>
    </div>
  )
}

export function Choice<T extends string>({ label, options, value, onPick }: {
  label: string; options: { id: T; label: string; art?: ReactNode }[]; value: T | null; onPick: (v: T) => void
}) {
  const [all, setAll] = useState(false), many = !!options[0]?.art && options.length > 8
  const first = options.slice(0, 7), mine = options.find(o => o.id === value)
  const shown = all || !many ? options : [...first, mine && !first.includes(mine) ? mine : options[7]]
  return (
    <div className={`choice ${options[0]?.art ? 'art' : ''}`} role="group" aria-label={label}>
      {shown.map(o => <button key={o.id} aria-pressed={o.id === value} onClick={() => onPick(o.id)}>{o.art}<span>{o.label}</span></button>)}
      {many && <button className="all" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${options.length}`}</button>}
    </div>
  )
}

/** A big library in named groups. Only the open group is drawn, and it starts on the one in use. */
export function Gallery<T extends string>({ label, groups, value, options, onPick }: {
  label: string; groups: readonly { label: string; items: readonly T[] }[]; value: T | null
  options: (id: T) => { label: string; art?: ReactNode }; onPick: (v: T) => void
}) {
  const mine = groups.findIndex(g => value !== null && g.items.includes(value)), [open, setOpen] = useState(Math.max(0, mine))
  const last = useRef(value)
  if (last.current !== value) { last.current = value; if (mine >= 0 && mine !== open) setOpen(mine) }
  return (
    <div className="gallery">
      <div className="tabs" role="group" aria-label={`${label} groups`}>{groups.map((g, i) => <button key={g.label} aria-expanded={i === open} onClick={() => setOpen(i)}>{g.label}</button>)}</div>
      <div className="choice art" key={open} role="group" aria-label={label}>
        {groups[open].items.map(id => { const o = options(id); return <button key={id} aria-pressed={id === value} onClick={() => onPick(id)}>{o.art}<span>{o.label}</span></button> })}
      </div>
    </div>
  )
}

const drawn = new Map<string, HTMLCanvasElement>()
/** The picture of a ready design. Painted once, when there is a free moment, and kept. */
export const Thumb = memo(({ id, make }: { id: string; make: () => Design }) => {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const show = () => { let c = drawn.get(id); if (!c) drawn.set(id, c = paintThumb(make())); ref.current?.getContext('2d')!.drawImage(c, 0, 0) }
    if (drawn.has(id)) show(); else return later(show)
  }, [id])
  return <canvas ref={ref} width={TW} height={TH} aria-hidden="true" />
}, (a, b) => a.id === b.id)

/** Fine-tuning stays folded until asked for, and only one group opens at a time. */
export function More({ groups }: { groups: { id: string; label: string; body: ReactNode }[] }) {
  const [open, setOpen] = useState<string | null>(null), g = groups.find(x => x.id === open)
  return (
    <section className="more">
      <div className="chips">{groups.map(x => <button key={x.id} aria-expanded={x.id === open} onClick={() => setOpen(x.id === open ? null : x.id)}>{x.label}</button>)}</div>
      {g && <div className="fold" key={g.id}>{g.body}</div>}
    </section>
  )
}

export const Toggle = ({ label, note, on, onChange }: { label: string; note?: string; on: boolean; onChange: (v: boolean) => void }) => (
  <label className="toggle"><span>{label}{note && <small>{note}</small>}</span><input type="checkbox" role="switch" checked={on} onChange={e => onChange(e.target.checked)} /><i /></label>
)

/** The real form, stacked from its outlines, so petals, grooves and necks show. */
const Rings = memo(({ s }: { s: Shape }) => {
  const k = Math.min(36 / s.height, 40 / (s.width * 1.25)), rings: string[] = []
  for (let i = 0; i <= 20; i++) {
    const z = 43 - (i / 20) * s.height * k
    for (const o of outlines(s, i / 20, 60)) rings.push('M' + Array.from({ length: o.length / 2 }, (_, q) => `${(24 + o[2 * q] * k).toFixed(1)} ${(z - o[2 * q + 1] * k * 0.3).toFixed(1)}`).join('L') + 'Z')
  }
  return <svg viewBox="0 0 48 48" aria-hidden="true" className="rings">{rings.map((d, i) => <path key={i} d={d} />)}</svg>
})
const PRESETS = new Map<string, Shape>()
export const ShapeArt = ({ id }: { id: string }) => { let s = PRESETS.get(id); if (!s) PRESETS.set(id, s = presetShape(id)); return <Rings s={s} /> }
/** A patch of the wall, with bigger marks where it comes out further. */
export const PuffArt = memo(({ id }: { id: PuffType }) => {
  const s: Shape = { ...presetShape('cylinder'), puff: id, ...PUFFS[id].set, puffEdge: 0, puffAt: 0.5 }, n = 22, w = 48 / n, one = isSingle(id)
  let d = ''
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const x = (c + 0.5) / n - 0.5, y = (r + 0.5) / n - 0.5
    const k = id === 'none' ? 0 : id === 'picture' ? Number(y < -0.1 + 0.25 * Math.abs(Math.sin(x * 7 + 1)) || Math.hypot(x - 0.22, y - 0.3) < 0.1) : form(s, one ? x * 3 - Math.PI / 2 : (x * 3 * Math.PI * 2) / s.puffAround, one ? 0.5 + y * 0.7 : 0.5 + (y * 3) / s.puffUp)
    const e = 0.3 + 2 * clamp(k, 0, 1)
    d += `M${((c + 0.5) * w - e / 2).toFixed(2)} ${(48 - (r + 0.5) * w - e / 2).toFixed(2)}h${e.toFixed(2)}v${e.toFixed(2)}h-${e.toFixed(2)}z`
  }
  return <svg viewBox="0 0 48 48" aria-hidden="true" className="motif"><path d={d} /></svg>
})
export function StitchArt({ type, width }: { type: StitchType; width: number }) {
  const u = type === 'line' ? Array.from({ length: 12 }, (_, i): [number, number] => [i / 12, 0.4 - 0.4 * Math.cos((i / 12) * Math.PI)]) : stitchPoints(type, width), p: string[] = []
  for (let c = 0; c < 4; c++) for (const [x, y] of u) p.push(`${(4 + (c + x) * 14).toFixed(1)},${(30 - y * 16).toFixed(1)}`)
  p.push('60,30')
  return <svg viewBox="0 0 64 40" aria-hidden="true"><polyline points={p.join(' ')} fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" /></svg>
}
export const PatternArt = memo(({ pattern }: { pattern: Pattern }) => {
  const n = 20, w = 48 / n
  let d = ''
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const e = 0.4 + 1.8 * patternAt({ ...pattern, paint: null }, (c + 0.5) / n, (r + 0.5) / n, c, r, n, n)
    d += `M${((c + 0.5) * w - e / 2).toFixed(2)} ${(48 - (r + 0.5) * w - e / 2).toFixed(2)}h${e.toFixed(2)}v${e.toFixed(2)}h-${e.toFixed(2)}z`
  }
  return <svg viewBox="0 0 48 48" aria-hidden="true" className="motif"><path d={d} /></svg>
}, (a, b) => a.pattern.type === b.pattern.type && a.pattern.seed === b.pattern.seed && a.pattern.angle === b.pattern.angle && a.pattern.image === b.pattern.image)
const NAMES = new Map(PATTERNS)
export const patternOption = (p: Pattern, id: PatternType) => ({
  label: NAMES.get(id)!, art: <PatternArt pattern={{ ...p, type: id === 'image' && !p.image ? 'ripples' : id, size: id === 'image' ? 4 : isTile(id) ? 8 : 5, density: 0.5, invert: false, fade: 0, turn: 0, stretch: 1, also: 'none' }} />,
})

/** Side view of the piece with seven beads to drag. */
export function ProfileEditor({ shape, onChange }: { shape: Shape; onChange: (pts: number[]) => void }) {
  const svg = useRef<SVGSVGElement>(null), [held, hold] = useState(-1)
  const n = shape.pts.length - 1, y = (t: number) => 190 - t * 170, X = (k: number) => 130 + k * 72
  const line = (dir: number) => Array.from({ length: 41 }, (_, i) => `${130 + dir * (profile(shape, i / 40) / shape.width) * 144},${y(i / 40)}`)
  const move = (i: number, v: number) => onChange(shape.pts.map((p, k) => (k === i ? clamp(Math.round(v * 100) / 100, 0.15, 1.5) : p)))
  return (
    <svg ref={svg} className="profile" viewBox="0 0 260 210" role="group" aria-label="Side view. Drag the beads to change the outline."
      onPointerMove={e => { if (held >= 0) { const r = svg.current!.getBoundingClientRect(); move(held, (((e.clientX - r.left) / r.width) * 260 - 130) / 72) } }}
      onPointerUp={() => hold(-1)} onPointerCancel={() => hold(-1)}>
      <polygon points={[...line(1), ...line(-1).reverse()].join(' ')} />
      {shape.pts.map((p, i) => (
        <circle key={i} cx={X(p)} cy={y(i / n)} r={held === i ? 11 : 8} tabIndex={0} role="slider" aria-label={`Width at ${Math.round((i / n) * 100)}% height`}
          aria-valuenow={Math.round(p * 100)} aria-valuemin={15} aria-valuemax={150}
          onPointerDown={e => { svg.current!.setPointerCapture(e.pointerId); hold(i) }}
          onKeyDown={e => { const d = { ArrowRight: 0.03, ArrowUp: 0.03, ArrowLeft: -0.03, ArrowDown: -0.03 }[e.key]; if (d) { e.preventDefault(); move(i, p + d) } }} />
      ))}
    </svg>
  )
}

export function useKeys(f: (e: KeyboardEvent) => void) {
  const r = useRef(f); r.current = f
  useEffect(() => { const h = (e: KeyboardEvent) => r.current(e); addEventListener('keydown', h); return () => removeEventListener('keydown', h) }, [])
}
