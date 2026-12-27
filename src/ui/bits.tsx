import { type PointerEvent, type ReactNode, memo, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { type Design, type Pattern, type PatternType, type PuffType, type Shape, type StitchType, MOTIONS, PATTERNS, PUFFS, clamp, defaultDesign, presetShape } from '../engine/design.ts'
import { PARTS, type PartKind } from '../engine/parts.ts'
import { type Steady, bunchAt, forkAt, swayAt } from '../engine/motion.ts'
import { isTile, patternAt } from '../engine/pattern.ts'
import { stitchPoints } from '../engine/path.ts'
import { form, isSingle } from '../engine/relief.ts'
import { outlines, profile } from '../engine/shape.ts'
import { search } from './search.ts'
import { TH, TW, later, paintThumb } from './thumb.ts'

const ICONS = {
  find: 'M14 5a9 9 0 1 0 .1 0M21 21l7 7', tune: 'M5 10h11M24 10h3M20 6.500v7M5 22h3M16 22h11M12 18.500v7',
  shape: 'M9 4h14l-3 7c6 4 7 14 1 17H11C5 25 6 15 12 11z', stitch: 'M3 21c4 0 3-11 7-11s3 11 7 11 3-11 7-11 3 11 6 11', pattern: 'M16 4l5 5-5 5-5-5zM9 11l5 5-5 5-5-5zM23 11l5 5-5 5-5-5zM16 18l5 5-5 5-5-5z',
  colour: 'M16 4c6 7 9 11 9 15a9 9 0 0 1-18 0c0-4 3-8 9-15z', layers: 'M16 4l12 6-12 6L4 10zM4 16l12 6 12-6M4 22l12 6 12-6', print: 'M6 27V5h20v22M3 27h26M13 5v5l3 3 3-3V5M11 27v-8h10v8',
  undo: 'M12 8 6 14l6 6M7 14h12a7 7 0 0 1 0 12h-4', redo: 'm20 8 6 6-6 6M25 14H13a7 7 0 0 0 0 12h4', dice: 'M7 7h18v18H7zM12 12h.1M20 12h.1M16 16h.1M12 20h.1M20 20h.1', dots: 'M8 16h.1M16 16h.1M24 16h.1', play: 'M11 7v18l14-9z', pause: 'M12 8v16M20 8v16',
  reset: 'M8 10a10 10 0 1 1-2 6M8 4v6h6', close: 'M9 9l14 14M23 9 9 23', down: 'm10 13 6 6 6-6', plus: 'M16 7v18M7 16h18', bin: 'M7 10h18M13 10V6h6v4M9 10l1 16h12l1-16', save: 'M16 5v14M10 14l6 6 6-6M6 27h20', open: 'M4 25V8h8l3 4h13v13z',
  design: 'M5 5h9v9H5zM18 5h9v9h-9zM5 18h9v9H5zM18 18h9v9h-9z', horn: 'M8 27C6 14 12 6 25 4c-6 5-4 14-5 23z', copy: 'M6 6h14v14H6zM12 20v6h14V12h-6',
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
    b.style.left = `${clamp(a.left, 8, Math.max(8, innerWidth - w - 8))}px`; b.style.top = `${a.bottom + 6 + h < innerHeight ? a.bottom + 6 : Math.max(8, a.top - h - 6)}px`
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
  const [all, setAll] = useState(false), many = !!options[0]?.art && options.length > 8
  const first = options.slice(0, 7), mine = options.find(o => o.id === value)
  const shown = all || !many ? options : [...first, mine && !first.includes(mine) ? mine : options[7]]
  return (
    <div className={`choice ${options[0]?.note ? 'list' : options[0]?.art ? 'art' : ''}`} role="group" aria-label={label}>
      {shown.map(o => <button key={o.id} title={o.note} aria-pressed={o.id === value} onClick={() => onPick(o.id)}>{o.art}<span>{o.label}</span></button>)}
      {many && <button className="all" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${options.length}`}</button>}
    </div>
  )
}

/** A big library in named groups. Only the open group is drawn, and it starts on the one in use. The search looks through all of them. */
export function Gallery<T extends string>({ label, groups, value, options, onPick, words, find: open0 = false, big = false }: {
  label: string; groups: readonly { label: string; items: readonly T[] }[]; value: T | null
  options: (id: T) => { label: string; art?: ReactNode }; onPick: (v: T) => void
  /** More words that should find this one, besides its name and its group. */ words?: (id: T) => string
  /** Starts with the search box on show. */ find?: boolean; /** Two large pictures in a row. */ big?: boolean
}) {
  const mine = groups.findIndex(g => value !== null && g.items.includes(value)), [open, setOpen] = useState(Math.max(0, mine)), [ask, setAsk] = useState<string | null>(open0 ? '' : null), [most, setMost] = useState(24), [wide, setWide] = useState(false), strip = useRef<HTMLDivElement>(null)
  const size = groups.reduce((n, g) => n + g.items.length, 0), last = useRef(value), box = useRef<HTMLInputElement>(null)
  if (last.current !== value) { last.current = value; if (mine >= 0 && mine !== open) setOpen(mine) }
  // the groups on offer can change under it, as when another section is picked
  const at = open < groups.length ? open : Math.max(0, mine)
  const tile = (id: T) => { const o = options(id); return <button key={id} aria-pressed={id === value} onClick={() => onPick(id)}>{o.art}<span>{o.label}</span></button> }
  const hits = ask?.trim() ? search(ask, groups.flatMap(g => g.items.map(id => ({ id, name: options(id).label, more: `${g.label} ${words?.(id) ?? ''}` })))) : null
  useLayoutEffect(() => { const e = strip.current, b = e?.children[open] as HTMLElement | undefined; if (e && b) e.scrollLeft = b.offsetLeft - 48 }, [open, wide, ask === null])
  if (!groups.length) return null
  const shut = () => { if (open0) { setAsk(''); box.current?.focus() } else setAsk(null) }
  return (
    <div className={`gallery ${big ? 'big' : ''}`}>
      {ask !== null && <div className="find"><Icon name="find" /><input ref={box} type="search" aria-label={`Search ${label.toLowerCase()}`} placeholder={`Search ${size} ${label.toLowerCase()}`} value={ask} autoFocus={!open0} autoComplete="off" enterKeyHint="search"
        onChange={e => { setAsk(e.target.value); setMost(24) }} onKeyDown={e => { if (e.key === 'Escape') shut(); if (e.key === 'Enter') e.currentTarget.blur() }} />
        {(ask || !open0) && <button aria-label={ask ? 'Clear search' : 'Close search'} onClick={() => (ask ? (setAsk(''), box.current?.focus()) : shut())}><Icon name="close" /></button>}</div>}
      {hits ? <>
        <p role="status">{hits.length ? `${hits.length} found` : 'Nothing found'}</p>
        <div className="choice art" key="found" role="group" aria-label={`${label} found`}>{hits.slice(0, most).map(x => tile(x.id))}
          {hits.length > most && <button className="all" onClick={() => setMost(most + 24)}>Show more</button>}</div></> : <>
        <div className="groups"><div ref={strip} className={`chips ${wide ? 'wide' : ''}`} role="group" aria-label={`${label}, group`}>{groups.map((g, i) => <button key={g.label} aria-pressed={i === at} onClick={() => { setOpen(i); setWide(false) }}>{g.label}<small>{g.items.length}</small></button>)}</div>
          {groups.length > 2 && <button aria-label={wide ? 'Fold the groups' : 'All groups'} title={wide ? 'Fold the groups' : 'All groups'} aria-expanded={wide} onClick={() => setWide(!wide)}><Icon name="down" /></button>}
          {ask === null && size > 40 && <button className="seek" aria-label={`Search ${label.toLowerCase()}`} title="Search" onClick={() => setAsk('')}><Icon name="find" /></button>}</div>
        <div className="choice art" key={at} role="group" aria-label={label}>{groups[at].items.map(tile)}</div></>}
    </div>
  )
}

const drawn = new Map<string, { tint: string; art: HTMLCanvasElement }>()
/** The picture of a ready design. Painted once, when there is a free moment, and the last 80 are kept: a phone cannot hold them all. */
export const Thumb = memo(({ id, tint, make }: { id: string; /** The colours it wears. It is painted again when they change. */ tint: string; make: () => Design }) => {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const show = () => { let c = drawn.get(id); if (c?.tint !== tint) { drawn.delete(id); drawn.set(id, c = { tint, art: paintThumb(make()) }); if (drawn.size > 80) drawn.delete(drawn.keys().next().value!) } const g = ref.current?.getContext('2d'); g?.clearRect(0, 0, TW, TH); g?.drawImage(c!.art, 0, 0) }
    if (drawn.get(id)?.tint === tint) show(); else return later(show)
  }, [id, tint])
  return <canvas ref={ref} width={TW} height={TH} aria-hidden="true" />
}, (a, b) => a.id === b.id && a.tint === b.tint)

const unfolded = new Set<string>()
/** Fine-tuning stays behind one small button until asked for, then only one row opens at a time. Rows in use show on the button. Hints wait in the tooltip. */
export function More({ label = 'More settings', groups }: { label?: string; groups: { id: string; icon: IconName; label: string; hint: string; now?: string; body: ReactNode }[] }) {
  const me = groups.map(g => g.id).join(), [open, setOpen] = useState<string | null>(null), [all, setAll] = useState(unfolded.has(me)), on = groups.filter(g => g.now), one = groups.length === 1
  return <div className="extra">
    {!one && <button className="fine" aria-expanded={all} onClick={() => { all ? unfolded.delete(me) : unfolded.add(me); setAll(!all) }}><Icon name="tune" /><span>{label}{!!on.length && <small>{on.map(g => g.label).join(', ')}</small>}</span><Icon name="down" /></button>}
    {(all || one) && <ul className="more">{groups.map(g => <li key={g.id}>
      <button title={g.hint} aria-expanded={g.id === open} onClick={() => setOpen(g.id === open ? null : g.id)}><Icon name={g.icon} /><span>{g.label}</span>{g.now && <b>{g.now}</b>}<Icon name="down" /></button>
      {g.id === open && <div className="fold">{g.body}</div>}</li>)}</ul>}</div>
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
