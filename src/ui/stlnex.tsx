// Stlnex: design a piece as a solid model and save it as STL or painted 3MF for any slicer.
import { type CSSProperties, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { md5 } from '../md5.ts'
import { saveFiles } from '../export.ts'
import { type DeformType, type Model, type PaintMode, type TextureType, DEFORMS, HOLED, KINDS, OPENS, PAINTS, TEXTURES, fromAny } from '../stlnex/model.ts'
import { build } from '../stlnex/mesh.ts'
import { deformAt, textureAt } from '../stlnex/fields.ts'
import { stl, threeMF } from '../stlnex/files.ts'
import { BY_LABEL, LOOKS } from '../stlnex/looks.ts'
import { printed, printedMesh } from '../stlnex/photo.ts'
import { MeshView, picture } from '../stlnex/view.ts'
import { TOUCH } from '../strand.ts'
import { RenderButton, useRender, useView } from './render.tsx'
import { ShapeGraph } from './graph.tsx'
import { baseShape } from '../stlnex/mesh.ts'
import { Choice, Dye, Gallery, Icon, type IconName, Slider, Title, Toggle } from './bits.tsx'

type Step = 'design' | 'shape' | 'deform' | 'texture' | 'colour' | 'save'
const STEPS: [Step, string, IconName][] = [['design', 'Design', 'design'], ['shape', 'Shape', 'shape'], ['deform', 'Deform', 'form'], ['texture', 'Texture', 'pattern'], ['colour', 'Colour', 'colour'], ['save', 'Save', 'save']]
const KEY = 'stlnex.model'
const load = (): Model => { try { const s = localStorage.getItem(KEY); return s ? fromAny(JSON.parse(s)) : LOOKS[0].model } catch { return LOOKS[0].model } }
const holed = (m: Model) => m.wall === 'solid' && ((OPENS.includes(m.deform.type) && m.deform.holes) || (HOLED.includes(m.texture.type) && m.texture.holes) || m.zig.count > 0)
/** A name no other save has: the design's name and a short fingerprint of everything in it. */
const fileName = (m: Model) => `${m.name.trim().replace(/[^\w -]+/g, '').replace(/\s+/g, '-').toLowerCase() || 'stlnex'}-${md5(new TextEncoder().encode(JSON.stringify(m))).slice(0, 8)}`

const thumbs = new Map<string, string>()
const Thumb = ({ id, m }: { id: string; m: Model }) => {
  const key = id + JSON.stringify(m.paint.colors), [src, setSrc] = useState(thumbs.get(key))
  useEffect(() => { if (src) return; const t = setTimeout(() => { const u = picture(build(m, holed(m) ? 1.6 : 2.4, 90_000), m.paint.colors); thumbs.set(key, u); setSrc(u) }, 30); return () => clearTimeout(t) }, [key])
  return src ? <img src={src} alt="" width={88} height={80} /> : <span className="thumbwait" />
}

/** A small map of a deform or texture: light where it stands out, plum where it opens. */
function MapArt({ m, what }: { m: Model; what: 'deform' | 'texture' }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!, g = c.getContext('2d')!, W = 56, H = 50, img = g.createImageData(W, H), around = 160
    let lo = Infinity, hi = -Infinity; const d = new Float32Array(W * H), o = new Float32Array(W * H)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const a = (x / W) * Math.PI * 2 * 0.5, v = ((H - y) / H) * 70, f = what === 'deform' ? deformAt(m, a, v, v / 140, around) : textureAt(m, a, v, 0.5, around, false)
      d[y * W + x] = f.d; o[y * W + x] = f.open; lo = Math.min(lo, f.d); hi = Math.max(hi, f.d)
    }
    for (let k = 0; k < W * H; k++) {
      const t = hi > lo ? (d[k] - lo) / (hi - lo) : 0.5, open = o[k] <= 0, p = 4 * k
      img.data[p] = open ? 70 : 120 + 125 * t; img.data[p + 1] = open ? 30 : 100 + 125 * t; img.data[p + 2] = open ? 70 : 115 + 125 * t; img.data[p + 3] = 255
    }
    g.putImageData(img, 0, 0)
  }, [m, what])
  return <canvas ref={ref} width={56} height={50} className="lit" />
}

export function Stlnex({ onPart, size }: { onPart: () => void; size: number }) {
  const [m, setM] = useState(load), [past, setPast] = useState<Model[]>([]), [ahead, setAhead] = useState<Model[]>([])
  const [step, setStep] = useState<Step | null>('design'), [made, setMade] = useState(false), [busy, setBusy] = useState(''), [toast, setToast] = useState('')
  const { host, view, life, fail } = useView(x => new MeshView(x))
  const set = (x: Partial<Model>) => { setPast([...past.slice(-60), m]); setAhead([]); setM({ ...m, ...x }) }
  const sub = <K extends 'deform' | 'texture' | 'paint' | 'rim' | 'zig'>(k: K, x: Partial<Model[K]>) => set({ [k]: { ...m[k], ...x } } as Partial<Model>)
  const undo = () => { if (!past.length) return; setAhead([m, ...ahead]); setM(past[past.length - 1]); setPast(past.slice(0, -1)) }
  const redo = () => { if (!ahead.length) return; setPast([...past, m]); setM(ahead[0]); setAhead(ahead.slice(1)) }
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(m)) } catch { /* private mode: the design still works, it is only not kept */ } }, [m])
  const later = useDeferredValue(m)
  const mesh = useMemo(() => build(later, holed(later) ? 1.1 : later.texture.type === 'none' ? 1.8 : 1.3, 260_000), [later])
  const shownName = useRef('')
  useEffect(() => {
    // a picture shows more detail than the working area, and a vase-mode skin as the open wall it prints as
    const make = (whole: boolean) => whole ? printedMesh(later, holed(later) ? 0.6 : 0.8, TOUCH ? 250_000 : 600_000) : printed(later) === later ? mesh : printedMesh(later, 1.8, 260_000)
    view.current?.show(mesh, later.paint.colors, make, shownName.current !== later.name); shownName.current = later.name
  }, [mesh, life])
  const say = (s: string) => { setToast(s); setTimeout(() => setToast(t => t === s ? '' : t), 4000) }
  const render = useRender({ view, life, design: m, piece: () => ({ name: m.name, file: fileName(m) }), say }), photo = render.on

  const save = (kind: 'stl' | '3mf') => {
    setBusy(kind === 'stl' ? 'Writing the STL…' : 'Writing the 3MF…')
    setTimeout(() => {
      try {
        const fine = build(m, holed(m) ? 0.5 : m.texture.type === 'none' ? 0.8 : 0.6, 1_600_000), name = fileName(m)
        saveFiles(name, { [`${name}.${kind}`]: kind === 'stl' ? stl(fine, m.name) : threeMF(fine, m.name, m.paint.colors) })
        say(`Saved as ${name}.${kind}, ${Math.round(fine.tri.length / 3).toLocaleString()} triangles.`)
      } catch (e) { say(e instanceof Error ? e.message : String(e)) }
      setBusy('')
    }, 30)
  }

  const kind = KINDS.find(k => k.id === m.kind)!, groups = made
    ? [{ label: 'By creators', items: LOOKS.filter(l => l.by).map(l => l.label) }]
    : [{ label: kind.label, items: LOOKS.filter(l => !l.by && l.model.kind === m.kind).map(l => l.label) }, { label: 'By creators', items: LOOKS.filter(l => l.by && l.model.kind === m.kind).map(l => l.label) }].filter(g => g.items.length)
  const grams = Math.round((mesh.volume / 1000) * 1.24), tab = STEPS.find(s => s[0] === step), nth = STEPS.findIndex(s => s[0] === step), next = STEPS[nth + 1]
  const shape = { ...baseShape(m) }
  const D = m.deform, T = m.texture, P = m.paint

  return <div className={`app ${photo ? 'open photo right' : step ? 'open' : ''}`} style={{ '--k': size } as CSSProperties}>
    <div className="stage" ref={host} aria-label="3D view of the piece" role="img" />
    {render.picture}
    {fail && <p className="broken">{fail}</p>}
    <header inert={render.busy}>
      <h1>Weavex</h1>
      <Part now="stlnex" onPart={onPart} />
      <input id="design-name" aria-label="Design name" value={m.name} maxLength={60} size={Math.max(6, m.name.length)} onChange={e => set({ name: e.target.value })} />
      <nav aria-label="Design">
        <button aria-label="Undo" title="Undo" disabled={!past.length} onClick={undo}><Icon name="undo" /></button>
        <button aria-label="Redo" title="Redo" disabled={!ahead.length} onClick={redo}><Icon name="redo" /></button>
        <button className="go" aria-label="Save STL" disabled={!!busy} onClick={() => save('stl')}><Icon name="save" /><span>STL</span></button>
        <button className="go" aria-label="Save 3MF" disabled={!!busy} onClick={() => save('3mf')}><Icon name="save" /><span>3MF</span></button>
        <RenderButton render={render} disabled={!!busy} />
      </nav>
    </header>
    {!photo && <button className="status" onClick={() => setStep('save')}>{busy || `${grams} g · ${mesh.box.map(x => Math.round(x)).join('×')} mm · no supports`}</button>}
    {render.panel}

    {!photo && tab && <aside data-step={step} aria-label={tab[1]}>
      <div className="head"><Icon name={tab[2]} /><h2><small>Step {nth + 1} of {STEPS.length}</small>{tab[1]}</h2>
        <button aria-label="Close" title="Close" onClick={() => setStep(null)}><Icon name="close" /></button></div>

      {step === 'design' && <>
        <div className="kinds" style={{ gridTemplateColumns: 'repeat(4,1fr)' }} role="group" aria-label="What you are making">{KINDS.map(k => <button key={k.id} aria-pressed={!made && k.id === m.kind} onClick={() => { setMade(false); if (k.id !== m.kind) { const first = LOOKS.find(l => l.model.kind === k.id && !l.by); if (first) set(first.model); else set({ kind: k.id }) } }}>{k.label}</button>)}
          <button aria-pressed={made} onClick={() => setMade(true)}>Creators</button></div>
        <Gallery key={made ? 'creators' : m.kind} find dense all={made ? 'All creators' : `All ${kind.label.toLowerCase()}`} label="Ready designs" value={BY_LABEL.has(m.name) ? m.name : null} groups={groups}
          options={id => ({ label: id, art: <Thumb id={id} m={BY_LABEL.get(id)!.model} /> })} onPick={id => set(BY_LABEL.get(id)!.model)} />
      </>}

      {step === 'shape' && <>
        <ShapeGraph shape={shape} bed={[256, 256, 256]} onChange={x => set({ ...(x.pts ? { pts: x.pts } : {}), ...(x.height ? { height: x.height } : {}), ...(x.width ? { width: x.width } : {}) })} />
        <Slider label="Height" value={m.height} min={30} max={400} unit=" mm" onChange={v => set({ height: v })} />
        <Slider label="Width" value={m.width} min={30} max={380} unit=" mm" onChange={v => set({ width: v })} />
        <Title icon="shape">Seen from above</Title>
        <Choice label="Sides" value={String(m.sides)} options={[0, 3, 4, 5, 6, 8].map(n => ({ id: String(n), label: n ? `${n} sides` : 'Round' }))} onPick={v => set({ sides: Number(v) })} />
        {m.sides > 0 && <><Slider label="Rounded corners" value={m.soft} min={0} max={1} step={0.05} onChange={v => set({ soft: v })} />
          <Slider label="Twist" value={m.twist} min={-360} max={360} step={5} unit="°" onChange={v => set({ twist: v })} /></>}
        <Slider label="Organic" value={m.organic} min={0} max={1} step={0.05} onChange={v => set({ organic: v })} />
        <Title icon="cut">Rim and foot</Title>
        <Slider label="Slanted rim" value={m.rim.slant} min={0} max={Math.round(m.height * 0.4)} unit=" mm" onChange={v => sub('rim', { slant: v })} />
        <Slider label="Waves on the rim" value={m.rim.waves} min={0} max={12} onChange={v => sub('rim', { waves: v })} />
        {m.rim.waves > 0 && <Slider label="Wave height" value={m.rim.wave} min={0} max={40} unit=" mm" onChange={v => sub('rim', { wave: v })} />}
        {m.kind === 'shade' && <><Slider label="Points along the edge" value={m.zig.count} min={0} max={48} onChange={v => sub('zig', { count: v })} />
          {m.zig.count > 0 && <Slider label="Point height" value={m.zig.depth} min={2} max={20} unit=" mm" onChange={v => sub('zig', { depth: v })} />}
          <Slider label="Lamp holder hole" value={m.socket} min={0} max={60} unit=" mm" onChange={v => set({ socket: v })} /></>}
        <Title icon="base">Wall</Title>
        {m.kind !== 'shade' && <Choice label="Wall" value={m.wall} options={[{ id: 'solid', label: 'Solid wall', note: 'A real wall your slicer prints with perimeters. Holes go right through.' }, { id: 'skin', label: 'Vase mode', note: 'One closed surface for the slicer\'s spiral vase mode. Holes become dents.' }]} onPick={v => set({ wall: v as Model['wall'] })} />}
        {m.wall === 'solid' && <Slider label="Wall thickness" value={m.thick} min={1.2} max={6} step={0.1} unit=" mm" onChange={v => set({ thick: v })} />}
      </>}

      {step === 'deform' && <>
        <Gallery dense label="Deforms" value={D.type} groups={[{ label: 'Geometric', items: ['none', 'spiral', 'pleats', 'waves', 'rings', 'diamonds', 'facets'] as DeformType[] }, { label: 'Organic', items: ['crumple', 'bubbles', 'scales', 'cells', 'lattice', 'pores'] as DeformType[] }]}
          options={id => ({ label: DEFORMS[id], art: <MapArt m={{ ...m, deform: { ...D, type: id, amount: 5 } }} what="deform" /> })} onPick={id => sub('deform', { type: id })} />
        {D.type !== 'none' && <>
          <Slider label="How far" value={D.amount} min={-12} max={16} step={0.5} unit=" mm" onChange={v => sub('deform', { amount: v })} />
          <Slider label="How many around" value={D.count} min={2} max={40} onChange={v => sub('deform', { count: v })} />
          {['waves', 'rings', 'diamonds'].includes(D.type) && <Slider label="How many up" value={D.up} min={1} max={30} onChange={v => sub('deform', { up: v })} />}
          {['spiral', 'pleats', 'waves', 'diamonds', 'lattice'].includes(D.type) && <Slider label="Turn" value={D.turn} min={-2} max={2} step={0.05} onChange={v => sub('deform', { turn: v })} />}
          {['facets', 'crumple', 'cells', 'pores'].includes(D.type) && <Slider label="Variation" value={D.seed} min={1} max={99} onChange={v => sub('deform', { seed: v })} />}
          {OPENS.includes(D.type) && <Toggle label="Holes through the wall" note={m.wall === 'skin' ? 'Vase mode has no holes' : undefined} on={D.holes} onChange={v => sub('deform', { holes: v })} />}
        </>}
      </>}

      {step === 'texture' && <>
        <Gallery dense label="Textures" value={T.type} groups={[{ label: 'Surface', items: ['none', 'knit', 'herring', 'basket', 'ribs', 'grain', 'fishscale'] as TextureType[] }, { label: 'Holes and lace', items: ['lace', 'stars', 'diamondholes', 'honeycomb', 'dots'] as TextureType[] }]}
          options={id => ({ label: TEXTURES[id], art: <MapArt m={{ ...m, texture: { ...T, type: id, size: 14, depth: 1, holes: true, from: 0, to: 1 } }} what="texture" /> })} onPick={id => sub('texture', { type: id })} />
        {T.type !== 'none' && <>
          <Slider label="Size" value={T.size} min={3} max={30} step={0.5} unit=" mm" onChange={v => sub('texture', { size: v })} />
          {(!HOLED.includes(T.type) || !T.holes || m.wall === 'skin') && <Slider label="Depth" value={T.depth} min={0.2} max={4} step={0.1} unit=" mm" onChange={v => sub('texture', { depth: v })} />}
          {HOLED.includes(T.type) && m.wall === 'solid' && <Toggle label="Holes through the wall" on={T.holes} onChange={v => sub('texture', { holes: v })} />}
          <Slider label="Starts at" value={T.from} min={0} max={1} step={0.01} scale={100} unit="%" onChange={v => sub('texture', { from: Math.min(v, T.to - 0.05) })} />
          <Slider label="Ends at" value={T.to} min={0} max={1} step={0.01} scale={100} unit="%" onChange={v => sub('texture', { to: Math.max(v, T.from + 0.05) })} />
        </>}
      </>}

      {step === 'colour' && <>
        <div className="spools" role="group" aria-label="Filaments">{P.colors.map((c, i) => <Dye key={i} label={`Filament ${i + 1}`} value={c} onChange={x => sub('paint', { colors: P.colors.map((y, k) => k === i ? x : y) })}><b>{i + 1}</b></Dye>)}</div>
        <Choice label="Paint" value={P.mode} options={(Object.keys(PAINTS) as PaintMode[]).map(id => ({ id, label: PAINTS[id] }))} onPick={v => sub('paint', { mode: v })} />
        <Choice label="Main filament" value={String(P.a)} options={[0, 1, 2, 3].map(i => ({ id: String(i), label: `Main ${i + 1}` }))} onPick={v => sub('paint', { a: Number(v) })} />
        {P.mode !== 'solid' && <Choice label="Second filament" value={String(P.b)} options={[0, 1, 2, 3].map(i => ({ id: String(i), label: `Second ${i + 1}` }))} onPick={v => sub('paint', { b: Number(v) })} />}
        {['bands', 'stripes', 'spiral', 'checks'].includes(P.mode) && <Slider label="How many" value={P.count} min={1} max={40} onChange={v => sub('paint', { count: v })} />}
        {['gradient', 'relief', 'tips', 'spiral', 'speckle'].includes(P.mode) && <Slider label="How much" value={P.amount} min={0} max={1} step={0.05} onChange={v => sub('paint', { amount: v })} />}
        {m.wall === 'solid' && <Choice label="Inside" value={String(P.inside)} options={[{ id: '-1', label: 'Inside as outside' }, ...[0, 1, 2, 3].map(i => ({ id: String(i), label: `Inside ${i + 1}` }))]} onPick={v => sub('paint', { inside: Number(v) })} />}
      </>}

      {step === 'save' && <>
        <Title icon="save">Files for your slicer</Title>
        <button className="main" disabled={!!busy} onClick={() => save('3mf')}><Icon name="save" />{busy || 'Save 3MF with colours'}</button>
        <button className="soft" disabled={!!busy} onClick={() => save('stl')}><Icon name="save" />Save STL, one colour</button>
        <ul className="notes">
          <li>{mesh.box.map(x => Math.round(x)).join(' × ')} mm, about {grams} g of PLA. {m.wall === 'skin' ? 'Slice it with spiral vase mode on.' : `A solid wall ${m.thick} mm thick: slice with at least ${Math.ceil(m.thick / 0.45)} walls and no infill needed.`}</li>
          <li>Nothing looks down more steeply than 55°, so it needs no supports.{mesh.holes ? ' Holes are pointed on top or small enough to bridge.' : ''}</li>
          {mesh.flipped && <li>It prints upside down, standing on the flange for the lamp holder.</li>}
          <li>{mesh.logo ? 'The Nexify logo is sunk 0.6 mm into the underside.' : 'There is no flat underside here for the Nexify logo.'}</li>
          <li>The 3MF opens painted in Bambu Studio, Orca Slicer and PrusaSlicer, with filament {[...new Set([P.a, P.b, P.inside].filter(x => x >= 0))].map(x => x + 1).join(', ')} in use.</li>
        </ul>
      </>}

      <div className="walk">{nth > 0 && <button aria-label={`Back to ${STEPS[nth - 1][1]}`} onClick={() => setStep(STEPS[nth - 1][0])}><Icon name="down" />{STEPS[nth - 1][1]}</button>}{next && <button className="next" onClick={() => setStep(next[0])}>Next: {next[1]}<Icon name="down" /></button>}</div>
    </aside>}

    {!photo && <footer role="toolbar" aria-label="Steps">{STEPS.map(([id, label, icon], i) => <button key={id} data-step={id} aria-pressed={id === step} onClick={() => setStep(id === step ? null : id)}><b>{i + 1}</b><Icon name={icon} />{label}</button>)}</footer>}
    <p className="toast" role="status">{toast}</p>
  </div>
}

/** Which part of Weavex is open: Gcodnex writes G-code itself, Stlnex saves models for a slicer. */
export const Part = ({ now, onPart }: { now: 'gcodnex' | 'stlnex'; onPart: () => void }) =>
  <div className="part" role="group" aria-label="Part of Weavex">
    <button aria-pressed={now === 'gcodnex'} onClick={() => now !== 'gcodnex' && onPart()}>Gcodnex</button>
    <button aria-pressed={now === 'stlnex'} onClick={() => now !== 'stlnex' && onPart()}>Stlnex</button>
  </div>

