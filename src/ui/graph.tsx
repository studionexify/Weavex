import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { type Knot, type Shape, clamp } from '../engine/design.ts'
import { knotsOf, profile } from '../engine/shape.ts'
import { Icon } from './controls.tsx'

const TOP = 16, GAP = 0.025
/** How near a point a press takes hold of it, px. */
const GRIP = matchMedia('(pointer:coarse)').matches ? 28 : 18
/** Steepest a single wall may lean, out or in, and still print without support: 45 degrees. */
const STEEP = 1
const r2 = (x: number) => Math.round(x * 1000) / 1000

/** A size in mm. It counts when Enter is pressed or the field is left, so half a number never reshapes the piece. */
function Size({ label, value, min, max, off, onChange }: { label: string; value: number; min: number; max: number; off?: boolean; onChange: (v: number) => void }) {
  const [text, setText] = useState<string | null>(null), to = useRef(onChange)
  return <label className="num"><span>{label}</span><input type="number" inputMode="decimal" min={min} max={max} step={0.5} disabled={off} value={text ?? Math.round(value * 10) / 10}
    onFocus={() => { to.current = onChange /* a press on another point moves the choice before this field is left */ }} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.stopPropagation(); setText(null) } }}
    onBlur={() => { const v = Number(text); if (text && v > 0) to.current(clamp(v, min, max)); setText(null) }} /><i>mm</i></label>
}

/** The side outline as a graph: drag its points, add or take them away, set each run curved or straight, or type sizes in mm. */
export function ShapeGraph({ shape: s, bed, onChange }: { shape: Shape; bed: number[]; onChange: (set: Partial<Shape>) => void }) {
  const svg = useRef<SVGSVGElement>(null), [held, hold] = useState(-1), [at, pick] = useState(0), [wide, setWide] = useState(false), [[W, H], setBox] = useState([300, 236])
  // drawn at the size it has on screen, so points and letters keep their size and a press lands where it looks
  useLayoutEffect(() => { const e = svg.current!, o = new ResizeObserver(() => { if (e.clientWidth && e.clientHeight) setBox([e.clientWidth, e.clientHeight]) }); o.observe(e); return () => o.disconnect() }, [])
  useEffect(() => { if (!wide) return; const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setWide(false) }; addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [wide])
  const AX = W / 2, BOT = H - 16
  const k = knotsOf(s), sel = Math.min(at, k.length - 1), mm = (r: number) => (r * s.width) / 2
  const reach = Math.max(...Array.from({ length: 41 }, (_, i) => profile(s, i / 40)), ...k.map(p => mm(p.r)))
  const scale = Math.min((W / 2 - 44) / (reach * 1.04), (BOT - TOP) / s.height), x = (r: number) => AX + r * scale, y = (z: number) => BOT - z * s.height * scale
  const set = (next: Knot[]) => onChange({ knots: next.map(p => ({ z: r2(p.z), r: r2(p.r), line: p.line })) })
  const move = (i: number, z: number, r: number) => {
    const n = k.length - 1, lo = i === 0 ? 0 : i === n ? 1 : k[i - 1].z + GAP, hi = i === 0 ? 0 : i === n ? 1 : k[i + 1].z - GAP
    set(k.map((p, j) => (j === i ? { ...p, z: clamp(z, lo, hi), r: clamp(r, 0.04, (bed[0] - 10) / s.width) } : p)))
  }
  const toModel = (cx: number, cy: number) => {
    const b = svg.current!.getBoundingClientRect(), px = ((cx - b.left) / b.width) * W, py = ((cy - b.top) / b.height) * H
    return { z: (BOT - py) / scale / s.height, r: (2 * Math.abs(px - AX)) / scale / s.width }
  }
  const add = (z: number, r?: number) => {
    const i = k.findIndex(p => p.z > z); if (i <= 0) return
    const line = k[i - 1].line, next = [...k.slice(0, i), { z, r: r ?? (2 * profile(s, z)) / s.width, line }, ...k.slice(i)]
    set(next); pick(i)
  }
  const drop = () => { if (k.length > 3 && sel > 0 && sel < k.length - 1) { set(k.filter((_, j) => j !== sel)); pick(sel - 1) } }
  const side = Array.from({ length: 121 }, (_, i) => [profile(s, i / 120), i / 120])
  const out = side.map(([r, z]) => `${x(r)},${y(z)}`), ghost = side.map(([r, z]) => `${x(-r)},${y(z)}`)
  // runs that lean too far to print without support show in the warning colour
  const steep = side.slice(1).map(([r, z], i) => (Math.abs(r - side[i][0]) / ((z - side[i][1]) * s.height) > STEEP ? `M${x(side[i][0])},${y(side[i][1])}L${x(r)},${y(z)}` : '')).join('')
  const step = [10, 20, 25, 50, 100, 200].find(v => s.height / v <= 6) ?? 500
  const ticks = Array.from({ length: Math.floor(s.height / step) + 1 }, (_, i) => i * step)
  const p = k[sel], edge = Math.min(W - 34, x(reach * 1.04) + 10)
  const spots = k.map(q => [x(mm(q.r)), y(q.z)]), dot = clamp(Math.min(...spots.slice(1).map((q, i) => Math.hypot(q[0] - spots[i][0], q[1] - spots[i][1]))) * 0.42, 3.5, 8)
  return (
    <div className={`graph ${wide ? 'wide' : ''}`}>
      <button className="grow" aria-label={wide ? 'Smaller graph' : 'Larger graph'} title={wide ? 'Smaller' : 'Larger'} aria-pressed={wide} onClick={() => setWide(!wide)}><Icon name={wide ? 'close' : 'grow'} /></button>
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Side outline"
        onPointerDown={e => {
          if (e.button) return
          const b = svg.current!.getBoundingClientRect(), px = ((e.clientX - b.left) / b.width) * W, py = ((e.clientY - b.top) / b.height) * H, off = spots.map(q => Math.hypot(q[0] - px, q[1] - py)), i = off.indexOf(Math.min(...off))
          if (off[i] < GRIP) { svg.current!.setPointerCapture(e.pointerId); hold(i); pick(i) } else { const m = toModel(e.clientX, e.clientY); if (m.z > 0.02 && m.z < 0.98) add(m.z, m.r) }
        }}
        onPointerMove={e => { if (held >= 0) { const m = toModel(e.clientX, e.clientY); move(held, m.z, m.r) } }}
        onPointerUp={() => hold(-1)} onPointerCancel={() => hold(-1)}>
        {ticks.map(t => <g key={t} className="tick"><line x1={AX} x2={edge} y1={y(t / s.height)} y2={y(t / s.height)} />{(!p || Math.abs(y(t / s.height) - y(p.z)) > 12) && <text x={edge + 28} y={y(t / s.height) + 3}>{t}</text>}</g>)}
        <polygon className="area" points={[...out, `${AX},${y(1)}`, `${AX},${y(0)}`].join(' ')} />
        <polyline className="ghost" points={ghost.join(' ')} />
        <line className="axis" x1={AX} x2={AX} y1={TOP - 6} y2={BOT} />
        <polyline className="edge" points={out.join(' ')} />
        {steep && <path className="steep" d={steep} />}
        {k.map((q, i) => (
          <circle key={i} cx={x(mm(q.r))} cy={y(q.z)} r={held === i ? dot + 2 : dot} className={i === sel ? 'on' : ''} tabIndex={0} role="slider"
            aria-label={`Point ${i + 1}, ${Math.round(q.z * s.height)} mm up`} aria-valuenow={Math.round(mm(q.r) * 2)} aria-valuemin={1} aria-valuemax={bed[0]}
            onFocus={() => pick(i)}
            onKeyDown={e => {
              const d = ({ ArrowRight: [0, 0.01], ArrowLeft: [0, -0.01], ArrowUp: [0.01, 0], ArrowDown: [-0.01, 0] } as Record<string, number[]>)[e.key]
              if (d) { e.preventDefault(); move(i, q.z + d[0], q.r + d[1]) } else if (e.key === 'Delete' || e.key === 'Backspace') drop()
            }} />
        ))}
        {p && <text className="tag" x={Math.min(x(mm(p.r)) + dot + 5, W - 76)} y={y(p.z) + 4}>Ø {Math.round(mm(p.r) * 2 * 10) / 10}</text>}
      </svg>
      {p && <div className="graph-row">
        <Size label="Ø" value={mm(p.r) * 2} min={1} max={bed[0] - 10} onChange={v => set(k.map((q, j) => (j === sel ? { ...q, r: v / s.width } : q)))} />
        <Size label="Height" value={p.z * s.height} min={sel === k.length - 1 ? 10 : 1} max={sel === k.length - 1 ? bed[2] - 6 : s.height} off={sel === 0} onChange={v => (sel === k.length - 1 ? onChange({ height: v, knots: k }) : move(sel, v / s.height, p.r))} />
      </div>}
      <div className="choice tools" role="group" aria-label="Outline tools">
        {sel < k.length - 1 && <button aria-label={`Run above this point: ${p.line ? 'straight' : 'curve'}`} onClick={() => set(k.map((q, j) => (j === sel ? { ...q, line: !q.line } : q)))}>{p.line ? 'Straight' : 'Curve'}</button>}
        <button aria-pressed={k.every(q => !q.line)} onClick={() => set(k.map(q => ({ ...q, line: false })))}>All curve</button>
        <button aria-pressed={k.every(q => q.line)} onClick={() => set(k.map(q => ({ ...q, line: true })))}>All straight</button>
        <button aria-label="Add a point" onClick={() => { const i = Math.min(sel, k.length - 2); add((k[i].z + k[i + 1].z) / 2) }}>+</button>
        <button aria-label="Take the point away" disabled={k.length <= 3 || sel === 0 || sel === k.length - 1} onClick={drop}>−</button>
        <button aria-label="Back to the base shape" disabled={!s.knots} onClick={() => onChange({ knots: null })}>↺</button>
      </div>
    </div>
  )
}
