import { useEffect, useMemo, useRef, useState } from 'react'
import { type Band, type Design, type FromType, type Part, type PlaqueForm, type Section, type Trophy, type Candle, type Insert, type Lamp, type Mount, freshLamp, FLAME_SAFE, INSERTS, freshCandle, SECTIONS, freshTrophy, sectionOf, shapeGroups, type PrinterId, MOTIONS, MOTION_GROUPS, RISES, SHAPES, PATTERN_GROUPS, PUFFS, PUFF_GROUPS, STITCHES, type PatternType, type PuffType, clamp, defaultDesign, presetShape, takesTurns } from '../engine/design.ts'
import { REELS, labelOf } from '../engine/materials.ts'
import type { Variant } from '../engine/variants.ts'
import { Package } from './package.tsx'
import { TRAVEL, beadArea, logoSpot, pace } from '../engine/path.ts'
import type { Shown } from '../engine/thin.ts'
import { PRINTERS, heat, line, setup, spool, dyed, inStep, places, type Spool } from '../engine/printers.ts'
import { primeOf } from '../engine/purge.ts'
import { fitGlass, liner, tube } from '../engine/glass.ts'
import { outlines } from '../engine/shape.ts'
import { isTile } from '../engine/pattern.ts'
import { isRaised, isSingle } from '../engine/relief.ts'
import { MOST_PARTS } from '../engine/project.ts'
import { PARTS, PART_GROUPS, type PartKind, newPart, refit } from '../engine/parts.ts'
import { PALETTES } from '../engine/surprise.ts'
import { commit, opened, patch, inFilaments, load, spoolsOf, useLoaded } from '../store.ts'
import { type Kept, dropDesign, openKept, useLibrary } from '../library.ts'
import { Choice, Gallery, Icon, Layers, More, moved, Pages, Pick, MotionArt, PartArt, PuffArt, ShapeArt, Slider, StitchArt, Tabs, Thumb, Title, Toggle, patternOption, Dye } from './bits.tsx'
import { LOOK_GROUPS, about, openLook, strong } from './looks.ts'
import { FILL, pieces, room } from '../engine/trophy.ts'
import { cups, fitTo, glassOf, seat, verdict } from '../engine/candle.ts'
import { HOLDERS, type HolderId, JOINS, LAMP_KINDS, MOUNTS, ROD, lampFit } from '../engine/lamp.ts'
import { extremePiece, testPiece, tiltPiece } from '../engine/testpiece.ts'
import { ShapeGraph } from './graph.tsx'
import { useLink } from '../link.ts'
import { LivePrinters, SendPrint } from './printers.tsx'
import { MOTIFS, type Motif, dyesOf, fromFile, letters, story } from './pictures.ts'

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
    <Gallery<PuffType> dense label="Raised forms" value={s.puff} groups={PUFF_GROUPS} options={id => ({ label: PUFFS[id].label, art: <PuffArt id={id} /> })}
      onPick={puff => (puff === 'picture' && !s.puffPic ? file.current!.click() : patch('shape', { ...PUFFS[puff].set, puff }))} adjust={() => <>
    {s.puff !== 'none' && <>
      {rows('shape', s, [['puffOut', 'How far out', 0, 20, 0.5, ' mm'], ...(s.puff === 'rings' ? [] : [['puffAround', 'How many around', 1, single ? 6 : 20, 1] as Row]), ...(single ? [pct('puffAt', 'Height on the piece', 0, 1, 0.6)] : [['puffUp', 'Rows', 1, 16, 1] as Row]),
        pct('puffSize', 'Size', 0.4, 1.6, 1)])}
      {!single && <More groups={[{ id: 'puff', icon: 'form', label: 'Fine-tune it', hint: 'Plumpness, spiral, edges', body: <>{rows('shape', s, [pct('puffFull', 'Plumpness', 0, 1, 0.6), ['puffTurn', 'Spiral', -2, 2, 0.05, ' turns', 1, 0] as Row, pct('puffFade', 'More at the top', -1, 1), pct('puffMix', 'Uneven sizes', 0, 1), pct('puffEdge', 'Plain edge', 0, 0.25, 0.05)])}</> }]} />}
      {s.puff === 'picture' && <button className="soft" onClick={() => file.current!.click()}><Icon name="picture" />Choose another picture</button>}
    </>}
    <More groups={[{ id: 'word', icon: 'word', label: 'Raise a word', hint: 'Up to 6 letters', body: <Words id="raised-word" label="A word, up to 6 letters" most={6} onWord={t => commit({ ...d, shape: { ...s, ...PUFFS.picture.set, puff: 'picture', puffPic: letters(t, 200, 80), puffOut: 4 },
      // letters only read on a calm wall
      stitch: { ...fine(d), type: 'wave', out: 0.6, tall: 1, every: 1 }, pattern: { ...d.pattern, type: 'all' }, color: { ...d.color, mode: takesTurns(d.color.mode) ? 'solid' : d.color.mode } })} /> }]} /></>} />
  </>
}

/** Patterns with chance in them. */
const SHUFFLES: PatternType[] = ['scatter', 'blocks', 'streaks', 'marble', 'clouds', 'ikat', 'smoke', 'dunes', 'water', 'contours', 'aurora', 'rain', 'wood', 'breeze', 'mist', 'dashes', 'pools', 'silk', 'agate', 'maze', 'loops', 'pebbles', 'crackle', 'terrazzo', 'leopard', 'bubbles', 'confetti', 'grass']
const PATTERN_GROUPS_IDS = PATTERN_GROUPS.map(g => ({ label: g.label as string, items: g.items.map(x => x[0]) as PatternType[] }))
const SECOND = PATTERN_GROUPS_IDS.map((g, i) => ({ label: g.label, items: [...(i ? [] : ['none' as const]), ...g.items.filter(x => x !== 'all' && x !== 'image')] }))
const LOOKS = (x: Section | 'creators') => x === 'creators' ? LOOK_GROUPS.filter(g => g.by).map(g => ({ label: g.label, items: g.items.map(l => l.label) })) : [...LOOK_GROUPS.filter(g => !g.by).map(g => ({ label: g.label, items: g.items.filter(l => sectionOf(l.shape.preset) === x).map(l => l.label) })), { label: 'By creators', items: LOOK_GROUPS.filter(g => g.by).flatMap(g => g.items.filter(l => sectionOf(l.shape.preset) === x).map(l => l.label)) }].filter(g => g.items.length), ALL_LOOKS = LOOK_GROUPS.map(g => ({ label: g.label, items: g.items.map(l => l.label) })), BY_NAME = new Map(LOOK_GROUPS.flatMap(g => g.items.map(l => [l.label, l] as const))), PLAIN = defaultDesign()

function WallLoops({ d }: { d: Design }) {
  const n = d.print.loops, thick = d.print.lw * (1 + (n - 1) * 0.92)
  return <section className="loops"><div className="slider"><span>Wall thickness</span><b className="value">{thick.toFixed(1)} mm</b></div>
    <Choice label="Wall loops" value={String(n)} options={(d.shape.trophy ? [3, 4, 5, 6] : [1, 2, 3, 4, 5, 6]).map(i => ({ id: String(i), label: String(i) }))} onPick={v => patch('print', { loops: Number(v) })} />
    </section>
}

/** What is on the wall stays when the shape under it changes, as many of it as fit, and so do the stitches. */
export const onShape = (d: Design, id: string): Design => {
  const s = d.shape, to = presetShape(id), k = to.width / s.width
  const trophy = s.trophy ?? (sectionOf(id) === 'trophy' ? freshTrophy() : null)
  const next: Design = { ...d, print: trophy ? strong(d.print) : d.print, shape: { ...to, ...Object.fromEntries(Object.entries(s).filter(([k]) => k.startsWith('puff'))), ...refit(s, to), trophy }, stitch: { ...d.stitch, count: clamp(2 * Math.round((d.stitch.count * k) / 2), 12, 240) } }
  const fresh = sectionOf(id) === 'candle' ? freshCandle(insertFor(id), FLAME_SAFE.includes(d.print.material)) : null
  const candle = fresh && (!d.candle || id === 'cluster') ? { ...fresh, cups: id === 'cluster' ? to.lobes : 1 } : d.candle && { ...d.candle, cups: d.candle.cups > 1 && to.lobes === d.candle.cups ? d.candle.cups : 1 }
  if (candle) return { ...next, section: 'candle', candle, glass: glassOf(next, candle) }
  if (to.open) return { ...next, section: 'lamp', lamp: d.lamp ?? freshLamp() }
  if (d.lamp) return { ...next, lamp: null }
  return d.glass.on ? { ...next, glass: fitGlass(next) } : next
}
/** The glass or candle a candle holder form is made for first. */
export const insertFor = (preset: string): Insert => (preset === 'candlestick' ? 'taper' : ['tealight', 'cluster'].includes(preset) ? 'tealight' : ['storm', 'hurricane', 'sleeve'].includes(preset) ? 'pillar' : 'votive')

export type SavePart = 'container' | 'body' | 'top' | 'seat' | 'crown' | 'fit' | 'test' | 'extreme' | 'tilt' | 'plaque'
type Save = (kind: 'gcode' | '3mf', part?: SavePart) => void
const litres = (d: Design) => { const g = d.glass, ring = outlines(tube(g), 1, 96)[0]; let a = 0; for (let i = 0, n = ring.length; i < n; i += 2) a += ring[i] * ring[(i + 3) % n] - ring[(i + 2) % n] * ring[i + 1]; const ml = (a / 2) * g.height * (1 + g.foot + g.foot ** 2) / 3000; return ml < 1000 ? `${Math.round(ml / 10) * 10} ml` : `${(ml / 1000).toFixed(1)} litres` }
function GlassInside({ d, widest, busy, onSave }: { d: Design; widest: number | null; busy: boolean; onSave: Save }) {
  const g = d.glass, set = (x: Partial<Design['glass']>, key = '') => commit({ ...d, glass: { ...g, ...x } }, key && `glass.${key}`)
  const free = Math.floor(widest ?? g.width), fits = free >= g.width, bambu = PRINTERS[d.print.printer].flavor === 'bambu', tall = PRINTERS[d.print.printer].bed[2] - 6
  const stop = g.on && !logoSpot(liner(d)).fits
  return <>
    <Toggle label="Put a container inside" note="Holds water, so the printed piece stays dry." on={g.on} onChange={on => commit({ ...d, glass: on ? fitGlass(d) : { ...g, on } })} />
    {g.on && <>
      <p role="status">{widest === null ? 'Measuring the space inside…' : fits ? `Fits, up to ${free} mm. Holds about ${litres(d)}.` : free < 20 ? 'The neck is too narrow for a container.' : `Too wide. There is room for ${free} mm at this form and height.`}</p>
      <Choice label="Container form" value={String(g.sides)} options={[{ id: '0', label: 'Round' }, { id: '4', label: 'Square' }, { id: '6', label: 'Six sides' }]} onPick={v => set({ sides: Number(v) })} />
      <Slider label="Container width" value={g.width} min={20} max={300} step={0.5} unit=" mm" onChange={width => set({ width }, 'w')} />
      <Slider label="Base width" value={Math.round(g.width * g.foot * 2) / 2} min={Math.ceil(g.width * 0.4)} max={g.width} step={0.5} unit=" mm" home={g.width} onChange={w => set({ foot: clamp(w / g.width, 0.4, 1) }, 'b')} />
      <Slider label="Container height" value={g.height} min={20} max={tall} unit=" mm" onChange={height => set({ height }, 'h')} />
      <Slider label="Free space all round" value={g.gap} min={0.5} max={8} step={0.1} unit=" mm" home={1.5} onChange={gap => set({ gap }, 'g')} />
      <div className="row"><button className="soft" onClick={() => commit({ ...d, glass: fitGlass(d) })}><Icon name="size" />Fit straight</button>
        <button className="soft" onClick={() => commit({ ...d, glass: fitGlass(d, true) })}><Icon name="glass" />Fit fullest</button></div>
      <More groups={[{ id: 'own', icon: 'print', label: 'No glass? Print the container', hint: 'A separate file, the same size', body: <>
      <Slider label="Container wall loops" value={g.loops} min={1} max={6} home={3} onChange={loops => set({ loops }, 'l')} />
      <div className="pair"><span>Colour</span><Spools d={d} label="Container colour" value={g.slot} onPick={slot => set({ slot })} /></div>
      {stop && <ul className="notes"><li className="stop">Too narrow to print: the Nexify logo needs a base about 40 mm wide.</li></ul>}
      <button className="main" disabled={busy || stop} onClick={() => onSave(bambu ? '3mf' : 'gcode', 'container')}><Icon name="save" />{busy ? 'Writing the G-code…' : 'Save container G-code'}</button>
      </> }]} />
    </>}
  </>
}

/** The lamp's sizes, the same in Gcodnex and Stlnex: its kind, its join to the metal, the holder and bulb, and how many parts the shade prints in. Stlnex pendants hang on their own flange, so `crowns` is off there. */
export function LampFields({ l, set, crowns = true }: { l: Lamp; set: (x: Partial<Lamp>, key?: string) => void; crowns?: boolean }) {
  const hangs = l.kind === 'pendant', onRod = !hangs && (l.join === 'tube' || l.join === 'socket'), holds = !hangs || crowns
  const size = (k: keyof Lamp, label: string, min: number, max: number) => <Slider label={label} value={l[k] as number} min={min} max={max} step={0.5} unit=" mm" onChange={v => set({ [k]: v }, k)} />
  return <>
    <Choice label="Lamp" value={l.kind} options={LAMP_KINDS} onPick={id => { const k = LAMP_KINDS.find(k => k.id === id)!; set({ kind: k.id, join: k.join, rod: ROD[k.join] }) }} />
    {!hangs && <Choice label="Metal join" value={l.join} options={JOINS} onPick={id => set({ join: id as Lamp['join'], rod: ROD[id as Lamp['join']] })} />}
    <Choice label="Holder" value={l.holder} options={(Object.keys(HOLDERS) as HolderId[]).map(id => ({ id, label: HOLDERS[id].label }))} onPick={id => { const h = HOLDERS[id as HolderId]; set({ holder: id, skirt: h.skirt, body: h.body, length: h.length, nipple: h.nipple, cable: h.cable, bulbD: h.bulbD, bulbL: h.bulbL }) }} />
    {holds && !onRod && <Choice label="Holder fit" value={l.mount} options={MOUNTS} onPick={mount => set({ mount: mount as Mount })} />}
    {holds && <Choice label={hangs ? 'Crown' : 'Foot plate'} value={l.spider ? 'spider' : 'plate'} options={[{ id: 'plate', label: 'Plate' }, { id: 'spider', label: hangs ? 'Spider' : 'Windows' }]} onPick={v => set({ spider: v === 'spider' })} />}
    {onRod && size('rod', l.join === 'tube' ? 'Tube width' : 'Rod width', 6, 40)}
    {onRod && size('rise', 'Holder base above the plate', 0, 150)}
    {l.join === 'plate' && !hangs && <>{size('screw', 'Screw width', 2, 8)}{size('spacing', 'Screw spacing', 20, 200)}</>}
    {l.join === 'ring' && !hangs && <>{size('ring', 'Ring frame width', 60, 400)}{size('wire', 'Ring wire', 2, 12)}</>}
    {holds && !onRod && l.mount === 'ring' && size('skirt', 'Skirt thread', 20, 60)}
    {holds && !onRod && l.mount === 'nipple' && size('nipple', 'Nipple tube', 6, 14)}
    {holds && !onRod && l.mount === 'snap' && size('body', 'Holder body', 20, 60)}
    {holds && size('length', 'Holder length', 20, 120)}
    {holds && size('bulbD', 'Bulb width', 20, 140)}
    {holds && size('bulbL', 'Bulb length', 20, 220)}
    {hangs && crowns && size('lip', 'Plate depth below the rim', 4, 60)}
    {!hangs && <Choice label="Print the shade in" value={String(l.parts)} options={[1, 2, 3, 4].map(n => ({ id: String(n), label: n === 1 ? 'One piece' : `${n} parts` }))} onPick={v => set({ parts: Number(v) })} />}
  </>
}

/** The lamp's holder, how it holds on, and the plate the shade hangs from or stands on, with its join to the metal. */
function LampPart({ d, busy, onSave }: { d: Design; busy: boolean; onSave: Save }) {
  const l = d.lamp!, set = (x: Partial<Lamp>, key = '') => commit({ ...d, lamp: { ...l, ...x } }, key && `lamp.${key}`), hangs = l.kind === 'pendant'
  const fit = useMemo(() => lampFit(d, l), [d.shape, d.print, l]) // eslint-disable-line
  const kind = PRINTERS[d.print.printer].flavor === 'bambu' ? '3mf' : 'gcode'
  return <>
    <LampFields l={l} set={set} />
    <ul className="notes">{fit.say.length ? fit.say.map(t => <li key={t} className="stop">{t}</li>) : <li role="status">{hangs ? `Crown plate ${Math.round(fit.plate)} mm, resting ${Math.round(l.lip)} mm below the rim. The bulb keeps ${Math.floor(fit.bulbRoom)} mm of air.` : `Foot plate ${Math.round(fit.plate)} mm. The bulb keeps ${Math.floor(fit.bulbRoom)} mm of air.`}</li>}</ul>
    <button className="soft" disabled={busy || !fit.ok} onClick={() => onSave(kind, 'crown')}><Icon name="save" />{hangs ? (l.spider ? 'Save crown spider' : 'Save crown plate') : 'Save foot plate'}</button>
    {!hangs && <button className="soft" disabled={busy} onClick={() => onSave(kind, 'fit')}><Icon name="save" />Save fit test</button>}
  </>
}

const LIGHTS = [{ id: 'flame', label: 'Real flame' }, { id: 'led', label: 'LED' }]
/** What the holder holds, whether it burns, and how the glass sits. */
function CandlePart({ d, free, busy, onSave }: { d: Design; free: number | null; busy: boolean; onSave: Save }) {
  const c = d.candle
  if (!c) return <button className="soft" onClick={() => { const n = freshCandle(insertFor(d.shape.preset), FLAME_SAFE.includes(d.print.material)); commit({ ...d, section: 'candle', candle: n, glass: glassOf(d, n) }) }}><Icon name="plus" />Make it a candle holder</button>
  const set = (x: Partial<Candle>, key = '') => { const n = { ...c, ...x }; commit({ ...d, candle: n, glass: glassOf(d, n) }, key && `candle.${key}`) }
  const many = c.cups > 1, shared = useMemo(() => (many ? cups(d, d.glass) : null), [many, d.shape, d.print, d.glass]) // eslint-disable-line
  const v = verdict(d, c, many ? shared?.width ?? 0 : free), taper = c.insert === 'taper', ring = useMemo(() => seat(d, c), [d.shape, d.print, c]) // eslint-disable-line
  const kind = PRINTERS[d.print.printer].flavor === 'bambu' ? '3mf' : 'gcode'
  const inserts = (Object.keys(INSERTS) as Insert[]).filter(i => !c.flame || INSERTS[i].flame).map(id => ({ id, label: INSERTS[id].label }))
  return <>
    <Choice label="Light" value={c.flame ? 'flame' : 'led'} options={LIGHTS} onPick={v => set(v === 'flame' ? { ...(INSERTS[c.insert].flame ? {} : freshCandle('tealight')), flame: true, seat: c.insert !== 'taper' } : { flame: false })} />
    <Choice label="Holds" value={c.insert} options={inserts} onPick={i => { const n = freshCandle(i as Insert, c.flame); set({ ...n, seat: n.seat && c.seat }) }} />
    <Slider label={taper ? 'Candle width' : 'Glass width'} value={c.width} min={taper ? 10 : 20} max={taper ? 40 : 200} step={0.5} unit=" mm" home={INSERTS[c.insert].width} onChange={width => set({ width }, 'w')} />
    {!taper && <Slider label="Glass height" value={c.height} min={15} max={PRINTERS[d.print.printer].bed[2] - 6} step={1} unit=" mm" home={INSERTS[c.insert].height} onChange={height => set({ height }, 'h')} />}
    {!taper && <Choice label="Glasses" value={String(c.cups)} options={[1, 3, 4, 5, 6].map(i => ({ id: String(i), label: String(i) }))} onPick={v => { const n = { ...c, cups: Number(v) }; commit({ ...d, candle: n, shape: n.cups > 1 ? { ...d.shape, lobes: n.cups, lobeDepth: Math.max(0.18, d.shape.lobes === n.cups ? d.shape.lobeDepth : 0.22), twist: 0 } : d.shape, glass: glassOf(d, n) }, 'candle.n') }} />}
    {!taper && <Choice label="Glass sits" value={c.seat ? 'seat' : 'loose'} options={[{ id: 'seat', label: 'In a seat ring' }, { id: 'loose', label: 'Loose' }]} onPick={v => set({ seat: v === 'seat' })} />}
    <ul className="notes"><li className={v.ok ? '' : 'stop'} role="status">{v.say}</li>{c.seat && !taper && !ring && <li>The glass fits snugly, so it needs no seat ring.</li>}</ul>
    <div className="row"><button className="soft" onClick={() => commit(fitTo(d, c))}><Icon name="size" />Fit the piece to it</button>
      {c.seat && !taper && <button className="soft" disabled={busy || !ring} onClick={() => onSave(kind, 'seat')}><Icon name="save" />{c.cups > 1 ? `Save seat ring (print ${c.cups})` : 'Save seat ring'}</button>}</div>
  </>
}

const FORMS: { id: PlaqueForm; label: string }[] = [{ id: 'rounded', label: 'Rounded' }, { id: 'rect', label: 'Square corners' }, { id: 'cut', label: 'Cut corners' }, { id: 'oval', label: 'Oval' }, { id: 'arch', label: 'Arch' }, { id: 'shield', label: 'Shield' }]
const PLATES = [['metal', 'Metal', 1.5], ['acrylic', 'Acrylic', 3], ['wood', 'Wood or MDF', 4]] as const
/** The plaque face, the top that prints by itself, and the room for weight. */
function TrophyPart({ part, d, busy, onSave }: { part: 'plaque' | 'top'; d: Design; busy: boolean; onSave: Save }) {
  const t = d.shape.trophy, s = d.shape
  const ml = useMemo(() => (t ? room(d) : 0), [s, d.print.loops, d.print.lw, d.print.lh, d.print.floor]) // eslint-disable-line
  if (!t) return <button className="soft" onClick={() => commit({ ...d, section: 'trophy', shape: { ...s, trophy: freshTrophy() }, print: strong(d.print) })}><Icon name="plus" />Add a plaque and a separate top</button>
  const set = (x: Partial<Trophy>, key = '') => commit({ ...d, shape: { ...s, trophy: { ...t, ...x } } }, key && `trophy.${key}`)
  const plate = PLATES.find(p => p[2] === t.thick)?.[0] ?? 'own', bambu = PRINTERS[d.print.printer].flavor === 'bambu', kind = bambu ? '3mf' : 'gcode'
  const two = t.top ? pieces(d) : null, tight = !!two && two.body.shape.win!.rs < 10
  if (part === 'plaque') return <>
    <Toggle label="Plaque" on={t.plaque} onChange={plaque => set({ plaque })} />
    {t.plaque && <>
      <Choice label="Plaque form" value={t.form} options={FORMS} onPick={form => set({ form })} />
      <Choice label="Plaque material" value={plate} options={[...PLATES.map(([id, label]) => ({ id, label })), { id: 'own', label: 'Other' }]} onPick={v => { const p = PLATES.find(x => x[0] === v); if (p) set({ thick: p[2] }) }} />
      <Slider label="Plaque thickness" value={t.thick} min={0.5} max={8} step={0.1} unit=" mm" onChange={thick => set({ thick }, 'k')} />
      <Slider label="Plaque width" value={t.w} min={15} max={Math.max(20, Math.round(s.width * 1.2))} step={0.5} unit=" mm" onChange={w => set({ w }, 'w')} />
      <Slider label="Plaque height" value={t.h} min={10} max={Math.max(15, Math.round(s.height * 0.6))} step={0.5} unit=" mm" onChange={h => set({ h }, 'h')} />
      <Slider label="Plaque position, up" value={t.at} min={0.05} max={0.9} step={0.01} unit="%" scale={100} onChange={at => set({ at }, 'a')} />
      <Slider label="Plaque position, around" value={t.turn} min={-180} max={180} step={1} unit="°" home={0} onChange={turn => set({ turn }, 't')} />
      <Choice label="Plaque face" value={t.flat ? 'flat' : 'curve'} options={[{ id: 'flat', label: 'Flat' }, { id: 'curve', label: 'Follows the curve' }]} onPick={v => set({ flat: v === 'flat' })} />
      <button className="soft" disabled={busy} onClick={() => onSave('gcode', 'plaque')}><Icon name="save" />Save plaque drawing (DXF)</button>
    </>}
  </>
  return <>
    <Toggle label="Print the top separately" on={t.top} onChange={top => set({ top })} />
    {t.top && <>
      <Slider label="Where the top parts" value={t.split} min={0.3} max={0.95} step={0.01} unit="%" scale={100} onChange={split => set({ split }, 's')} />
      <Slider label="Fit of the top" value={t.fit} min={0} max={0.6} step={0.05} unit=" mm" home={0.2} onChange={fit => set({ fit }, 'f')} />
      {tight && <ul className="notes"><li className="stop">The top is too narrow here to hold on firmly. Move the parting lower or make the piece wider.</li></ul>}
      <div className="row"><button className="soft" disabled={busy || tight} onClick={() => onSave(kind, 'body')}><Icon name="save" />Save body</button>
        <button className="soft" disabled={busy || tight} onClick={() => onSave(kind, 'top')}><Icon name="save" />Save top</button></div>
    </>}
    <p role="status">Room for weight: about {Math.round(ml)} ml{t.top ? '' : ' (clay only, with an open top)'}. {FILL.filter((_, i) => t.top || i === 2).map(([n, g]) => `${n} ${Math.round((ml * g) / 10) * 10} g`).join(' · ')}</p>
  </>
}

const KEPT_IN = { looking: 'Loading…', account: 'Kept in your account', browser: 'Kept in this browser only' }
const tintOf = (d: Design) => spoolsOf(d.print.printer).map(s => s.color).join()
function MyDesigns({ d, say, onKeep, busy, onBatch }: { d: Design; say: (s: string) => void; onKeep: () => void; busy: boolean; onBatch: (all: Design[]) => void }) {
  useLoaded(); const tint = tintOf(d); const { items, place } = useLibrary(), [sure, setSure] = useState('')
  const attempt = async (f: () => unknown) => { try { await f() } catch (e) { say(e instanceof Error ? e.message : String(e)) } }
  const drop = (x: Kept) => { if (sure !== x.id) return setSure(x.id); setSure(''); attempt(async () => { await dropDesign(x.id); say(`${x.name} is removed.`) }) }
  return <Pages>
    <button className="soft" onClick={onKeep}><Icon name="plus" />Save this design</button>
    <small>{KEPT_IN[place]}</small>
    {items.length > 1 && <button className="soft" disabled={busy} onClick={() => { try { onBatch(items.map(x => inFilaments(openKept(x, d)))) } catch (e) { say(e instanceof Error ? e.message : String(e)) } }}><Icon name="save" />{busy ? 'Writing the G-code…' : `Save all ${items.length} as G-code`}</button>}
    {!!items.length && <ul className="mine">{items.map(x => <li key={x.id}>
      <button onClick={() => attempt(() => opened(inFilaments(openKept(x, d))))}><Thumb tint={tint} id={x.id} make={() => inFilaments(openKept(x, d))} /><span>{x.name}<small>{new Date(x.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</small></span></button>
      <button className={sure === x.id ? 'sure' : ''} aria-label={sure === x.id ? `Tap again to remove ${x.name}` : `Remove ${x.name}`} onClick={() => drop(x)} onBlur={() => setSure('')}>{sure === x.id ? 'Remove?' : <Icon name="bin" />}</button></li>)}</ul>}
  </Pages>
}

/** What kind of piece is being made. Each section has its own ready designs and base shapes. */
const sectionsOf = (d: Design) => ({ value: d.section, options: SECTIONS, onPick: (section: Section) => commit({ ...d, section }) })

/** Step 1: something finished to start from. */
export function DesignStep({ d, say, onKeep, busy, onBatch }: { d: Design; say: (s: string) => void; onKeep: () => void; busy: boolean; onBatch: (all: Design[]) => void }) {
  useLoaded(); const tint = tintOf(d), mine = useLibrary(), [own, setOwn] = useState(false), [made, setMade] = useState(false), kind = SECTIONS.find(x => x.id === d.section)!.label
  const groups = useMemo(() => LOOKS(made ? 'creators' : d.section), [d.section, made])
  return <>
    <Tabs label="Which designs" value={own ? 'mine' : 'ready'} onPick={v => setOwn(v === 'mine')} options={[{ id: 'ready', icon: 'design', label: `Ready (${groups.reduce((n, g) => n + g.items.length, 0)})` }, { id: 'mine', icon: 'heart', label: `Mine (${mine.items.length})` }]} />
    {!own && <div className="kinds" role="group" aria-label="What you are making">{SECTIONS.map(x => <button key={x.id} aria-pressed={!made && x.id === d.section} onClick={() => { setMade(false); commit({ ...d, section: x.id }) }}>{x.label}</button>)}<button aria-pressed={made} onClick={() => setMade(true)}>Creators</button></div>}
    {own ? <MyDesigns d={d} say={say} onKeep={onKeep} busy={busy} onBatch={onBatch} /> : <Gallery key={made ? 'creators' : d.section} find dense all={made ? 'All creators' : `All ${kind.toLowerCase()}`} label="Ready designs" value={BY_NAME.has(d.name) ? d.name : null} groups={groups} every={ALL_LOOKS} words={id => about(BY_NAME.get(id)!)} options={id => ({ label: id, art: <Thumb tint={tint} id={id} make={() => inFilaments(openLook(BY_NAME.get(id)!, { ...PLAIN, print: { ...PLAIN.print, printer: d.print.printer } }))} /> })} onPick={id => opened(inFilaments(openLook(BY_NAME.get(id)!, d)))} />}
  </>
}
const FROM: { id: FromType; label: string }[] = [{ id: 'round', label: 'Round' }, { id: 'heart', label: 'Heart' }, { id: 'drop', label: 'Drop' }, { id: 'leaf', label: 'Leaf' }, { id: 'cross', label: 'Cross' }, { id: 'cloud', label: 'Cloud' }, { id: 'gear', label: 'Gear' }, { id: 'bean', label: 'Bean' }, { id: 'house', label: 'House' }]
export function ShapeStep({ d, free, busy, onSave }: { d: Design; /** Widest container that fits inside, mm. */ free: number | null; busy: boolean; onSave: Save }) {
  const s = d.shape, bed = PRINTERS[d.print.printer].bed
  const split = (n: 'necks' | 'legs') => <Choice label={n} options={[1, 2, 3, 4, 5, 6].map(i => ({ id: String(i), label: i === 1 ? 'None' : String(i) }))} value={String(s[n])}
    onPick={v => patch('shape', { [n]: Number(v) })} />
  return <>
    <ShapeGraph shape={s} bed={bed} onChange={set => patch('shape', set, 'knots')} />
    <Gallery<string> dense label="Base shapes" value={s.preset} groups={shapeGroups(d.section)} sections={sectionsOf(d)} options={id => ({ label: SHAPES[id].label, art: <ShapeArt id={id} /> })}
      onPick={id => commit(onShape(d, id))} adjust={() => <>
    <More groups={[
      ...(d.lamp ? [
        { id: 'lamp', icon: 'sun' as const, label: 'Lamp', hint: 'Kind of lamp, holder, metal join and the plate', now: LAMP_KINDS.find(k => k.id === d.lamp!.kind)!.label, body: <LampPart d={d} busy={busy} onSave={onSave} /> }] : []),
      ...(d.section === 'candle' || d.candle ? [
        { id: 'candle', icon: 'glass' as const, label: 'Candle', hint: 'Flame or LED, the glass or taper, and its seat', now: d.candle ? (d.candle.flame ? 'Flame' : 'LED') : '', body: <CandlePart d={d} free={free} busy={busy} onSave={onSave} /> }] : []),
      ...(d.section === 'trophy' || s.trophy ? [
        { id: 'plaque', icon: 'ready' as const, label: 'Plaque', hint: 'Its form, size, place and drawing', now: s.trophy?.plaque ? 'On' : '', body: <TrophyPart part="plaque" d={d} busy={busy} onSave={onSave} /> },
        { id: 'top', icon: 'layers' as const, label: 'Separate top', hint: 'A top that prints by itself, and room for weight', now: s.trophy?.top ? 'On' : '', body: <TrophyPart part="top" d={d} busy={busy} onSave={onSave} /> }] : []),
      { id: 'loops', icon: 'loops', label: 'Wall loops', hint: 'For a thicker, stronger wall', now: d.print.loops > 1 ? String(d.print.loops) : '', body: <WallLoops d={d} /> },
      ...d.candle ? [] : [{ id: 'glass', icon: 'glass' as const, label: 'Container inside', hint: 'Holds water, bought or printed', now: d.glass.on ? 'On' : '', body: <GlassInside d={d} widest={free} busy={busy} onSave={onSave} /> }],
      { id: 'cross', icon: 'above', label: 'Shape from above', hint: 'Heart, leaf, petals, flat sides', now: s.from === 'round' ? '' : FROM.find(f => f.id === s.from)!.label, body: <><Choice label="Outline from above" value={s.from} options={FROM} onPick={from => patch('shape', { from })} />{rows('shape', s, [
        ['lobes', 'Petals', 0, 16, 1, '', 1, 0], pct('lobeDepth', 'Petal depth', 0, 0.35, 0.12), pct('lobeSharp', 'Petal point', 0, 1), pct('lobeFade', 'Petals towards the top', -1, 1), ['sides', 'Flat sides', 0, 8, 1, '', 1, 0], pct('soft', 'Corner softness', 0.1, 0.9, 0.3), pct('sideFade', 'Flat sides towards the top', -1, 1), pct('oval', 'Oval', -0.35, 0.35)])}</> },
      { id: 'ribs', icon: 'ribs', label: 'Grooves', hint: 'Upright or spiral channels', now: s.ribs ? String(s.ribs) : '', body: rows('shape', s, [['ribs', 'Grooves', 0, 60, 1, '', 1, 0], ['ribDepth', 'Groove depth', 0, 6, 0.1, ' mm', 1, 1.5], ['ribTurn', 'Groove spiral', -360, 360, 1, '°', 1, 0]]) },
      { id: 'move', icon: 'move', label: 'Movement', hint: 'Twist, lean, bend, sway, wobble', body: rows('shape', s, [
        ['twist', 'Twist', -360, 360, 1, '°', 1, 0], ['swing', 'Twist back and forth', 0, 60, 1, '°', 1, 0], ['swingCount', 'Times', 0.5, 6, 0.5, '', 1, 2],
        pct('lean', 'Lean', -0.4, 0.4), pct('bend', 'Bend', -0.5, 0.5), pct('sway', 'Sway', -0.2, 0.2), pct('organic', 'Handmade wobble', 0, 0.25), pct('asym', 'Lopsided', 0, 0.3), ['seed', 'Wobble version', 1, 99, 1]]) },
      { id: 'necks', icon: 'necks', label: 'Necks', hint: 'Split the top', now: s.necks > 1 ? String(s.necks) : '', body: <>{split('necks')}{s.necks > 1 && rows('shape', s, [pct('neckAt', 'Split height', 0.25, 0.9, 0.65), pct('neckSpread', 'Spread', 0, 0.6), pct('neckThick', 'Thickness', 0.35, 0.9, 0.7)])}</> },
      { id: 'legs', icon: 'legs', label: 'Legs', hint: 'Split the foot', now: s.legs > 1 ? String(s.legs) : '', body: <>{split('legs')}{s.legs > 1 && rows('shape', s, [pct('legAt', 'Join height', 0.1, 0.7, 0.3), pct('legSpread', 'Spread', 0, 0.6), pct('legThick', 'Thickness', 0.35, 0.9, 0.7)])}</> },
    ]} /></>} />
  </>
}

export function StitchStep({ d }: { d: Design }) {
  const s = d.stitch, same = (m: { set: object }) => Object.entries(m.set).every(([k, v]) => s[k as keyof typeof s] === v), motion = MOTIONS.find(same), rise = RISES.find(same)
  const moving = motion?.id !== 'straight' || rise?.id !== 'flat', [tab, setTab] = useState<'form' | 'motion' | 'rise'>('form')
  const tabs = <Tabs label="Stitch or motion" value={tab} onPick={setTab} options={[{ id: 'form', icon: 'stitch', label: 'Stitch' }, { id: 'motion', icon: 'move', label: 'Sideways' }, { id: 'rise', icon: 'wave', label: 'Vertical' }]} />
  if (tab === 'form') return <>
    {tabs}
    <Gallery dense label="Stitches" value={s.type} groups={[{ label: 'Stitches', items: STITCHES.map(x => x[0]) }]} options={id => ({ label: STITCHES.find(x => x[0] === id)![1], art: <StitchArt type={id} width={s.width} /> })} onPick={type => patch('stitch', type === 'line' ? { type, extra: s.extra || 0.6, out: Math.min(s.out, Math.round(d.print.lw * 7) / 10), count: Math.max(s.count, 140), tall: 1, drift: 0 } : { type })} adjust={() => <>
    {rows('stitch', s, [['out', 'How far out', 0, 8, 0.1, ' mm'], ['count', 'How many around', 12, 240, 1], ['tall', 'How tall', 1, 12, 1, ' layers', 1, 3]])}
    <More groups={[
      ...(takesTurns(d.color.mode) && s.type !== 'line' ? [{ id: 'two', icon: 'colour' as const, label: 'Two colours', hint: 'Both stitch, or one on each side', now: s.both || s.sides ? 'On' : '', body: <><Toggle label="Stitch both colours" note="The second colour fills in wherever the first one rests, like knitting with two yarns." on={s.both} onChange={both => patch('stitch', { both })} />
        {rows('stitch', s, [pct('sides', 'A colour on each side', 0, 1)])}</> }] : []),
      { id: 'form', icon: 'form', label: 'Stitch form', hint: 'Fullness, lean, shift, extra plastic', now: s.extra ? 'Extra plastic' : '', body: <>{rows('stitch', s, [pct('width', 'Fullness', 0.2, 0.94, 0.75), ['slant', 'Sideways lean', -1.5, 1.5, 0.05, '', 1, 0], ['drift', 'Shift each row', 0, 1, 0.01, '%', 100, 0], pct('extra', 'Extra plastic outside', 0, 1.5)])}
        <Toggle label="Turn the lean each row" note="With some sideways lean, this looks knitted." on={s.flip} onChange={flip => patch('stitch', { flip })} /></> },
      { id: 'over', icon: 'raised', label: 'Over raised parts', hint: 'Bend round them, skip them, or make them rough', now: s.hug || s.on || s.rough ? 'On' : '', body: isRaised(d.shape) ? <>{rows('stitch', s, [pct('hug', 'Cords bend round them', 0, 1), pct('on', 'Stitch the hollows ↔ the raised parts', -1, 1), pct('rough', 'Rough skin on them', 0, 1)])}</> : <p>Nothing stands out from this wall yet. Add elements or a raised pattern in the Pattern tab.</p> },
      { id: 'calm', icon: 'glass', label: 'Plain foot and rim', hint: 'Stitches grow out of smooth rings, like thrown clay', now: s.calm ? `${Math.round(s.calm * 100)}%` : '', body: rows('stitch', s, [pct('calm', 'How much stays plain', 0, 0.45)]) },
      { id: 'vary', icon: 'vary', label: 'Long and short', hint: 'Change the length up the piece', body: rows('stitch', s, [pct('grow', 'Longer towards the top', -1, 1), pct('swell', 'Swell in waves', 0, 1), ['swellCount', 'Swells', 1, 12, 1, '', 1, 3], pct('alt', 'Every other one shorter', 0, 1), pct('jitter', 'Uneven, by chance', 0, 1)]) },
      { id: 'rhythm', icon: 'rhythm', label: 'Rhythm', hint: 'Plain layers between stitches', body: takesTurns(d.color.mode) ? <p>Set by the two-tone colour</p> : rows('stitch', s, [['every', 'Stitch every … layers', 1, 12, 1, '', 1, 1]]) },
    ]} /></>} />
  </>
  const whole = moving && (d.pattern.type !== 'all' || s.tall > 1) && <button className="soft" onClick={() => commit({ ...d, pattern: { ...d.pattern, type: 'all', also: 'none' }, stitch: { ...s, type: s.type === 'line' ? 'wave' : s.type, tall: 1, every: 1, drift: 0, out: Math.max(s.out, 1.8) } })}><Icon name="ready" />On the whole piece</button>
  if (tab === 'motion') return <>
    {tabs}
    <Gallery dense label="Sideways motions" value={motion?.id ?? null} groups={MOTION_GROUPS} options={id => ({ label: MOTIONS.find(m => m.id === id)!.label, art: <MotionArt id={id} /> })} onPick={id => patch('stitch', MOTIONS.find(m => m.id === id)!.set)} foot={whole} adjust={() => <More groups={[
      { id: 'sway', icon: 'move', label: 'Swaying cords', hint: 'Columns wind from side to side', now: s.sway ? 'On' : '', body: <><Choice label="Sway form" value={s.swayForm} options={[{ id: 'round', label: 'Round' }, { id: 'zigzag', label: 'Zigzag' }, { id: 'steps', label: 'Steps' }, { id: 'wander', label: 'Wandering' }]} onPick={swayForm => patch('stitch', { swayForm })} />{rows('stitch', s, [['sway', 'Sway', -12, 12, 0.1, ' stitches', 1, 0], ['swayCount', 'Sways up the piece', 0.5, 6, 0.5, '', 1, 1]])}</> },
      { id: 'cross', icon: 'mix', label: 'Crossing and moiré', hint: 'Rows that lean apart or fall out of step', now: s.cross || s.moire ? 'On' : '', body: <>{rows('stitch', s, [['cross', 'Crossing', 0, 40, 0.5, ' stitches', 1, 0], ['moire', 'Moiré waves around', 0, 24, 1, '', 1, 0]])}</> },
      { id: 'stream', icon: 'wave', label: 'Combed lines', hint: 'Columns gather and part like hair', now: s.stream ? 'On' : '', body: <>{rows('stitch', s, [['stream', 'How far they move', 0, 8, 0.1, ' stitches', 1, 0], ['streamCount', 'Partings around', 1, 16, 1, '', 1, 6], ['streamUp', 'Turns over', 0, 8, 0.25, ' times', 1, 1], ['streamTurn', 'Travel around the piece', -3, 3, 0.05, ' turns', 1, 0]])}</> },
      { id: 'bunch', icon: 'above', label: 'Bunches', hint: 'Groups of long and short stitches', now: s.bunch ? 'On' : '', body: <><Choice label="Bunch form" value={s.bunchForm} options={[{ id: 'groups', label: 'Groups' }, { id: 'weave', label: 'Weave' }, { id: 'ripple', label: 'Ripples' }, { id: 'whirl', label: 'Swirls' }, { id: 'scallop', label: 'Scallops' }, { id: 'fan', label: 'Sails' }, { id: 'petal', label: 'Rosettes' }, { id: 'braid', label: 'Braids' }, { id: 'ball', label: 'Bubbles' }, { id: 'stairs', label: 'Stairs' }, { id: 'spray', label: 'Fountains' }]} onPick={bunchForm => patch('stitch', { bunchForm })} />{rows('stitch', s, [pct('bunch', 'Strength', 0, 1), ['bunchCount', 'Groups around', 1, 24, 1, '', 1, 8], ['bunchTurn', 'Spiral', -3, 3, 0.05, ' turns', 1, 0], ...(['groups', 'fan'].includes(s.bunchForm) ? [] : [['bunchUp', 'Rows up', 1, 24, 0.5, '', 1, 8] as Row])])}
        {s.bunchForm === 'groups' && <Toggle label="Both ways at once" note="With some spiral, this makes diamonds." on={s.bunchBoth} onChange={bunchBoth => patch('stitch', { bunchBoth })} />}</> },
      { id: 'fork', icon: 'legs', label: 'Splitting cords', hint: 'Cords divide or join on the way up', now: s.fork ? String(s.fork) : '', body: <>{rows('stitch', s, [['fork', 'Splits', -3, 3, 1, '', 1, 0]])}</> },
    ]} />} />
  </>
  return <>
    {tabs}
    <Pages><Choice label="Up and down motion" value={rise?.id ?? null} options={RISES} onPick={id => patch('stitch', RISES.find(m => m.id === id)!.set)} />
    {whole}
    <More groups={[
      { id: 'up', icon: 'wave', label: 'Rolling layers', hint: 'Whole layers rise and fall', now: s.lift ? `${s.lift} mm` : '', body: <>{rows('stitch', s, [['lift', 'Lift', 0, 6, 0.1, ' mm', 1, 0], ['liftCount', 'Waves around', 1, 24, 1], ['liftTurn', 'Travel around the piece', -3, 3, 0.05, ' turns', 1, 0], ['liftBeat', 'Flips up the piece', 0, 12, 1, '', 1, 0], pct('tie', 'Shorter stitches in the valleys', 0, 1)])}
        <Choice label="Wave form" value={s.liftForm} options={[{ id: 'round', label: 'Round' }, { id: 'peaks', label: 'Peaks' }, { id: 'arches', label: 'Arches' }, { id: 'leaning', label: 'Leaning' }, { id: 'terraces', label: 'Terraces' }, { id: 'twin', label: 'Double' }]} onPick={liftForm => patch('stitch', { liftForm })} />
        <Toggle label="Wavy rim" note="Keeps the waves right up to the top edge." on={s.wavyRim} onChange={wavyRim => patch('stitch', { wavyRim })} /></> },
      { id: 'climb', icon: 'above', label: 'Climbing cords', hint: 'Each cord rises or sags by itself', now: s.climb ? `${s.climb} mm` : '', body: <>{rows('stitch', s, [['climb', 'Climb', -4, 4, 0.1, ' mm', 1, 0], ['climbWide', 'Cords in one climb', 1, 8, 1, '', 1, 1]])}</> },
    ]} /></Pages>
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

export type Wall = 'parts' | 'raised' | 'flat'
/** Step 4: elements put on by hand, a raised pattern all over, or a flat one in the stitches. All three can be on at once. */
export function PatternStep({ d, brush, setBrush, say, wall, setWall, part, pick, front }: { d: Design; brush: Brush; setBrush: (b: Brush) => void; say: (s: string) => void; wall: Wall; setWall: (w: Wall) => void; part: number; pick: (i: number) => void; front: () => number }) {
  return <>
    <Tabs<Wall> label="Kind of pattern" value={wall} onPick={w => { setWall(w); setBrush({ ...brush, on: false }) }} options={[{ id: 'parts', icon: 'horn', label: 'Elements' }, { id: 'raised', icon: 'raised', label: 'Raised' }, { id: 'flat', icon: 'pattern', label: 'Flat' }]} />
    {wall === 'parts' ? <Elements d={d} part={part} pick={pick} front={front} /> : wall === 'raised' ? <Raised d={d} say={say} /> : <Flat d={d} brush={brush} setBrush={setBrush} say={say} />}
  </>
}

/** Ways to lay out one element, from its size and that of the piece. */
function layouts(p: Part, s: Design['shape']): Record<'one' | 'ring' | 'column' | 'all' | 'loose', Partial<Part>> {
  const around = clamp(Math.floor((Math.PI * s.width * 0.96) / (p.size * p.wide * 1.15)), 2, 40), step = Math.round(p.size * 1.05), rows = clamp(Math.floor((s.height * 0.94) / step), 1, 30), still = { arc: 1, mix: 0, grow: 0, step }
  return { one: { ...still, around: 1, rows: 1 }, ring: { ...still, around, rows: 1 }, column: { ...still, around: 1, rows, shift: 0, t: 0.5 }, all: { ...still, around, rows, shift: 0.5, t: 0.5 }, loose: { ...still, around, rows, shift: 0.5, t: 0.5, mix: 0.8 } }
}
function Elements({ d, part, pick, front }: { d: Design; part: number; pick: (i: number) => void; front: () => number }) {
  const s = d.shape, p = s.parts[part], [swap, setSwap] = useState(false)
  const put = (parts: Part[], key = '') => patch('shape', { parts }, key), set = (x: Partial<Part>, key = '') => put(s.parts.map((y, i) => (i === part ? { ...y, ...x } : y)), key && `part${part}.${key}`)
  const add = (kind: PartKind) => {
    if (swap && p) { set({ kind, out: PARTS[kind][3] }); setSwap(false); return }
    const n = newPart(kind, front(), 0.5); n.size = Math.min(n.size, Math.round(s.height * 0.9)); n.step = Math.round(n.size * 1.05)
    // next to what is there already, not on top of it
    while (s.parts.some(q => Math.abs(q.u - n.u) < 0.02 && Math.abs(q.t - n.t) < 0.02)) n.u = (n.u + 0.09) % 1
    put([...s.parts, n]); pick(s.parts.length)
  }
  const Bar = ([k, label, min, max, step, unit, scale, home]: Row) => <Slider key={k} label={label} value={p[k as 'size']} min={min} max={max} step={step} unit={unit} scale={scale} home={home} onChange={v => set({ [k]: v }, k)} />
  const own = (close?: () => void) => <>
    {p && <>
      <h3>{PARTS[p.kind][0]}</h3>
      <Choice label="Layout" value={null} options={[{ id: 'one', label: 'One' }, { id: 'ring', label: 'Ring' }, { id: 'column', label: 'Column' }, { id: 'all', label: 'All over' }, { id: 'loose', label: 'Scattered' }]} onPick={id => set(layouts(p, s)[id])} />
      {([['size', 'Size', 5, 250, 1, ' mm', 1, PARTS[p.kind][2]], ['out', 'Out from the wall', -20, 30, 0.5, ' mm', 1, PARTS[p.kind][3]], ['around', 'How many around', 1, 40, 1], ['rows', 'Rows', 1, 30, 1]] as Row[]).map(Bar)}
      <More groups={[
        { id: 'form', icon: 'form', label: 'Its form', hint: 'Turned, wider, fuller, mirrored', body: <>{([['turn', 'Turn', -180, 180, 1, '°', 1, 0], pct('wide', 'Width', 0.3, 3, 1), pct('full', 'Plumpness', 0, 1, 0.5)] as Row[]).map(Bar)}<Toggle label="Mirror every other one" on={p.flip} onChange={flip => set({ flip })} /></> },
        { id: 'repeat', icon: 'mix', label: 'How it repeats', hint: 'Shift, part of the way round, by chance', body: ([...(p.rows > 1 ? [['step', 'Between rows', 3, 200, 1, ' mm']] : []), pct('shift', 'Shift every other row', 0, 1, 0.5), pct('arc', 'How far round', 0.05, 1, 1), pct('grow', 'Bigger towards the top', -1, 1), pct('mix', 'Uneven, by chance', 0, 1)] as Row[]).map(Bar) },
        { id: 'place', icon: 'move', label: 'Exact place', hint: 'Around and up, by number', body: ([['u', 'Around', 0, 1, 0.0025, '°', 360], pct('t', 'Height', 0, 1, 0.5)] as Row[]).map(Bar) },
      ]} />
    </>}
  </>
  const layers = <Layers label="On this piece" items={s.parts.map(x => ({ label: PARTS[x.kind][0], note: x.around * x.rows > 1 ? `×${x.around * x.rows}` : '', art: <PartArt id={x.kind} /> }))} at={part} pick={i => { pick(i); setSwap(false) }}
    onMove={(i, w) => { put(moved(s.parts, i, w)); pick(i + w) }} onDrop={i => { put(s.parts.filter((_, j) => j !== i)); pick(Math.max(0, i - 1)); setSwap(false) }}
    onCopy={s.parts.length < MOST_PARTS ? i => { const q = s.parts[i]; put([...s.parts, { ...q, u: (q.u + 0.5 / Math.max(2, q.around)) % 1 }]); pick(s.parts.length) } : undefined}
    onSwap={i => { pick(i); setSwap(!swap) }} swapping={swap} onClear={() => { put([]); pick(0); setSwap(false) }} />
  if (s.parts.length >= MOST_PARTS && !swap) return <>{layers}<Pages>{own()}</Pages></>
  return <>
    {layers}
    <Gallery<PartKind> dense label="Elements" value={p?.kind ?? null} groups={PART_GROUPS} options={id => ({ label: PARTS[id][0], art: <PartArt id={id} /> })} onPick={add} adjust={p && own} />
  </>
}

function Flat({ d, brush, setBrush, say }: { d: Design; brush: Brush; setBrush: (b: Brush) => void; say: (s: string) => void }) {
  const p = d.pattern, file = useRef<HTMLInputElement>(null)
  const load = async (f?: File) => { if (f) try { patch('pattern', { cast: [], image: await fromFile(f, 256), type: 'image', size: 4 }) } catch { say(BAD_PICTURE) } }
  const cast = (p.type === 'image' ? p.cast : []).filter((m): m is Motif => m in MOTIFS), [at, setAt] = useState(0), [swap, setSwap] = useState(false)
  const show = (next: Motif[]) => commit(next.length ? { ...d, stitch: fine(d), pattern: { ...p, type: 'image', size: 4, density: 0.5, cast: next, image: story(next, d) } }
    : { ...d, pattern: { ...p, type: defaultDesign().pattern.type, cast: [], image: null } }, 'story')
  const tell = (m: Motif) => {
    if (swap && cast.length) { show(cast.map((x, j) => (j === Math.min(at, cast.length - 1) ? m : x))); setSwap(false) }
    else if (cast.length < 12) { show([...cast, m]); setAt(cast.length) }
  }
  const many: Row = pct('density', p.type === 'image' ? 'How dark counts' : 'How many', 0.02, 0.98, 0.5)
  return <>
    <input ref={file} type="file" accept="image/*" hidden onChange={e => { load(e.target.files?.[0]); e.target.value = '' }} />
    {!brush.on && <>
      <Gallery<PatternType> dense label="Patterns" value={p.type} groups={PATTERN_GROUPS_IDS} options={id => patternOption(p, id)} onPick={type => (type === 'image' && !p.image ? file.current!.click() : patch('pattern', { type }))} foot={<button className="soft" onClick={() => setBrush({ ...brush, on: true })}><Icon name="brush" />Paint</button>} adjust={() => <>
      {p.type === 'image' && <button className="soft" onClick={() => file.current!.click()}><Icon name="picture" />Choose another picture</button>}
      {p.type !== 'all' && rows('pattern', p, [...(isTile(p.type) ? [] : [many]), ...(p.type === 'scatter' || p.type === 'fade' ? [] : [['size', p.type === 'image' ? 'Repeat' : 'Size', p.type === 'image' ? 4 : 2, p.type === 'image' ? 32 : 40, p.type === 'image' ? 4 : 1, '', p.type === 'image' ? 0.25 : 1] as Row]),
        ...(p.type === 'image' || isTile(p.type) ? [] : [pct('fade', 'More at the top', -1, 1)]), ...(p.type === 'streaks' ? [pct('angle', 'Slant', -1, 1, 0.3)] : [])])}
      {SHUFFLES.includes(p.type) && <button className="soft" onClick={() => patch('pattern', { seed: p.seed + 1 })}><Icon name="shuffle" />Shuffle</button>}
      <More groups={[
        { id: 'story', icon: 'heart', label: 'Folk pictures', hint: 'Animals, people, flowers', now: cast.length ? String(cast.length) : '', body: <><Layers label="Pictures on this piece" items={cast.map(m => ({ label: MOTIFS[m][0], art: <svg viewBox="-3 -3 38 38" aria-hidden="true"><path fillRule="evenodd" d={MOTIFS[m][1]} /></svg> }))} at={at} pick={i => { setAt(i); setSwap(false) }}
          onMove={(i, w) => { show(moved(cast, i, w)); setAt(i + w) }} onDrop={i => { show(cast.filter((_, j) => j !== i)); setAt(Math.max(0, i - 1)); setSwap(false) }}
          onCopy={cast.length < 12 ? i => { show([...cast, cast[i]]); setAt(cast.length) } : undefined} onSwap={i => { setAt(i); setSwap(!swap) }} swapping={swap} onClear={() => { show([]); setSwap(false) }} />
          <div className="choice art" role="group" aria-label="Folk pictures">
          {(Object.keys(MOTIFS) as Motif[]).map(m => <button key={m} aria-pressed={cast.includes(m)} onClick={() => tell(m)}><svg viewBox="-3 -3 38 38" className="motif" aria-hidden="true"><path fillRule="evenodd" d={MOTIFS[m][1]} /></svg><span>{MOTIFS[m][0]}</span></button>)}</div></> },
        { id: 'word', icon: 'word', label: 'Write a word', hint: 'A name or a date', body: <Words id="pattern-word" label="A name, a date or a short word" onWord={t => commit({ ...d, stitch: fine(d), pattern: { ...p, type: 'image', size: 8, density: 0.5,
          cast: [], image: letters(t, 256, Math.round(clamp((512 * d.shape.height) / (Math.PI * d.shape.width), 64, 1024))) } })} /> },
        { id: 'move', icon: 'turn', label: 'Turn and stretch', hint: 'Or swap stitched and plain', now: p.invert ? 'Swapped' : '', body: <>{rows('pattern', p, [['turn', 'Turn around the piece', -3, 3, 0.05, ' turns', 1, 0], ['stretch', 'Stretch upwards', 0.25, 4, 0.05, '×', 1, 1]])}<Toggle label="Swap stitched and plain" on={p.invert} onChange={invert => patch('pattern', { invert })} /></> },
        { id: 'mix', icon: 'mix', label: 'Mix two patterns', hint: 'Combine, or add a border', now: p.also === 'none' ? '' : 'On', body: <>
          <Gallery<PatternType | 'none'> dense label="Second patterns" value={p.also} groups={SECOND} options={id => (id === 'none' ? { label: 'None', art: <PuffArt id="none" /> } : patternOption(p, id))} onPick={also => patch('pattern', { also })} />
          {p.also !== 'none' && <><Pick label="Stitch where" value={p.how} options={[{ id: 'cut', label: 'Both meet' }, { id: 'add', label: 'Either one is' }, { id: 'swap', label: 'Only one is' }, { id: 'edge', label: 'Second at foot and rim' }]} onPick={how => patch('pattern', { how })} />{p.how === 'edge' && rows('pattern', p, [pct('edge', 'Border height', 0.02, 0.45, 0.14)])}</>}</> },
      ]} /></>} />
    </>}
    {brush.on && <Pages>
      <button className="main" onClick={() => setBrush({ ...brush, on: false })}><Icon name="brush" />Done painting</button>
      <Choice label="Brush" value={String(brush.tool) as '1' | '2' | '0'} options={[{ id: '1', label: 'Add stitches' }, { id: '2', label: 'Make plain' }, { id: '0', label: 'Rub out' }]} onPick={v => setBrush({ ...brush, tool: Number(v) as Brush['tool'] })} />
      <Slider label="Brush size" value={brush.size} min={2} max={40} unit=" mm" onChange={size => setBrush({ ...brush, size })} />
      {p.paint && <button className="soft" onClick={() => patch('pattern', { paint: null })}><Icon name="bin" />Clear all painting</button>}
    </Pages>}
  </>
}

function Spools({ d, value, onPick, label }: { d: Design; value: number | null; onPick: (i: number) => void; label: string }) {
  return <div className="spools" role="group" aria-label={label}>{d.color.palette.map((c, i) => <button key={i} aria-label={`Colour ${i + 1}`} aria-pressed={i === value} style={{ '--c': c } as any} onClick={() => onPick(i)} />)}</div>
}

/** Shown while the design wears other colours than those loaded in the printer. */
function Differs({ d }: { d: Design }) {
  useLoaded(); const mine = spoolsOf(d.print.printer)
  if (inStep(d, mine)) return null
  return <div className="differs" role="status"><p>Different from the Print tab</p>
    <div className="versus">{d.color.palette.map((c, i) => c.toLowerCase() !== mine[d.print.at[i]].color && <span key={i} aria-label={`Colour ${i + 1}: ${c} here, ${mine[d.print.at[i]].color} in the Print tab`}>{i + 1}<i style={{ background: c }} />→<i style={{ background: mine[d.print.at[i]].color }} /></span>)}</div>
    <button className="soft" onClick={() => commit(dyed(d, mine))}><Icon name="reset" />Use my filaments</button>
    <button className="soft" onClick={() => load(places(d))}><Icon name="print" />Update Print tab</button></div>
}

type Stripe = Design['color']['stripes'][number]
/** Stripes laid out for you, over the whole height H. */
const STRIPES: [id: string, label: string, make: (H: number) => Stripe[]][] = [
  ['four', 'Four blocks', H => [0, 1, 2, 3].map(slot => ({ slot, h: H / 4 + (slot === 3 ? 1 : 0) }))],
  ['edge', 'Foot and rim', H => [{ slot: 1, h: H * 0.14 }, { slot: 0, h: H * 0.72 }, { slot: 1, h: H * 0.14 + 1 }]],
  ['pin', 'Pinstripes', H => Array.from({ length: 2 * Math.min(14, Math.floor(H / 9)) }, (_, i) => ({ slot: i % 2 ? 1 + (((i - 1) / 2) % 3) : 0, h: i % 2 ? 1.5 : 7.5 }))],
  ['swell', 'Swelling', () => [1, 2, 3, 5, 8, 12, 8, 5, 3, 2].map((h, i) => ({ slot: i % 2, h: h * 1.5 }))],
  ['mirror', 'Mirror', H => [0, 1, 2, 3, 2, 1, 0].map(slot => ({ slot, h: H / 7 + 0.2 }))],
  ['any', 'By chance', H => { const l: Stripe[] = []; for (let z = 0, slot = 0; z < H && l.length < 40;) { const h = Math.round(2 + 26 * Math.random() ** 2); slot = (slot + 1 + Math.floor(Math.random() * 3)) % 4; l.push({ slot, h }); z += h } return l }],
]
export function ColorStep({ d, say, toLayers }: { d: Design; say: (s: string) => void; toLayers: () => void }) {
  useLoaded(); const [tab, setTab] = useState<'style' | 'reels'>('style'), file = useRef<HTMLInputElement>(null), H = d.shape.height, mine = spoolsOf(d.print.printer), dress = (palette: string[]) => patch('color', { palette: [...palette] })
  const from = async (f?: File) => { if (f) try { dress(await dyesOf(f)) } catch { say(BAD_PICTURE) } }, raises = isRaised(d.shape) && d.shape.necks < 2 && d.shape.legs < 2
  const c = d.color, stripe = (i: number, x: Partial<{ slot: number; h: number }>, key = '') => patch('color', { stripes: c.stripes.map((s, k) => (k === i ? { ...s, ...x } : s)) }, key)
  const many = c.mode === 'duet' || c.mode === 'blend' || c.mode === 'mosaic', A = c.palette[c.a], B = c.palette[c.b]
  const bands = (part: number) => `linear-gradient(0deg,${c.stripes.slice(0, 5).map((s, i, all) => { const h = 100 / all.length; return `${c.palette[s.slot]} ${i * h}% ${(i + part) * h}%,${part < 1 ? B : c.palette[s.slot]} ${(i + part) * h}% ${(i + 1) * h}%` })})`
  const tabs = <Tabs label="Colour" value={tab} onPick={setTab} options={[{ id: 'style', icon: 'colour', label: 'Style' }, { id: 'reels', icon: 'loops', label: 'Filaments' }]} />
  if (tab === 'reels') return <>{tabs}<Pages>
    <div className="filaments">{c.palette.map((h, i) => (
      <Dye key={i} label={`Filament ${i + 1} colour`} className="reel" value={h} onChange={v => patch('color', { palette: c.palette.map((x, k) => (k === i ? v : x)) }, `pal${i}`)}><span>{i + 1}</span></Dye>))}
    </div>
    <input ref={file} type="file" accept="image/*" hidden onChange={e => { from(e.target.files?.[0]); e.target.value = '' }} />
    <div className="choice" role="group" aria-label="Take colours from">
      <button onClick={() => commit(dyed(d, mine))}>My filaments</button>{d.color.own.length === 4 && <button onClick={() => dress(d.color.own)}>This design</button>}
      <button onClick={() => file.current!.click()}>A picture</button><button onClick={() => dress([...d.color.palette.slice(1), d.color.palette[0]])}>Swap round</button></div>
    <Differs d={d} />
    <Title icon="sets">Colour sets</Title>
    <div className="sets">{PALETTES.map((p, i) => <button key={i} aria-label={`Colour set ${i + 1}`} onClick={() => patch('color', { palette: [...p] })}>{p.map(h => <i key={h} style={{ background: h }} />)}</button>)}</div>
  </Pages></>
  return <>{tabs}<Pages>
    <Choice label="Colour style" value={c.mode === 'duet' && c.raise && raises ? 'raise' : c.mode} onPick={mode => (mode === 'raise' ? commit({ ...d, color: { ...c, mode: 'duet', raise: true }, stitch: { ...d.stitch, type: 'bead', count: clamp(Math.round(d.shape.width * 1.3), 60, 200), out: 1.1, width: 0.9, tall: 1, drift: 0, both: true, rough: 0 } }) : patch('color', { mode, raise: false }))} options={([
      // set in fine beads, so that each colour hides the other
      ...(raises ? [['raise', 'Raised parts in colour', 'Horns, leaves and bumps in one, the wall in the other', `radial-gradient(circle,${A} 0 42%,${B} 45%)`]] as const : []),
      ['duet', 'Two-tone', 'Stitches in one colour, background in the other', `repeating-linear-gradient(${A} 0 4px,${B} 4px 8px)`], ['stripes', 'Stripes', 'Bands of any height', bands(1)],
      ['mosaic', 'Two-tone stripes', 'Striped stitches over one background', bands(0.5)], ['blend', 'Blend', 'Fades from the foot to the top', `linear-gradient(0deg,${A},${B})`],
      ['sunset', 'Blend all four', 'Colours 1 to 4 melt upwards', `linear-gradient(0deg,${c.palette})`], ['solid', 'One colour', 'No filament changes', A],
    ] as const).map(([id, label, note, background]) => ({ id, label, note, art: <i style={{ background }} /> }))} />
    {c.mode !== 'sunset' && <Title icon="sets">{c.mode === 'stripes' || c.mode === 'mosaic' ? 'Stripes' : 'Which filament'}</Title>}
    {c.mode === 'sunset' ? null : c.mode === 'stripes' || c.mode === 'mosaic' ? <><Choice label="Stripe layout" value={null} options={STRIPES.map(([id, label]) => ({ id, label }))} onPick={id => patch('color', { stripes: STRIPES.find(x => x[0] === id)![2](H).map(x => ({ slot: x.slot, h: Math.max(0.5, Math.round(x.h * 10) / 10) })) })} /><div className="stripes">
      {c.stripes.map((s, i) => <div key={i}><Spools d={d} label={`Stripe ${i + 1} colour`} value={s.slot} onPick={slot => stripe(i, { slot })} />
        <Slider label={`Stripe ${i + 1}`} value={s.h} min={1} max={80} step={0.5} unit=" mm" onChange={h => stripe(i, { h }, `h${i}`)} />
        {c.stripes.length > 1 && <button className="x" aria-label={`Remove stripe ${i + 1}`} onClick={() => patch('color', { stripes: c.stripes.filter((_, k) => k !== i) })}><Icon name="close" /></button>}</div>)}
      <button className="soft" disabled={c.stripes.length >= 99} onClick={() => patch('color', { stripes: [...c.stripes, { slot: (c.stripes[c.stripes.length - 1].slot + 1) % 4, h: 8 }] })}><Icon name="plus" />Add a stripe</button>
    </div>
      {c.mode === 'mosaic' && <div className="pair"><span>Background</span><Spools d={d} label="Background colour" value={c.b} onPick={b => patch('color', { b })} /></div>}</> : <>
      <div className="pair"><span>{c.mode === 'solid' ? 'Colour' : c.mode === 'duet' ? (c.raise && raises ? 'Raised parts' : 'Stitches') : 'Bottom'}</span><Spools d={d} label="First colour" value={c.a} onPick={a => patch('color', { a })} /></div>
      {many && <div className="pair"><span>{c.mode === 'duet' ? (c.raise && raises ? 'Wall' : 'Background') : 'Top'}</span><Spools d={d} label="Second colour" value={c.b} onPick={b => patch('color', { b })} /></div>}
    </>}
    <button className="soft" onClick={toLayers}><Icon name="layers" />Colour chosen layers</button>
  </Pages></>
}

/** One layer seen from above, exactly as the nozzle will draw it. */
function LayerFromAbove({ path, layer, palette, lw }: { path: Shown; layer: number; palette: string[]; lw: number }) {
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

export function LayersStep({ d, path, picked, pick }: { d: Design; path: Shown | null; picked: number | null; pick: (id: number | null) => void }) {
  const L = path?.stats.layers ?? 1, b = d.bands.find(x => x.id === picked), [look, setLook] = useState(0.5)
  const set = (x: Partial<Band>, key = '') => commit({ ...d, bands: d.bands.map(y => (y.id === picked ? { ...y, ...x } : y)) }, key && `band${picked}.${key}`)
  const add = () => { const id = 1 + Math.max(0, ...d.bands.map(x => x.id)); commit({ ...d, bands: [...d.bands, { id, from: 0.4, to: 0.6, type: 'loop', size: 1.4, slot: null }] }); pick(id) }
  const at = b ? (b.from + b.to) / 2 : look, top = path?.layerTop, H = top?.[L - 1] ?? 1
  // layers can differ in height, so their numbers are counted, not worked out
  const N = (v: number) => { let n = 0; while (top && n < L && ((top[n - 1] ?? 0) + top[n]) / 2 / H < v) n++; return n }, edge = (n: number) => (n > 0 && top ? top[Math.min(n, L) - 1] / H : 0), layer = Math.min(L - 1, N(at))
  return <Pages>
    <div className="bandlist">{d.bands.map((x, i) => <button key={x.id} aria-pressed={x.id === picked} onClick={() => pick(x.id === picked ? null : x.id)}>Band {i + 1}<small>layers {N(x.from) + 1}–{Math.max(N(x.from) + 1, N(x.to))}</small></button>)}
      <button className="soft" disabled={d.bands.length >= 24} onClick={add}><Icon name="plus" />Add a band</button></div>
    {b && <>
      <Slider label="From layer" value={N(b.from) + 1} min={1} max={L} onChange={v => { const from = edge(v - 1); set({ from, to: Math.max(b.to, edge(v)) }, 'from') }} />
      <Slider label="To layer" value={Math.max(1, N(b.to))} min={1} max={L} onChange={v => { const to = edge(v); set({ to, from: Math.min(b.from, edge(v - 1)) }, 'to') }} />
      <Pick label="Stitch in this band" value={b.type ?? 'same'} options={[{ id: 'same', label: 'Same' }, ...STITCHES.map(([id, label]) => ({ id, label }))]} onPick={v => set({ type: v === 'same' ? null : v as Band['type'] })} />
      <Slider label="Stitch size" value={b.size} min={0} max={3} step={0.05} unit="%" scale={100} home={1} onChange={size => set({ size }, 'size')} />
      <div className="pair"><span>Colour</span><Spools d={d} label="Band colour" value={b.slot} onPick={slot => set({ slot: b.slot === slot ? null : slot })} /></div>
      <button className="soft" onClick={() => { commit({ ...d, bands: d.bands.filter(x => x.id !== picked) }); pick(null) }}><Icon name="bin" />Remove this band</button>
    </>}
    {path && <More groups={[{ id: 'above', icon: 'eye', label: 'See a layer from above', hint: 'Exactly as the nozzle draws it', body: <><LayerFromAbove path={path} layer={layer} palette={d.color.palette} lw={d.print.lw} />
      {!b && <Slider label="Layer" value={layer + 1} min={1} max={L} onChange={v => setLook((v - 0.5) / L)} />}</> }]} />}
  </Pages>
}

export const clock = (s: number) => { const m = Math.round(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min` }

/** The machine's own usual settings, for the printer and filament in use. */
export const freshPrint = (p: Design['print']): Design['print'] => ({ ...defaultDesign().print, loops: p.loops, printer: p.printer, material: p.material, ...heat(p.printer, p.material), at: p.at, types: p.types, machines: Object.fromEntries(Object.entries(p.machines).filter(([k]) => !k.startsWith(`${p.printer}.`))) })

const grams = (g: number) => `${g < 10 ? g.toFixed(1) : Math.round(g)} g`
export type PrintTab = 'save' | 'reels' | 'set' | 'live'
const two = (v: number) => Math.round(v * 100) / 100
export function PrintStep({ d, path, busy, onSave, onSend, onPack, packing, say, tab, setTab }: { d: Design; onPack: (v: Variant[]) => void; packing: string; path: Shown | null; busy: boolean; onSave: Save; onSend: (print: boolean) => void; say: (s: string) => void; tab: PrintTab; setTab: (t: PrintTab) => void }) {
  const p = d.print, s = path?.stats, stop = s?.warnings.some(w => w.level === 'stop'), care = s?.warnings.filter(w => w.level !== 'stop') ?? [], bambu = PRINTERS[p.printer].flavor === 'bambu', usual = heat(p.printer, p.material)
  const multi = PRINTERS[p.printer].multi, spools = d.color.palette.map((color, i) => ({ i, color, ...spool(p, i) })), used = spools.filter(x => !s || s.grams[x.i] > 0), kinds = [...new Set(used.map(x => x.type))]
  const area = beadArea(p.lw, p.lh), real = s?.speed ?? pace(d)
  useLoaded(); const mine = spoolsOf(p.printer), place = !multi ? 'Filament' : bambu ? 'AMS slot' : 'Toolhead'
  /** Changes one place, and the design colour that prints from it. */
  const fit = (at: number, x: Partial<Spool>, key = '') => load(mine.map((m, k) => (k === at ? { ...m, ...x } : m)), x.color ? { ...d, color: { ...d.color, palette: d.color.palette.map((c, i) => (p.at[i] === at ? x.color! : c)) } } : d, key)
  /** The filaments stay where they are loaded: colours a and b trade places, and take the colour they find there. */
  const move = (a: number, b: number) => { const at = p.at.map((x, k) => p.at[k === a ? b : k === b ? a : k]); commit({ ...d, color: { ...d.color, palette: d.color.palette.map((c, k) => (k === a || k === b ? mine[at[k]].color : c)) }, print: { ...p, at } }) }
  const limit = (key: string, v: number, set: Partial<Design['print']>) => patch('print', { ...set, machines: { ...p.machines, [`${p.printer}.${key}`]: v } }, key)
  const linked = !!useLink().hub?.printers[p.printer], tabs = <Tabs label="Print" value={tab} onPick={setTab} options={[{ id: 'save', icon: 'save', label: 'Save' }, { id: 'reels', icon: 'loops', label: 'Filaments' }, { id: 'set', icon: 'tune', label: 'Settings' }, { id: 'live', icon: 'camera', label: 'Printers' }]} />
  if (tab === 'live') return <>{tabs}<LivePrinters printer={p.printer} say={say} /></>
  if (tab === 'save') return <>{tabs}<Pages>
    {s && <dl><div><dt><Icon name="clock" />Time, roughly</dt><dd>{clock(s.seconds)}</dd></div><div><dt><Icon name="loops" />Filament</dt><dd>{Math.round(s.grams.reduce((a, b) => a + b))} g</dd></div><div><dt><Icon name="colour" />Colour changes</dt><dd>{s.changes}</dd></div></dl>}
    {stop && <ul className="notes">{s!.warnings.filter(w => w.level === 'stop').map(w => <li key={w.text} className="stop">{w.text}</li>)}</ul>}
    {!!s && !s.logo && <button className="soft" onClick={() => patch('shape', { width: Math.min(PRINTERS[p.printer].bed[0] - 10, Math.ceil(d.shape.width * s.widen * 1.03)) })}><Icon name="size" />Make room for the logo</button>}
    {!!s?.needs && <button className="soft" disabled={s.needs > PRINTERS[p.printer].bed[2] - 6} onClick={() => patch('shape', { height: s.needs })}><Icon name="size" />Make it {s.needs} mm tall</button>}
    <SendPrint printer={p.printer} off={!s || !!stop} busy={busy} onSend={onSend} toLive={() => setTab('live')} />
    <button className={linked ? 'soft' : 'main'} disabled={!s || stop || busy} onClick={() => onSave(bambu ? '3mf' : 'gcode')}><Icon name="save" />{busy ? 'Writing the G-code…' : 'Save G-code'}</button>
    {bambu && <button className="soft" disabled={!s || stop || busy} onClick={() => onSave('gcode')}>Save plain G-code instead</button>}
    <More groups={[{ id: 'package', icon: 'open', label: 'Package for Nexify Stitcher', hint: 'Nozzles, layer heights, sizes and materials in one zip', body: <Package d={d} busy={packing || (busy ? 'Working…' : '')} onPack={onPack} /> },
      ...([['test', 'Test print', 'One small piece with every kind of stitch, in under half an hour', testPiece], ['extreme', 'Extremes print', 'Stitches that reach out 2 to 10 mm, in about half an hour', extremePiece], ['tilt', 'Non-planar print', 'Layers that lean more and more, for a slanted rim with no stop in the line', tiltPiece]] as const).map(([id, label, hint, make]) => ({
        id, icon: 'print' as const, label, hint, body: <><button className="main" disabled={busy} onClick={() => onSave(bambu ? '3mf' : 'gcode', id)}><Icon name="save" />{busy ? 'Writing the G-code…' : `Save ${label.toLowerCase()}`}</button>
          <button className="soft" onClick={() => commit(make(d))}><Icon name="eye" />Open it here</button></>,
      }))]} />
    {!!care.length && <ul className="notes">{care.map(w => <li key={w.text}>{w.text}</li>)}</ul>}
  </Pages></>
  if (tab === 'reels') return <>{tabs}<Pages>
    <Title icon="loops">{multi ? `Filament in each ${bambu ? 'AMS slot' : 'toolhead'}` : 'Your filaments'}</Title>
    <div className={`places ${multi ? '' : 'plain'}`}>{mine.map((m, at) => { const name = `${place} ${at + 1}`, i = p.at.indexOf(at); return <div key={at} role="group" aria-label={name}>
      <b>{at + 1}<small>{!s ? '' : s.grams[i] > 0 ? grams(s.grams[i]) : 'not used'}</small></b>
      <Dye label={`${name} colour`} value={m.color} onChange={color => fit(at, { color }, `place${at}`)} />
      {multi && <Pick bare label={`${name} type`} value={m.type} options={REELS} onPick={type => fit(at, { type })} />}
      <Pick bare label={`${name} prints`} value={String(i)} options={p.at.map((_, k) => ({ id: String(k), label: `Colour ${k + 1}` }))} onPick={v => move(i, +v)} /></div> })}</div>
    <Differs d={d} />
  </Pages></>
  return <>{tabs}<Pages>
    <More groups={[
      { id: 'machine', icon: 'machine', label: 'Printer', hint: 'And its filament', now: `${PRINTERS[p.printer].name}, ${kinds.map(labelOf).join(' + ') || labelOf(p.material)}`, body: <>
        <Pick label="Printer" value={p.printer} options={(Object.keys(PRINTERS) as PrinterId[]).map(id => ({ id, label: PRINTERS[id].name }))} onPick={printer => { const next = { ...d, print: { ...p, ...setup(p, printer, p.material) } }; commit(inStep(d, mine) ? inFilaments(next) : next) }} />
        <Pick label={multi ? 'Filament for all four' : 'Filament'} value={p.material} options={REELS} onPick={type => load(mine.map(m => ({ ...m, type })))} />
</> },
      { id: 'heat', icon: 'heat', label: 'Temperature', hint: 'Nozzle and bed', now: `${p.nozzle}° / ${p.bed}°`, body: <>{rows('print', p, [['nozzle', 'Nozzle temperature', 180, 270, 1, ' °C', 1, usual.nozzle], ['bed', 'Bed temperature', 0, 90, 1, ' °C', 1, usual.bed]])}</> },
      { id: 'line', icon: 'print', label: 'Nozzle and line', hint: 'Thickness, height, speed', now: `${p.tip} mm`, body: <>
        <Pick label="Nozzle fitted to the printer" value={String(p.tip)} options={[...new Set([0.2, 0.4, 0.6, 0.8, 1, 1.2, p.tip])].sort((a, b) => a - b).map(v => ({ id: String(v), label: `${v} mm` }))} onPick={v => limit('tip', Number(v), line(Number(v)))} />
        {rows('print', p, [['lw', 'Line thickness', p.tip, two(p.tip * p.wide), 0.01, ' mm', 1, line(p.tip).lw], ['lh', 'Layer height', two(p.tip * 0.2), two(p.tip * 0.8), 0.01, ' mm', 1, line(p.tip).lh]])}
        <Slider label="Top speed" value={p.speed} min={5} max={200} step={1} unit=" mm/s" home={PRINTERS[p.printer].speed} onChange={speed => limit('speed', speed, { speed })} />
        <p role="status">{`Prints at ${real < 10 ? real.toFixed(1) : Math.round(real)} mm/s, ${(real * area).toFixed(1)} of ${p.flow} mm³/s`}</p>
        <button className="soft" onClick={() => patch('print', { lw: two(p.tip * p.wide), lh: line(p.tip).lh })}>Thickest line</button></> },
      { id: 'limits', icon: 'limit', label: 'Machine limits', hint: 'Most plastic, widest line', now: `${p.flow} mm³/s`, body: <>
        <Slider label={`Most plastic for ${labelOf(p.material)}`} value={p.flow} min={1} max={40} step={0.5} unit=" mm³/s" home={usual.flow} onChange={flow => limit(`${p.material}.flow`, flow, { flow })} />
        <Slider label="Widest line allowed" value={p.wide} min={1} max={3} step={0.05} scale={100} unit="% of nozzle" home={2} onChange={wide => limit('wide', wide, { wide, lw: Math.min(p.lw, two(p.tip * wide)) })} /></> },
      { id: 'base', icon: 'base', label: 'Base', hint: 'Floor, brim, purge tower', now: p.brim ? `${p.brim} brim` : '', body: <>{rows('print', p, [['floor', 'Solid floor layers', 4, 10, 1, '', 1, 4], ['brim', 'Brim rings', 0, 15, 1, '', 1, 0]])}
        <Toggle label="Purge tower" note="Every new colour is primed behind the piece first, as in a slicer. Only printed when the printer changes colour by itself." on={p.tower} onChange={tower => patch('print', { tower })} />{p.tower && multi && <Slider label="Purge at each change" value={primeOf(p)} min={10} max={60} unit=" mm³" home={PRINTERS[p.printer].prime} onChange={v => limit('prime', v, {})} />}</> },
    ]} />
  </Pages></>
}
