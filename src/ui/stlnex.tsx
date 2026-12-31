// Stlnex: design a piece as a solid model and save it as STL or painted 3MF for any slicer.
import { type CSSProperties, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { md5 } from '../md5.ts'
import { saveFiles } from '../export.ts'
import { type Model, KINDS, fromAny } from '../stlnex/model.ts'
import { build, surface } from '../stlnex/mesh.ts'
import { type Part as Change, PARTS, vary } from '../stlnex/remix.ts'
import { dropDesign, keepSolid, useSolids } from '../library.ts'
import { stl, threeMF } from '../stlnex/files.ts'
import { onPlinth, plinthMesh } from '../stlnex/plinth.ts'
import { BY_LABEL, LOOKS } from '../stlnex/looks.ts'
import { printed, printedMesh } from '../stlnex/photo.ts'
import { MeshView } from '../stlnex/view.ts'
import { TOUCH } from '../strand.ts'
import { RenderButton, useRender, useView } from './render.tsx'
import { ColourStep, LayerStep, RemixStep, ShapeStep, SolidThumb, holed } from './solid.tsx'
import { Gallery, Icon, type IconName, Pages, Tabs, Title, useKeys } from './bits.tsx'

type Step = 'design' | 'remix' | 'shape' | 'deform' | 'texture' | 'colour' | 'save'
const STEPS: [Step, string, IconName][] = [['design', 'Design', 'design'], ['remix', 'Remix', 'shuffle'], ['shape', 'Shape', 'shape'], ['deform', 'Deform', 'form'], ['texture', 'Texture', 'pattern'], ['colour', 'Colour', 'colour'], ['save', 'Save', 'save']]
const KEY = 'stlnex.model', KEPT_IN = { looking: 'Loading…', account: 'Kept in your account', browser: 'Kept in this browser only' }
const load = (): Model => { try { const s = localStorage.getItem(KEY); return s ? fromAny(JSON.parse(s)) : LOOKS[0].model } catch { return LOOKS[0].model } }
/** A name no other save has: the design's name and a short fingerprint of everything in it. */
const fileName = (m: Model) => `${m.name.trim().replace(/[^\w -]+/g, '').replace(/\s+/g, '-').toLowerCase() || 'stlnex'}-${md5(new TextEncoder().encode(JSON.stringify(m))).slice(0, 8)}`

export function Stlnex({ onPart, size }: { onPart: () => void; size: number }) {
  const [m, setM] = useState(load), [past, setPast] = useState<Model[]>([]), [ahead, setAhead] = useState<Model[]>([])
  const [step, setStep] = useState<Step | null>('design'), [made, setMade] = useState(false), [busy, setBusy] = useState(''), [toast, setToast] = useState('')
  const { host, view, life, fail } = useView(x => new MeshView(x))
  // everything from one press to the next is one step back, a whole drag too
  const fresh = useRef(true), set = (x: Partial<Model>) => { if (fresh.current) setPast([...past.slice(-60), m]); fresh.current = false; setAhead([]); setM({ ...m, ...x }) }
  useEffect(() => { const f = () => { fresh.current = true }; addEventListener('pointerdown', f, true); addEventListener('keydown', f, true); return () => { removeEventListener('pointerdown', f, true); removeEventListener('keydown', f, true) } }, [])
  const undo = () => { if (!past.length) return; setAhead([m, ...ahead]); setM(past[past.length - 1]); setPast(past.slice(0, -1)) }
  const redo = () => { if (!ahead.length) return; setPast([...past, m]); setM(ahead[0]); setAhead(ahead.slice(1)) }
  useKeys(e => {
    if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement).matches?.('input:not([type=range]),textarea,select')) return
    const k = e.key.toLowerCase(), f = k === 'z' ? (e.shiftKey ? redo : undo) : k === 'y' ? redo : null; if (f) { e.preventDefault(); f() }
  })
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(m)) } catch { /* private mode: the design still works, it is only not kept */ } }, [m])
  const later = useDeferredValue(m), [still, setStill] = useState(m), fine = still === later // light while something moves, full once it rests
  useEffect(() => { const t = setTimeout(() => setStill(later), 220); return () => clearTimeout(t) }, [later])
  const mesh = useMemo(() => onPlinth(later, build(later, (holed(later) ? 1.1 : later.textures.length ? 1.3 : 1.8) * (fine ? 1 : 1.5), fine ? 260_000 : TOUCH ? 50_000 : 110_000), fine ? 1.2 : 2), [later, fine])
  const shownName = useRef('')
  useEffect(() => {
    // a picture shows more detail than the working area, and a vase-mode skin as the open wall it prints as
    const make = (whole: boolean) => whole ? onPlinth(later, printedMesh(later, holed(later) ? 0.6 : 0.8, TOUCH ? 250_000 : 600_000), 0.8) : printed(later) === later ? mesh : onPlinth(later, printedMesh(later, 1.8, 260_000))
    view.current?.show(mesh, later.paint.colors, make, shownName.current !== later.name); shownName.current = later.name
  }, [mesh, life])
  const say = (s: string) => { setToast(s); setTimeout(() => setToast(t => t === s ? '' : t), 4000) }
  const render = useRender({ view, life, design: m, piece: () => ({ name: m.name, file: fileName(m) }), say }), photo = render.on

  const save = (kind: 'stl' | '3mf') => {
    setBusy(kind === 'stl' ? 'Writing the STL…' : 'Writing the 3MF…')
    setTimeout(() => {
      try {
        const fine = build(m, holed(m) ? 0.5 : m.textures.length ? 0.6 : 0.8, 1_600_000), name = fileName(m)
        const base = plinthMesh(m, 0.8, 400_000), more = base ? [{ mesh: base, name: `${m.name} plinth` }] : []
        saveFiles(name, kind === 'stl' ? { [`${name}.stl`]: stl(fine, m.name), ...(base ? { [`${name}-plinth.stl`]: stl(base, `${m.name} plinth`) } : {}) } : { [`${name}.3mf`]: threeMF(fine, m.name, m.paint.colors, [128, 128], more) })
        say(`Saved as ${name}.${kind}, ${Math.round(fine.tri.length / 3).toLocaleString()} triangles.`)
      } catch (e) { say(e instanceof Error ? e.message : String(e)) }
      setBusy('')
    }, 30)
  }

  const kind = KINDS.find(k => k.id === m.kind)!, groups = made
    ? [{ label: 'By creators', items: LOOKS.filter(l => l.by).map(l => l.label) }]
    : [{ label: kind.label, items: LOOKS.filter(l => !l.by && l.model.kind === m.kind).map(l => l.label) }, { label: 'By creators', items: LOOKS.filter(l => l.by && l.model.kind === m.kind).map(l => l.label) }].filter(g => g.items.length)
  const grams = Math.round(((later.wall === 'skin' ? surface(mesh) * 0.5 : mesh.volume) / 1000) * 1.24), tab = STEPS.find(s => s[0] === step), nth = STEPS.findIndex(s => s[0] === step), next = STEPS[nth + 1]
  const P = m.paint, shelf = useSolids(), [mine, setMine] = useState(false), [sure, setSure] = useState('')
  const own = useMemo(() => shelf.items.flatMap(x => { try { return [{ ...x, model: { ...fromAny(JSON.parse(x.design)), name: x.name } }] } catch { return [] } }), [shelf.items])
  const attempt = async (f: () => Promise<string>) => { try { say(await f()) } catch (e) { say(e instanceof Error ? e.message : String(e)) } }
  const keep = () => attempt(async () => { const k = await keepSolid(m); if (k.name !== m.name) setM({ ...m, name: k.name }); return k.fresh ? `${k.name} is in My designs.` : `${k.name} was already in My designs.` })
  const roll = () => step && step in PARTS && set({ ...vary(m, Math.floor(Math.random() * 1e6), 0.85, [step as Change]), name: m.name })

  return <div className={`app solid ${photo ? 'open photo right' : step ? 'open' : ''}`} style={{ '--k': size } as CSSProperties}>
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
        <button aria-label="Keep in My designs" title="Keep in My designs" onClick={keep}><Icon name="heart" /></button>
        <button className="go" aria-label="Save STL" disabled={!!busy} onClick={() => save('stl')}><Icon name="save" /><span>STL</span></button>
        <button className="go" aria-label="Save 3MF" disabled={!!busy} onClick={() => save('3mf')}><Icon name="save" /><span>3MF</span></button>
        <RenderButton render={render} disabled={!!busy} />
      </nav>
    </header>
    {!photo && <button className="status" onClick={() => setStep('save')}>{busy || `${grams} g · ${mesh.box.map(x => Math.round(x)).join('×')} mm · no supports`}</button>}
    {render.panel}

    {!photo && tab && <aside data-step={step} aria-label={tab[1]}>
      <div className="head"><Icon name={tab[2]} /><h2><small>Step {nth + 1} of {STEPS.length}</small>{tab[1]}</h2>
        {step && step in PARTS && <button aria-label={`Surprise me: ${tab[1].toLowerCase()}`} title="Surprise me" onClick={roll}><Icon name="dice" /></button>}
        <button aria-label="Close" title="Close" onClick={() => setStep(null)}><Icon name="close" /></button></div>

      {step === 'design' && <Tabs label="Which designs" value={mine ? 'mine' : 'ready'} onPick={v => setMine(v === 'mine')} options={[{ id: 'ready', icon: 'design', label: `Ready (${LOOKS.length})` }, { id: 'mine', icon: 'heart', label: `Mine (${own.length})` }]} />}
      {step === 'design' && mine && <Pages>
        <button className="soft" onClick={keep}><Icon name="plus" />Keep this design</button>
        <small>{KEPT_IN[shelf.place]}</small>
        {!!own.length && <ul className="mine">{own.map(x => <li key={x.id}>
          <button onClick={() => set(x.model)}><SolidThumb m={x.model} /><span>{x.name}<small>{new Date(x.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</small></span></button>
          <button className={sure === x.id ? 'sure' : ''} aria-label={sure === x.id ? `Tap again to remove ${x.name}` : `Remove ${x.name}`} onBlur={() => setSure('')} onClick={() => { if (sure !== x.id) return setSure(x.id); setSure(''); attempt(async () => { await dropDesign(x.id); return `${x.name} is removed.` }) }}>{sure === x.id ? 'Remove?' : <Icon name="bin" />}</button></li>)}</ul>}
      </Pages>}
      {step === 'design' && !mine && <>
        <div className="kinds" style={{ gridTemplateColumns: 'repeat(3,1fr)' }} role="group" aria-label="What you are making">{KINDS.map(k => <button key={k.id} aria-pressed={!made && k.id === m.kind} onClick={() => { setMade(false); if (k.id !== m.kind) { const first = LOOKS.find(l => l.model.kind === k.id && !l.by); if (first) set(first.model); else set({ kind: k.id }) } }}>{k.label}</button>)}
          <button aria-pressed={made} onClick={() => setMade(true)}>Creators</button></div>
        <Gallery key={made ? 'creators' : m.kind} find dense all={made ? 'All creators' : `All ${kind.label.toLowerCase()}`} label="Ready designs" value={BY_LABEL.has(m.name) ? m.name : null} groups={groups}
          options={id => ({ label: id, art: <SolidThumb m={BY_LABEL.get(id)!.model} /> })} onPick={id => set(BY_LABEL.get(id)!.model)} />
      </>}

      {step === 'remix' && <RemixStep m={m} set={set} own={own} />}
      {step === 'shape' && <ShapeStep m={m} set={set} />}
      {step === 'deform' && <LayerStep key="deform" what="deform" m={m} set={set} say={say} />}
      {step === 'texture' && <LayerStep key="texture" what="texture" m={m} set={set} say={say} />}
      {step === 'colour' && <ColourStep m={m} set={set} />}

      {step === 'save' && <Pages>
        <Title icon="save">Files for your slicer</Title>
        <button className="main" disabled={!!busy} onClick={() => save('3mf')}><Icon name="save" />{busy || 'Save 3MF with colours'}</button>
        <button className="soft" disabled={!!busy} onClick={() => save('stl')}><Icon name="save" />Save STL, one colour</button>
        <ul className="notes">
          <li>{mesh.box.map(x => Math.round(x)).join(' × ')} mm, about {grams} g of PLA. {m.wall === 'skin' ? 'Slice it with spiral vase mode on.' : `A solid wall ${m.thick} mm thick: slice with at least ${Math.ceil(m.thick / 0.45)} walls and no infill needed.`}</li>
          <li>Nothing looks down more steeply than 55°, so it needs no supports.{mesh.holes ? ' Holes are pointed on top or small enough to bridge.' : ''}</li>
          {m.cover && m.wall === 'solid' && m.kind !== 'shade' && <li>Closed on top: inside, the hollow ends in a point no flatter than 50° under the lid, so the lid prints without supports.</li>}
          {mesh.flipped && <li>It prints upside down, standing on the flange for the lamp holder.</li>}
          <li>{mesh.logo ? 'The Nexify logo is sunk 0.6 mm into the underside.' : 'There is no flat underside here for the Nexify logo.'}</li>
          <li>The 3MF opens painted in Bambu Studio (checked), Orca Slicer and PrusaSlicer, with filament {[...new Set([P.a, ...(P.mode === "solid" ? [] : [P.b]), P.inside, ...(P.accent.mode === "solid" ? [] : [P.accent.c])].filter(x => x >= 0))].map(x => x + 1).join(', ')} in use.</li>
        </ul>
      </Pages>}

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

