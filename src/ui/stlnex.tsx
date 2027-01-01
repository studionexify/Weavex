// Stlnex: design a piece as a solid model and save it as STL or painted 3MF for any slicer.
import { type CSSProperties, type ReactNode, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { md5 } from '../md5.ts'
import { saveFiles } from '../export.ts'
import { type Model, DEFORMS, KINDS, PAINTS, SECTIONS, TEXTURES, fromAny } from '../stlnex/model.ts'
import { build, surface } from '../stlnex/mesh.ts'
import { type Part as Change, PARTS, vary } from '../stlnex/remix.ts'
import { dropDesign, keepSolid, useSolids } from '../library.ts'
import { stl, threeMF } from '../stlnex/files.ts'
import { onPlinth, plinthMesh } from '../stlnex/plinth.ts'
import { BY_LABEL, LOOKS } from '../stlnex/looks.ts'
import { fitTestMesh, footPlateMesh, shadeFromMesh, shadeParts } from '../stlnex/fitted.ts'
import { LAMP_KINDS, standFit } from '../engine/lamp.ts'
import { LampFields } from './steps.tsx'
import { solidChanged, solidRestored } from './restore.ts'
import { printed, printedMesh } from '../stlnex/photo.ts'
import { type Display, type Side, MeshView } from '../stlnex/view.ts'
import type { Mesh } from '../stlnex/mesh.ts'
import Fine from '../stlnex/worker.ts?worker&inline'
import { TOUCH } from '../strand.ts'
import { RenderButton, useRender, useView } from './render.tsx'
import { ColourStep, LayerStep, RemixStep, ShapeStep, type ShapeTab, SolidThumb, holed } from './solid.tsx'
import { Gallery, Icon, type IconName, Pages, Tabs, Title, useKeys } from './bits.tsx'

type Step = 'design' | 'shape' | 'deform' | 'texture' | 'colour' | 'plinth' | 'lamp' | 'remix' | 'save'
/** The model tree, top to bottom: where the piece comes from, what builds it, and what is done with it. */
const STEPS: [Step, string, IconName][] = [['design', 'Library', 'design'], ['shape', 'Shape', 'shape'], ['deform', 'Deform', 'form'], ['texture', 'Texture', 'pattern'], ['colour', 'Colour', 'colour'], ['plinth', 'Plinth', 'base'], ['lamp', 'Lamp', 'sun'], ['remix', 'Variations', 'shuffle'], ['save', 'Export', 'save']]
/** Display and view keys, the same in Gcodnex: 1 to 5 look from a side, 6 to 0 change how the piece is shown. */
const DISPLAYS: [Display, string, IconName, string][] = [['colour', 'Colour', 'colour', '6'], ['clay', 'Clay', 'shape', '7'], ['slope', 'Overhang check', 'limit', '8'], ['section', 'Section', 'cut', '9'], ['wire', 'Wireframe', 'grid', '0']]
const SIDES: [Side, string][] = [['home', '3D'], ['front', 'Front'], ['side', 'Side'], ['top', 'Top'], ['under', 'Under']]
const MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+'
const Item = ({ icon, keys, children, ...rest }: { icon: IconName; keys?: string; children: ReactNode; disabled?: boolean; onClick: () => void }) => <button role="menuitem" {...rest}><Icon name={icon} /><span>{children}</span>{keys && <kbd>{keys}</kbd>}</button>
const KEY = 'stlnex.model', KEPT_IN = { looking: 'Loading…', account: 'Kept in your account', browser: 'Kept in this browser only' }
const load = (): Model => { try { const s = localStorage.getItem(KEY); return s ? fromAny(JSON.parse(s)) : LOOKS[0].model } catch { return LOOKS[0].model } }
/** A name no other save has: the design's name and a short fingerprint of everything in it. */
const fileName = (m: Model) => `${m.name.trim().replace(/[^\w -]+/g, '').replace(/\s+/g, '-').toLowerCase() || 'stlnex'}-${md5(new TextEncoder().encode(JSON.stringify(m))).slice(0, 8)}`

export function Stlnex({ onPart, size, setSize, sizes }: { onPart: () => void; size: number; setSize: (k: number) => void; sizes: number[] }) {
  const [m, setM] = useState(load), [past, setPast] = useState<Model[]>([]), [ahead, setAhead] = useState<Model[]>([])
  const [step, setStep] = useState<Step | null>('design'), [sub, setSub] = useState<{ tab?: ShapeTab; at?: number; adding?: boolean; n: number }>({ n: 0 }), [menu, setMenu] = useState(''), [shown, setShown] = useState<Display>('colour'), [made, setMade] = useState(false), [busy, setBusy] = useState(''), [toast, setToast] = useState('')
  const { host, view, life, fail } = useView(x => new MeshView(x))
  // everything from one press to the next is one step back, a whole drag too
  // the design as it was opened, which each step of the model tree can be put back to
  const [origin, setOrigin] = useState<Model>(() => { try { const o = localStorage.getItem('stlnex.origin'); return o ? fromAny(JSON.parse(o)) : m } catch { return m } })
  const open = (x: Model) => { set(x); setOrigin(x); try { localStorage.setItem('stlnex.origin', JSON.stringify(x)) } catch { /* storage off or full */ } }
  const fresh = useRef(true), set = (x: Partial<Model>) => { if (fresh.current) setPast([...past.slice(-60), m]); fresh.current = false; setAhead([]); setM({ ...m, ...x }) }
  useEffect(() => { const f = () => { fresh.current = true }; addEventListener('pointerdown', f, true); addEventListener('keydown', f, true); return () => { removeEventListener('pointerdown', f, true); removeEventListener('keydown', f, true) } }, [])
  const undo = () => { if (!past.length) return; setAhead([m, ...ahead]); setM(past[past.length - 1]); setPast(past.slice(0, -1)) }
  const redo = () => { if (!ahead.length) return; setPast([...past, m]); setM(ahead[0]); setAhead(ahead.slice(1)) }
  // shortcuts: the usual ones with Ctrl or ⌘, and single keys for the view and the layers, as in other modelling tools
  useKeys(e => {
    if (render.busy || (e.target as HTMLElement).matches?.('input:not([type=range]):not([type=checkbox]),textarea,select')) return
    const k = e.key.toLowerCase(), n = Number(e.key), mod = e.ctrlKey || e.metaKey
    const f = mod ? ({ z: e.shiftKey ? redo : undo, y: redo, s: keep, e: () => go('save') } as Record<string, () => void>)[k]
      : e.altKey || e.shiftKey ? undefined : n >= 1 && n <= 5 ? () => view.current?.look(SIDES[n - 1][0]) : DISPLAYS.some(x => x[3] === e.key) ? () => setShown(DISPLAYS.find(x => x[3] === e.key)![0])
      : ({ h: hideAt, d: () => go('deform', { adding: true }), t: () => go('texture', { adding: true }), r: roll, escape: () => menu ? setMenu('') : setStep(null) } as Record<string, () => void>)[k]
    if (f) { e.preventDefault(); f() }
  })
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(m)) } catch { /* private mode: the design still works, it is only not kept */ } }, [m])
  const later = useDeferredValue(m), [still, setStill] = useState(m), fine = still === later // light while something moves, full once it rests
  useEffect(() => { const t = setTimeout(() => setStill(later), 220); return () => clearTimeout(t) }, [later])
  // the light model follows every move at once; once the piece rests, a fine one with triangles under a millimetre is made in the worker and takes its place
  const quick = useMemo(() => onPlinth(later, build(later, (holed(later) ? 1.1 : later.textures.length ? 1.3 : 1.8) * (fine ? 1 : 1.5), fine ? 260_000 : TOUCH ? 50_000 : 110_000), fine ? 1.2 : 2), [later, fine])
  const worker = useRef<Worker | null>(null), asked = useRef(0), [detail, setDetail] = useState<{ of: Model; mesh: Mesh } | null>(null)
  useEffect(() => { let w: Worker; try { w = worker.current = new Fine() } catch { return /* no workers: the light model stays */ } return () => w.terminate() }, [])
  const stillRef = useRef(still); stillRef.current = still
  useEffect(() => {
    const w = worker.current; if (!w || !fine) return
    const id = ++asked.current, of = still
    w.onmessage = (e: MessageEvent<{ id: number; mesh?: Mesh }>) => { if (e.data.id === asked.current && e.data.mesh && stillRef.current === of) setDetail({ of, mesh: e.data.mesh }) }
    w.postMessage({ id, model: of, cell: TOUCH ? 0.9 : 0.7, most: TOUCH ? 350_000 : 1_000_000 })
  }, [still, fine])
  const mesh = detail && detail.of === later ? detail.mesh : quick
  const shownName = useRef('')
  // which parts of the model tree are folded shut, kept between visits
  const [folded, setFolded] = useState<Step[]>(() => { try { return JSON.parse(localStorage.getItem('stlnex.folded') ?? '[]') } catch { return [] } })
  const fold = (id: Step) => setFolded(f => { const next = f.includes(id) ? f.filter(x => x !== id) : [...f, id]; try { localStorage.setItem('stlnex.folded', JSON.stringify(next)) } catch { /* private browsing */ } return next })
  useEffect(() => {
    // a picture shows more detail than the working area, and a vase-mode skin as the open wall it prints as
    const make = (whole: boolean) => whole ? onPlinth(later, printedMesh(later, holed(later) ? 0.6 : 0.8, TOUCH ? 250_000 : 600_000), 0.8) : printed(later) === later ? mesh : onPlinth(later, printedMesh(later, 1.8, 260_000))
    view.current?.show(mesh, later.paint.colors, make, shownName.current !== later.name); shownName.current = later.name
  }, [mesh, life])
  const say = (s: string) => { setToast(s); setTimeout(() => setToast(t => t === s ? '' : t), 4000) }
  const render = useRender({ view, life, design: m, piece: () => ({ name: m.name, file: fileName(m) }), say }), photo = render.on

  const stands = m.kind === 'shade' && m.lamp.kind !== 'pendant'
  const fit = useMemo(() => (stands ? standFit(shadeFromMesh(m.name, mesh), m.lamp) : null), [mesh, stands, m.lamp]) // eslint-disable-line
  const saveFit = () => attempt(async () => { const name = `${fileName(m)}-fit-test`; saveFiles(name, { [`${name}.stl`]: stl(fitTestMesh(shadeFromMesh(m.name, mesh), m.lamp), `${m.name} fit test`) }); return `Saved as ${name}.stl` })
  const save = (kind: 'stl' | '3mf') => {
    setBusy(kind === 'stl' ? 'Writing the STL…' : 'Writing the 3MF…')
    setTimeout(() => {
      try {
        const fine = build(m, holed(m) ? 0.5 : m.textures.length ? 0.6 : 0.8, 1_600_000), name = fileName(m)
        const base = plinthMesh(m, 0.8, 400_000), all = [{ mesh: fine, name: m.name, file: name }, ...(base ? [{ mesh: base, name: `${m.name} plinth`, file: `${name}-plinth` }] : [])]
        if (stands) { // a standing lamp: its parts from the foot up, the sleeves that join them, and the foot plate
          const shade = shadeFromMesh(m.name, fine), cut = shadeParts(shade, fine, m.lamp.parts), many = cut.parts.length > 1
          all.length = 0
          cut.parts.forEach((p, i) => all.push({ mesh: p, name: many ? `${m.name} part ${i + 1}` : m.name, file: many ? `${name}-part-${i + 1}` : name }))
          cut.sleeves.forEach((p, i) => all.push({ mesh: p, name: `${m.name} sleeve ${i + 1}`, file: `${name}-sleeve-${i + 1}` }))
          if (standFit(shade, m.lamp).ok) all.push({ mesh: footPlateMesh(shade, m.lamp), name: `${m.name} foot plate`, file: `${name}-foot-plate` })
        }
        const [first, ...more] = all
        saveFiles(name, kind === 'stl' ? Object.fromEntries(all.map(o => [`${o.file}.stl`, stl(o.mesh, o.name)])) : { [`${name}.3mf`]: threeMF(first.mesh, first.name, m.paint.colors, [128, 128], more) })
        say(`Saved as ${name}.${kind}, ${Math.round(fine.tri.length / 3).toLocaleString()} triangles.`)
      } catch (e) { say(e instanceof Error ? e.message : String(e)) }
      setBusy('')
    }, 30)
  }

  const kind = KINDS.find(k => k.id === m.kind)!, groups = made
    ? [{ label: 'By creators', items: LOOKS.filter(l => l.by).map(l => l.label) }]
    : [{ label: kind.label, items: LOOKS.filter(l => !l.by && l.model.kind === m.kind).map(l => l.label) }, { label: 'By creators', items: LOOKS.filter(l => l.by && l.model.kind === m.kind).map(l => l.label) }].filter(g => g.items.length)
  const grams = Math.round(((later.wall === 'skin' ? surface(mesh) * 0.5 : mesh.volume) / 1000) * 1.24), tab = STEPS.find(s => s[0] === step)
  const P = m.paint, shelf = useSolids(), [mine, setMine] = useState(false), [sure, setSure] = useState('')
  const own = useMemo(() => shelf.items.flatMap(x => { try { return [{ ...x, model: { ...fromAny(JSON.parse(x.design)), name: x.name } }] } catch { return [] } }), [shelf.items])
  const attempt = async (f: () => Promise<string>) => { try { say(await f()) } catch (e) { say(e instanceof Error ? e.message : String(e)) } }
  const keep = () => attempt(async () => { const k = await keepSolid(m); if (k.name !== m.name) setM({ ...m, name: k.name }); return k.fresh ? `${k.name} is in My designs.` : `${k.name} was already in My designs.` })
  const roll = () => step && step in PARTS && set({ ...vary(m, Math.floor(Math.random() * 1e6), 0.85, [step as Change]), name: m.name })

  /** Opens a part of the model in the properties panel; pressing the open one again closes it. */
  const go = (id: Step, x: Omit<typeof sub, 'n'> = {}) => { setMenu(''); const same = id === step && x.tab === sub.tab && x.at === sub.at && !x.adding; setStep(same ? null : id); setSub({ ...x, n: sub.n + 1 }) }
  const pick = (f: () => void) => () => { setMenu(''); f() }
  useEffect(() => { view.current?.display(photo ? 'colour' : shown) }, [shown, life, photo])
  const layer = (what: 'deform' | 'texture') => {
    const list = what === 'deform' ? m.deforms : m.textures, key = what === 'deform' ? 'deforms' : 'textures'
    return <>{list.map((l, k) => <div key={k} className={`sub ${l.off ? 'off' : ''}`} role="treeitem" aria-selected={step === what && sub.at === k && !sub.adding}>
      <button onClick={() => go(what, { at: k })}>{what === 'deform' ? DEFORMS[l.type as keyof typeof DEFORMS] : TEXTURES[l.type as keyof typeof TEXTURES]}</button>
      <button className="eye" aria-label={l.off ? 'Show this layer' : 'Hide this layer'} title={l.off ? 'Show (H)' : 'Hide (H)'} onClick={() => set({ [key]: list.map((x, j) => j === k ? { ...x, off: !x.off } : x) })}><Icon name={l.off ? 'hide' : 'eye'} /></button>
    </div>)}
      <div className="sub add" role="treeitem" aria-selected={step === what && !!sub.adding}><button onClick={() => go(what, { adding: true })}><Icon name="plus" />Add {what}</button></div></>
  }
  /** Hides or shows the layer open in the properties panel. */
  const hideAt = () => { const what = step === 'deform' ? 'deforms' : step === 'texture' ? 'textures' : null; if (!what) return; const list = m[what], k = Math.min(sub.at ?? 0, list.length - 1); if (k < 0 || sub.adding) return; set({ [what]: list.map((x, j) => j === k ? { ...x, off: !x.off } : x) }); say(`${list[k].off ? 'Showing' : 'Hiding'} that layer.`) }
  const used = [...new Set([P.a, ...(P.mode === 'solid' ? [] : [P.b]), ...(P.accent.mode === 'solid' ? [] : [P.accent.c])])]
  const summary: Record<Step, string> = {
    design: BY_LABEL.has(m.name) ? kind.label : `${kind.label}, your own`, shape: `${Math.round(m.width)} × ${Math.round(m.height)} mm`, deform: m.deforms.length ? `${m.deforms.filter(l => !l.off).length} of ${m.deforms.length} on` : 'None',
    texture: m.textures.length ? `${m.textures.filter(l => !l.off).length} of ${m.textures.length} on` : 'None', colour: PAINTS[P.mode], plinth: m.plinth.on ? `${{ 0: 'Round', 4: 'Square', 6: 'Six sides', 8: 'Eight sides' }[m.plinth.sides] ?? `${m.plinth.sides} sides`}, ${m.plinth.height} mm` : 'Off',
    lamp: LAMP_KINDS.find(k => k.id === m.lamp.kind)!.label, remix: 'Remix and blend', save: '3MF with colours, STL',
  }
  const tris = Math.round(mesh.tri.length / 3)

  return <div className={`app solid tree ${photo ? 'open photo right' : step ? 'open right' : ''}`} style={{ '--k': size } as CSSProperties}>
    <div className="stage" ref={host} aria-label="3D view of the piece" role="img" />
    {render.picture}
    {fail && <p className="broken">{fail}</p>}
    {menu && <div className="veil" onClick={() => setMenu('')} />}
    <header inert={render.busy}>
      <h1>Weavex</h1>
      <Part now="stlnex" onPart={onPart} />
      <div className="menus" role="menubar" aria-label="Menu">{(['File', 'Edit', 'View'] as const).map(w => <div key={w}>
        <button role="menuitem" aria-haspopup="menu" aria-expanded={menu === w} onClick={() => setMenu(menu === w ? '' : w)} onPointerEnter={e => { if (menu && e.pointerType === 'mouse') setMenu(w) }}>{w}</button>
        {menu === w && <div className="menu" role="menu" aria-label={w}>
          {w === 'File' && <><Item icon="design" onClick={pick(() => go('design'))}>Open from the library</Item><Item icon="heart" keys={`${MOD}S`} onClick={pick(keep)}>Keep in My designs</Item><Item icon="save" keys={`${MOD}E`} onClick={pick(() => go('save'))}>Export…</Item><hr />
            <Item icon="save" disabled={!!busy} onClick={pick(() => save('3mf'))}>Export 3MF with colours</Item><Item icon="save" disabled={!!busy} onClick={pick(() => save('stl'))}>Export STL</Item></>}
          {w === 'Edit' && <><Item icon="undo" keys={`${MOD}Z`} disabled={!past.length} onClick={pick(undo)}>Undo</Item><Item icon="redo" keys={`${MOD}Y`} disabled={!ahead.length} onClick={pick(redo)}>Redo</Item><hr />
            <Item icon="plus" keys="D" onClick={pick(() => go('deform', { adding: true }))}>Add a deform</Item><Item icon="plus" keys="T" onClick={pick(() => go('texture', { adding: true }))}>Add a texture</Item><Item icon="hide" keys="H" disabled={!(step === 'deform' || step === 'texture')} onClick={pick(hideAt)}>Hide or show this layer</Item><hr />
            <Item icon="dice" keys="R" disabled={!(step && step in PARTS)} onClick={pick(roll)}>{step && step in PARTS ? `Surprise me: ${tab![1].toLowerCase()}` : 'Surprise me'}</Item><Item icon="shuffle" onClick={pick(() => go('remix'))}>Variations</Item></>}
          {w === 'View' && <><div className="sides">{SIDES.map(([v, label], i) => <button key={v} role="menuitem" title={`${label} (${i + 1})`} onClick={pick(() => view.current?.look(v))}>{label}</button>)}</div>
            {DISPLAYS.map(([d, label, icon, key]) => <Item key={d} icon={icon} keys={key} onClick={pick(() => setShown(d))}>{label}{shown === d ? ' ✓' : ''}</Item>)}<hr />
            <Item icon={step ? 'close' : 'tune'} onClick={pick(() => setStep(step ? null : 'shape'))}>{step ? 'Hide properties' : 'Show properties'}</Item>
            <div className="scale" role="group" aria-label="Interface size"><span>Interface size</span>
              <button aria-label="Smaller interface" disabled={size === sizes[0]} onClick={() => setSize(sizes[sizes.indexOf(size) - 1])}>−</button><button aria-label="Normal size" onClick={() => setSize(1)}>{Math.round(size * 100)}%</button><button aria-label="Larger interface" disabled={size === sizes[sizes.length - 1]} onClick={() => setSize(sizes[sizes.indexOf(size) + 1])}>+</button></div></>}
        </div>}</div>)}</div>
      <input id="design-name" aria-label="Design name" value={m.name} maxLength={60} size={Math.max(6, m.name.length)} onChange={e => set({ name: e.target.value })} />
      <nav aria-label="Design">
        <button aria-label="Undo" title={`Undo (${MOD}Z)`} disabled={!past.length} onClick={undo}><Icon name="undo" /></button>
        <button aria-label="Redo" title={`Redo (${MOD}Y)`} disabled={!ahead.length} onClick={redo}><Icon name="redo" /></button>
        <button aria-label="Keep in My designs" title="Keep in My designs" onClick={keep}><Icon name="heart" /></button>
        <button className="go" aria-pressed={step === 'save' && !photo} disabled={!!busy} onClick={() => { if (photo) render.setOn(false); go('save') }}><Icon name="save" /><span>Export</span></button>
        <RenderButton render={render} disabled={!!busy} />
      </nav>
    </header>
    {render.panel}

    {!photo && <div className="viewbar" role="toolbar" aria-label="View">
      <div className="seg" role="group" aria-label="Look from">{SIDES.map(([v, label], i) => <button key={v} title={`${label} view (${i + 1})`} onClick={() => view.current?.look(v)}>{v === 'home' ? <Icon name="cube" /> : null}{label}</button>)}</div>
      <div className="seg" role="group" aria-label="Show as">{DISPLAYS.map(([d, label, icon]) => <button key={d} aria-pressed={shown === d} aria-label={label} title={`${label} (${DISPLAYS.find(x => x[0] === d)![3]})`} onClick={() => setShown(d)}><Icon name={icon} /><span>{label === 'Overhang check' ? 'Overhang' : label}</span></button>)}</div>
    </div>}
    {!photo && shown === 'slope' && <p className="legend"><i className="ok" />Up to 45°<i className="near" />45–55°<i className="over" />Needs support</p>}

    {!photo && <button className="status" onClick={() => go('save')}>
      {busy ? <span>{busy}</span> : <><span>{mesh.box.map(x => Math.round(x)).join(' × ')} mm</span><span>{grams} g PLA</span><span>{tris.toLocaleString()} triangles</span><span className="ok">No supports</span>{mesh.logo && <span className="ok">Logo under</span>}</>}</button>}

    {!photo && tab && <aside data-step={step} aria-label={tab[1]}>
      <div className="head"><Icon name={tab[2]} /><h2>{tab[1]}<small>{summary[step!]}</small></h2>
        {step && step in PARTS && <button aria-label={`Surprise me: ${tab[1].toLowerCase()}`} title="Surprise me" onClick={roll}><Icon name="dice" /></button>}
        <button aria-label="Close" title="Close" onClick={() => setStep(null)}><Icon name="close" /></button></div>

      {step === 'design' && <Tabs label="Which designs" value={mine ? 'mine' : 'ready'} onPick={v => setMine(v === 'mine')} options={[{ id: 'ready', icon: 'design', label: `Ready (${LOOKS.length})` }, { id: 'mine', icon: 'heart', label: `Mine (${own.length})` }]} />}
      {step === 'design' && mine && <Pages>
        <button className="soft" onClick={keep}><Icon name="plus" />Keep this design</button>
        <small>{KEPT_IN[shelf.place]}</small>
        {!!own.length && <ul className="mine">{own.map(x => <li key={x.id}>
          <button onClick={() => open(x.model)}><SolidThumb m={x.model} /><span>{x.name}<small>{new Date(x.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</small></span></button>
          <button className={sure === x.id ? 'sure' : ''} aria-label={sure === x.id ? `Tap again to remove ${x.name}` : `Remove ${x.name}`} onBlur={() => setSure('')} onClick={() => { if (sure !== x.id) return setSure(x.id); setSure(''); attempt(async () => { await dropDesign(x.id); return `${x.name} is removed.` }) }}>{sure === x.id ? 'Remove?' : <Icon name="bin" />}</button></li>)}</ul>}
      </Pages>}
      {step === 'design' && !mine && <>
        <div className="kinds" style={{ gridTemplateColumns: 'repeat(3,1fr)' }} role="group" aria-label="What you are making">{KINDS.map(k => <button key={k.id} aria-pressed={!made && k.id === m.kind} onClick={() => { setMade(false); if (k.id !== m.kind) { const first = LOOKS.find(l => l.model.kind === k.id && !l.by); if (first) open(first.model); else set({ kind: k.id }) } }}>{k.label}</button>)}
          <button aria-pressed={made} onClick={() => setMade(true)}>Creators</button></div>
        <Gallery key={made ? 'creators' : m.kind} find dense all={made ? 'All creators' : `All ${kind.label.toLowerCase()}`} label="Ready designs" value={BY_LABEL.has(m.name) ? m.name : null} groups={groups}
          options={id => ({ label: id, art: <SolidThumb m={BY_LABEL.get(id)!.model} /> })} onPick={id => open(BY_LABEL.get(id)!.model)} />
      </>}

      {step === 'remix' && <RemixStep m={m} set={set} own={own} />}
      {step === 'shape' && <ShapeStep key={`shape ${sub.n}`} m={m} set={set} start={sub.tab} />}
      {step === 'plinth' && <ShapeStep key={`plinth ${sub.n}`} m={m} set={set} start="rim" />}
      {step === 'lamp' && <Pages>
        <Title icon="sun">Lamp</Title>
        <LampFields l={m.lamp} set={x => set({ lamp: { ...m.lamp, ...x } })} crowns={false} />
        {fit && <ul className="notes">{fit.say.length ? fit.say.map(t => <li key={t} className="stop">{t}</li>) : <li role="status">{`Foot plate ${Math.round(fit.plate)} mm. The bulb keeps ${Math.floor(fit.bulbRoom)} mm of air.`}</li>}</ul>}
        {stands && <button className="soft" disabled={!!busy} onClick={saveFit}><Icon name="save" />Export fit test</button>}
      </Pages>}
      {step === 'deform' && <LayerStep key={`deform ${sub.n}`} what="deform" m={m} set={set} say={say} start={sub.at} adding={sub.adding} />}
      {step === 'texture' && <LayerStep key={`texture ${sub.n}`} what="texture" m={m} set={set} say={say} start={sub.at} adding={sub.adding} />}
      {step === 'colour' && <ColourStep m={m} set={set} />}

      {step === 'save' && <Pages>
        <Title icon="save">Files for your slicer</Title>
        <button className="main" disabled={!!busy} onClick={() => save('3mf')}><Icon name="save" />{busy || 'Export 3MF with colours'}</button>
        <button className="soft" disabled={!!busy} onClick={() => save('stl')}><Icon name="save" />Export STL, one colour</button>
        <ul className="notes">
          <li>{mesh.box.map(x => Math.round(x)).join(' × ')} mm, about {grams} g of PLA. {m.wall === 'skin' ? 'Slice it with spiral vase mode on.' : `A solid wall ${m.thick} mm thick: slice with at least ${Math.ceil(m.thick / 0.45)} walls and no infill needed.`}</li>
          <li>Nothing looks down more steeply than 55°, so it needs no supports.{mesh.holes ? ' Holes are pointed on top or small enough to bridge.' : ''}</li>
          {m.cover && m.wall === 'solid' && m.kind !== 'shade' && <li>Closed on top: inside, the hollow ends in a point no flatter than 50° under the lid, so the lid prints without supports.</li>}
          {m.plinth.on && m.kind !== 'shade' && <li>The plinth is a second object in the 3MF, and a second STL file.</li>}
          {[...m.deforms, ...m.textures].some(l => l.off) && <li>Hidden layers are left out of the files.</li>}
          {mesh.flipped && !stands && <li>It prints upside down, standing on the flange for the lamp holder.</li>}
          {stands && <li>{m.lamp.parts > 1 ? `The shade is cut into ${m.lamp.parts} parts, each printed upside down, joined by split sleeves that spring out inside both parts. ` : ''}The foot plate is a separate object, with the Nexify logo under it.</li>}
          <li>{mesh.logo ? 'The Nexify logo is sunk 0.6 mm into the underside.' : 'There is no flat underside here for the Nexify logo.'}</li>
          <li>The 3MF opens painted in Bambu Studio (checked), Orca Slicer and PrusaSlicer, with filament {[...new Set([P.a, ...(P.mode === "solid" ? [] : [P.b]), P.inside, ...(P.accent.mode === "solid" ? [] : [P.accent.c])].filter(x => x >= 0))].map(x => x + 1).join(', ')} in use.</li>
        </ul>
      </Pages>}
    </aside>}

    {!photo && <footer role="tree" aria-label="Model">
      {STEPS.filter(([id]) => (id !== 'plinth' || m.kind !== 'shade') && (id !== 'lamp' || m.kind === 'shade')).map(([id, label, icon]) => { const kids = id === 'shape' || id === 'deform' || id === 'texture', open = kids && !folded.includes(id); return <div key={id} className={`node ${id === 'remix' ? 'tool' : ''} ${kids ? 'kids' : ''}`} aria-expanded={kids ? open : undefined}>
        {solidChanged(id, m, origin) && <button className="restore" aria-label={`Restore ${label}`} title={`Restore ${label} as it was opened`} onClick={() => { set(solidRestored(id, m, origin)); say(`${label} is as it was opened. Undo brings your change back.`) }}><Icon name="reset" /></button>}
        {kids && <button className="twist" aria-label={open ? `Fold ${label}` : `Unfold ${label}`} title={open ? 'Fold' : 'Unfold'} onClick={() => fold(id)}><Icon name="down" /></button>}
        <button data-step={id} role="treeitem" aria-selected={id === step && sub.at === undefined && !sub.adding && (id !== 'shape' || !sub.tab)} aria-pressed={id === step} onClick={() => go(id)}>
          <Icon name={icon} /><span>{label}<small>{id === 'colour' ? <>{used.map(i => <i key={i} className="dot" style={{ background: P.colors[i] }} />)}{summary.colour}</> : summary[id]}</small></span></button>
        {open && id === 'shape' && (['form', 'turn', 'rim'] as const).map(t => <div key={t} className="sub" role="treeitem" aria-selected={step === 'shape' && sub.tab === t}>
          <button onClick={() => go('shape', { tab: t })}>{{ form: 'Form', turn: 'Bend and twist', rim: 'Rim and wall' }[t]}<small>{t === 'form' ? SECTIONS[m.section.type] : t === 'turn' ? `${Math.round(m.twist)}°` : m.cover ? 'Covered' : 'Open'}</small></button></div>)}
        {open && id === 'deform' && layer('deform')}
        {open && id === 'texture' && layer('texture')}
      </div> })}
    </footer>}
    <p className="toast" role="status">{toast}</p>
  </div>
}

/** Which part of Weavex is open: Gcodnex writes G-code itself, Stlnex saves models for a slicer. */
export const Part = ({ now, onPart }: { now: 'gcodnex' | 'stlnex'; onPart: () => void }) =>
  <div className="part" role="group" aria-label="Part of Weavex">
    <button aria-pressed={now === 'gcodnex'} onClick={() => now !== 'gcodnex' && onPart()}>Gcodnex</button>
    <button aria-pressed={now === 'stlnex'} onClick={() => now !== 'stlnex' && onPart()}>Stlnex</button>
  </div>

