import { useEffect, useRef, useState } from 'react'
import { type Band, type Design, type Material, type PrinterId, MATERIALS, SHAPES, STITCHES, defaultDesign, presetShape } from '../engine/design.ts'
import { type Toolpath, TRAVEL } from '../engine/path.ts'
import { PRINTERS, heat } from '../engine/printers.ts'
import { PALETTES } from '../engine/surprise.ts'
import { commit, patch } from '../store.ts'
import { Choice, More, ProfileEditor, ShapeArt, Slider, StitchArt, Toggle, patternOptions } from './bits.tsx'

type Row = [key: string, label: string, min: number, max: number, step?: number, unit?: string, scale?: number, home?: number]
const rows = (part: 'shape' | 'stitch' | 'pattern' | 'print', of: any, list: Row[]) => list.map(([k, label, min, max, step, unit, scale, home]) =>
  <Slider key={k} label={label} value={of[k]} min={min} max={max} step={step} unit={unit} scale={scale} home={home} onChange={v => patch(part, { [k]: v } as any, k)} />)
const pct = (k: string, label: string, min: number, max: number, home = 0): Row => [k, label, min, max, 0.01, '%', 100, home]

export function ShapeStep({ d }: { d: Design }) {
  const s = d.shape, bed = PRINTERS[d.print.printer].bed
  const split = (n: 'necks' | 'legs') => <Choice label={n} options={[1, 2, 3, 4, 5, 6].map(i => ({ id: String(i), label: i === 1 ? 'None' : String(i) }))} value={String(s[n])}
    onPick={v => patch('shape', { [n]: Number(v) })} />
  return <>
    <Choice label="Starting shape" value={s.preset} options={Object.entries(SHAPES).map(([id, x]) => ({ id, label: x.label, art: <ShapeArt shape={presetShape(id)} /> }))}
      onPick={id => patch('shape', presetShape(id))} />
    {rows('shape', s, [['height', 'Height', 20, bed[2] - 6, 1, ' mm'], ['width', 'Width', 20, bed[0] - 10, 1, ' mm'], pct('belly', 'Belly', -0.3, 0.6), ['twist', 'Twist', -360, 360, 1, '°', 1, 0]])}
    <More groups={[
      { id: 'draw', label: 'Draw the side', body: <><p>Drag the beads to pull the outline in or out.</p><ProfileEditor shape={s} onChange={pts => patch('shape', { pts }, 'pts')} /></> },
      { id: 'curve', label: 'Curves', body: rows('shape', s, [
        pct('foot', 'Foot', 0.4, 1.6, 1), pct('top', 'Top', 0.4, 1.6, 1), pct('bellyPos', 'Belly height', 0.1, 0.9, 0.4), pct('neck', 'Waist', 0, 0.5), pct('neckPos', 'Waist height', 0.1, 0.95, 0.75),
        pct('flare', 'Lip flare', -0.3, 0.6), ['bulges', 'Bulges', 0, 8, 1, '', 1, 0], pct('bulgeDepth', 'Bulge depth', 0.02, 0.4, 0.12)]) },
      { id: 'cross', label: 'From above', body: rows('shape', s, [
        ['lobes', 'Petals', 0, 16, 1, '', 1, 0], pct('lobeDepth', 'Petal depth', 0, 0.35, 0.12), ['sides', 'Flat sides', 0, 8, 1, '', 1, 0], pct('soft', 'Corner softness', 0.1, 0.9, 0.3), pct('oval', 'Oval', -0.35, 0.35)]) },
      { id: 'move', label: 'Movement', body: rows('shape', s, [
        pct('lean', 'Lean', -0.4, 0.4), pct('bend', 'Bend', -0.5, 0.5), pct('sway', 'Sway', -0.2, 0.2), pct('organic', 'Handmade wobble', 0, 0.25), pct('asym', 'Lopsided', 0, 0.3), ['seed', 'Wobble version', 1, 99, 1]]) },
      { id: 'necks', label: 'Necks', body: <>{split('necks')}{s.necks > 1 && rows('shape', s, [pct('neckAt', 'Split height', 0.25, 0.9, 0.65), pct('neckSpread', 'Spread', 0, 0.6), pct('neckThick', 'Thickness', 0.35, 0.9, 0.7)])}</> },
      { id: 'legs', label: 'Legs', body: <>{split('legs')}{s.legs > 1 && rows('shape', s, [pct('legAt', 'Join height', 0.1, 0.7, 0.3), pct('legSpread', 'Spread', 0, 0.6), pct('legThick', 'Thickness', 0.35, 0.9, 0.7)])}</> },
    ]} />
  </>
}

export function StitchStep({ d }: { d: Design }) {
  const s = d.stitch
  return <>
    <Choice label="Stitch" value={s.type} options={STITCHES.map(([id, label]) => ({ id, label, art: <StitchArt type={id} width={s.width} /> }))} onPick={type => patch('stitch', { type })} />
    {rows('stitch', s, [['out', 'How far out', 0, 8, 0.1, ' mm'], ['count', 'How many around', 12, 240, 1], ['tall', 'How tall', 1, 12, 1, ' layers', 1, 3], ['drift', 'Shift each row', 0, 1, 0.01, '%', 100, 0] as Row])}
    <More groups={[
      { id: 'form', label: 'Stitch form', body: rows('stitch', s, [pct('width', 'Fullness', 0.2, 0.94, 0.75), ['slant', 'Sideways lean', -1.5, 1.5, 0.05, '', 1, 0]]) },
      { id: 'up', label: 'Up and down', body: <><p>The nozzle rises and falls while it goes round. Weavex keeps it clear of the layer below.</p>{rows('stitch', s, [['lift', 'Lift', 0, 6, 0.1, ' mm', 1, 0], ['liftCount', 'Waves around', 1, 24, 1]])}</> },
      { id: 'rhythm', label: 'Rhythm', body: d.color.mode === 'duet' ? <p>Two-tone colour already takes turns: one layer stitches, the next sits back.</p> : rows('stitch', s, [['every', 'Stitch every … layers', 1, 12, 1, '', 1, 1]]) },
    ]} />
  </>
}

export interface Brush { on: boolean; tool: 1 | 2 | 0; size: number }
const grey = async (file: File) => {
  const b = new Image(), url = URL.createObjectURL(file); b.src = url
  try { await b.decode() } finally { URL.revokeObjectURL(url) }
  const k = Math.min(1, 256 / Math.max(b.width, b.height))
  const w = Math.max(1, Math.round(b.width * k)), h = Math.max(1, Math.round(b.height * k)), c = document.createElement('canvas'); c.width = w; c.height = h
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(b, 0, 0, w, h)
  const p = g.getImageData(0, 0, w, h).data
  return { w, h, data: Uint8Array.from({ length: w * h }, (_, i) => 0.3 * p[4 * i] + 0.59 * p[4 * i + 1] + 0.11 * p[4 * i + 2]) }
}

export function PatternStep({ d, brush, setBrush, say }: { d: Design; brush: Brush; setBrush: (b: Brush) => void; say: (s: string) => void }) {
  const p = d.pattern, file = useRef<HTMLInputElement>(null)
  const load = async (f?: File) => { if (f) try { patch('pattern', { image: await grey(f), type: 'image', size: 4 }) } catch { say('That picture could not be opened. Try a JPG or PNG.') } }
  const many: Row = pct('density', p.type === 'image' ? 'How dark counts' : 'How many', 0.02, 0.98, 0.5)
  return <>
    <input ref={file} type="file" accept="image/*" hidden onChange={e => { load(e.target.files?.[0]); e.target.value = '' }} />
    {!brush.on && <>
      <Choice label="Pattern" value={p.type} options={patternOptions(p)} onPick={type => (type === 'image' && !p.image ? file.current!.click() : patch('pattern', { type }))} />
      {p.type === 'image' && <button className="soft" onClick={() => file.current!.click()}>Choose another picture</button>}
      {p.type !== 'all' && rows('pattern', p, [many, ...(p.type === 'scatter' || p.type === 'fade' ? [] : [['size', p.type === 'image' ? 'Repeat' : 'Size', p.type === 'image' ? 4 : 2, p.type === 'image' ? 32 : 40, p.type === 'image' ? 4 : 1, '', p.type === 'image' ? 0.25 : 1] as Row]),
        ...(p.type === 'image' ? [] : [pct('fade', 'More at the top', -1, 1)]), ...(p.type === 'streaks' ? [pct('angle', 'Slant', -1, 1, 0.3)] : [])])}
      {['scatter', 'blocks', 'streaks'].includes(p.type) && <button className="soft" onClick={() => patch('pattern', { seed: p.seed + 1 })}>Shuffle</button>}
      <Toggle label="Swap stitched and plain" on={p.invert} onChange={invert => patch('pattern', { invert })} />
    </>}
    <button className={brush.on ? 'main' : 'soft'} onClick={() => setBrush({ ...brush, on: !brush.on })}>{brush.on ? 'Done painting' : 'Paint by hand'}</button>
    {brush.on && <>
      <p>Drag on the piece to paint. Turn it with the right mouse button, or two fingers.</p>
      <Choice label="Brush" value={String(brush.tool) as '1' | '2' | '0'} options={[{ id: '1', label: 'Add stitches' }, { id: '2', label: 'Make plain' }, { id: '0', label: 'Rub out' }]} onPick={v => setBrush({ ...brush, tool: Number(v) as Brush['tool'] })} />
      <Slider label="Brush size" value={brush.size} min={2} max={40} unit=" mm" onChange={size => setBrush({ ...brush, size })} />
    </>}
    {p.paint && <button className="soft" onClick={() => patch('pattern', { paint: null })}>Clear all painting</button>}
  </>
}

function Spools({ d, value, onPick, label }: { d: Design; value: number | null; onPick: (i: number) => void; label: string }) {
  return <div className="spools" role="group" aria-label={label}>{d.color.palette.map((c, i) => <button key={i} aria-label={`Colour ${i + 1}`} aria-pressed={i === value} style={{ '--c': c } as any} onClick={() => onPick(i)} />)}</div>
}

export function ColorStep({ d }: { d: Design }) {
  const c = d.color, stripe = (i: number, x: Partial<{ slot: number; h: number }>, key = '') => patch('color', { stripes: c.stripes.map((s, k) => (k === i ? { ...s, ...x } : s)) }, key)
  const many = c.mode === 'duet' || c.mode === 'blend'
  return <>
    <div className="filaments">{c.palette.map((h, i) => (
      <label key={i} style={{ '--c': h } as any}><input type="color" value={h} aria-label={`Filament ${i + 1} colour`} onChange={e => patch('color', { palette: c.palette.map((x, k) => (k === i ? e.target.value : x)) }, `pal${i}`)} /><span>{i + 1}</span></label>))}
    </div>
    <Choice label="Colour style" value={c.mode} onPick={mode => patch('color', { mode })}
      options={[{ id: 'duet', label: 'Two-tone' }, { id: 'stripes', label: 'Stripes' }, { id: 'blend', label: 'Blend' }, { id: 'solid', label: 'One colour' }]} />
    {c.mode === 'duet' && <p>Layers take turns. Where a stitch pushes out you see the first colour, elsewhere the second.</p>}
    {c.mode === 'stripes' ? <div className="stripes">
      {c.stripes.map((s, i) => <div key={i}><Spools d={d} label={`Stripe ${i + 1} colour`} value={s.slot} onPick={slot => stripe(i, { slot })} />
        <Slider label={`Stripe ${i + 1}`} value={s.h} min={1} max={80} step={0.5} unit=" mm" onChange={h => stripe(i, { h }, `h${i}`)} />
        {c.stripes.length > 1 && <button className="x" aria-label={`Remove stripe ${i + 1}`} onClick={() => patch('color', { stripes: c.stripes.filter((_, k) => k !== i) })}>×</button>}</div>)}
      <button className="soft" disabled={c.stripes.length >= 24} onClick={() => patch('color', { stripes: [...c.stripes, { slot: (c.stripes[c.stripes.length - 1].slot + 1) % 4, h: 8 }] })}>Add a stripe</button>
    </div> : <>
      <div className="pair"><span>{c.mode === 'solid' ? 'Colour' : c.mode === 'duet' ? 'Stitches' : 'Bottom'}</span><Spools d={d} label="First colour" value={c.a} onPick={a => patch('color', { a })} /></div>
      {many && <div className="pair"><span>{c.mode === 'duet' ? 'Background' : 'Top'}</span><Spools d={d} label="Second colour" value={c.b} onPick={b => patch('color', { b })} /></div>}
    </>}
    <More groups={[{ id: 'sets', label: 'Colour sets', body: <div className="sets">{PALETTES.map((p, i) => <button key={i} aria-label={`Colour set ${i + 1}`} onClick={() => patch('color', { palette: [...p] })}>{p.map(h => <i key={h} style={{ background: h }} />)}</button>)}</div> }]} />
  </>
}

/** One layer seen from above, exactly as the nozzle will draw it. */
function LayerFromAbove({ path, layer, palette }: { path: Toolpath; layer: number; palette: string[] }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!, w = c.clientWidth, k = Math.min(devicePixelRatio, 2); c.width = c.height = w * k
    const g = c.getContext('2d')!, a = path.layerStart[layer], b = path.layerStart[layer + 1]
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (let i = a; i < b; i++) if (path.meta[4 * i + 1] !== 65535) { const x = path.pos[3 * i], y = path.pos[3 * i + 1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
    const s = ((w - 20) / Math.max(x1 - x0, y1 - y0)) * k
    g.lineWidth = Math.max(1.5 * k, 0.5 * s); g.lineJoin = g.lineCap = 'round'; g.strokeStyle = palette[path.layerSlot[layer]]
    g.beginPath(); let pen = false
    for (let i = a; i < b; i++) {
      if (path.meta[4 * i + 1] === 65535) { pen = false; continue }
      const x = (path.pos[3 * i] - (x0 + x1) / 2) * s + c.width / 2, y = c.height / 2 - (path.pos[3 * i + 1] - (y0 + y1) / 2) * s
      pen ? g.lineTo(x, y) : g.moveTo(x, y); pen = path.meta[4 * i + 2] !== TRAVEL
    }
    g.stroke()
  }, [path, layer, palette])
  return <canvas ref={ref} className="above" role="img" aria-label={`Layer ${layer + 1} from above`} />
}

export function LayersStep({ d, path, picked, pick }: { d: Design; path: Toolpath | null; picked: number | null; pick: (id: number | null) => void }) {
  const L = path?.stats.layers ?? 1, b = d.bands.find(x => x.id === picked), [look, setLook] = useState(0.5)
  const set = (x: Partial<Band>, key = '') => commit({ ...d, bands: d.bands.map(y => (y.id === picked ? { ...y, ...x } : y)) }, key && `band${picked}.${key}`)
  const add = () => { const id = 1 + Math.max(0, ...d.bands.map(x => x.id)); commit({ ...d, bands: [...d.bands, { id, from: 0.4, to: 0.6, type: 'loop', size: 1.4, slot: null }] }); pick(id) }
  const at = b ? (b.from + b.to) / 2 : look, layer = Math.min(L - 1, Math.floor(at * L)), N = (v: number) => Math.round(v * L)
  return <>
    <p>Give any run of layers its own stitch and colour, down to a single layer.</p>
    <div className="bandlist">{d.bands.map((x, i) => <button key={x.id} aria-pressed={x.id === picked} onClick={() => pick(x.id === picked ? null : x.id)}>Band {i + 1}<small>layers {N(x.from) + 1}–{Math.max(N(x.from) + 1, N(x.to))}</small></button>)}
      <button className="soft" disabled={d.bands.length >= 24} onClick={add}>Add a band</button></div>
    {b && <>
      <Slider label="From layer" value={N(b.from) + 1} min={1} max={L} onChange={v => { const from = (v - 1) / L; set({ from, to: Math.max(b.to, from + 1 / L) }, 'from') }} />
      <Slider label="To layer" value={Math.max(1, N(b.to))} min={1} max={L} onChange={v => { const to = v / L; set({ to, from: Math.min(b.from, to - 1 / L) }, 'to') }} />
      <Choice label="Stitch in this band" value={b.type ?? 'same'} options={[{ id: 'same', label: 'Same' }, ...STITCHES.map(([id, label]) => ({ id, label }))]} onPick={v => set({ type: v === 'same' ? null : v as Band['type'] })} />
      <Slider label="Stitch size" value={b.size} min={0} max={3} step={0.05} unit="%" scale={100} home={1} onChange={size => set({ size }, 'size')} />
      <div className="pair"><span>Colour</span><Spools d={d} label="Band colour" value={b.slot} onPick={slot => set({ slot: b.slot === slot ? null : slot })} /></div>
      <button className="soft" onClick={() => { commit({ ...d, bands: d.bands.filter(x => x.id !== picked) }); pick(null) }}>Remove this band</button>
    </>}
    {path && <More groups={[{ id: 'above', label: 'See a layer from above', body: <><LayerFromAbove path={path} layer={layer} palette={d.color.palette} />
      {!b && <Slider label="Layer" value={layer + 1} min={1} max={L} onChange={v => setLook((v - 0.5) / L)} />}</> }]} />}
  </>
}

export const clock = (s: number) => { const m = Math.round(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min` }

export function PrintStep({ d, path, busy, onSave }: { d: Design; path: Toolpath | null; busy: boolean; onSave: (kind: 'gcode' | '3mf') => void }) {
  const p = d.print, s = path?.stats, stop = s?.warnings.some(w => w.level === 'stop'), bambu = PRINTERS[p.printer].flavor === 'bambu', usual = heat(p.printer, p.material)
  const [settings, setSettings] = useState(false)
  return <>
    <button className="settings" aria-expanded={settings} onClick={() => setSettings(!settings)}>
      <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 10h12M23 10h4M5 22h4M15 22h12M20 7v6M12 19v6" /></svg>
      <span>{PRINTERS[p.printer].name}<small>{p.material}, nozzle {p.nozzle}°, bed {p.bed}°</small></span><b>{settings ? 'Done' : 'Settings'}</b>
    </button>
    {settings ? <>
      <h3>Printer</h3>
      <Choice label="Printer" value={p.printer} options={(Object.keys(PRINTERS) as PrinterId[]).map(id => ({ id, label: PRINTERS[id].name }))} onPick={printer => patch('print', { printer, ...heat(printer, p.material) })} />
      <p>{PRINTERS[p.printer].note} Set for a 0.4 mm nozzle.</p>
      <h3>Filament</h3>
      <Choice label="Filament" value={p.material} options={(Object.keys(MATERIALS) as Material[]).map(id => ({ id, label: id }))} onPick={m => patch('print', { material: m, ...heat(p.printer, m) })} />
      {rows('print', p, [['nozzle', 'Nozzle temperature', 180, 270, 1, ' °C', 1, usual.nozzle], ['bed', 'Bed temperature', 0, 90, 1, ' °C', 1, usual.bed]])}
      <More groups={[
        { id: 'line', label: 'Line and speed', body: rows('print', p, [['lh', 'Layer height', 0.12, 0.32, 0.02, ' mm', 1, 0.3], ['lw', 'Line width', 0.42, 0.8, 0.02, ' mm', 1, 0.6], ['speed', 'Speed', 15, 100, 1, ' mm/s', 1, 45]]) },
        { id: 'base', label: 'Base and walls', body: <>{rows('print', p, [['floor', 'Solid floor layers', 0, 10, 1, '', 1, 4], ['brim', 'Brim rings', 0, 15, 1, '', 1, 0]])}
          <Toggle label="Smooth inner wall" note="Stronger and better at holding water. Doubles the time." on={p.liner} onChange={liner => patch('print', { liner })} />
          <Toggle label="Wipe tower" note="Cleans the nozzle beside the piece when colours change often." on={p.tower} onChange={tower => patch('print', { tower })} /></> },
      ]} />
      <button className="soft" onClick={() => patch('print', { ...defaultDesign().print, printer: p.printer, material: p.material, ...usual })}>Reset settings</button>
    </> : <>
      {s && <dl><div><dt>Time, roughly</dt><dd>{clock(s.seconds)}</dd></div><div><dt>Filament</dt><dd>{Math.round(s.grams.reduce((a, b) => a + b))} g</dd></div><div><dt>Colour changes</dt><dd>{s.changes}</dd></div></dl>}
      {s?.warnings.map(w => <p key={w.text} className={`note ${w.level}`}>{w.text}</p>)}
      <button className="main" disabled={!s || stop || busy} onClick={() => onSave(bambu ? '3mf' : 'gcode')}>{busy ? 'Writing the G-code…' : 'Save G-code'}</button>
      {bambu && <button className="soft" disabled={!s || stop || busy} onClick={() => onSave('gcode')}>Save plain G-code instead</button>}
      <p className="fine">New machine code. Watch the first print and stay near the power switch.</p>
    </>}
  </>
}
