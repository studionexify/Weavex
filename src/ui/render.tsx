// Render, for Gcodnex and Stlnex alike: the settings, the shots and the pictures. Each only says what its piece is called.
import { type RefObject, useEffect, useRef, useState } from 'react'
import { savePicture } from '../export.ts'
import type { Stage } from '../stage.ts'
import { TOUCH } from '../strand.ts'
import { BACKDROPS, FINISHES, FRAMES, LIGHTS, type Look, PAPERS, QUALITY, SHOTS, type Shot, SIZES, STUDIOS, TABLES, freshLook } from '../studio.ts'
import { Choice, Icon, More, Pages, Pick, Slider, Title, Toggle, Dye } from './bits.tsx'
import { Tabs } from './controls.tsx'

const list = <T extends string>(all: Record<T, { label: string }>) => (Object.keys(all) as T[]).map(id => ({ id, label: all[id].label }))
const names = <T extends string>(all: Record<T, string>) => (Object.keys(all) as T[]).map(id => ({ id, label: all[id] }))

function RenderStep({ look, set, aim, busy, done, onShoot, onStop, ready, onSave, onBack }: {
  look: Look; set: (x: Partial<Look>) => void; aim: (s: Shot) => void;
  busy: boolean; done: number; onShoot: (solid: boolean) => void; onStop: () => void; /** A finished picture is on show. */ ready: boolean; onSave: () => void; onBack: () => void
}) {
  const [tab, setTab] = useState<'studio' | 'shots'>('studio')
  if (busy) return <div className="stack" role="status"><p>Rendering</p>
    <progress aria-label="Rendering" value={done} max={1} /><p><b>{Math.round(done * 100)}%</b></p>
    <button className="soft" onClick={onStop}><Icon name="close" />Stop</button></div>
  if (ready) return <div className="stack"><p role="status">Picture ready</p>
    <button className="main" onClick={onSave}><Icon name="save" />Save image</button>
    <button className="soft" onClick={onBack}><Icon name="undo" />Change the scene</button></div>
  const shots = look.shots, at = Math.min(look.at, shots.length - 1), s = shots[at], chosen = shots.filter(x => x.on).length
  const put = (i: number, x: Partial<Shot>) => { const next = shots.map((y, j) => (j === i ? { ...y, on: true, ...x } : y)); set({ shots: next }); if (i === at && !('on' in x && Object.keys(x).length === 1)) aim(next[i]) }
  const go = (i: number) => { set({ at: i }); aim(shots[i]) }
  return <>
    <Tabs label="Scene or shots" value={tab} onPick={t => { setTab(t); if (t === 'shots') aim(s) }} options={[{ id: 'studio', icon: 'sun', label: 'Studio' }, { id: 'shots', icon: 'camera', label: `Shots (${chosen})` }]} />
    {tab === 'studio' ? <Pages>
      <div className="studios" role="group" aria-label="Studio">
        {Object.entries(STUDIOS).map(([id, x]) => <button key={id} aria-pressed={look.studio === id} style={{ '--c': x.backdrop } as any}
          onClick={() => set({ studio: id, light: x.light, backdrop: x.backdrop, table: x.table, paper: x.paper, bright: x.bright ?? 1, turn: x.turn ?? 0 })}><i className={`paper-${x.paper}`} /><span>{x.label}</span></button>)}
      </div>
      <More groups={[
        { id: 'light', icon: 'sun', label: 'Light', hint: 'Kind, brightness, direction, focus', now: LIGHTS[look.light].label, body: <>
          <Choice label="Light" value={look.light} onPick={light => set({ light })} options={list(LIGHTS)} />
          <Slider label="Brightness" value={look.bright} min={0.4} max={2} step={0.05} scale={100} unit="%" home={1} onChange={bright => set({ bright })} />
          <Slider label="Turn the light" value={look.turn} min={-180} max={180} step={5} unit="°" home={0} onChange={turn => set({ turn })} />
          <Slider label="Lens blur" value={look.blur} min={0} max={1} step={0.05} scale={100} unit="%" home={0.2} onChange={blur => set({ blur })} /></> },
        { id: 'back', icon: 'picture', label: 'Backdrop', hint: 'Style and colour', now: PAPERS[look.paper], body: <>
          <Choice label="Backdrop style" value={look.paper} onPick={paper => set({ paper })} options={names(PAPERS)} />
          <div className="backs" role="group" aria-label="Backdrop colour">
            {BACKDROPS.map((c, i) => <button key={c} style={{ '--c': c } as any} aria-label={`Backdrop ${i + 1}`} aria-pressed={look.backdrop === c} onClick={() => set({ backdrop: c })} />)}
            <Dye label="Your own backdrop colour" className={`own ${BACKDROPS.includes(look.backdrop) ? '' : 'on'}`} value={look.backdrop} onChange={backdrop => set({ backdrop })} />
          </div></> },
        { id: 'table', icon: 'base', label: 'Table', hint: 'What the piece stands on', now: TABLES[look.table], body: <>
          <Choice label="Table" value={look.table} onPick={table => set({ table })} options={names(TABLES)} />
          <Toggle label="Shadow on the table" note="Also kept when there is no background" on={look.shadow} onChange={shadow => set({ shadow })} /></> },
        { id: 'finish', icon: 'brush', label: 'Plastic', hint: 'Matte, silk, glossy, sparkle', now: FINISHES[look.finish].label, body: <Choice label="Plastic" value={look.finish} onPick={finish => set({ finish })} options={list(FINISHES)} /> },
        { id: 'real', icon: 'vary', label: 'Print character', hint: 'Bumps, blobs and dull spots', now: `${Math.round(look.flaws * 100)}%`, body: <Slider label="Irregularities" value={look.flaws} min={0} max={1} step={0.05} scale={100} unit="%" home={0.5} onChange={flaws => set({ flaws })} /> },
        { id: 'size', icon: 'cut', label: 'Size and quality', hint: 'Shape, pixels, smoothness', now: `${SIZES[look.size]}, ${QUALITY[look.quality].label}`, body: <>
          <Choice label="Quality" value={look.quality} onPick={quality => set({ quality })} options={list(QUALITY)} />
          <Choice label="Shape" value={look.frame} onPick={frame => set({ frame })} options={(Object.keys(FRAMES) as (keyof typeof FRAMES)[]).map(id => ({ id, label: FRAMES[id][1] }))} />
          <Pick label="Longest side" value={String(look.size)} onPick={v => set({ size: Number(v) as Look['size'] })} options={Object.entries(SIZES).map(([id, label]) => ({ id, label: `${label}, ${id} pixels` }))} /></> },
      ]} /></Pages>
    : <Pages>
      <div className="shotlist" role="group" aria-label="Shots">
        {shots.map((x, i) => <div key={x.id} className={i === at ? 'on' : ''}>
          <button aria-pressed={i === at} onClick={() => go(i)}>{x.label}</button>
          <input type="checkbox" aria-label={`Render ${x.label}`} checked={x.on} onChange={e => put(i, { on: e.target.checked })} /></div>)}
      </div>
      <div className="choice" role="group" aria-label="Choose shots">
        <button onClick={() => set({ shots: shots.map(x => ({ ...x, on: true })) })}>All</button>
        <button onClick={() => set({ shots: shots.map(x => ({ ...x, on: false })) })}>None</button>
        <button onClick={() => put(at, { x: 0, y: 0, ...SHOTS.find(x => x.id === s.id)!, on: s.on })}>Reset</button>
      </div>
      <Title icon="camera">{s.label}</Title>
      <Slider label="Round the piece" value={s.az} min={-180} max={180} step={1} unit="°" onChange={az => put(at, { az })} />
      <Slider label="Camera height" value={s.el} min={1} max={88} step={1} unit="°" onChange={el => put(at, { el })} />
      <Slider label="Distance" value={s.zoom} min={0.12} max={2.5} step={0.01} scale={100} unit="%" onChange={zoom => put(at, { zoom })} />
      <Slider label="Aim at height" value={s.lift} min={0} max={1} step={0.01} scale={100} unit="%" onChange={lift => put(at, { lift })} />
      <Slider label="Lens" value={s.lens} min={10} max={70} step={1} unit="°" onChange={lens => put(at, { lens })} />
    </Pages>}
    <div className="shots">
      <button className="main" disabled={!chosen} onClick={() => onShoot(true)}><Icon name="camera" />{chosen > 1 ? `Render ${chosen} shots` : 'Render picture'}</button>
      <button className="soft" disabled={!chosen} onClick={() => onShoot(false)}><Icon name="cut" />No background</button>
    </div>
  </>
}

/** Phones start with a picture size that fits their memory. */
const startLook = (material: string): Look => ({ ...freshLook(material), ...(TOUCH && { size: 1080 }) })

/** Keeps a 3D view on the page. A phone may take the graphics away, from memory trouble or while another app is open: then the view is built again, by itself, and `life` goes up. */
export function useView<V extends Stage>(make: (host: HTMLElement) => V) {
  const host = useRef<HTMLDivElement>(null), view = useRef<V>(null), [life, setLife] = useState(0), tries = useRef(0), [fail, setFail] = useState('')
  useEffect(() => {
    let v: V
    const again = () => { tries.current++; const go = () => { if (document.hidden) return; document.removeEventListener('visibilitychange', go); setLife(n => n + 1) }; document.addEventListener('visibilitychange', go); setTimeout(go, 300 * tries.current ** 2) }
    try { v = view.current = make(host.current!) } catch {
      view.current = null
      if (life && tries.current < 6) again(); else setFail('This browser cannot show 3D. Turn on hardware acceleration, or try another browser.')
      return
    }
    v.onLost = () => { if (tries.current > 5) return setFail('The 3D view stopped. Reload the page; your design is kept.'); again() }
    const calm = setTimeout(() => { tries.current = 0 }, 20000)
    return () => { clearTimeout(calm); v.dispose() }
  }, [life]) // eslint-disable-line
  return { host, view, life, fail }
}

/** design: anything that is new whenever the piece changes. piece: its name, and the file name of its pictures. */
export function useRender({ view, life, design, piece, material = 'PLA', say }: { view: RefObject<Stage | null>; life: number; design: unknown; piece: () => { name: string; file: string }; material?: string; say: (s: string) => void }) {
  const [look, setLook] = useState<Look>(() => startLook(material)), [on, setOn] = useState(false), [busy, setBusy] = useState(false), [done, setDone] = useState(0)
  const [shot, setShot] = useState<{ url: string; picture: Blob; solid: boolean; of: { name: string; file: string } } | null>(null)
  useEffect(() => {
    if (life) setOn(false) // the graphics were lost: start light again
    const v = view.current; if (!v) return
    v.onProgress = setDone
    // the angle set by hand is the shot
    v.onAngle = x => setLook(l => ({ ...l, shots: l.shots.map((s, i) => (i === l.at ? { ...s, ...x, on: true } : s)) }))
  }, [life]) // eslint-disable-line
  useEffect(() => { try { view.current?.setStudio(on ? look : null) } catch (e) { setOn(false); say((e as Error).message) } }, [on, look, life]) // eslint-disable-line
  useEffect(() => () => { if (shot) URL.revokeObjectURL(shot.url) }, [shot])
  useEffect(() => setShot(null), [design, on]) // the picture shows a design as it was

  /** Every chosen shot in turn: one is shown to keep or not, more are each saved as soon as they are ready. */
  const shoot = async (solid: boolean) => {
    const v = view.current!, list = look.shots.filter(x => x.on), of = piece(), many = list.length > 1
    if (!list.length) return
    let saved = 0, failed = '', saving = Promise.resolve()
    setBusy(true); setDone(0)
    try {
      for (const [k, x] of list.entries()) {
        v.onProgress = f => setDone((k + f) / list.length); v.aim(x)
        const picture = await v.shoot(look.size, solid); if (!picture) break
        if (!many) { setShot({ url: URL.createObjectURL(picture), picture, solid, of }); break }
        // one save at a time, while the next picture is being made
        saving = saving.then(() => savePicture(of.file, picture, solid, `${String(k + 1).padStart(2, '0')}-${x.id}`)).then(ok => { if (ok) saved++ }, e => { failed = (e as Error).message })
      }
    } catch (e) { failed = e instanceof Error ? e.message : String(e) }
    v.onProgress = setDone; v.aim(look.shots[look.at]); setBusy(false)
    await saving; if (failed || (many && saved)) say(failed || `Saved ${saved} of ${list.length} pictures.`)
  }
  const keep = async () => { try { const file = await savePicture(shot!.of.file, shot!.picture, shot!.solid); if (file) say(`Saved as ${file}.`) } catch (e) { say(e instanceof Error ? e.message : String(e)) } }

  return {
    on, setOn, busy,
    /** The finished picture, over the 3D view. */
    picture: shot && <div className="stage shot"><img className={shot.solid ? '' : 'clear'} src={shot.url} alt={`Rendered picture of ${shot.of.name}`} /></div>,
    panel: on && <aside data-step="print" aria-label="Render">
      <div className="head"><Icon name="camera" /><h2>Render</h2>
        <button aria-label="Reset Render" title="Reset Render" disabled={busy || !!shot} onClick={() => setLook(startLook(material))}><Icon name="reset" /></button>
        <button aria-label="Close" title="Close" disabled={busy} onClick={() => setOn(false)}><Icon name="close" /></button></div>
      <RenderStep look={look} set={x => setLook({ ...look, ...x })} aim={x => view.current?.aim(x)} busy={busy} done={done} onShoot={shoot} onStop={() => view.current?.stopShoot()} ready={!!shot} onBack={() => setShot(null)} onSave={keep} /></aside>,
  }
}

/** The button that opens Render. */
export const RenderButton = ({ render: r, disabled = false }: { render: ReturnType<typeof useRender>; disabled?: boolean }) =>
  <button className="render" aria-label="Render" aria-pressed={r.on} disabled={disabled || r.busy} onClick={() => r.setOn(!r.on)}><Icon name="camera" /><span>Render</span></button>
