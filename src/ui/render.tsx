import { useState } from 'react'
import { BACKDROPS, FINISHES, FRAMES, LIGHTS, type Look, PAPERS, QUALITY, SHOTS, type Shot, SIZES, STUDIOS, TABLES } from '../studio.ts'
import { Choice, Icon, More, Pages, Pick, Slider, Title, Toggle, Dye } from './bits.tsx'
import { Tabs } from './controls.tsx'

const list = <T extends string>(all: Record<T, { label: string }>) => (Object.keys(all) as T[]).map(id => ({ id, label: all[id].label }))
const names = <T extends string>(all: Record<T, string>) => (Object.keys(all) as T[]).map(id => ({ id, label: all[id] }))

export function RenderStep({ look, set, aim, angle, busy, done, onShoot, onStop, ready, onSave, onBack }: {
  look: Look; set: (x: Partial<Look>) => void; aim: (s: Shot) => void; angle: () => Pick<Shot, 'az' | 'el' | 'zoom' | 'lift'> | null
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
  const put = (i: number, x: Partial<Shot>) => { const next = shots.map((y, j) => (j === i ? { ...y, ...x } : y)); set({ shots: next }); if (i === at && !('on' in x && Object.keys(x).length === 1)) aim(next[i]) }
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
        <button onClick={() => { const v = angle(); if (v) put(at, v) }}>Use the view</button>
        <button onClick={() => put(at, SHOTS.find(x => x.id === s.id)!)}>Reset</button>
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
