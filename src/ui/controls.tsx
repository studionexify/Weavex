import { type PointerEvent, type ReactNode, useId, useLayoutEffect, useRef, useState } from 'react'
import { clamp } from '../engine/clamp.ts'

const ICONS = {
  find: 'M14 5a9 9 0 1 0 .1 0M21 21l7 7', cube: 'M16 4l11 6v12l-11 6-11-6V10zM5 10l11 6 11-6M16 16v12', fit: 'M5 11V5h6M21 5h6v6M27 21v6h-6M11 27H5v-6', grid: 'M5 5h22v22H5zM12.300 5v22M19.700 5v22M5 12.300h22M5 19.700h22', hide: 'M4 16s4-8 12-8 12 8 12 8-4 8-12 8S4 16 4 16zM6 26L26 6', tune: 'M5 10h11M24 10h3M20 6.500v7M5 22h3M16 22h11M12 18.500v7',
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
export function Pick<T extends string>({ label, value, options, onPick, bare }: { label: string; value: T; options: { id: T; label: string; group?: string }[]; onPick: (v: T) => void; bare?: boolean }) {
  const id = useId(), item = (o: { id: T; label: string }) => <option key={o.id} value={o.id}>{o.label}</option>, groups = [...new Set(options.map(o => o.group))]
  return <div className="pick"><label htmlFor={id} className={bare ? 'unseen' : ''}>{label}</label>
    <span><select id={id} value={value} onChange={e => onPick(e.target.value as T)}>{groups.map(g => { const items = options.filter(o => o.group === g).map(item); return g ? <optgroup key={g} label={g}>{items}</optgroup> : items })}</select><Icon name="down" /></span></div>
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

export const Toggle = ({ label, note, on, onChange }: { label: string; note?: string; on: boolean; onChange: (v: boolean) => void }) => (
  <label className="toggle" title={note}><span>{label}</span><input type="checkbox" role="switch" checked={on} onChange={e => onChange(e.target.checked)} /><i /></label>
)
export const Tabs = <T extends string>({ label, options, value, onPick }: { label: string; options: { id: T; icon: Parameters<typeof Icon>[0]['name']; label: string }[]; value: T; onPick: (v: T) => void }) =>
  <div className="tabs" role="group" aria-label={label}>{options.map(o => <button key={o.id} aria-pressed={o.id === value} onClick={() => onPick(o.id)}><Icon name={o.icon} />{o.label}</button>)}</div>
