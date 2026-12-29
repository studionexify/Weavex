import { type ReactNode, useState } from 'react'
import type { Design } from '../engine/design.ts'
import { labelOf } from '../engine/materials.ts'
import { LIMITS, MOST, type Offer, TIPS, type Variant, numbers, plain, suits, variants } from '../engine/variants.ts'
import { allowed, fixed } from '../engine/versions.ts'
import { dropProfile, keepProfile, useProfiles } from '../profiles.ts'
import { Icon, type IconName, Pick, Title } from './bits.tsx'

/** What was on screen last, so it is still there after a look at another tab. Without a profile it belongs to one design. */
let last: { of: string; name: string; offer: Offer } | null = null
const flip = <T,>(a: T[], x: T) => (a.includes(x) ? a.filter(y => y !== x) : [...a, x])

function Option({ icon, title, side, children }: { icon: IconName; title: string; side?: ReactNode; children: ReactNode }) {
  return <div className="option"><div className="option-head"><Title icon={icon}>{title}</Title>{side}</div>{children}</div>
}
/** Values the user types, each on a tag that takes it away again. */
function Values({ label, unit, values, range, whole = false, idle, onChange }: { label: string; unit: string; values: number[]; range: readonly [number, number]; whole?: boolean; /** Not in any variant. */ idle?: (v: number) => boolean; onChange: (v: number[]) => void }) {
  const [text, setText] = useState(''), [bad, setBad] = useState(false)
  const add = () => { if (!text.trim()) return setBad(false); const got = numbers(text, range, whole); setBad(!got.length); if (got.length) { onChange([...new Set([...values, ...got])].sort((a, b) => a - b).slice(0, 40)); setText('') } }
  return <div className="tags" role="group" aria-label={label}>
    {values.map(v => <button key={v} className={idle?.(v) ? 'idle' : ''} aria-label={`Remove ${v}${unit}${idle?.(v) ? ', fits no chosen nozzle' : ''}`} title={idle?.(v) ? 'Fits no chosen nozzle' : undefined} onClick={() => onChange(values.filter(x => x !== v))}>{v}{unit}<Icon name="close" /></button>)}
    <span className={bad ? 'add bad' : 'add'}><input inputMode="decimal" enterKeyHint="done" autoComplete="off" value={text} placeholder="Add" aria-label={`Add to ${label.toLowerCase()}, ${range[0]} to ${range[1]}${unit}`} aria-invalid={bad} title={`${range[0]} to ${range[1]}${unit}`}
      onChange={e => { setText(e.target.value); setBad(false) }} onKeyDown={e => { if (e.key === 'Enter') add() }} onBlur={add} /><button aria-label={`Add to ${label.toLowerCase()}`} onClick={add}><Icon name="plus" /></button></span>
  </div>
}

/** What goes into the zip for Nexify Stitcher, set up like a product in a shop: options with values, and a variant for each combination. */
export function Package({ d, busy, onPack }: { d: Design; busy: string; onPack: (v: Variant[]) => void }) {
  const kept = useProfiles(), [now, setNow] = useState(() => (last && (last.name || last.of === d.name) ? last : { of: d.name, name: '', offer: plain(d) })), [naming, setNaming] = useState<string | null>(null)
  const { offer: o, name } = now, own = kept.find(p => p.name === name), put = (offer: Offer, as = name) => setNow(last = { of: d.name, name: as, offer }), set = (x: Partial<Offer>) => put({ ...o, ...x })
  const all = variants(d, o), on = all.filter(v => !o.off.includes(v.key)), fresh = !own || JSON.stringify(own.offer) !== JSON.stringify(o), still = fixed(d)
  const unit = (u: Offer['unit']) => { if (u !== o.unit) { const h = d.shape.height; set({ unit: u, off: [], sizes: [...new Set(o.sizes.map(s => Math.min(LIMITS[u][1], Math.max(LIMITS[u][0], Math.round(u === '%' ? (s / h) * 100 : (s * h) / 100)))))] }) } }
  const keep = () => { const n = naming!.trim().slice(0, 40); if (!n) return; keepProfile({ name: n, offer: o }); put(o, n); setNaming(null) }
  return <>
    {naming === null ? <div className="profile-row"><Pick label="Profile" value={own ? name : ''} options={[{ id: '', label: kept.length ? 'No profile' : 'No profile yet' }, ...kept.map(p => ({ id: p.name, label: p.name }))]} onPick={n => { const p = kept.find(x => x.name === n); put(p ? p.offer : plain(d), n) }} />
      <button className="soft" disabled={!fresh} onClick={() => setNaming(name)}><Icon name="save" />Save</button>{own && <button className="soft" aria-label={`Delete the profile ${name}`} title="Delete profile" onClick={() => { dropProfile(name); put(o, '') }}><Icon name="bin" /></button>}</div>
      : <form className="profile-row" onSubmit={e => { e.preventDefault(); keep() }}><input autoFocus maxLength={40} value={naming} placeholder="Profile name" aria-label="Profile name" onChange={e => setNaming(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setNaming(null) }} /><button className="soft" disabled={!naming.trim()}>{kept.some(p => p.name === naming.trim()) ? 'Replace' : 'Save'}</button><button type="button" className="soft" aria-label="Cancel" onClick={() => setNaming(null)}><Icon name="close" /></button></form>}
    <Option icon="print" title="Nozzle"><div className="choice ticks" role="group" aria-label="Nozzle">{[...new Set([...TIPS, ...o.tips])].sort((a, b) => a - b).map(t => <button key={t} aria-pressed={o.tips.includes(t)} onClick={() => set({ tips: flip(o.tips, t) })}>{t} mm</button>)}</div></Option>
    <Option icon="layers" title="Layer height"><Values label="Layer heights" unit=" mm" values={o.lhs} range={LIMITS.lh} idle={v => !o.tips.some(t => suits(t, v))} onChange={lhs => set({ lhs })} /></Option>
    {!still && <Option icon="size" title="Size, tall" side={<div className="choice unit" role="group" aria-label="Sizes in">{(['mm', '%'] as const).map(u => <button key={u} aria-pressed={o.unit === u} onClick={() => unit(u)}>{u}</button>)}</div>}><Values key={o.unit} label="Sizes" unit={o.unit === 'mm' ? ' mm' : '%'} whole values={o.sizes} range={LIMITS[o.unit]} onChange={sizes => set({ sizes })} /></Option>}
    <Option icon="loops" title="Material"><div className="choice ticks reels" role="group" aria-label="Material">{allowed(d).map(m => <button key={m} aria-pressed={o.materials.includes(m)} onClick={() => set({ materials: flip(o.materials, m) })}>{labelOf(m)}</button>)}</div></Option>
    <button className="main" disabled={!!busy || !on.length || on.length > MOST} onClick={() => onPack(on)}><Icon name="save" />{busy || (on.length > MOST ? `${on.length} variants, ${MOST} at most` : `Save package (${on.length} ${on.length === 1 ? 'variant' : 'variants'})`)}</button>
    {all.length > 1 && <><Title icon="sets">Variants</Title><ul className="variants">{all.slice(0, 400).map(v => <li key={v.key}><button role="checkbox" aria-checked={!o.off.includes(v.key)} aria-label={`${v.tall} mm tall, ${v.tip} mm nozzle, ${v.lh} mm layers, ${labelOf(v.material)}`} onClick={() => set({ off: flip(o.off, v.key) })}><i /><b>{v.tall} mm</b><span>{v.tip} nozzle</span><span>{v.lh} layer</span><span>{labelOf(v.material)}</span></button></li>)}</ul></>}
  </>
}
