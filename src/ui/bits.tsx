import { type ReactNode, createContext, memo, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { type Design, type Pattern, type PatternType, type PuffType, type Shape, type StitchType, MOTIONS, PATTERNS, PUFFS, clamp, defaultDesign, presetShape } from '../engine/design.ts'
import { PARTS, type PartKind } from '../engine/parts.ts'
import { type Steady, bunchAt, forkAt, swayAt } from '../engine/motion.ts'
import { isTile, patternAt } from '../engine/pattern.ts'
import { stitchPoints } from '../engine/path.ts'
import { form, isSingle } from '../engine/relief.ts'
import { outlines } from '../engine/shape.ts'
import { Icon, type IconName } from './controls.tsx'
import { search } from './search.ts'
import { TH, TW, later, paintThumb } from './thumb.ts'

export * from './controls.tsx'

interface Way { label: string; back: () => void }
/** The pages around: turn goes to the one that holds this, or to the first. top puts a way back in their first row, and returns how to take it out. */
const Around = createContext<{ turn: (to?: Element | null) => void; top: (w: Way) => () => void }>({ turn: () => {}, top: () => () => {} })
const GAP = 20
/** Nothing in the panel scrolls: what does not fit in its height goes on to a next page, set as columns next to each other of which one shows. */
export function Pages({ lead, edge, end, start, children }: { /** Starts on the first page, wherever the choice in use is. */ start?: boolean; /** Stands before the page buttons. */ lead?: ReactNode; /** Goes on past the last page, or back before the first. */ edge?: (way: 1 | -1) => void; /** Starts on the last page. */ end?: boolean; children: ReactNode }) {
  const flow = useRef<HTMLDivElement>(null), [at, setAt] = useState(0), [of, setOf] = useState(1), [ways, setWays] = useState<Way[]>([]), last = useRef(0)
  const step = () => flow.current!.clientWidth - 6 + GAP, count = () => Math.max(1, Math.round((flow.current!.scrollWidth - 6 + GAP) / step()))
  const go = (n: number) => { const e = flow.current!, k = clamp(n, 0, count() - 1); e.scrollLeft = k * step(); setAt(k) }
  const turn = (to?: Element | null) => { const e = flow.current!; setOf(count()); go(to ? Math.floor((to.getBoundingClientRect().left - e.getBoundingClientRect().left + 2) / (e.getBoundingClientRect().width || 1) + e.scrollLeft / step() + 0.01) : 0) }
  const [around] = useState(() => ({ turn, top: (w: Way) => { setWays(l => [...l, w]); return () => setWays(l => l.filter(x => x !== w)) } })), way = ways[ways.length - 1], first = way ? <Back onClick={way.back}>{way.label}</Back> : lead
  useLayoutEffect(() => {
    const e = flow.current!; let now = 0
    if (end) { setOf(count()); go(99) } else if (start) turn()
    else turn(e.querySelector('.tiles [data-here]') ?? e.querySelector('.tiles [aria-pressed=true]'))
    const look = () => { setOf(count()); go(Math.round(e.scrollLeft / step())) }
    const size = new ResizeObserver(() => { cancelAnimationFrame(now); now = requestAnimationFrame(look) }), more = new MutationObserver(look)
    size.observe(e); more.observe(e, { childList: true, subtree: true }); return () => { size.disconnect(); more.disconnect(); cancelAnimationFrame(now) }
  }, [])
  const by = (way: 1 | -1) => (at + way < 0 || at + way >= of ? edge?.(way) : go(at + way))
  return <div className="pages">
    {(first || of > 1) && <div className="bar">{first ?? <i />}{(of > 1 || edge) && <div className="pager" role="group" aria-label="Pages">
      <button aria-label="Previous page" disabled={!edge && !at} onClick={() => by(-1)}><Icon name="down" /></button><output>{at + 1}/{of}</output><button aria-label="Next page" disabled={!edge && at === of - 1} onClick={() => by(1)}><Icon name="down" /></button></div>}</div>}
    <Around.Provider value={around}><div ref={flow} className="flow" onWheel={e => { if (Math.abs(e.deltaY) > 8 && e.timeStamp - last.current > 300) { last.current = e.timeStamp; by(e.deltaY > 0 ? 1 : -1) } }}
      onScroll={e => { const k = Math.round(e.currentTarget.scrollLeft / step()); if (k !== at) go(k) }}>{children}</div></Around.Provider>
  </div>
}
export const Back = ({ children, onClick }: { children: ReactNode; onClick: () => void }) => <button className="back" onClick={onClick}><Icon name="down" />{children}</button>

/** A big library in named groups, a page at a time. The arrows lead on into the next group, the search looks through all of them, and Adjust opens the settings of the one in use. */
export function Gallery<T extends string>({ label, groups: given, value, options, onPick, words, find = false, big = false, dense = false, all, adjust, foot, sections, every = given }: {
  label: string; groups: readonly { label: string; items: readonly T[] }[]; value: T | null
  options: (id: T) => { label: string; art?: ReactNode }; onPick: (v: T) => void
  /** More words that should find this one, besides its name and its group. */ words?: (id: T) => string
  /** The search box always shows, where there is room. */ find?: boolean; /** Two large pictures in a row. */ big?: boolean; /** Many small pictures in a row, and all of them on show before any group. */ dense?: boolean; /** Name of that first group of all. */ all?: string
  /** Settings of the one in use. */ adjust?: (close: () => void) => ReactNode; /** Beside the Adjust button. */ foot?: ReactNode
  /** Kinds of piece, each with its own groups. */ sections?: { value: string; options: readonly { id: string; label: string }[]; onPick: (id: any) => void }; /** Searched, when that is more than the groups on offer. */ every?: readonly { label: string; items: readonly T[] }[]
}) {
  const groups = useMemo(() => dense && given.length > 1 ? [{ label: all ?? `All ${label.toLowerCase()}`, items: given.flatMap(g => g.items) }, ...given] : given, [given, dense, all, label])
  const mine = groups.findIndex(g => value !== null && g.items.includes(value)), [open, setOpen] = useState(Math.max(0, mine)), [ask, setAsk] = useState<string | null>(null), [list, setList] = useState(false), [end, setEnd] = useState(false), [full, setFull] = useState(false), [here, setHere] = useState<T | null>(null), [tune, setTune] = useState(false)
  // the groups on offer change when another section is picked
  const at = open < groups.length ? open : Math.max(0, mine), section = sections?.options.find(x => x.id === sections.value)?.label, lists = !!sections || groups.length > 1
  const count = (l: readonly { items: readonly T[] }[]) => l.reduce((n, g) => n + g.items.length, 0), size = count(groups), whole = count(every), last = useRef(value), box = useRef<HTMLInputElement>(null), always = find && !matchMedia('(max-width:760px)').matches
  if (last.current !== value) { last.current = value; if (mine >= 0 && mine !== open) { setOpen(mine); setEnd(false) } }
  const tile = (id: T) => { const o = options(id); return <button key={id} aria-pressed={id === value} data-here={full && id === here || undefined} onClick={() => { onPick(id); setFull(false) }}>{o.art}<span>{o.label}</span></button> }
  const hits = ask?.trim() ? search(ask, every.flatMap(g => g.items.map(id => ({ id, name: options(id).label, more: `${g.label} ${words?.(id) ?? ''}` })))) : null
  const shut = () => { setAsk(null); if (always) box.current?.focus() }, flip = (way: 1 | -1) => { setEnd(way < 0); setOpen((at + way + groups.length) % groups.length) }
  const field = <div className="find"><Icon name="find" /><input ref={box} type="search" aria-label={`Search ${label.toLowerCase()}`} placeholder={`Search ${whole} ${label.toLowerCase()}`} value={ask ?? ''} autoFocus={!always} autoComplete="off" enterKeyHint="search"
    onChange={e => { setAsk(e.target.value); setList(false) }} onKeyDown={e => { if (e.key === 'Escape') shut(); if (e.key === 'Enter') e.currentTarget.blur() }} />
    {ask !== null && <button aria-label="Clear search" onClick={shut}><Icon name="close" /></button>}</div>
  if (tune && adjust) return <Pages key="tune" lead={<Back onClick={() => setTune(false)}>{label}</Back>}>{adjust(() => setTune(false))}</Pages>
  return (
    <div className={`gallery ${big ? 'big' : ''} ${dense ? 'dense' : ''} ${full ? 'full' : ''}`}>
      {always && field}
      <Pages key={`${hits ? `found ${ask}` : list ? 'groups' : full ? here : at} ${full} ${section}`} end={end && !hits && !list} edge={hits || list || full || groups.length < 2 ? undefined : flip} lead={<>
        {ask !== null && !always ? field : <>{lists ? <button className="group" aria-expanded={list} title="Groups" onClick={() => { setList(!list); setAsk(null) }}><span>{section && !hits && <small>{section}</small>}{hits ? `${hits.length} found` : full ? `All ${size} ${label.toLowerCase()}` : groups[at]?.label ?? label}</span><Icon name="down" /></button> : <b className="group">{hits ? `${hits.length} found` : `${size} ${label.toLowerCase()}`}</b>}
          {!always && whole > 24 && <button className="only" aria-label={`Search ${label.toLowerCase()}`} title="Search" onClick={() => setAsk('')}><Icon name="find" /></button>}</>}
        {size > 12 && <button className="only grow" aria-label={full ? 'Smaller' : 'Full screen'} title={full ? 'Smaller' : 'Full screen'} aria-pressed={full} onClick={() => { setHere(null); setFull(!full) }}><Icon name={full ? 'close' : 'grow'} /></button>}</>}>
        {hits ? hits.length ? <div className="choice art tiles" role="group" aria-label={`${label} found`}>{hits.slice(0, 60).map(x => tile(x.id))}</div> : <p role="status">Nothing found</p>
          : list ? <>{sections && <div className="sections" role="group" aria-label="What you are making">{sections.options.map(x => <button key={x.id} aria-pressed={x.id === sections.value} onClick={() => { sections.onPick(x.id); setOpen(0); setHere(null); setEnd(false); setList(false) }}>{x.label}</button>)}</div>}
            <div className="grouplist" role="group" aria-label={`${label}, group`}>{groups.map((g, i) => <button key={g.label} aria-pressed={i === at} onClick={() => { setHere(g.items[0]); setOpen(i); setEnd(false); setList(false) }}>{g.label}<small>{g.items.length}</small></button>)}</div></>
          : !groups.length ? <p role="status">No {label.toLowerCase()} here yet</p>
          : <div className="choice art tiles" role="group" aria-label={label}>{(full ? groups.flatMap(g => g.items) : groups[at].items).map(tile)}</div>}
      </Pages>
      {(adjust || foot) && <div className="foot">{adjust && <button className="soft" onClick={() => { setTune(true); setFull(false) }}><Icon name="tune" />Adjust{value && mine >= 0 ? ` ${options(value).label}` : ''}</button>}{foot}</div>}
    </div>
  )
}

const drawn = new Map<string, { tint: string; art: HTMLCanvasElement }>()
/** The picture of a ready design. Painted when its page is on show and there is a free moment. The last 80 are kept, and a picture on another page gives its memory back: a phone cannot hold them all. */
export const Thumb = memo(({ id, tint, make }: { id: string; /** The colours it wears. It is painted again when they change. */ tint: string; make: () => Design }) => {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = ref.current!; let stop = () => {}
    const show = () => { let c = drawn.get(id); if (c?.tint !== tint) { drawn.delete(id); drawn.set(id, c = { tint, art: paintThumb(make()) }); if (drawn.size > 80) drawn.delete(drawn.keys().next().value!) } el.width = TW; el.height = TH; el.getContext('2d')!.drawImage(c!.art, 0, 0) }
    const seen = new IntersectionObserver(l => { stop(); if (!l[l.length - 1].isIntersecting) el.width = el.height = 0; else if (drawn.get(id)?.tint === tint) show(); else stop = later(show) })
    seen.observe(el); return () => { stop(); seen.disconnect() }
  }, [id, tint])
  return <canvas ref={ref} width={0} height={0} aria-hidden="true" />
}, (a, b) => a.id === b.id && a.tint === b.tint)

/** Fine-tuning: one tile for each set of settings. An open one takes the place of everything around it, with a way back. What is in use shows on its tile. */
export function More({ groups }: { groups: { id: string; icon: IconName; label: string; hint: string; now?: string; body: ReactNode }[] }) {
  const [open, setOpen] = useState(''), g = groups.find(x => x.id === open), box = useRef<HTMLDivElement>(null), { turn, top } = useContext(Around), was = useRef('')
  useLayoutEffect(() => { if (open !== was.current) { turn(open ? null : box.current!.querySelector(`[data-id=${was.current}]`)); was.current = open } if (g) return top({ label: g.label, back: () => setOpen('') }) }, [open])
  return <div ref={box} className={g ? 'opened' : 'more'}>{g ? <div className="fold">{g.body}</div>
    : groups.map(g => <button key={g.id} data-id={g.id} title={g.hint} className={g.now ? 'used' : ''} onClick={() => setOpen(g.id)}><Icon name={g.icon} /><span>{g.label}</span>{g.now && <small>{g.now}</small>}</button>)}</div>
}

/** The real form, stacked from its outlines, so petals, grooves and necks show. */
const Rings = memo(({ s }: { s: Shape }) => {
  const k = Math.min(36 / s.height, 40 / (s.width * 1.25)), rings: string[] = []
  for (let i = 0; i <= 40; i++) {
    const z = 43 - (i / 40) * s.height * k
    for (const o of outlines(s, i / 40, 60)) rings.push('M' + Array.from({ length: o.length / 2 }, (_, q) => `${(24 + o[2 * q] * k).toFixed(1)} ${(z - o[2 * q + 1] * k * 0.3).toFixed(1)}`).join('L') + 'Z')
  }
  return <svg viewBox="0 0 48 48" aria-hidden="true" className="rings">{rings.map((d, i) => <path key={i} d={d} />)}</svg>
})
const PRESETS = new Map<string, Shape>()
export const ShapeArt = ({ id }: { id: string }) => { let s = PRESETS.get(id); if (!s) PRESETS.set(id, s = presetShape(id)); return <Rings s={s} /> }
const LIT = 112
/** What a raised thing looks like with light from the top left. `f` gives its height over a square from -1 to 1. */
const Lit = memo(({ f }: { id: string; f: (x: number, y: number) => number }) => {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => later(() => {
    const g = ref.current?.getContext('2d'); if (!g) return
    const p = g.createImageData(LIT, LIT), n = LIT + 1, h = Float32Array.from({ length: n * n }, (_, i) => f((2 * ((i % n) + 0.5)) / LIT - 1, 1 - (2 * (Math.floor(i / n) + 0.5)) / LIT))
    for (let y = 0; y < LIT; y++) for (let x = 0; x < LIT; x++) {
      const a = h[y * n + x], light = clamp((h[y * n + x + 1] - a) * 1.5 + (h[(y + 1) * n + x] - a) * 1.5, -0.62, 0.62) + 0.2 * a - 0.08, i = 4 * (y * LIT + x)
      p.data[i] = p.data[i + 1] = p.data[i + 2] = light > 0 ? 255 : 0; p.data[i + 3] = 255 * Math.min(0.8, Math.abs(light))
    }
    g.putImageData(p, 0, 0)
  }), [])
  return <canvas ref={ref} width={LIT} height={LIT} className="lit" aria-hidden="true" />
}, (a, b) => a.id === b.id)
/** A patch of the wall. */
export const PuffArt = ({ id }: { id: PuffType }) => <Lit id={id} f={(x, y) => {
  if (id === 'none') return 0
  if (id === 'picture') return Number(y < -0.2 + 0.5 * Math.abs(Math.sin(x * 3.5 + 1)) || Math.hypot(x - 0.44, y - 0.6) < 0.2)
  const s: Shape = { ...presetShape('cylinder'), puff: id, ...PUFFS[id].set, puffEdge: 0, puffAt: 0.5 }
  return isSingle(id) ? form(s, x * 1.5 - Math.PI / 2, 0.5 + y * 0.35) : form(s, (x * 1.5 * Math.PI * 2) / s.puffAround, s.puffUp === 1 ? 0.5 + y / 2 : 0.5 + (y * 1.5) / s.puffUp)
}} />
/** Alike from the front, so these are drawn from the side, standing out from the wall. */
const THIN: PartKind[] = ['fin', 'shark', 'plate']
export const PartArt = ({ id }: { id: PartKind }) => <Lit id={`part ${id}`} f={(x, y) => (Math.abs(x) > 0.92 || Math.abs(y) > 0.92 ? 0 : THIN.includes(id) ? Number(x < -0.7 || x + 0.7 < 1.4 * PARTS[id][1](0, y * 1.08)) : PARTS[id][1](x * 1.08, y * 1.08))} />
export function StitchArt({ type, width }: { type: StitchType; width: number }) {
  const u = type === 'line' ? Array.from({ length: 12 }, (_, i): [number, number] => [i / 12, 0.4 - 0.4 * Math.cos((i / 12) * Math.PI)]) : stitchPoints(type, width), p: string[] = []
  for (let c = 0; c < 4; c++) for (const [x, y] of u) p.push(`${(4 + (c + x) * 14).toFixed(1)},${(30 - y * 16).toFixed(1)}`)
  p.push('60,30')
  return <svg viewBox="0 0 64 40" aria-hidden="true"><polyline points={p.join(' ')} fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" /></svg>
}
/** A patch of wall in one sideways motion, one mark per cord and row. */
export const MotionArt = memo(({ id }: { id: string }) => {
  const m = MOTIONS.find(m => m.id === id)!.set, few = (n: number, k: number) => Math.max(1, Math.round(n / k)), rows = 32, w = 48 / rows, base = m.bunch || m.cross || m.moire ? 14 : 8
  const T: Steady = { ...defaultDesign().stitch, ...m, ...((m.cross || m.moire) && { net: { cross: m.cross * 0.3, moire: m.moire && 2, around: 2 } }), sway: m.sway * 0.25, swayCount: Math.min(2, m.swayCount), stream: m.stream * 0.5, streamCount: few(m.streamCount, 4), bunchCount: few(m.bunchCount, 3.5), bunchUp: Math.max(2, m.bunchUp / 2.5), bunchTurn: m.bunchTurn * 1.5 }
  let d = ''
  for (let r = 0; r < rows; r++) {
    const t = (r + 0.5) / rows, f = forkAt(T, t), n = base / f.fewer, part = (T.stream * Math.cos(2 * Math.PI * T.streamUp * t)) / 8
    for (let c = -2; c < n + 2; c++) {
      const s = (c + 0.5) / n + (T.sway * swayAt(T, t)) / base, k = 2 * Math.PI * T.streamCount
      const x = 48 * (s + clamp(part, -0.75 / k, 0.75 / k) * Math.sin(k * (s + T.streamTurn * t))), e = 0.4 + (24 / base) * bunchAt(T, x / 48, t) * f.draw * Math.min(1.6, f.fewer ** 0.5)
      if (x > 1 && x < 47) d += `M${(x - e / 2).toFixed(1)} ${(48 - (r + 1) * w).toFixed(1)}h${e.toFixed(1)}v${w}h-${e.toFixed(1)}z`
    }
  }
  return <svg viewBox="0 0 48 48" aria-hidden="true" className="motif"><path d={d} /></svg>
})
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
export function useKeys(f: (e: KeyboardEvent) => void) {
  const r = useRef(f); r.current = f
  useEffect(() => { const h = (e: KeyboardEvent) => r.current(e); addEventListener('keydown', h); return () => removeEventListener('keydown', h) }, [])
}

/** Things put on the piece, one after another like layers: pick one, then replace, copy, move or delete it. */
export function Layers({ label, items, at, pick, onMove, onDrop, onCopy, onSwap, swapping, onClear }: {
  label: string; items: { label: string; note?: string; art?: ReactNode }[]; at: number; pick: (i: number) => void
  onMove: (i: number, way: -1 | 1) => void; onDrop: (i: number) => void; onCopy?: (i: number) => void
  /** Starts replacing the one picked: the next choice takes its place. */ onSwap: (i: number) => void; swapping: boolean; onClear: () => void
}) {
  if (!items.length) return null
  const i = Math.min(at, items.length - 1)
  return <div className="layers">
    <div className="layer-list" role="listbox" aria-label={label}>
      {items.map((x, j) => <button key={j} role="option" aria-selected={j === i} onClick={() => pick(j)}>{x.art}<span>{x.label}</span>{x.note && <small>{x.note}</small>}</button>)}
    </div>
    <div className="layer-tools" role="group" aria-label={`${items[i].label}: change it`}>
      <button aria-pressed={swapping} onClick={() => onSwap(i)}><Icon name="shuffle" />{swapping ? 'Pick below' : 'Replace'}</button>
      {onCopy && <button aria-label="Copy" onClick={() => onCopy(i)}><Icon name="copy" /></button>}
      <button aria-label="Move earlier" disabled={i === 0} onClick={() => onMove(i, -1)}><span className="up"><Icon name="down" /></span></button>
      <button aria-label="Move later" disabled={i === items.length - 1} onClick={() => onMove(i, 1)}><Icon name="down" /></button>
      <button aria-label="Delete" onClick={() => onDrop(i)}><Icon name="bin" /></button>
      <button onClick={onClear}>Clear all</button>
    </div>
  </div>
}
/** The list with one moved a place earlier or later. */
export const moved = <T,>(l: T[], i: number, way: -1 | 1) => { const n = [...l], j = i + way; [n[i], n[j]] = [n[j], n[i]]; return n }
