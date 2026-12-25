import { type ReactNode, useEffect, useId, useRef, useState } from 'react'
import { type Pattern, type Shape, type StitchType, PATTERNS, clamp } from '../engine/design.ts'
import { patternAt } from '../engine/pattern.ts'
import { stitchPoints } from '../engine/path.ts'
import { profile } from '../engine/shape.ts'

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
  return (
    <div className={`choice ${options[0]?.art ? 'art' : ''}`} role="group" aria-label={label}>
      {options.map(o => <button key={o.id} aria-pressed={o.id === value} onClick={() => onPick(o.id)}>{o.art}<span>{o.label}</span></button>)}
    </div>
  )
}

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

export function ShapeArt({ shape }: { shape: Shape }) {
  const pts = Array.from({ length: 25 }, (_, i) => { const t = i / 24; return [profile(shape, t), t * shape.height] })
  const k = Math.min(40 / shape.height, 21 / Math.max(...pts.map(p => p[0])))
  const side = pts.map(([r, z]) => `${24 + r * k},${45 - z * k}`).concat(pts.reverse().map(([r, z]) => `${24 - r * k},${45 - z * k}`))
  return <svg viewBox="0 0 48 48" aria-hidden="true"><polygon points={side.join(' ')} /></svg>
}
export function StitchArt({ type, width }: { type: StitchType; width: number }) {
  const u = stitchPoints(type, width), p: string[] = []
  for (let c = 0; c < 4; c++) for (const [x, y] of u) p.push(`${(4 + (c + x) * 14).toFixed(1)},${(30 - y * 16).toFixed(1)}`)
  p.push('60,30')
  return <svg viewBox="0 0 64 40" aria-hidden="true"><polyline points={p.join(' ')} fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" /></svg>
}
export function PatternArt({ pattern }: { pattern: Pattern }) {
  const n = 14, dots: ReactNode[] = []
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const k = patternAt({ ...pattern, paint: null }, (c + 0.5) / n, (r + 0.5) / n, c, r, n, n)
    dots.push(<circle key={r * n + c} cx={(c + 0.5) * 3.4} cy={48 - (r + 0.5) * 3.4} r={0.5 + k * 1.1} opacity={0.35 + k * 0.65} />)
  }
  return <svg viewBox="0 0 48 48" aria-hidden="true">{dots}</svg>
}
export const patternOptions = (p: Pattern) => PATTERNS.map(([id, label]) => ({
  id, label, art: <PatternArt pattern={{ ...p, type: id === 'image' && !p.image ? 'ripples' : id, size: id === 'image' ? 4 : 4, density: 0.5, invert: false, fade: 0 }} />,
}))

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
