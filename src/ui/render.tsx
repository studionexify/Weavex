import { BACKDROPS, FINISHES, FRAMES, LIGHTS, type Look, SIZES, TABLES } from '../studio.ts'
import { Choice, Icon, More, Pick, Slider, Title, Toggle } from './bits.tsx'

const list = <T extends string>(all: Record<T, { label: string }>) => (Object.keys(all) as T[]).map(id => ({ id, label: all[id].label }))

export function RenderStep({ look, set, view, busy, done, onShoot }: { look: Look; set: (x: Partial<Look>) => void; view: (v: 'home' | 'side' | 'top' | 'close') => void; busy: boolean; done: number; onShoot: (solid: boolean) => void }) {
  return <>
    <Title icon="sun">Light</Title>
    <Choice label="Light" value={look.light} onPick={light => set({ light })} options={list(LIGHTS)} />
    <p>{LIGHTS[look.light].note}</p>
    <Title icon="brush">Plastic</Title>
    <Choice label="Plastic" value={look.finish} onPick={finish => set({ finish })} options={list(FINISHES)} />
    <p>{FINISHES[look.finish].note}</p>
    <Title icon="picture">Background</Title>
    <div className="backs" role="group" aria-label="Background colour">
      {BACKDROPS.map((c, i) => <button key={c} style={{ '--c': c } as any} aria-label={`Background ${i + 1}`} aria-pressed={look.backdrop === c} onClick={() => set({ backdrop: c })} />)}
      <label className={BACKDROPS.includes(look.backdrop) ? '' : 'on'} title="Your own colour"><input type="color" aria-label="Your own background colour" value={look.backdrop} onChange={e => set({ backdrop: e.target.value })} /></label>
    </div>
    <Title icon="eye">Angle</Title>
    <div className="choice" role="group" aria-label="Angle">{([['home', 'Hero'], ['side', 'Side'], ['top', 'Top'], ['close', 'Close-up']] as const).map(([id, label]) => <button key={id} onClick={() => view(id)}>{label}</button>)}</div>
    <p>Drag the picture to turn it, scroll or pinch to zoom.</p>
    <More groups={[
      { id: 'real', icon: 'vary', label: 'Print character', hint: 'Bumps, blobs, strings and dull spots', now: `${Math.round(look.flaws * 100)}%`, body: <Slider label="Irregularities" value={look.flaws} min={0} max={1} step={0.05} scale={100} unit="%" home={0.5} onChange={flaws => set({ flaws })} /> },
      { id: 'light', icon: 'sun', label: 'Light and lens', hint: 'Brightness, direction and focus', body: <>
        <Slider label="Brightness" value={look.bright} min={0.4} max={2} step={0.05} scale={100} unit="%" home={1} onChange={bright => set({ bright })} />
        <Slider label="Turn the light" value={look.turn} min={-180} max={180} step={5} unit="°" home={0} onChange={turn => set({ turn })} />
        <Slider label="Lens blur" value={look.blur} min={0} max={1} step={0.05} scale={100} unit="%" home={0.2} onChange={blur => set({ blur })} /></> },
      { id: 'table', icon: 'base', label: 'Table', hint: 'What the piece stands on', now: TABLES[look.table], body: <>
        <Choice label="Table" value={look.table} onPick={table => set({ table })} options={(Object.keys(TABLES) as (keyof typeof TABLES)[]).map(id => ({ id, label: TABLES[id] }))} />
        <Toggle label="Shadow on the table" note="Also kept when there is no background" on={look.shadow} onChange={shadow => set({ shadow })} /></> },
      { id: 'size', icon: 'cut', label: 'Picture size', hint: 'Shape and pixels', now: `${FRAMES[look.frame][1]}, ${SIZES[look.size]}`, body: <>
        <Choice label="Shape" value={look.frame} onPick={frame => set({ frame })} options={(Object.keys(FRAMES) as (keyof typeof FRAMES)[]).map(id => ({ id, label: FRAMES[id][1] }))} />
        <Pick label="Longest side" value={String(look.size)} onPick={v => set({ size: Number(v) as Look['size'] })} options={Object.entries(SIZES).map(([id, label]) => ({ id, label: `${label}, ${id} pixels` }))} /></> },
    ]} />
    <div className="shots">
      <progress aria-label="Picture detail" value={done} max={1} />
      <button className="main" disabled={busy} onClick={() => onShoot(true)}><Icon name="save" />{busy ? `Rendering ${Math.round(done * 100)}%` : 'Save image'}</button>
      <button className="soft" disabled={busy} onClick={() => onShoot(false)}><Icon name="cut" />No background</button>
    </div>
  </>
}
