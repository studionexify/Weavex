import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { type Material, REELS, labelOf } from '../engine/materials.ts'
import { heatOn } from '../engine/printers.ts'
import { clamp } from '../engine/clamp.ts'
import { boxed, save, saveText } from '../save.ts'
import { Choice, Dye, Icon, Pick, Slider, Tabs, Title, Toggle } from '../ui/controls.tsx'
import { BedView } from './bed.ts'
import type { Pack, Version } from './pack.ts'
import { HEAT, PRINTERS } from './printers.ts'
import { type Suited, mixes, nameOf, plan, room, typeAt } from './stitch.ts'
import type { Answer, Ask } from './worker.ts'
import Engine from './worker.ts?worker&inline'
import '../style.css'
import './stitcher.css'

type Want<K> = K extends Ask['kind'] ? Omit<Extract<Ask, { kind: K }>, 'id'> : never
const KEEP = 'nexify-stitcher-printer', remembered = () => { try { return localStorage.getItem(KEEP) } catch { return null } }
const clock = (s: number) => { const m = Math.round(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min` }, uniq = <T,>(a: T[]) => [...new Set(a)]
const heatOf = (id: string, m: Material) => { const { nozzle, bed } = heatOn(PRINTERS.find(p => p.id === id)!.heat, m); return { nozzle, bed } }

function useEngine() {
  const jobs = useRef(new Map<number, { ok: (a: any) => void; no: (e: Error) => void }>()), worker = useRef<Worker>(null)
  useEffect(() => {
    const w = new Engine(), all = jobs.current; worker.current = w
    w.onmessage = (e: MessageEvent<Answer>) => { const j = all.get(e.data.id); all.delete(e.data.id); e.data.kind === 'error' ? j?.no(new Error(e.data.message)) : j?.ok(e.data) }
    w.onerror = () => { for (const j of all.values()) j.no(new Error('Something stopped. Reload the page and import the package again.')); all.clear() }
    return () => w.terminate()
  }, [])
  return useCallback(<K extends Ask['kind']>(q: Want<K> & { kind: K }) => new Promise<Extract<Answer, { kind: K }>>((ok, no) => { const id = Math.random(); jobs.current.set(id, { ok, no }); worker.current!.postMessage({ ...q, id }) }), [])
}

function App() {
  const ask = useEngine()
  const [pack, setPack] = useState<Pack | null>(null), [v, setV] = useState<Version | null>(null), [made, setMade] = useState<{ v: Version; now: Suited; full: number; colours: number[] } | null>(null)
  const [printerId, setPrinterId] = useState(() => PRINTERS.find(p => p.id === remembered())?.id ?? 'a1'), printer = PRINTERS.find(p => p.id === printerId)!
  const [material, setMaterial] = useState<Material>('PLA'), [heat, setHeat] = useState(() => heatOf(printerId, 'PLA'))
  const [at, setAt] = useState([0, 1, 2, 3]), [loaded, setLoaded] = useState(['#ffffff', '#ffffff', '#ffffff', '#ffffff']), [types, setTypes] = useState<(Material | null)[]>([null, null, null, null]), [one, setOne] = useState(false), [want, setWant] = useState<[number, number]>([0, 0])
  const [tab, setTab] = useState<'design' | 'colour' | 'set'>('design'), [moving, setMoving] = useState(false), [upto, setUpto] = useState(1), [busy, setBusy] = useState(''), [toast, say] = useState(''), [over, setOver] = useState(false), [life, setLife] = useState(0)
  const host = useRef<HTMLDivElement>(null), view = useRef<BedView>(null), file = useRef<HTMLInputElement>(null)

  useEffect(() => { if (toast) { const t = setTimeout(() => say(''), 6000); return () => clearTimeout(t) } }, [toast])
  useEffect(() => {
    let b: BedView; try { b = new BedView(host.current!) } catch { say('This browser cannot show 3D. Turn on hardware acceleration, or use another browser.'); return }
    view.current = b; b.onLost = () => { if (life < 5) setTimeout(() => setLife(life + 1), 500 * (life + 1)); else say('The 3D view stopped. You can still export.') }
    const theme = () => b.setTheme(getComputedStyle(document.documentElement)), q = matchMedia('(prefers-color-scheme: dark)'), mo = new MutationObserver(theme)
    theme(); q.addEventListener('change', theme); mo.observe(document.documentElement, { attributeFilter: ['data-theme'] })
    return () => { q.removeEventListener('change', theme); mo.disconnect(); b.dispose(); view.current = null }
  }, [life])

  // by hand, more than a few changes are too many, so such a design prints in one colour there
  const forced = !printer.multi && !!made && made.full > 12, solo = one || forced, colours = made?.colours ?? [], first = colours[0] ?? 0, places = useMemo(() => solo ? at.map(() => at[first]) : at, [solo, first, at])
  useEffect(() => {
    if (!v) return
    let on = true; setBusy(b => b || 'Loading…')
    ask({ kind: 'path', file: v.file, at: places, multi: printer.multi }).then(a => { if (on) { setMade({ v, now: a.now, full: a.full, colours: a.colours }); setBusy(b => b === 'Loading…' ? '' : b) } }, e => { if (on) { say(e.message); setBusy('') } })
    return () => { on = false }
  }, [v, places, printer.multi, ask])

  const fits = made && room(made.v, made.now, printer), shift = useMemo((): [number, number] => fits ? [clamp(want[0], fits[0], fits[1]), clamp(want[1], fits[2], fits[3])] : [0, 0], [want, fits?.[0], fits?.[2], fits?.[3], !fits])
  const choice = { printer, material, ...heat, at: places, loaded, types, shift }, p = made && pack && made.v === v ? plan(pack, made.v, made.now, choice) : null
  useEffect(() => { view.current?.setPrinter(printer) }, [printer, life])
  useEffect(() => { if (made) view.current?.setPath(made.now, made.v) }, [made, life])
  useEffect(() => { view.current?.setColors([0, 1, 2, 3].map(i => loaded[places[i]])) }, [loaded, places, life])
  useEffect(() => { view.current?.place(shift) }, [shift, life, made])
  useEffect(() => { view.current?.setMoving(moving) }, [moving, life])
  useEffect(() => { view.current?.show(upto) }, [upto, life])
  useEffect(() => { if (view.current) view.current.onMove = (x, y) => setWant([Math.round(x), Math.round(y)]) }, [life])

  const load = async (f?: File) => {
    if (!f) return
    setBusy('Opening…')
    try {
      if (f.size > 300e6) throw new Error('This file is too big to be a design package.')
      const { pack } = await ask({ kind: 'open', zip: new Uint8Array(await f.arrayBuffer()) }), first = pack.versions.find(x => x.tip === 0.4) ?? pack.versions[0], m = first.materials.includes(material) ? material : first.materials[0]
      setMade(null); setPack(pack); setV(first); setMaterial(m); setHeat(heatOf(printerId, m)); setLoaded(pack.colors); setAt([0, 1, 2, 3]); setTypes([null, null, null, null]); setOne(false); setWant([0, 0]); setUpto(1); setTab('design')
    } catch (e) { say((e as Error).message) }
    setBusy('')
  }
  /** The version that has this, and is otherwise as close as can be to the one in use. */
  const pick = (x: Partial<Version>, m?: Material) => {
    const has = (o: Version, k: keyof Version) => o[k] === (x[k] ?? v![k]), keys: (keyof Version)[] = ['part', 'tall', 'tip', 'lh'], best = pack!.versions.filter(o => Object.keys(x).every(k => has(o, k as keyof Version)) && (!m || o.materials.includes(m))).sort((a, b) => score(b) - score(a))[0]
    function score(o: Version) { return keys.reduce((s, k, i) => s + (has(o, k) ? 2 ** (4 - i) : 0), 0) - Math.abs(o.lh / o.tip - v!.lh / v!.tip) }
    if (best) { setV(best); if (m) use(m); else if (!best.materials.includes(material)) use(best.materials[0]) }
  }
  const use = (m: Material, id = printerId) => { setMaterial(m); setTypes([null, null, null, null]); setHeat(heatOf(id, m)) }
  const toPrinter = (id: string) => { setPrinterId(id); try { localStorage.setItem(KEEP, id) } catch { /* only a convenience */ } setHeat(heatOf(id, material)) }
  /** Puts a colour in another place. It takes its filament along, unless another colour is printing from there. */
  const move = (i: number, to: number) => { const others = solo ? [] : colours.filter(k => k !== i); if (!others.some(k => at[k] === to)) { const along = <T,>(a: T[]) => a.map((c, k) => (k === to ? a[at[i]] : k === at[i] && !others.some(o => at[o] === k) ? a[to] : c)); setLoaded(along(loaded)); setTypes(along(types)) } setAt(at.map((a, k) => (k === i ? to : a === to && !others.includes(k) ? at[i] : a))) }
  const out = async () => {
    setBusy('Stitching…')
    try {
      const picture = printer.flavor === 'bambu' ? await view.current?.photo() ?? null : null, { printer: _, ...rest } = choice, a = await ask({ kind: 'save', version: v!, choice: { ...rest, printer: printerId }, picture })
      if (await (typeof a.data === 'string' ? saveText(a.name, a.data) : save(a.name, new Blob([a.data as BlobPart]))) !== false) say(boxed && typeof a.data === 'string' ? 'Saved. Unzip it to get the .gcode file.' : 'Saved.')
    } catch (e) { say((e as Error).message) }
    setBusy('')
  }

  const L = made?.now.path.layerTop.length ?? 0, layer = Math.max(1, Math.round(upto * L)), all = pack?.versions ?? [], parts = uniq(all.map(x => x.part)), sizes = uniq(all.map(x => x.tall)).sort((a, b) => a - b), tips = uniq(all.map(x => x.tip)).sort(), heights = uniq(all.filter(x => x.tip === v?.tip).map(x => x.lh)).sort()
  const place = !printer.multi ? 'Filament' : printer.flavor === 'bambu' ? 'AMS slot' : 'Toolhead', limit = HEAT[material], usual = heatOf(printerId, material)

  return <div className={`app stitcher ${pack ? 'open' : ''}`} data-step="shape" onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={e => { if (e.currentTarget === e.target || !e.relatedTarget) setOver(false) }} onDrop={e => { e.preventDefault(); setOver(false); load(e.dataTransfer.files[0]) }}>
    <div className="stage" ref={host} role="img" aria-label="The piece on the bed of the printer" />
    <header><h1><span>Nexify</span> Stitcher</h1>{pack && <strong className="name">{pack.name}</strong>}
      <nav>{pack && <button className="import" onClick={() => file.current!.click()} disabled={!!busy}><Icon name="open" /><span>Import</span></button>}</nav>
      <input ref={file} type="file" accept=".zip,application/zip,application/x-zip-compressed" hidden onChange={e => { load(e.target.files?.[0]); e.target.value = '' }} /></header>
    {!pack && <div className={`welcome ${over ? 'over' : ''}`}><Icon name="open" /><h2>Import a design package</h2><p>The .zip file, as you downloaded it</p><button className="main" disabled={!!busy} onClick={() => file.current!.click()}>{busy || 'Choose file'}</button></div>}
    {pack && over && <div className="welcome over"><Icon name="open" /><h2>Drop to import</h2></div>}
    {pack && v && <>
      <aside aria-label="Print settings">
        <Tabs label="Settings" value={tab} onPick={setTab} options={[{ id: 'design', icon: 'design', label: 'Design' }, { id: 'colour', icon: 'colour', label: 'Colours' }, { id: 'set', icon: 'tune', label: 'Printing' }]} />
        <div className="body">
          {tab === 'design' && <>
            <label className="pick printer"><span className="cap">Printer</span><span><select value={printerId} onChange={e => toPrinter(e.target.value)}>{uniq(PRINTERS.map(x => x.group)).map(g => <optgroup key={g} label={g}>{PRINTERS.filter(x => x.group === g).map(x => <option key={x.id} value={x.id}>{x.name}{x.tested ? '' : ' (not tested yet)'}</option>)}</optgroup>)}</select><Icon name="down" /></span></label>
            {parts.length > 1 && <Row title="Part"><Choice label="Part" value={v.part} options={parts.map(id => ({ id, label: id }))} onPick={part => pick({ part })} /></Row>}
            <Row title="Nozzle"><Choice label="Nozzle" value={String(v.tip)} options={tips.map(t => ({ id: String(t), label: `${t} mm` }))} onPick={t => pick({ tip: +t })} /></Row>
            <Row title="Layer height"><Choice label="Layer height" value={String(v.lh)} options={heights.map(t => ({ id: String(t), label: `${t} mm` }))} onPick={t => pick({ tip: v.tip, lh: +t })} /></Row>
            <Row title="Size"><Choice label="Size" value={String(v.tall)} options={sizes.map(t => ({ id: String(t), label: `${t} × ${all.find(x => x.tall === t)!.wide} mm` }))} onPick={t => pick({ tall: +t })} /></Row>
            <Row title="Material"><Choice label="Material" value={material} options={REELS.filter(r => all.some(x => x.materials.includes(r.id)))} onPick={m => (v.materials.includes(m) ? use(m) : pick({}, m))} /></Row></>}
          {tab === 'colour' && <>
            {!forced && colours.length > 1 && <Toggle label="Print in one colour" on={one} onChange={setOne} />}
            <div className="paints">{(solo ? [first] : colours).map(i => { const spot = places[i], g = p?.grams[places.indexOf(spot)] ?? 0; return <div key={i} role="group" aria-label={`Colour ${i + 1}`}>
              <Dye label={`Colour ${i + 1}`} value={loaded[spot]} onChange={c => setLoaded(loaded.map((x, k) => (k === spot ? c : x)))} /><b>Colour {i + 1}<small>{g < 10 ? g.toFixed(1) : Math.round(g)} g</small></b>
              {printer.multi && <Pick bare label={`Colour ${i + 1} prints from`} value={String(at[i])} options={[0, 1, 2, 3].map(k => ({ id: String(k), label: `${place} ${k + 1}` }))} onPick={k => move(i, +k)} />}
              {printer.multi && mixes(v, material).length > 1 && <Pick bare label={`Colour ${i + 1} filament`} value={typeAt(v, choice, spot)} options={mixes(v, material).map(id => ({ id, label: labelOf(id) }))} onPick={m => setTypes(types.map((x, k) => (k === spot ? m : x)))} />}</div> })}</div></>}
          {tab === 'set' && <>
            <Title icon="heat">Temperature</Title>
            <div className="sliders"><Slider label="Nozzle" value={heat.nozzle} min={limit.nozzle[0]} max={limit.nozzle[1]} unit=" °C" home={usual.nozzle} onChange={nozzle => setHeat({ ...heat, nozzle })} />
            <Slider label="Bed" value={heat.bed} min={limit.bed[0]} max={limit.bed[1]} unit=" °C" home={usual.bed} onChange={bed => setHeat({ ...heat, bed })} /></div>
            {fits && <><Title icon="move">Position</Title>
              <div className="sliders"><Slider label="Left to right" value={Math.round(shift[0])} min={-Math.floor(fits[1])} max={Math.floor(fits[1])} unit=" mm" home={0} onChange={x => setWant([x, shift[1]])} />
              <Slider label="Front to back" value={Math.round(shift[1])} min={Math.ceil(fits[2])} max={Math.floor(fits[3])} unit=" mm" home={0} onChange={y => setWant([shift[0], y])} /></div></>}
            <div className="row"><button className="soft" aria-pressed={moving} onClick={() => { setMoving(!moving); if (!moving) view.current?.view('top') }}><Icon name="move" />Drag on the bed</button><button className="soft" onClick={() => setWant([0, 0])}><Icon name="reset" />Centre</button></div></>}
        </div>
        <div className="walk out">
          {p?.stops.length ? <ul className="notes">{p.stops.map(s => <li key={s} className="stop">{s}</li>)}</ul>
            : <dl>{p && <><div><dt>Time, roughly</dt><dd>{clock(p.path.stats.seconds)}</dd></div><div><dt>Filament</dt><dd>{Math.round(p.grams.reduce((a, b) => a + b))} g</dd></div><div><dt>Colour changes</dt><dd>{p.changes}<i>{p.changes === 1 ? ' change' : ' changes'}</i></dd></div></>}</dl>}
          <button className="main" disabled={!p || !!p.stops.length || !!busy} onClick={out}><Icon name="save" />{busy || 'Export G-code'}</button>
          <small className="filename">{nameOf(pack, v, choice, made?.now.used ?? [])}</small></div>
      </aside>
      <div className="rail"><button onClick={() => view.current?.view('home')} aria-label="Whole bed" title="Whole bed"><Icon name="above" /></button><button onClick={() => view.current?.view('piece')} aria-label="Close up" title="Close up"><Icon name="find" /></button><button onClick={() => view.current?.view('top')}>Top</button><button onClick={() => view.current?.view('side')}>Side</button>
        <input type="range" min={0} max={1} step={L ? 1 / L : 0.01} value={upto} aria-label="Layers shown" aria-valuetext={`Layer ${layer} of ${L}`} onChange={e => setUpto(+e.target.value)} /><output>{layer}</output></div></>}
    <div className="toast" role="status">{toast}</div>
  </div>
}
const Row = ({ title, children }: { title: string; children: ReactNode }) => <div className="opt"><span className="cap">{title}</span>{children}</div>

document.title = 'Nexify Stitcher'
createRoot(document.getElementById('root')!).render(<App />)
