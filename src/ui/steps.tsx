import { useEffect, useRef, useState } from 'react'
import { type Band, type Design, type Material, type PrinterId, MATERIALS, SHAPES, SHAPE_GROUPS, PATTERN_GROUPS, PUFFS, PUFF_GROUPS, STITCHES, type PatternType, type PuffType, clamp, defaultDesign, presetShape, takesTurns } from '../engine/design.ts'
import { type Toolpath, TRAVEL, beadArea, pace } from '../engine/path.ts'
import { PRINTERS, heat, line, setup } from '../engine/printers.ts'
import { isTile } from '../engine/pattern.ts'
import { isSingle } from '../engine/relief.ts'
import { PALETTES } from '../engine/surprise.ts'
import { commit, patch } from '../store.ts'
import { Choice, Gallery, More, ProfileEditor, PuffArt, ShapeArt, Slider, StitchArt, Thumb, Toggle, patternOption } from './bits.tsx'
import { LOOK_GROUPS, openLook } from './looks.ts'
import { MOTIFS, type Motif, fromFile, letters, story } from './pictures.ts'

const BAD_PICTURE = 'That picture could not be opened. Try a JPG or PNG.'

type Row = [key: string, label: string, min: number, max: number, step?: number, unit?: string, scale?: number, home?: number]
const rows = (part: 'shape' | 'stitch' | 'pattern' | 'print', of: any, list: Row[]) => list.map(([k, label, min, max, step, unit, scale, home]) =>
  <Slider key={k} label={label} value={of[k]} min={min} max={max} step={step} unit={unit} scale={scale} home={home} onChange={v => patch(part, { [k]: v } as any, k)} />)
const pct = (k: string, label: string, min: number, max: number, home = 0): Row => [k, label, min, max, 0.01, '%', 100, home]

function Raised({ d, say }: { d: Design; say: (s: string) => void }) {
  const s = d.shape, file = useRef<HTMLInputElement>(null), single = isSingle(s.puff)
  const load = async (f?: File) => { if (f) try { patch('shape', { ...PUFFS.picture.set, puff: 'picture', puffPic: await fromFile(f, 96) }) } catch { say(BAD_PICTURE) } }
  return <>
    <input ref={file} type="file" accept="image/*" hidden onChange={e => { load(e.target.files?.[0]); e.target.value = '' }} />
    <Gallery<PuffType> label="Raised forms" value={s.puff} groups={PUFF_GROUPS} options={id => ({ label: PUFFS[id].label, art: <PuffArt id={id} /> })}
      onPick={puff => (puff === 'picture' && !s.puffPic ? file.current!.click() : patch('shape', { ...PUFFS[puff].set, puff }))} />
    {s.puff !== 'none' && <>
      {rows('shape', s, [['puffOut', 'How far out', 0, 20, 0.5, ' mm'], ...(s.puff === 'rings' ? [] : [['puffAround', 'How many around', 1, single ? 6 : 20, 1] as Row]), ...(single ? [pct('puffAt', 'Height on the piece', 0, 1, 0.6)] : [['puffUp', 'Rows', 1, 16, 1] as Row]),
        pct('puffSize', 'Size', 0.4, 1.6, 1), ...(single ? [] : [pct('puffFull', 'Plumpness', 0, 1, 0.6), ['puffTurn', 'Spiral', -2, 2, 0.05, ' turns', 1, 0] as Row, pct('puffFade', 'More at the top', -1, 1), pct('puffMix', 'Uneven sizes', 0, 1), pct('puffEdge', 'Plain edge', 0, 0.25, 0.05)])])}
      {s.puff === 'picture' && <button className="soft" onClick={() => file.current!.click()}>Choose another picture</button>}
      <p>Weavex eases every underside so it prints without support. For more depth, use fewer rows.</p>
    </>}
    <Words id="raised-word" label="Or raise a word, up to 6 letters" most={6} onWord={t => commit({ ...d, shape: { ...s, ...PUFFS.picture.set, puff: 'picture', puffPic: letters(t, 200, 80), puffOut: 4 },
      // letters only read on a calm wall
      stitch: { ...fine(d), type: 'wave', out: 0.6, tall: 1, every: 1 }, pattern: { ...d.pattern, type: 'all' }, color: { ...d.color, mode: takesTurns(d.color.mode) ? 'solid' : d.color.mode } })} />
  </>
}

/** Patterns with chance in them. */
const SHUFFLES: PatternType[] = ['scatter', 'blocks', 'streaks', 'marble', 'clouds', 'ikat', 'smoke', 'dunes', 'water', 'contours', 'aurora', 'rain', 'wood', 'breeze', 'mist', 'dashes', 'pools', 'silk', 'agate', 'maze', 'loops', 'pebbles', 'crackle', 'terrazzo', 'leopard', 'bubbles', 'confetti', 'grass']
const PATTERN_GROUPS_IDS = PATTERN_GROUPS.map(g => ({ label: g.label as string, items: g.items.map(x => x[0]) as PatternType[] }))
const SECOND = PATTERN_GROUPS_IDS.map((g, i) => ({ label: g.label, items: [...(i ? [] : ['none' as const]), ...g.items.filter(x => x !== 'all' && x !== 'image')] }))
const LOOKS = LOOK_GROUPS.map(g => ({ label: g.label, items: g.items.map(l => l.label) })), BY_NAME = new Map(LOOK_GROUPS.flatMap(g => g.items.map(l => [l.label, l] as const))), PLAIN = defaultDesign()

function WallLoops({ d }: { d: Design }) {
  const n = d.print.loops, thick = d.print.lw * (1 + (n - 1) * 0.92)
  return <section className="loops"><h3>Wall loops<b>{thick.toFixed(1)} mm thick</b></h3>
    <Choice label="Wall loops" value={String(n)} options={[1, 2, 3, 4, 5, 6].map(i => ({ id: String(i), label: String(i) }))} onPick={v => patch('print', { loops: Number(v) })} />
    <p>{n === 1 ? 'One loop is light and lets light through. Add loops for a solid, stronger wall.' : `${n - 1} plain ${n === 2 ? 'loop' : 'loops'} inside the stitched one. Each loop adds time and filament.`}</p></section>
}

/** A raised form stays when the shape under it changes. */
const raised = (s: Design['shape']) => Object.fromEntries(Object.entries(s).filter(([k]) => k.startsWith('puff')))

export function ShapeStep({ d, say }: { d: Design; say: (s: string) => void }) {
  const [looks, setLooks] = useState(false)
  const s = d.shape, bed = PRINTERS[d.print.printer].bed
  const split = (n: 'necks' | 'legs') => <Choice label={n} options={[1, 2, 3, 4, 5, 6].map(i => ({ id: String(i), label: i === 1 ? 'None' : String(i) }))} value={String(s[n])}
    onPick={v => patch('shape', { [n]: Number(v) })} />
  return <>
    <button className="soft" aria-expanded={looks} onClick={() => setLooks(!looks)}>{looks ? 'Hide ready designs' : 'Start from a ready design'}</button>
    {looks && <Gallery label="Ready designs" value={null} groups={LOOKS} options={id => ({ label: BY_NAME.get(id)!.label, art: <Thumb id={id} make={() => openLook(BY_NAME.get(id)!, PLAIN)} /> })} onPick={id => commit(openLook(BY_NAME.get(id)!, d))} />}
    <Gallery<string> label="Starting shape" value={s.preset} groups={SHAPE_GROUPS} options={id => ({ label: SHAPES[id].label, art: <ShapeArt id={id} /> })}
      onPick={id => patch('shape', { ...presetShape(id), ...raised(s) })} />
    {rows('shape', s, [['height', 'Height', 20, bed[2] - 6, 1, ' mm'], ['width', 'Width', 20, bed[0] - 10, 1, ' mm'], pct('belly', 'Belly', -0.3, 0.6), ['twist', 'Twist', -360, 360, 1, '°', 1, 0]])}
    <WallLoops d={d} />
    <More groups={[
      { id: 'raised', label: 'Raised forms', body: <Raised d={d} say={say} /> },
      { id: 'draw', label: 'Draw the side', body: <><p>Drag the beads to pull the outline in or out.</p><ProfileEditor shape={s} onChange={pts => patch('shape', { pts }, 'pts')} /></> },
      { id: 'curve', label: 'Curves', body: rows('shape', s, [
        pct('foot', 'Foot', 0.4, 1.6, 1), pct('top', 'Top', 0.4, 1.6, 1), pct('bellyPos', 'Belly height', 0.1, 0.9, 0.4), pct('neck', 'Waist', 0, 0.5), pct('neckPos', 'Waist height', 0.1, 0.95, 0.75),
        pct('flare', 'Lip flare', -0.3, 0.6), ['bulges', 'Bulges', 0, 8, 1, '', 1, 0], pct('bulgeDepth', 'Bulge depth', 0.02, 0.4, 0.12)]) },
      { id: 'cross', label: 'From above', body: rows('shape', s, [
        ['lobes', 'Petals', 0, 16, 1, '', 1, 0], pct('lobeDepth', 'Petal depth', 0, 0.35, 0.12), pct('lobeSharp', 'Petal point', 0, 1), pct('lobeFade', 'Petals towards the top', -1, 1), ['sides', 'Flat sides', 0, 8, 1, '', 1, 0], pct('soft', 'Corner softness', 0.1, 0.9, 0.3), pct('oval', 'Oval', -0.35, 0.35)]) },
      { id: 'ribs', label: 'Grooves', body: rows('shape', s, [['ribs', 'Grooves', 0, 60, 1, '', 1, 0], ['ribDepth', 'Groove depth', 0, 6, 0.1, ' mm', 1, 1.5], ['ribTurn', 'Groove spiral', -360, 360, 1, '°', 1, 0]]) },
      { id: 'move', label: 'Movement', body: rows('shape', s, [
        ['swing', 'Twist back and forth', 0, 60, 1, '°', 1, 0], ['swingCount', 'Times', 0.5, 6, 0.5, '', 1, 2],
        pct('lean', 'Lean', -0.4, 0.4), pct('bend', 'Bend', -0.5, 0.5), pct('sway', 'Sway', -0.2, 0.2), pct('organic', 'Handmade wobble', 0, 0.25), pct('asym', 'Lopsided', 0, 0.3), ['seed', 'Wobble version', 1, 99, 1]]) },
      { id: 'necks', label: 'Necks', body: <>{split('necks')}{s.necks > 1 && rows('shape', s, [pct('neckAt', 'Split height', 0.25, 0.9, 0.65), pct('neckSpread', 'Spread', 0, 0.6), pct('neckThick', 'Thickness', 0.35, 0.9, 0.7)])}</> },
      { id: 'legs', label: 'Legs', body: <>{split('legs')}{s.legs > 1 && rows('shape', s, [pct('legAt', 'Join height', 0.1, 0.7, 0.3), pct('legSpread', 'Spread', 0, 0.6), pct('legThick', 'Thickness', 0.35, 0.9, 0.7)])}</> },
    ]} />
  </>
}

export function StitchStep({ d }: { d: Design }) {
  const s = d.stitch
  return <>
    <Choice label="Stitch" value={s.type} options={STITCHES.map(([id, label]) => ({ id, label, art: <StitchArt type={id} width={s.width} /> }))} onPick={type => patch('stitch', type === 'line' ? { type, extra: s.extra || 0.6, out: Math.min(s.out, Math.round(d.print.lw * 7) / 10), count: Math.max(s.count, 140), tall: 1, drift: 0 } : { type })} />
    {takesTurns(d.color.mode) && s.type !== 'line' && <Toggle label="Stitch both colours" note="The second colour fills in wherever the first one rests, like knitting with two yarns." on={s.both} onChange={both => patch('stitch', { both })} />}
    {rows('stitch', s, [['out', 'How far out', 0, 8, 0.1, ' mm'], ['count', 'How many around', 12, 240, 1], ['tall', 'How tall', 1, 12, 1, ' layers', 1, 3], ['drift', 'Shift each row', 0, 1, 0.01, '%', 100, 0] as Row, pct('extra', 'Extra plastic outside', 0, 1.5)])}
    {s.extra > 0 && <p>The line swells up to {(d.print.lw * (1 + s.extra)).toFixed(2)} mm wide where it comes out, which gives soft shading.</p>}
    <More groups={[
      { id: 'form', label: 'Stitch form', body: <>{rows('stitch', s, [pct('width', 'Fullness', 0.2, 0.94, 0.75), ['slant', 'Sideways lean', -1.5, 1.5, 0.05, '', 1, 0]])}
        <Toggle label="Turn the lean each row" note="With some sideways lean, this looks knitted." on={s.flip} onChange={flip => patch('stitch', { flip })} /></> },
      { id: 'vary', label: 'Long and short', body: rows('stitch', s, [pct('grow', 'Longer towards the top', -1, 1), pct('swell', 'Swell in waves', 0, 1), ['swellCount', 'Swells', 1, 12, 1, '', 1, 3], pct('alt', 'Every other one shorter', 0, 1), pct('jitter', 'Uneven, by chance', 0, 1)]) },
      { id: 'up', label: 'Up and down', body: <><p>The nozzle rises and falls while it goes round. Weavex keeps it clear of the layer below.</p>{rows('stitch', s, [['lift', 'Lift', 0, 6, 0.1, ' mm', 1, 0], ['liftCount', 'Waves around', 1, 24, 1]])}
        <Toggle label="Wavy rim" note="Keeps the waves right up to the top edge." on={s.wavyRim} onChange={wavyRim => patch('stitch', { wavyRim })} /></> },
      { id: 'rhythm', label: 'Rhythm', body: takesTurns(d.color.mode) ? <p>Two-tone colour already takes turns: one layer stitches, the next sits back.</p> : rows('stitch', s, [['every', 'Stitch every … layers', 1, 12, 1, '', 1, 1]]) },
    ]} />
  </>
}

export interface Brush { on: boolean; tool: 1 | 2 | 0; size: number }
/** Pictures and words need small stitches in straight columns, as many as this line leaves room for. */
const fine = (d: Design) => ({ ...d.stitch, drift: 0, tall: Math.min(d.stitch.tall, 2),
  count: Math.max(d.stitch.count, Math.min(240, Math.round(d.shape.width * 1.7), Math.floor((Math.PI * d.shape.width) / (d.print.lw * 2.4)))) })
const Words = ({ id, label, most = 16, onWord }: { id: string; label: string; most?: number; onWord: (t: string) => void }) => (
  <form className="word" onSubmit={e => { e.preventDefault(); const t = String(new FormData(e.currentTarget).get('t')).trim(); if (t) onWord(t) }}>
    <label htmlFor={id}>{label}</label><input id={id} name="t" maxLength={most} autoComplete="off" /><button className="soft">Put it on the piece</button></form>
)

export function PatternStep({ d, brush, setBrush, say }: { d: Design; brush: Brush; setBrush: (b: Brush) => void; say: (s: string) => void }) {
  const p = d.pattern, file = useRef<HTMLInputElement>(null)
  const load = async (f?: File) => { if (f) try { patch('pattern', { image: await fromFile(f, 256), type: 'image', size: 4 }) } catch { say(BAD_PICTURE) } }
  const [cast, setCast] = useState<Motif[]>([])
  const tell = (m: Motif) => {
    const next = cast.includes(m) ? cast.filter(x => x !== m) : [...cast, m]; setCast(next)
    if (next.length) commit({ ...d, stitch: fine(d), pattern: { ...p, type: 'image', size: 4, density: 0.5, image: story(next, d) } }, 'story')
  }
  const many: Row = pct('density', p.type === 'image' ? 'How dark counts' : 'How many', 0.02, 0.98, 0.5)
  return <>
    <input ref={file} type="file" accept="image/*" hidden onChange={e => { load(e.target.files?.[0]); e.target.value = '' }} />
    {!brush.on && <>
      <Gallery<PatternType> label="Pattern" value={p.type} groups={PATTERN_GROUPS_IDS} options={id => patternOption(p, id)} onPick={type => (type === 'image' && !p.image ? file.current!.click() : patch('pattern', { type }))} />
      {p.type === 'image' && <button className="soft" onClick={() => file.current!.click()}>Choose another picture</button>}
      {p.type !== 'all' && rows('pattern', p, [...(isTile(p.type) ? [] : [many]), ...(p.type === 'scatter' || p.type === 'fade' ? [] : [['size', p.type === 'image' ? 'Repeat' : 'Size', p.type === 'image' ? 4 : 2, p.type === 'image' ? 32 : 40, p.type === 'image' ? 4 : 1, '', p.type === 'image' ? 0.25 : 1] as Row]),
        ...(p.type === 'image' || isTile(p.type) ? [] : [pct('fade', 'More at the top', -1, 1)]), ...(p.type === 'streaks' ? [pct('angle', 'Slant', -1, 1, 0.3)] : [])])}
      {SHUFFLES.includes(p.type) && <button className="soft" onClick={() => patch('pattern', { seed: p.seed + 1 })}>Shuffle</button>}
      <Toggle label="Swap stitched and plain" on={p.invert} onChange={invert => patch('pattern', { invert })} />
      <More groups={[
        { id: 'story', label: 'Folk pictures', body: <><p>Pick a few. They line up around the piece.</p><div className="choice art" role="group" aria-label="Folk pictures">
          {(Object.keys(MOTIFS) as Motif[]).map(m => <button key={m} aria-pressed={cast.includes(m)} onClick={() => tell(m)}><svg viewBox="-3 -3 38 38" className="motif" aria-hidden="true"><path fillRule="evenodd" d={MOTIFS[m][1]} /></svg><span>{MOTIFS[m][0]}</span></button>)}</div></> },
        { id: 'word', label: 'Write a word', body: <Words id="pattern-word" label="A name, a date or a short word" onWord={t => commit({ ...d, stitch: fine(d), pattern: { ...p, type: 'image', size: 8, density: 0.5,
          image: letters(t, 256, Math.round(clamp((512 * d.shape.height) / (Math.PI * d.shape.width), 64, 1024))) } })} /> },
        { id: 'move', label: 'Turn and stretch', body: rows('pattern', p, [['turn', 'Turn around the piece', -3, 3, 0.05, ' turns', 1, 0], ['stretch', 'Stretch upwards', 0.25, 4, 0.05, '×', 1, 1]]) },
        { id: 'mix', label: 'Mix two patterns', body: <>
          <Gallery<PatternType | 'none'> label="Second pattern" value={p.also} groups={SECOND} options={id => (id === 'none' ? { label: 'None', art: <PuffArt id="none" /> } : patternOption(p, id))} onPick={also => patch('pattern', { also })} />
          {p.also !== 'none' && <><h3>Stitch where</h3><Choice label="Stitch where" value={p.how} options={[{ id: 'cut', label: 'Both meet' }, { id: 'add', label: 'Either one is' }, { id: 'swap', label: 'Only one is' }, { id: 'edge', label: 'Second at foot and rim' }]} onPick={how => patch('pattern', { how })} />{p.how === 'edge' && rows('pattern', p, [pct('edge', 'Border height', 0.02, 0.45, 0.14)])}</>}</> },
      ]} />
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
  const many = c.mode === 'duet' || c.mode === 'blend' || c.mode === 'mosaic'
  return <>
    <div className="filaments">{c.palette.map((h, i) => (
      <label key={i} style={{ '--c': h } as any}><input type="color" value={h} aria-label={`Filament ${i + 1} colour`} onChange={e => patch('color', { palette: c.palette.map((x, k) => (k === i ? e.target.value : x)) }, `pal${i}`)} /><span>{i + 1}</span></label>))}
    </div>
    <Choice label="Colour style" value={c.mode} onPick={mode => patch('color', { mode })}
      options={[{ id: 'duet', label: 'Two-tone' }, { id: 'stripes', label: 'Stripes' }, { id: 'mosaic', label: 'Two-tone stripes' }, { id: 'blend', label: 'Blend' }, { id: 'sunset', label: 'Blend all four' }, { id: 'solid', label: 'One colour' }]} />
    {c.mode === 'duet' && <p>Layers take turns. Where a stitch pushes out you see the first colour, elsewhere the second.</p>}
    {c.mode === 'mosaic' && <p>The stitches change colour in stripes, over one background colour.</p>}
    {c.mode === 'sunset' && <p>Colours 1 to 4 melt into each other from the foot to the top.</p>}
    {c.mode === 'sunset' ? null : c.mode === 'stripes' || c.mode === 'mosaic' ? <><div className="stripes">
      {c.stripes.map((s, i) => <div key={i}><Spools d={d} label={`Stripe ${i + 1} colour`} value={s.slot} onPick={slot => stripe(i, { slot })} />
        <Slider label={`Stripe ${i + 1}`} value={s.h} min={1} max={80} step={0.5} unit=" mm" onChange={h => stripe(i, { h }, `h${i}`)} />
        {c.stripes.length > 1 && <button className="x" aria-label={`Remove stripe ${i + 1}`} onClick={() => patch('color', { stripes: c.stripes.filter((_, k) => k !== i) })}>×</button>}</div>)}
      <button className="soft" disabled={c.stripes.length >= 24} onClick={() => patch('color', { stripes: [...c.stripes, { slot: (c.stripes[c.stripes.length - 1].slot + 1) % 4, h: 8 }] })}>Add a stripe</button>
    </div>
      {c.mode === 'mosaic' && <div className="pair"><span>Background</span><Spools d={d} label="Background colour" value={c.b} onPick={b => patch('color', { b })} /></div>}</> : <>
      <div className="pair"><span>{c.mode === 'solid' ? 'Colour' : c.mode === 'duet' ? 'Stitches' : 'Bottom'}</span><Spools d={d} label="First colour" value={c.a} onPick={a => patch('color', { a })} /></div>
      {many && <div className="pair"><span>{c.mode === 'duet' ? 'Background' : 'Top'}</span><Spools d={d} label="Second colour" value={c.b} onPick={b => patch('color', { b })} /></div>}
    </>}
    <More groups={[{ id: 'sets', label: 'Colour sets', body: <div className="sets">{PALETTES.map((p, i) => <button key={i} aria-label={`Colour set ${i + 1}`} onClick={() => patch('color', { palette: [...p] })}>{p.map(h => <i key={h} style={{ background: h }} />)}</button>)}</div> }]} />
  </>
}

/** One layer seen from above, exactly as the nozzle will draw it. */
function LayerFromAbove({ path, layer, palette, lw }: { path: Toolpath; layer: number; palette: string[]; lw: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!, w = c.clientWidth, k = Math.min(devicePixelRatio, 2); c.width = c.height = w * k
    const g = c.getContext('2d')!, a = path.layerStart[layer], b = path.layerStart[layer + 1]
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (let i = a; i < b; i++) if (path.meta[4 * i + 1] !== 65535) { const x = path.pos[3 * i], y = path.pos[3 * i + 1]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
    const s = ((w - 20) / Math.max(x1 - x0, y1 - y0)) * k
    g.lineWidth = Math.max(1.5 * k, lw * 0.85 * s); g.lineJoin = g.lineCap = 'round'; g.strokeStyle = palette[path.layerSlot[layer]]
    g.beginPath(); let pen = false
    for (let i = a; i < b; i++) {
      if (path.meta[4 * i + 1] === 65535) { pen = false; continue }
      const x = (path.pos[3 * i] - (x0 + x1) / 2) * s + c.width / 2, y = c.height / 2 - (path.pos[3 * i + 1] - (y0 + y1) / 2) * s
      pen ? g.lineTo(x, y) : g.moveTo(x, y); pen = path.meta[4 * i + 2] !== TRAVEL
    }
    g.stroke()
  }, [path, layer, palette, lw])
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
    {path && <More groups={[{ id: 'above', label: 'See a layer from above', body: <><LayerFromAbove path={path} layer={layer} palette={d.color.palette} lw={d.print.lw} />
      {!b && <Slider label="Layer" value={layer + 1} min={1} max={L} onChange={v => setLook((v - 0.5) / L)} />}</> }]} />}
  </>
}

export const clock = (s: number) => { const m = Math.round(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min` }

export function PrintStep({ d, path, busy, onSave }: { d: Design; path: Toolpath | null; busy: boolean; onSave: (kind: 'gcode' | '3mf') => void }) {
  const p = d.print, s = path?.stats, stop = s?.warnings.some(w => w.level === 'stop'), bambu = PRINTERS[p.printer].flavor === 'bambu', usual = heat(p.printer, p.material)
  const area = beadArea(p.lw, p.lh), real = pace(d), two = (v: number) => Math.round(v * 100) / 100
  const limit = (key: string, v: number, set: Partial<Design['print']>) => patch('print', { ...set, machines: { ...p.machines, [`${p.printer}.${key}`]: v } }, key)
  const [settings, setSettings] = useState(false)
  return <>
    <button className="settings" aria-expanded={settings} onClick={() => setSettings(!settings)}>
      <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 10h12M23 10h4M5 22h4M15 22h12M20 7v6M12 19v6" /></svg>
      <span>{PRINTERS[p.printer].name}<small>{p.material} {p.nozzle}°, bed {p.bed}°, {p.tip} mm nozzle</small></span><b>{settings ? 'Done' : 'Settings'}</b>
    </button>
    {settings ? <>
      <h3>Printer</h3>
      <Choice label="Printer" value={p.printer} options={(Object.keys(PRINTERS) as PrinterId[]).map(id => ({ id, label: PRINTERS[id].name }))} onPick={printer => patch('print', setup(p, printer, p.material))} />
      <p>{PRINTERS[p.printer].note}</p>
      <h3>Filament</h3>
      <Choice label="Filament" value={p.material} options={(Object.keys(MATERIALS) as Material[]).map(id => ({ id, label: id }))} onPick={m => patch('print', setup(p, p.printer, m))} />
      {rows('print', p, [['nozzle', 'Nozzle temperature', 180, 270, 1, ' °C', 1, usual.nozzle], ['bed', 'Bed temperature', 0, 90, 1, ' °C', 1, usual.bed]])}
      <h3>Nozzle size and line</h3>
      <Choice label="Nozzle size" value={String(p.tip)} options={[...new Set([0.2, 0.4, 0.6, 0.8, 1, 1.2, p.tip])].sort((a, b) => a - b).map(v => ({ id: String(v), label: String(v) }))} onPick={v => limit('tip', Number(v), line(Number(v)))} />
      <p>In mm. Pick the one fitted to your printer.</p>
      {rows('print', p, [['lw', 'Line thickness', p.tip, two(p.tip * p.wide), 0.01, ' mm', 1, line(p.tip).lw], ['lh', 'Layer height', two(p.tip * 0.2), two(p.tip * 0.8), 0.01, ' mm', 1, line(p.tip).lh], ['speed', 'Top speed', 5, 200, 1, ' mm/s', 1, 45]])}
      <p role="status">{real < p.speed - 0.5 ? `This line slows the print to ${real < 10 ? real.toFixed(1) : Math.round(real)} mm/s, to stay under ${p.flow} mm³/s of plastic.` : `Uses ${(real * area * (1 + d.stitch.extra)).toFixed(1)} of ${p.flow} mm³/s of plastic.`}</p>
      <button className="soft" onClick={() => patch('print', { lw: two(p.tip * p.wide), lh: line(p.tip).lh })}>Thickest line</button>
      <More groups={[
        { id: 'limits', label: 'Machine limits', body: <><p>Kept for the {PRINTERS[p.printer].name}. Raise them only if your nozzle and hot end can do more.</p>
          <Slider label={`Most plastic for ${p.material}`} value={p.flow} min={1} max={40} step={0.5} unit=" mm³/s" home={usual.flow} onChange={flow => limit(`${p.material}.flow`, flow, { flow })} />
          <Slider label="Widest line allowed" value={p.wide} min={1} max={3} step={0.05} scale={100} unit="% of nozzle" home={2} onChange={wide => limit('wide', wide, { wide, lw: Math.min(p.lw, two(p.tip * wide)) })} /></> },
        { id: 'base', label: 'Base and walls', body: <>{rows('print', p, [['floor', 'Solid floor layers', 0, 10, 1, '', 1, 4], ['brim', 'Brim rings', 0, 15, 1, '', 1, 0]])}
          <WallLoops d={d} />
          <Toggle label="Wipe tower" note="Cleans the nozzle beside the piece when colours change often." on={p.tower} onChange={tower => patch('print', { tower })} /></> },
      ]} />
      <button className="soft" onClick={() => patch('print', { ...defaultDesign().print, printer: p.printer, material: p.material, ...usual, machines: Object.fromEntries(Object.entries(p.machines).filter(([k]) => !k.startsWith(`${p.printer}.`))) })}>Reset settings</button>
    </> : <>
      {s && <dl><div><dt>Time, roughly</dt><dd>{clock(s.seconds)}</dd></div><div><dt>Filament</dt><dd>{Math.round(s.grams.reduce((a, b) => a + b))} g</dd></div><div><dt>Colour changes</dt><dd>{s.changes}</dd></div></dl>}
      {s?.warnings.map(w => <p key={w.text} className={`note ${w.level}`}>{w.text}</p>)}
      <button className="main" disabled={!s || stop || busy} onClick={() => onSave(bambu ? '3mf' : 'gcode')}>{busy ? 'Writing the G-code…' : 'Save G-code'}</button>
      {bambu && <button className="soft" disabled={!s || stop || busy} onClick={() => onSave('gcode')}>Save plain G-code instead</button>}
      <p className="fine">New machine code. Watch the first print and stay near the power switch.</p>
    </>}
  </>
}
