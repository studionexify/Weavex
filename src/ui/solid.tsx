// The steps of Stlnex's editor: Remix, Shape, Deform, Texture and Colour.
import { type ReactNode, memo, useEffect, useMemo, useRef, useState } from 'react'
import { type Blend, type Deform, type DeformType, type Model, type PaintMode, type Place, type Section, type SectionType, type Texture, type TextureType, type Where, ACCENTS, BLENDS, DEFORMS, HOLED, MOST_LAYERS, OPENS, PAINTS, PLACES, SECTIONS, TEXTURES, freshDeform, freshSection, freshTexture } from '../stlnex/model.ts'
import { deformAt, placeAt, textureAt } from '../stlnex/fields.ts'
import { LOOKS } from '../stlnex/looks.ts'
import { baseShape, build, outlineAt } from '../stlnex/mesh.ts'
import { type Part, OUTLINES, PARTS, RINGS, SECTION_LOOKS, mix, motif, vary } from '../stlnex/remix.ts'
import { picture } from '../stlnex/view.ts'
import { onPlinth } from '../stlnex/plinth.ts'
import { AMOUNTS, BENDS, Curve, OutlineArt, Pad, RUNS, Ring, RingArt, SectionArt } from './curves.tsx'
import { ShapeGraph } from './graph.tsx'
import { Choice, Dye, Gallery, Icon, Pages, Slider, Tabs, Title, Toggle } from './bits.tsx'

type Set_ = (x: Partial<Model>) => void
export const holed = (m: Model) => m.wall === 'solid' && (m.deforms.some(d => OPENS.includes(d.type) && d.holes) || m.textures.some(t => (HOLED.includes(t.type) || t.type === 'drawn') && t.holes) || m.zig.count > 0)

const thumbs = new Map<string, string>()
/** One picture at a time, so the page stays quick while a whole set is drawn. */
let queue: (() => void)[] = [], busy = false
const next = () => { const f = queue.shift(); busy = !!f; if (f) setTimeout(() => { f(); next() }, 12) }
export const SolidThumb = memo(({ m }: { m: Model }) => {
  const key = useMemo(() => JSON.stringify({ ...m, name: '' }), [m]), [src, setSrc] = useState(thumbs.get(key))
  useEffect(() => {
    const had = thumbs.get(key); setSrc(had); if (had) return
    const f = () => { const u = picture(onPlinth(m, build(m, holed(m) ? 1.6 : 2.2, 70_000), 2), m.paint.colors); if (thumbs.size > 200) thumbs.delete(thumbs.keys().next().value!); thumbs.set(key, u); setSrc(u) }
    queue.push(f); if (!busy) next(); return () => { queue = queue.filter(x => x !== f) }
  }, [key])
  return src ? <img src={src} alt="" width={88} height={80} /> : <span className="thumbwait" />
}, (a, b) => a.m === b.m)

/** A small map: light where the wall stands out, plum where it opens. */
const Map_ = memo(({ f }: { f: (a: number, v: number, t: number) => { d: number; open: number }; id: string }) => {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const g = ref.current!.getContext('2d')!, W = 56, H = 50, img = g.createImageData(W, H), d = new Float32Array(W * H), o = new Float32Array(W * H); let lo = Infinity, hi = -Infinity
    for (let k = 0; k < W * H; k++) { const y = (H - Math.floor(k / W)) / H, r = f(((k % W) / W) * Math.PI, y * 70, y); d[k] = r.d; o[k] = r.open; lo = Math.min(lo, r.d); hi = Math.max(hi, r.d) }
    for (let k = 0; k < W * H; k++) { const t = hi > lo ? (d[k] - lo) / (hi - lo) : 0.5, open = o[k] <= 0; img.data.set(open ? [40, 44, 52, 255] : [112 + 128 * t, 116 + 128 * t, 124 + 128 * t, 255], 4 * k) }
    g.putImageData(img, 0, 0)
  })
  return <canvas ref={ref} width={56} height={50} className="lit" aria-hidden="true" />
}, (a, b) => a.id === b.id)
const DeformArt = ({ type }: { type: DeformType }) => <Map_ id={type} f={(a, v, t) => deformAt(freshDeform({ type, amount: 5, count: 8, up: 8, holes: true }), a, v, t / 2, 160)} />
const SAMPLE = motif(7), TextureArt = ({ type }: { type: TextureType }) => <Map_ id={type} f={(a, v) => textureAt(freshTexture({ type, size: type === 'drawn' ? 40 : 14, tile: SAMPLE, holes: type !== 'drawn' }), a, v, 0.5, 160, false)} />
const PlaceArt = ({ type }: { type: Place }) => <Map_ id={type} f={(a, v, t) => ({ d: placeAt({ type, at: type === 'side' ? 0.25 : 0.5, size: 0.5, soft: 0.1, count: 4, up: 4, turn: 0.5, seed: 1, flip: false }, a, v, t, 160), open: 1 })} />

/** Which part of the piece: the area and its own settings. */
function Area({ w, onChange }: { w: Where; onChange: (w: Where) => void }) {
  const put = (x: Partial<Where>) => onChange({ ...w, ...x }), has = (...l: Place[]) => l.includes(w.type)
  return <>
    <Choice label="Area" value={w.type} options={(Object.keys(PLACES) as Place[]).map(id => ({ id, label: PLACES[id], art: <PlaceArt type={id} /> }))} onPick={type => put({ type })} />
    {has('band', 'fade') && <Slider label="Height" value={w.at} min={0} max={1} step={0.01} scale={100} unit="%" onChange={at => put({ at })} />}
    {has('side') && <Slider label="Round the piece" value={w.at} min={0} max={1} step={0.01} scale={360} unit="°" onChange={at => put({ at })} />}
    {has('spiral', 'patches', 'windows', 'checks') && <Slider label="How many round" value={w.count} min={1} max={16} onChange={count => put({ count })} />}
    {has('windows', 'checks') && <Slider label="How many up" value={w.up} min={1} max={16} onChange={up => put({ up })} />}
    {!has('all', 'fade') && <Slider label="Area size" value={w.size} min={0} max={1} step={0.01} scale={100} unit="%" onChange={size => put({ size })} />}
    {has('spiral', 'windows', 'checks') && <Slider label="Lean" value={w.turn} min={-3} max={3} step={0.05} onChange={turn => put({ turn })} />}
    {!has('all') && <Slider label="Soft edge" value={w.soft} min={0} max={1} step={0.01} scale={100} unit="%" onChange={soft => put({ soft })} />}
    {has('patches') && <Slider label="Variation" value={w.seed} min={1} max={99} onChange={seed => put({ seed })} />}
    {!has('all') && <Toggle label="Everywhere else instead" on={w.flip} onChange={flip => put({ flip })} />}
  </>
}

/** Many designs out of the one at hand, or a design between two. */
export function RemixStep({ m, set, own }: { m: Model; set: Set_; own: { id: string; model: Model }[] }) {
  const [tab, setTab] = useState<'vary' | 'mix'>('vary'), [base, setBase] = useState(m), [seed, setSeed] = useState(() => Math.floor(Math.random() * 40_000)), [wild, setWild] = useState(0.5), [parts, setParts] = useState(Object.keys(PARTS) as Part[])
  const [to, setTo] = useState<string | null>(null), [t, setT] = useState(0.5), [from, setFrom] = useState(m)
  const [calm, setCalm] = useState(wild); useEffect(() => { const x = setTimeout(() => setCalm(wild), 250); return () => clearTimeout(x) }, [wild])
  const all = useMemo(() => Array.from({ length: 12 }, (_, i) => vary(base, seed + i, calm, parts)), [base, seed, calm, parts])
  const found = (id: string) => own.find(x => x.id === id)?.model ?? LOOKS.find(l => l.label === id)!.model
  const blend = (id: string, x: number) => { setTo(id); setT(x); set(mix(from, found(id), x)) }
  return <>
    <Tabs label="Way to remix" value={tab} onPick={v => { setTab(v); setBase(m); setFrom(m); setTo(null) }} options={[{ id: 'vary', icon: 'dice', label: 'Variations' }, { id: 'mix', icon: 'mix', label: 'Blend two' }]} />
    {tab === 'vary' ? <>
      <Slider label="How different" value={wild} min={0.1} max={1} step={0.05} scale={100} unit="%" onChange={setWild} />
      <div className="choice four" role="group" aria-label="What may change">{(Object.keys(PARTS) as Part[]).map(p => <button key={p} aria-pressed={parts.includes(p)} onClick={() => { const l = parts.includes(p) ? parts.filter(x => x !== p) : [...parts, p]; if (l.length) setParts(l) }}>{PARTS[p]}</button>)}</div>
      <div className="row"><button className="main" onClick={() => { setBase(m); setSeed(seed + 12) }}><Icon name="shuffle" />More from this</button><button className="soft" onClick={() => set(base)}><Icon name="reset" />Base</button></div>
      <Pages><div className="choice art tiles sets kin" role="group" aria-label="Variations">{all.map((x, i) => <button key={seed + i} aria-label={`Variation ${i + 1}`} aria-pressed={x.name === m.name} onClick={() => set(x)}><SolidThumb m={x} /></button>)}</div></Pages>
    </> : <>
      <Slider label={to ? `${from.name} to ${found(to).name}` : 'Blend'} value={t} min={0} max={1} step={0.01} scale={100} unit="%" onChange={x => to ? blend(to, x) : setT(x)} />
      <Gallery dense label="Designs to blend with" all="All designs" value={to} groups={[...(own.length ? [{ label: 'My designs', items: own.map(x => x.id) }] : []), { label: 'Ready designs', items: LOOKS.map(l => l.label) }]} options={id => ({ label: found(id).name, art: <SolidThumb m={found(id)} /> })} onPick={id => blend(id, t || 0.5)} />
    </>}
  </>
}

export type ShapeTab = 'side' | 'form' | 'above' | 'turn' | 'rim'
export function ShapeStep({ m, set, start = 'side' }: { m: Model; set: Set_; start?: ShapeTab }) {
  const plinth = (x: Partial<Model['plinth']>) => set({ plinth: { ...m.plinth, ...x } }), [tab, setTab] = useState<ShapeTab>(start), S = m.section, sec = (x: Partial<Section>) => set({ section: { ...S, ...x } }), rim = (x: Partial<Model['rim']>) => set({ rim: { ...m.rim, ...x } }), zig = (x: Partial<Model['zig']>) => set({ zig: { ...m.zig, ...x } })
  const ring = Object.entries(RINGS).find(([, c]) => c.ring.join() === m.ring.join())?.[0] ?? null
  return <>
    <Tabs label="Shape" value={tab} onPick={setTab} options={[{ id: 'side', icon: 'shape', label: 'Side' }, { id: 'form', icon: 'form', label: 'Form' }, { id: 'above', icon: 'above', label: 'Drawn' }, { id: 'turn', icon: 'turn', label: 'Bend' }, { id: 'rim', icon: 'base', label: 'Edges' }]} />
    {tab === 'side' && <><ShapeGraph shape={baseShape(m)} bed={[256, 256, 256]} onChange={x => set({ ...(x.knots !== undefined ? { knots: x.knots } : {}), ...(x.height ? { height: x.height } : {}) })} />
      <Pages>
        <Slider label="Height" value={m.height} min={30} max={400} unit=" mm" onChange={height => set({ height })} /><Slider label="Width" value={m.width} min={30} max={380} unit=" mm" onChange={width => set({ width })} />
        <div className="choice art tiles sets" role="group" aria-label="Outlines">{Object.entries(OUTLINES).map(([id, pts]) => <button key={id} aria-pressed={!m.knots && m.pts.join() === pts.join()} onClick={() => set({ pts, knots: null })}><OutlineArt pts={pts} /><span>{id}</span></button>)}</div>
      </Pages></>}
    {tab === 'form' && <Pages key="form" start>
      <div className="choice art tiles sets" role="group" aria-label="Ready forms">{Object.entries(SECTION_LOOKS).map(([id, x]) => { const s = freshSection(x); return <button key={id} aria-pressed={S.type === s.type && S.n === s.n && S.depth === s.depth && S.pinch === s.pinch && S.n1 === s.n1} onClick={() => sec({ ...s, top: S.top, depth2: S.depth2, pinch2: S.pinch2, skew2: S.skew2, aspect2: S.aspect2 })}><SectionArt s={s} /><span>{id}</span></button> })}</div>
      <Choice label="Form seen from above" value={S.type} options={(Object.keys(SECTIONS) as SectionType[]).map(id => ({ id, label: SECTIONS[id], art: <SectionArt s={freshSection({ ...S, type: id, depth: id === 'super' ? 0.85 : Math.max(0.3, S.depth) })} /> }))} onPick={type => sec({ type, ...(type === 'super' && S.depth < 0.5 ? { depth: 0.85 } : {}) })} />
      {S.type !== 'none' && <>
        <Slider label="How many round" value={S.n} min={1} max={24} onChange={n => sec({ n })} />
        <Slider label={S.type === 'super' ? 'How much of it' : 'How deep'} value={S.depth} min={0} max={0.85} step={0.01} scale={100} unit="%" onChange={depth => sec({ depth })} />
        {S.type !== 'super' && <Slider label={S.type === 'blades' ? 'Slot width' : 'Sharp points to round lobes'} value={S.pinch} min={-1} max={1} step={0.05} onChange={pinch => sec({ pinch })} />}
        {S.type === 'super' && <><Slider label="Roundness" value={S.n1} min={0.3} max={20} step={0.1} onChange={n1 => sec({ n1 })} /><Slider label="Corner one" value={S.n2} min={0.3} max={20} step={0.1} onChange={n2 => sec({ n2 })} /><Slider label="Corner two" value={S.n3} min={0.3} max={20} step={0.1} onChange={n3 => sec({ n3 })} /></>}
        <Slider label="Pinwheel lean" value={S.skew} min={-0.9} max={0.9} step={0.05} onChange={skew => sec({ skew })} />
        <Slider label="Squash to an oval" value={S.aspect} min={0.4} max={1} step={0.01} scale={100} unit="%" onChange={aspect => sec({ aspect })} />
        <Toggle label="Changes towards the rim" on={S.top} onChange={top => sec({ top, ...(top ? { depth2: S.depth2 || 0, pinch2: S.pinch, skew2: S.skew, aspect2: S.aspect } : {}) })} />
        {S.top && <>
          <Slider label="Depth at the rim" value={S.depth2} min={0} max={0.85} step={0.01} scale={100} unit="%" onChange={depth2 => sec({ depth2 })} />
          {S.type !== 'super' && <Slider label="Points or lobes at the rim" value={S.pinch2} min={-1} max={1} step={0.05} onChange={pinch2 => sec({ pinch2 })} />}
          <Slider label="Lean at the rim" value={S.skew2} min={-0.9} max={0.9} step={0.05} onChange={skew2 => sec({ skew2 })} />
          <Slider label="Oval at the rim" value={S.aspect2} min={0.4} max={1} step={0.01} scale={100} unit="%" onChange={aspect2 => sec({ aspect2 })} />
        </>}
        <Slider label="Twist the form" value={m.twist} min={-720} max={720} step={5} unit="°" onChange={twist => set({ twist })} />
        {m.twist !== 0 && <Curve label="How the twist runs" value={m.turning} ready={RUNS} onChange={turning => set({ turning })} />}
      </>}
    </Pages>}
    {tab === 'above' && <Pages key="above" start>
      <Ring m={m} onChange={ring => set({ ring })} />
      <Slider label="Repeats round" value={m.repeat} min={1} max={24} onChange={repeat => set({ repeat })} />
      <div className="choice art tiles sets" role="group" aria-label="Cross-sections">{Object.entries(RINGS).map(([id, c]) => <button key={id} aria-pressed={ring === id} onClick={() => set(c)}><RingArt {...c} /><span>{id}</span></button>)}</div>
      <Choice label="Sides" value={String(m.sides)} options={[0, 3, 4, 5, 6, 8].map(n => ({ id: String(n), label: n ? `${n} sides` : 'Round' }))} onPick={v => set({ sides: Number(v) })} />
      {m.sides > 0 && <Slider label="Rounded corners" value={m.soft} min={0} max={1} step={0.05} onChange={soft => set({ soft })} />}
      <Curve label="From round to this shape" value={m.morph} ready={AMOUNTS} onChange={morph => set({ morph })} />
    </Pages>}
    {tab === 'turn' && <Pages key="turn">
      <Curve label="Bend, seen from the front" value={m.bend.path} min={-0.35} max={0.35} ready={BENDS} onChange={path => set({ bend: { ...m.bend, path } })} />
      <Slider label="Wind the bend round" value={m.bend.turn} min={-3} max={3} step={0.05} unit=" turns" onChange={turn => set({ bend: { ...m.bend, turn } })} />
      <Slider label="Twist the shape" value={m.twist} min={-720} max={720} step={5} unit="°" onChange={twist => set({ twist })} />
      <Slider label="Twist the pattern" value={m.swirl} min={-360} max={360} step={5} unit="°" onChange={swirl => set({ swirl })} />
      {(m.twist !== 0 || m.swirl !== 0) && <Curve label="How the twist runs" value={m.turning} ready={RUNS} onChange={turning => set({ turning })} />}
      <Slider label="Waves in the pattern" value={m.flow.amount} min={0} max={45} unit="°" onChange={amount => set({ flow: { ...m.flow, amount } })} />
      {m.flow.amount > 0 && <Slider label="Waves, how many up" value={m.flow.count} min={1} max={12} onChange={count => set({ flow: { ...m.flow, count } })} />}
      <Slider label="Organic" value={m.organic} min={0} max={1} step={0.05} onChange={organic => set({ organic })} />
    </Pages>}
    {tab === 'rim' && <Pages key="rim">
      <Slider label="Slanted rim" value={m.rim.slant} min={0} max={Math.round(m.height * 0.4)} unit=" mm" onChange={slant => rim({ slant })} />
      <Slider label="Waves on the rim" value={m.rim.waves} min={0} max={12} onChange={waves => rim({ waves, ...(waves && !m.rim.wave ? { wave: 10 } : waves ? {} : { wave: 0 }) })} />
      {m.rim.waves > 0 && <Slider label="Wave height" value={m.rim.wave} min={0} max={40} unit=" mm" onChange={wave => rim({ wave })} />}
      {m.kind === 'shade' && <><Slider label="Points along the edge" value={m.zig.count} min={0} max={48} onChange={count => zig({ count })} />
        {m.zig.count > 0 && <Slider label="Point height" value={m.zig.depth} min={2} max={20} unit=" mm" onChange={depth => zig({ depth })} />}
        {m.lamp.kind === 'pendant' && <Slider label="Lamp holder hole" value={m.socket} min={0} max={60} unit=" mm" onChange={socket => set({ socket })} />}</>}
      <Title icon="base">Wall</Title>
      {m.kind !== 'shade' && m.wall === 'solid' && <Toggle label="Covered top" on={m.cover} onChange={cover => set({ cover })} />}
      {m.kind !== 'shade' && <><Title icon="base">Plinth</Title>
        <Toggle label="Stand it on a plinth" on={m.plinth.on} onChange={on => plinth({ on })} />
        {m.plinth.on && <>
          <Choice label="Plinth shape" value={String(m.plinth.sides)} options={[[4, 'Square'], [6, 'Six sides'], [8, 'Eight sides'], [0, 'Round']].map(([n, label]) => ({ id: String(n), label: String(label) }))} onPick={v => plinth({ sides: Number(v) })} />
          <Slider label="Plinth width" value={m.plinth.width || Math.round(m.width * outlineAt(m, 0) * 1.35 + 16)} min={30} max={250} unit=" mm" onChange={width => plinth({ width })} />
          <Slider label="Plinth height" value={m.plinth.height} min={10} max={120} unit=" mm" onChange={height => plinth({ height })} />
          <Slider label="Narrower on top" value={m.plinth.taper} min={0} max={0.4} step={0.01} scale={100} unit="%" onChange={taper => plinth({ taper })} />
          <Toggle label="Recess for a name plate" on={m.plinth.plate} onChange={plate => plinth({ plate })} />
          <b className="which-spool">Plinth filament</b>
          <div className="choice spool-pick" role="group" aria-label="Plinth filament">{m.paint.colors.map((c, i) => <button key={i} aria-label={`Plinth: filament ${i + 1}`} aria-pressed={m.plinth.slot === i} style={{ '--c': c } as any} onClick={() => plinth({ slot: i })}><i />{i + 1}</button>)}</div>
        </>}
      </>}
      {m.kind !== 'shade' && <Choice label="Wall" value={m.wall} options={[{ id: 'solid', label: 'Solid wall' }, { id: 'skin', label: 'Vase mode' }]} onPick={v => set({ wall: v as Model['wall'] })} />}
      {m.wall === 'solid' && <Slider label="Wall thickness" value={m.thick} min={1.2} max={6} step={0.1} unit=" mm" onChange={thick => set({ thick })} />}
    </Pages>}
  </>
}

const DEFORM_GROUPS: { label: string; items: DeformType[] }[] = [{ label: 'Geometric', items: ['spiral', 'pleats', 'waves', 'rings', 'knots', 'panel', 'steps', 'chevron', 'diamonds', 'facets', 'braid', 'moire'] }, { label: 'Organic', items: ['crumple', 'drapes', 'swirls', 'ripples', 'bubbles', 'hammer', 'scales', 'cells', 'lattice', 'pores', 'dunes'] }]
const TEXTURE_GROUPS: { label: string; items: TextureType[] }[] = [{ label: 'Surface', items: ['drawn', 'knit', 'herring', 'basket', 'linen', 'bricks', 'waffle', 'studs', 'triangles', 'zigzag', 'wavy', 'ribs', 'grain', 'crackle', 'topo', 'fishscale'] }, { label: 'Holes and lace', items: ['lace', 'stars', 'diamondholes', 'honeycomb', 'dots'] }]

/** Deforms or textures as layers: pick one, tune it, and say where it goes. */
export function LayerStep({ what, m, set, say, start = 0, adding: add = false }: { what: 'deform' | 'texture'; m: Model; set: Set_; say: (s: string) => void; start?: number; adding?: boolean }) {
  const isD = what === 'deform', list: (Deform | Texture)[] = isD ? m.deforms : m.textures, [tab, setTab] = useState<'kind' | 'tune' | 'where'>(add ? 'kind' : 'tune'), [at, setAt] = useState(start), [adding, setAdding] = useState(add)
  const i = Math.min(at, list.length - 1), L = list[i], save = (l: (Deform | Texture)[]) => set(isD ? { deforms: l as Deform[] } : { textures: l as Texture[] }), put = (x: Partial<Deform & Texture>) => save(list.map((l, k) => k === i ? { ...l, ...x } as Deform | Texture : l))
  const name = (l: Deform | Texture) => isD ? DEFORMS[l.type as DeformType] : TEXTURES[l.type as TextureType], art = (type: string): ReactNode => isD ? <DeformArt type={type as DeformType} /> : <TextureArt type={type as TextureType} />
  const take = (type: string) => {
    const drawn = type === 'drawn' ? { size: 35, holes: false, depth: 2 } : {}, tile = type === 'drawn' && !(L as Texture)?.tile?.match(/[1-9]/) ? { tile: motif(Math.floor(Math.random() * 1e6)) } : {}
    if (adding || !L) { save([...list, isD ? freshDeform({ type: type as DeformType, amount: 5, turn: type === 'lattice' ? 1.3 : 0, holes: OPENS.includes(type as DeformType) }) : freshTexture({ type: type as TextureType, ...drawn, ...tile })]); setAt(list.length); setAdding(false) } else put({ type, ...(isD ? {} : { ...(L.type === 'drawn' ? { size: 9, holes: true } : {}), ...drawn, ...tile }) } as any)
  }
  const drop = () => { save(list.filter((_, k) => k !== i)); setAt(Math.max(0, i - 1)); setTab('kind') }
  const D = L as Deform, T = L as Texture, holes = !!L && (isD ? OPENS.includes(D.type) : HOLED.includes(T.type) || T.type === 'drawn')
  return <>
    <Tabs label={isD ? 'Deform' : 'Texture'} value={L ? tab : 'kind'} onPick={t => { setTab(t); setAdding(false) }} options={[{ id: 'kind', icon: isD ? 'form' : 'pattern', label: 'Kind' }, ...(L ? [{ id: 'tune' as const, icon: 'tune' as const, label: 'Tune' }, { id: 'where' as const, icon: 'layers' as const, label: 'Where' }] : [])]} />
    {!!list.length && <div className="layers">
      <div className="layer-list" role="listbox" aria-label="Layers">{list.map((l, k) => <button key={k} role="option" aria-selected={k === i && !adding} onClick={() => { setAt(k); setAdding(false) }}>{art(l.type)}<span>{name(l)}</span></button>)}
        {list.length < MOST_LAYERS && <button aria-pressed={adding} onClick={() => { setAdding(!adding); setTab('kind') }}><Icon name="plus" /><span>Layer</span></button>}</div>
    </div>}
    {(tab === 'kind' || !L) && <Gallery dense label={isD ? 'Deforms' : 'Textures'} value={adding || !L ? null : L.type} groups={isD ? DEFORM_GROUPS : TEXTURE_GROUPS as any} options={(id: string) => ({ label: isD ? DEFORMS[id as DeformType] : TEXTURES[id as TextureType], art: art(id) })} onPick={take} />}
    {tab === 'tune' && L && <Pages key={`tune ${i} ${L.type}`}>
      {isD ? <>
        <Slider label="How far" value={D.amount} min={-12} max={16} step={0.5} unit=" mm" onChange={amount => put({ amount })} />
        {!['rings', 'steps'].includes(D.type) && <Slider label="How many round" value={D.count} min={2} max={40} onChange={count => put({ count })} />}
        {['waves', 'rings', 'diamonds', 'dunes', 'moire', 'steps', 'knots', 'chevron', 'swirls', 'panel'].includes(D.type) && <Slider label="How many up" value={D.up} min={1} max={30} onChange={up => put({ up })} />}
        {D.type === 'ripples' && <Slider label="Rings in each ripple" value={D.up} min={1} max={30} onChange={up => put({ up })} />}
        {['spiral', 'pleats', 'waves', 'diamonds', 'lattice', 'dunes', 'steps', 'knots', 'braid', 'swirls', 'panel'].includes(D.type) && <Slider label="Turn" value={D.turn} min={-2} max={2} step={['dunes', 'steps'].includes(D.type) ? 0.5 : 0.05} onChange={turn => put({ turn })} />}
        {D.type === 'chevron' && <Slider label="Point height" value={D.turn} min={-1} max={1} step={0.05} onChange={turn => put({ turn })} />}
        {['facets', 'crumple', 'cells', 'pores', 'dunes', 'ripples', 'swirls', 'drapes', 'hammer'].includes(D.type) && <Slider label="Variation" value={D.seed} min={1} max={99} onChange={seed => put({ seed })} />}
      </> : <>
        {T.type === 'drawn' && <Pad tile={T.tile} holes={T.holes && m.wall === 'solid'} say={say} onChange={tile => put({ tile })} />}
        <Slider label="Size" value={T.size} min={T.type === 'drawn' ? 8 : 3} max={T.type === 'drawn' ? 120 : 30} step={0.5} unit=" mm" onChange={size => put({ size })} />
        {!(holes && T.holes && m.wall === 'solid') && <Slider label="Depth" value={T.depth} min={0.2} max={4} step={0.1} unit=" mm" onChange={depth => put({ depth })} />}
        {T.type === 'drawn' && <Toggle label="Step every other column" on={T.drop} onChange={drop => put({ drop })} />}
        <Slider label="Starts at" value={T.from} min={0} max={0.95} step={0.01} scale={100} unit="%" onChange={v => put({ from: Math.min(v, T.to - 0.05) })} />
        <Slider label="Ends at" value={T.to} min={0.05} max={1} step={0.01} scale={100} unit="%" onChange={v => put({ to: Math.max(v, T.from + 0.05) })} />
      </>}
      {holes && m.wall === 'solid' && <Toggle label="Holes through the wall" on={L.holes} onChange={h => put({ holes: h })} />}
      {i > 0 && <Choice label="On the layers before it" value={L.blend} options={(Object.keys(BLENDS) as Blend[]).map(id => ({ id, label: BLENDS[id] }))} onPick={blend => put({ blend })} />}
      <div className="row"><button className="soft" disabled={list.length >= MOST_LAYERS} onClick={() => { save([...list.slice(0, i + 1), L, ...list.slice(i + 1)]); setAt(i + 1) }}><Icon name="copy" />Copy layer</button><button className="soft" onClick={drop}><Icon name="bin" />Remove</button></div>
    </Pages>}
    {tab === 'where' && L && <Pages key={`where ${i}`} start>
      <Curve label={holes && L.holes ? 'Strength and size of the holes' : 'Strength'} value={L.curve} ready={AMOUNTS} onChange={curve => put({ curve })} />
      <Area w={L.where} onChange={where => put({ where })} />
    </Pages>}
  </>
}

const COUNTED: PaintMode[] = ['bands', 'stripes', 'spiral', 'checks', 'twisted', 'diamonds', 'dither', 'marble', 'zigzag', 'waves', 'dots', 'harlequin', 'crease', 'creasedots']
const MUCH: PaintMode[] = ['gradient', 'relief', 'tips', 'spiral', 'speckle', 'diamonds', 'dither', 'marble', 'zigzag', 'waves', 'dots', 'crease', 'creasedots']
export function ColourStep({ m, set }: { m: Model; set: Set_ }) {
  const P = m.paint, A = P.accent, acc = (x: Partial<Model['paint']['accent']>) => put({ accent: { ...A, ...x } }), put = (x: Partial<Model['paint']>) => set({ paint: { ...P, ...x } }), slot = (label: string, v: number, f: (i: number) => void, first?: { id: string; label: string }) => <><b className="which-spool">{label}</b><div className="choice spool-pick" role="group" aria-label={label}>{first && <button aria-pressed={v < 0} onClick={() => f(-1)}>{first.label}</button>}{P.colors.map((c, i) => <button key={i} aria-label={`${label}: filament ${i + 1}`} aria-pressed={v === i} style={{ '--c': c } as any} onClick={() => f(i)}><i />{i + 1}</button>)}</div></>
  const [tab, setTab] = useState<'main' | 'accent'>('main')
  return <Pages key={tab} start>
    <div className="spools" role="group" aria-label="Filaments">{P.colors.map((c, i) => <Dye key={i} label={`Filament ${i + 1}`} value={c} onChange={x => put({ colors: P.colors.map((y, k) => k === i ? x : y) })}><b>{i + 1}</b></Dye>)}</div>
    <Tabs label="Pattern" value={tab} onPick={setTab} options={[{ id: 'main', icon: 'colour', label: 'Pattern' }, { id: 'accent', icon: 'layers', label: A.mode === 'solid' ? 'Second pattern' : `Second: ${PAINTS[A.mode]}` }]} />
    {tab === 'main' && <>
    <Choice label="Paint" value={P.mode} options={(Object.keys(PAINTS) as PaintMode[]).map(id => ({ id, label: PAINTS[id] }))} onPick={mode => put({ mode })} />
    {slot('Main', P.a, a => put({ a }))}
    {P.mode !== 'solid' && slot('Second', P.b, b => put({ b }))}
    {m.wall === 'solid' && slot('Inside', P.inside, inside => put({ inside }), { id: '-1', label: 'As outside' })}
    {COUNTED.includes(P.mode) && <Slider label="How many" value={P.count} min={1} max={40} onChange={count => put({ count })} />}
    {MUCH.includes(P.mode) && <Slider label="How much" value={P.amount} min={0} max={1} step={0.05} onChange={amount => put({ amount })} />}
    {P.mode === 'area' && <Area w={P.where} onChange={where => put({ where })} />}
    </>}
    {tab === 'accent' && <>
    <Choice label="Second pattern" value={A.mode} options={ACCENTS.map(id => ({ id, label: id === 'solid' ? 'None' : PAINTS[id] }))} onPick={mode => acc({ mode })} />
    {A.mode !== 'solid' && <>
      {slot('In', A.c, c => acc({ c }))}
      {COUNTED.includes(A.mode) && <Slider label="How many" value={A.count} min={1} max={40} onChange={count => acc({ count })} />}
      {MUCH.includes(A.mode) && <Slider label="How much" value={A.amount} min={0} max={1} step={0.05} onChange={amount => acc({ amount })} />}
    </>}
    </>}
  </Pages>
}
