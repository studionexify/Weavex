import { useRef, useState } from 'react'
import { type Knot, type Shape, clamp } from '../engine/design.ts'
import { knotsOf, profile } from '../engine/shape.ts'

const W = 300, H = 236, AX = 150, TOP = 14, BOT = 206, GAP = 0.025
/** Steepest a single wall may lean, out or in, and still print without support: 45 degrees. */
const STEEP = 1
const r2 = (x: number) => Math.round(x * 1000) / 1000

/** The side outline as a graph: drag its points, add or take them away, set each run curved or straight, or type sizes in mm. */
export function ShapeGraph({ shape: s, bed, onChange }: { shape: Shape; bed: number[]; onChange: (set: Partial<Shape>) => void }) {
  const svg = useRef<SVGSVGElement>(null), [held, hold] = useState(-1), [at, pick] = useState(0)
  const k = knotsOf(s), sel = Math.min(at, k.length - 1), mm = (r: number) => (r * s.width) / 2
  const reach = Math.max(...Array.from({ length: 41 }, (_, i) => profile(s, i / 40)), ...k.map(p => mm(p.r)))
  const scale = Math.min((W / 2 - 12) / (reach * 1.12), (BOT - TOP) / s.height), x = (r: number) => AX + r * scale, y = (z: number) => BOT - z * s.height * scale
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
  const p = k[sel], edge = Math.min(W - 26, x(reach * 1.12) + 6)
  const num = (label: string, v: number, f: (v: number) => void, max: number) => (
    <label className="num"><span>{label}</span><input type="number" inputMode="decimal" min={1} max={max} step={0.5} value={Math.round(v * 10) / 10}
      onChange={e => { const v = Number(e.target.value); if (v > 0) f(Math.min(v, max)) }} /><i>mm</i></label>)
  return (
    <div className="graph">
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Side outline"
        onPointerDown={e => { if (e.target === svg.current || (e.target as Element).classList.contains('area')) { const m = toModel(e.clientX, e.clientY); if (m.z > 0.02 && m.z < 0.98) add(m.z, m.r) } }}
        onPointerMove={e => { if (held >= 0) { const m = toModel(e.clientX, e.clientY); move(held, m.z, m.r) } }}
        onPointerUp={() => hold(-1)} onPointerCancel={() => hold(-1)}>
        {ticks.map(t => <g key={t} className="tick"><line x1={AX} x2={edge} y1={y(t / s.height)} y2={y(t / s.height)} /><text x={edge + 22} y={y(t / s.height) + 3}>{t}</text></g>)}
        <polygon className="area" points={[...out, `${AX},${y(1)}`, `${AX},${y(0)}`].join(' ')} />
        <polyline className="ghost" points={ghost.join(' ')} />
        <line className="axis" x1={AX} x2={AX} y1={TOP - 6} y2={BOT} />
        <polyline className="edge" points={out.join(' ')} />
        {steep && <path className="steep" d={steep} />}
        {k.map((q, i) => <circle key={`h${i}`} className="hit" cx={x(mm(q.r))} cy={y(q.z)} r={28} onPointerDown={e => { e.stopPropagation(); svg.current!.setPointerCapture(e.pointerId); hold(i); pick(i) }} />)}
        {k.map((q, i) => (
          <circle key={i} cx={x(mm(q.r))} cy={y(q.z)} r={held === i ? 9 : 7} className={i === sel ? 'on' : ''} tabIndex={0} role="slider"
            aria-label={`Point ${i + 1}, ${Math.round(q.z * s.height)} mm up`} aria-valuenow={Math.round(mm(q.r) * 2)} aria-valuemin={1} aria-valuemax={bed[0]}
            onPointerDown={e => { e.stopPropagation(); svg.current!.setPointerCapture(e.pointerId); hold(i); pick(i) }}
            onFocus={() => pick(i)}
            onKeyDown={e => {
              const d = ({ ArrowRight: [0, 0.01], ArrowLeft: [0, -0.01], ArrowUp: [0.01, 0], ArrowDown: [-0.01, 0] } as Record<string, number[]>)[e.key]
              if (d) { e.preventDefault(); move(i, q.z + d[0], q.r + d[1]) } else if (e.key === 'Delete' || e.key === 'Backspace') drop()
            }} />
        ))}
        {p && <text className="tag" x={Math.min(x(mm(p.r)) + 9, W - 70)} y={y(p.z) + 4}>Ø {Math.round(mm(p.r) * 2 * 10) / 10}</text>}
      </svg>
      {p && <div className="graph-row">
        {num('Ø', mm(p.r) * 2, v => set(k.map((q, j) => (j === sel ? { ...q, r: v / s.width } : q))), bed[0] - 10)}
        {num('Height', p.z * s.height, v => {
          if (sel === k.length - 1) onChange({ height: v, knots: k })
          else if (sel > 0) move(sel, v / s.height, p.r)
        }, sel === k.length - 1 ? bed[2] - 6 : s.height)}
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
