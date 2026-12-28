import { type PointerEvent, type ReactNode, createContext, memo, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { type Design, type Pattern, type PatternType, type PuffType, type Shape, type StitchType, MOTIONS, PATTERNS, PUFFS, clamp, defaultDesign, presetShape } from '../engine/design.ts'
import { PARTS, type PartKind } from '../engine/parts.ts'
import { type Steady, bunchAt, forkAt, swayAt } from '../engine/motion.ts'
import { isTile, patternAt } from '../engine/pattern.ts'
import { stitchPoints } from '../engine/path.ts'
import { form, isSingle } from '../engine/relief.ts'
import { outlines } from '../engine/shape.ts'
import { search } from './search.ts'
import { TH, TW, later, paintThumb } from './thumb.ts'

const ICONS = {
  find: 'M14 5a9 9 0 1 0 .1 0M21 21l7 7', tune: 'M5 10h11M24 10h3M20 6.500v7M5 22h3M16 22h11M12 18.500v7',
  shape: 'M9 4h14l-3 7c6 4 7 14 1 17H11C5 25 6 15 12 11z', stitch: 'M3 21c4 0 3-11 7-11s3 11 7 11 3-11 7-11 3 11 6 11', pattern: 'M16 4l5 5-5 5-5-5zM9 11l5 5-5 5-5-5zM23 11l5 5-5 5-5-5zM16 18l5 5-5 5-5-5z',
  colour: 'M16 4c6 7 9 11 9 15a9 9 0 0 1-18 0c0-4 3-8 9-15z', layers: 'M16 4l12 6-12 6L4 10zM4 16l12 6 12-6M4 22l12 6 12-6', print: 'M6 27V5h20v22M3 27h26M13 5v5l3 3 3-3V5M11 27v-8h10v8',
  undo: 'M12 8 6 14l6 6M7 14h12a7 7 0 0 1 0 12h-4', redo: 'm20 8 6 6-6 6M25 14H13a7 7 0 0 0 0 12h4', dice: 'M7 7h18v18H7zM12 12h.1M20 12h.1M16 16h.1M12 20h.1M20 20h.1', dots: 'M8 16h.1M16 16h.1M24 16h.1', play: 'M11 7v18l14-9z', pause: 'M12 8v16M20 8v16',
  reset: 'M8 10a10 10 0 1 1-2 6M8 4v6h6', close: 'M9 9l14 14M23 9 9 23', down: 'm10 13 6 6 6-6', plus: 'M16 7v18M7 16h18', bin: 'M7 10h18M13 10V6h6v4M9 10l1 16h12l1-16', save: 'M16 5v14M10 14l6 6 6-6M6 27h20', open: 'M4 25V8h8l3 4h13v13z',
  grow: 'M18 5h9v9M27 5l-9 9M14 27H5v-9M5 27l9-9', design: 'M5 5h9v9H5zM18 5h9v9h-9zM5 18h9v9H5zM18 18h9v9h-9z', horn: 'M8 27C6 14 12 6 25 4c-6 5-4 14-5 23z', copy: 'M6 6h14v14H6zM12 20v6h14V12h-6',
  ready: 'M16 4l3.500 8.500L28 16l-8.500 3.500L16 28l-3.500-8.500L4 16l8.500-3.500z', size: 'M16 4v24M11 9l5-5 5 5M11 23l5 5 5-5', loops: 'M16 5a11 11 0 1 0 .1 0M16 11a5 5 0 1 0 .1 0', raised: 'M11 7a5 5 0 1 0 .1 0M21 15a5 5 0 1 0 .1 0', pen: 'M6 26l2-7L21 6l5 5-13 13z', curve: 'M8 27C8 16 24 16 24 5',
  above: 'M16 16c-8-3-6-11 0-11s8 8 0 11c8-3 11 3 8 8s-8 1-8-8c0 9-5 13-8 8s0-11 8-8', ribs: 'M8 6v20M16 6v20M24 6v20', move: 'M4 20c4-12 8 5 12-5 2-5 6-5 11-4M22 6l5 5-5 5', necks: 'M8 5v6l8 6 8-6V5M16 17v10', legs: 'M8 27v-6l8-6 8 6v6M16 15V5',
  glass: 'M8 5h16l-2 22H10zM9 13h14', form: 'M4 23h5c0-16 14-16 14 0h5', vary: 'M6 26V15M12 26V6M18 26V18M24 26V9', wave: 'M4 16c4-10 8-10 12 0s8 10 12 0', rhythm: 'M6 8h20M6 14h9M6 20h20M6 26h9', heart: 'M16 26C6 18 5 13 7 9c3-4 8-2 9 2 1-4 6-6 9-2 2 4 1 9-9 17z', word: 'M8 8h16M16 8v17',
  camera: 'M4 10h6l2-4h8l2 4h6v16H4zM16 13a5 5 0 1 0 .1 0', sun: 'M16 11a5 5 0 1 0 .1 0M16 4v2M16 26v2M4 16h2M26 16h2M8 8l1 1M23 23l1 1M24 8l-1 1M9 23l-1 1', cut: 'M8 5v19h19M5 8h19v19',
  turn: 'M5 18c0 8 22 8 22 0s-14-7-18-4M13 8l-5 6 7 3', mix: 'M12 8a8 8 0 1 0 .1 0M20 8a8 8 0 1 0 .1 0', brush: 'M26 5 15 16M12 17c-4 0-5 4-5 9 5 0 9-1 9-5z', shuffle: 'M5 10h5l12 12h5M5 22h5l3-3M19 13l3-3h5M24 7l3 3-3 3M24 19l3 3-3 3', picture: 'M5 7h22v18H5zM5 21l7-6 5 5 4-3 6 5M20 12h.1',
  sets: 'M16 5a11 11 0 1 0 0 22c3 0 1-4 3-5s8 1 8-6S22 5 16 5M11 13h.1M17 10h.1M10 19h.1', eye: 'M4 16c6-9 18-9 24 0-6 9-18 9-24 0zM16 13a3 3 0 1 0 .1 0', heat: 'M13 18V7a3 3 0 0 1 6 0v11a6 6 0 1 1-6 0z', limit: 'M5 22a11 11 0 1 1 22 0M16 22l5-7', base: 'M5 25h22M9 19h14M12 13h8', clock: 'M16 5a11 11 0 1 0 .1 0M16 10v6l4 3', machine: 'M6 27V5h20v22zM6 11h20M16 11v5M11 22h10',
}
export type IconName = keyof typeof ICONS
export const Icon = ({ name }: { name: IconName }) => <svg viewBox="0 0 32 32" aria-hidden="true" className={`icon i-${name}`}><path d={ICONS[name]} /></svg>
export const Title = ({ icon, children }: { icon: IconName; children: ReactNode }) => <h3><Icon name={icon} />{children}</h3>

/** A dropdown, for one choice out of a list of names. */
export function Pick<T extends string>({ label, value, options, onPick, bare }: { label: string; value: T; options: { id: T; label: string }[]; onPick: (v: T) => void; bare?: boolean }) {
  const id = useId()
  return <div className="pick"><label htmlFor={id} className={bare ? 'unseen' : ''}>{label}</label>
    <span><select id={id} value={value} onChange={e => onPick(e.target.value as T)}>{options.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}</select><Icon name="down" /></span></div>
}

const hsv = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), v = Math.max(r, g, b), d = v - Math.min(r, g, b)
  return { h: 60 * (!d ? 0 : v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4), s: v ? d / v : 0, v }
}
const hexOf = ({ h, s, v }: { h: number; s: number; v: number }) => '#' + [5, 3, 1].map(n => { const k = (n + h / 60) % 6; return Math.round(255 * (v - v * s * clamp(Math.min(k, 4 - k), 0, 1))).toString(16).padStart(2, '0') }).join('')

/** A colour and the box to change it. Browsers open their own box on RGB and pages cannot change that, so this one leads with HEX. */
export function Dye({ label, value, onChange, className = 'dye', children }: { label: string; value: string; onChange: (hex: string) => void; className?: string; children?: ReactNode }) {
  const id = useId(), box = useRef<HTMLDivElement>(null), from = useRef<HTMLButtonElement>(null), [text, setText] = useState<string | null>(null), [open, setOpen] = useState(false)
  const last = useRef(hsv(value)); if (hexOf(last.current) !== value.toLowerCase()) last.current = hsv(value) // black and grey keep the hue they came from
  const c = last.current, pick = (x: Partial<typeof c>) => { last.current = { ...c, ...x }; setText(null); onChange(hexOf(last.current)) }
  const type = (t: string) => { setText(t); const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(t.trim()); if (m) onChange('#' + (m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1]).toLowerCase()) }
  const point = (e: PointerEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(); pick({ s: clamp((e.clientX - r.left) / r.width, 0, 1), v: 1 - clamp((e.clientY - r.top) / r.height, 0, 1) }) }
  useLayoutEffect(() => { // under the button, or above it where there is no room
    if (!open) return
    const a = from.current!.getBoundingClientRect(), b = box.current!, w = b.offsetWidth, h = b.offsetHeight
    const z = (b as any).currentCSSZoom ?? 1, W = innerWidth / z, H = innerHeight / z // the box is drawn at the size of the interface
    b.style.left = `${clamp(a.left / z, 8, Math.max(8, W - w - 8))}px`; b.style.top = `${a.bottom / z + 6 + h < H ? a.bottom / z + 6 : Math.max(8, a.top / z - h - 6)}px`
  }, [open])
  const Dropper = (window as any).EyeDropper
  return <><button ref={from} type="button" className={className} style={{ '--c': value } as any} aria-label={label} title={value.toUpperCase()} popoverTarget={id}>{children}</button>
    <div ref={box} id={id} popover="auto" role="dialog" aria-label={label} className="dyebox" onToggle={e => { setOpen(e.newState === 'open'); setText(null) }}>{open && <>
      <label>HEX<input type="text" spellCheck={false} autoComplete="off" maxLength={7} value={text ?? value.toUpperCase()} onFocus={e => e.target.select()} onChange={e => type(e.target.value)} onBlur={() => setText(null)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); box.current!.hidePopover() } }} /></label>
      {Dropper && <button type="button" className="soft" onClick={() => new Dropper().open().then((r: any) => onChange(r.sRGBHex.toLowerCase()), () => {})}>Pick from screen</button>}
      <div className="shade" style={{ '--h': c.h, '--x': c.s, '--y': 1 - c.v } as any} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); point(e) }} onPointerMove={e => { if (e.buttons) point(e) }}><i /></div>
      <input type="range" aria-label="Hue" min={0} max={359} value={Math.round(c.h)} onChange={e => pick({ h: +e.target.value })} />
    </>}</div></>
}

const round = (v: number, step: number) => Number((Math.round(v / step) * step).toFixed(4))

/** A slider whose value can also be typed. */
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
          onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setText(null) }} />{Number(value) === 1 && unit === ' layers' ? ' layer' : unit}
      </span>
      <div className="track">
        <i className="rest" /><i className="pulled" /><i className="knob" />
        <input id={id} type="range" min={min} max={max} step={step} value={value} aria-valuetext={`${shown}${unit}`}
          onChange={e => onChange(Number(e.target.value))} onDoubleClick={() => home !== undefined && onChange(home)}
          title={home !== undefined ? 'Double-click to reset' : undefined} />
      </div>
    </div>
  )
}

export function Choice<T extends string>({ label, options, value, onPick }: {
  label: string; options: { id: T; label: string; art?: ReactNode; note?: string }[]; value: T | null; onPick: (v: T) => void
}) {
  return (
    <div className={`choice ${options[0]?.art ? 'art' : ''}`} role="group" aria-label={label}>
      {options.map(o => <button key={o.id} title={o.note} aria-pressed={o.id === value} onClick={() => onPick(o.id)}>{o.art}<span>{o.label}</span></button>)}
    </div>
  )
}

interface Way { label: string; back: () => void }
/** The pages around: turn goes to the one that holds this, or to the first. top puts a way back in their first row, and returns how to take it out. */
const Around = createContext<{ turn: (to?: Element | null) => void; top: (w: Way) => () => void }>({ turn: () => {}, top: () => () => {} })
const GAP = 20
/** Nothing in the panel scrolls: what does not fit in its height goes on to a next page, set as columns next to each other of which one shows. */
export function Pages({ lead, edge, end, children }: { /** Stands before the page buttons. */ lead?: ReactNode; /** Goes on past the last page, or back before the first. */ edge?: (way: 1 | -1) => void; /** Starts on the last page. */ end?: boolean; children: ReactNode }) {
  const flow = useRef<HTMLDivElement>(null), [at, setAt] = useState(0), [of, setOf] = useState(1), [ways, setWays] = useState<Way[]>([]), last = useRef(0)
  const step = () => flow.current!.clientWidth - 6 + GAP, count = () => Math.max(1, Math.round((flow.current!.scrollWidth - 6 + GAP) / step()))
  const go = (n: number) => { const e = flow.current!, k = clamp(n, 0, count() - 1); e.scrollLeft = k * step(); setAt(k) }
  const turn = (to?: Element | null) => { const e = flow.current!; setOf(count()); go(to ? Math.floor((to.getBoundingClientRect().left - e.getBoundingClientRect().left + 2) / (e.getBoundingClientRect().width || 1) + e.scrollLeft / step() + 0.01) : 0) }
  const [around] = useState(() => ({ turn, top: (w: Way) => { setWays(l => [...l, w]); return () => setWays(l => l.filter(x => x !== w)) } })), way = ways[ways.length - 1], first = way ? <Back onClick={way.back}>{way.label}</Back> : lead
  useLayoutEffect(() => {
    const e = flow.current!; let now = 0
    if (end) { setOf(count()); go(99) } else turn(e.querySelector('.tiles [data-here]') ?? e.querySelector('.tiles [aria-pressed=true]'))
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
export function Gallery<T extends string>({ label, groups, value, options, onPick, words, find = false, big = false, adjust, foot, sections, every = groups }: {
  label: string; groups: readonly { label: string; items: readonly T[] }[]; value: T | null
  options: (id: T) => { label: string; art?: ReactNode }; onPick: (v: T) => void
  /** More words that should find this one, besides its name and its group. */ words?: (id: T) => string
  /** The search box always shows, where there is room. */ find?: boolean; /** Two large pictures in a row. */ big?: boolean
  /** Settings of the one in use. */ adjust?: (close: () => void) => ReactNode; /** Beside the Adjust button. */ foot?: ReactNode
  /** Kinds of piece, each with its own groups. */ sections?: { value: string; options: readonly { id: string; label: string }[]; onPick: (id: any) => void }; /** Searched, when that is more than the groups on offer. */ every?: readonly { label: string; items: readonly T[] }[]
}) {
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
    <div className={`gallery ${big ? 'big' : ''} ${full ? 'full' : ''}`}>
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
export const Toggle = ({ label, note, on, onChange }: { label: string; note?: string; on: boolean; onChange: (v: boolean) => void }) => (
  <label className="toggle" title={note}><span>{label}</span><input type="checkbox" role="switch" checked={on} onChange={e => onChange(e.target.checked)} /><i /></label>
)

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
