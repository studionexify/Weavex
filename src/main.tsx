import { type CSSProperties, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { type Design, PAINT, defaultDesign } from './engine/design.ts'
import { type Piece, type Shown, gather } from './engine/thin.ts'
import type { Answer, Ask } from './engine/worker.ts'
import { PRINTERS, dyed } from './engine/printers.ts'
import { fileName, fromJSON, toJSON } from './engine/project.ts'
import { touched } from './engine/parts.ts'
import { profile } from './engine/shape.ts'
import { liner } from './engine/glass.ts'
import { cups, seat } from './engine/candle.ts'
import { crown } from './engine/lamp.ts'
import { pieces, plaqueDxf } from './engine/trophy.ts'
import { surprise } from './engine/surprise.ts'
import Engine from './engine/worker.ts?worker&inline'
import type { Version } from './stitcher/pack.ts'
import { type Order, orders } from './engine/versions.ts'
import type { Variant } from './engine/variants.ts'
import { unzip, saveFiles, savePack, savePicture, saveProject, to3mf } from './export.ts'
import { keepDesign } from './library.ts'
import { sendPrint } from './link.ts'
import { machine } from './machines/index.ts'
import { canRedo, canUndo, commit, current, patch, redo, undo, useDesign, inFilaments, spoolsOf } from './store.ts'
import { type Brush, type PrintTab, type SavePart, ColorStep, DesignStep, LayersStep, PatternStep, PrintStep, ShapeStep, StitchStep, type Wall, clock, freshPrint, onShape } from './ui/steps.tsx'
import { Icon, type IconName, useKeys } from './ui/bits.tsx'
import { RenderStep } from './ui/render.tsx'
import { Part, Stlnex } from './ui/stlnex.tsx'
import { extremePiece, testPiece, tiltPiece } from './engine/testpiece.ts'
import { type Look, freshLook } from './studio.ts'
import { Viewer } from './viewer.ts'
import './style.css'

const STEPS = [
  ['design', 'Design'], ['shape', 'Shape'], ['stitch', 'Stitch'], ['pattern', 'Pattern'],
  ['colour', 'Colour'], ['layers', 'Layers'], ['print', 'Print'],
] as const
type Step = typeof STEPS[number][0]

/** Interface sizes. A window offers those that leave room for all the buttons. */
const SIZES = [0.8, 0.9, 1, 1.1, 1.25, 1.4], sizesHere = () => SIZES.filter(s => s <= 1 || (innerWidth / s >= 312 && innerHeight / s >= 480)), SIZE = 'weavex.size'
const startSize = () => { try { const n = Number(localStorage.getItem(SIZE)); return SIZES.includes(n) ? n : 1 } catch { return 1 } }
const Item = ({ icon, keys, children, ...rest }: { icon: IconName; keys?: string; children: ReactNode; disabled?: boolean; onClick: () => void }) => <button role="menuitem" {...rest}><Icon name={icon} /><span>{children}</span>{keys && <kbd>{keys}</kbd>}</button>
const MOD = /Mac|iP/.test(navigator.platform) ? '⌘' : 'Ctrl '

/** Several processor cores share each path, with one left for the page itself. */
const TOUCH = matchMedia('(pointer:coarse)').matches, CORES = Math.max(1, Math.min(TOUCH ? 4 : 6, (navigator.hardwareConcurrency || 4) - 1))
/** Phones start with a picture size that fits their memory. */
const startLook = (material: string): Look => ({ ...freshLook(material), ...(TOUCH && { size: 1080 }) })
/** Keeps one question in flight and only the newest waiting, so dragging a slider never builds a queue. */
function useEngine(design: Design) {
  const [path, setPath] = useState<Shown | null>(null), [error, setError] = useState('')
  const w = useRef<Worker[]>([]), state = useRef({ busy: 0, full: 0, sent: 0, skip: 1, timer: 0, whole: null as Shown | null, now: design, form: 0, parts: [] as Piece[], bad: '', next: null as Design | null, id: 0, jobs: new Map<number, { ok: (a: any) => void; no: (e: Error) => void }>() })
  const ask = useCallback((d: Design, whole = false) => {
    const s = state.current; clearTimeout(s.timer)
    // a design that takes long gets a lighter preview first, and all its lines once nothing has changed for a moment
    s.skip = whole || s.full < 60 ? 1 : s.full < 150 ? 2 : s.full < 350 ? 3 : s.full < 700 ? 4 : s.full < 1200 ? 6 : 8; s.sent = performance.now()
    if (d.shape !== s.now.shape) s.form++
    s.busy = w.current.length; s.now = d; s.next = null; s.bad = ''
    w.current.forEach((e, share) => e.postMessage({ kind: 'path', id: 0, design: d, form: s.form, share, shares: w.current.length, skip: s.skip, tol: s.skip > 1 ? (TOUCH ? 0.2 : 0.1) : d.trial ? 0.015 : 0.06 } satisfies Ask))
  }, [])
  useEffect(() => {
    const s = state.current
    w.current = Array.from({ length: CORES }, (_, share) => {
      const e = new Engine()
      e.onmessage = (m: MessageEvent<Answer>) => {
        const a = m.data
        if (a.id) { const j = s.jobs.get(a.id); s.jobs.delete(a.id); a.kind === 'error' ? j?.no(new Error(a.message)) : j?.ok(a); return }
        if (a.kind === 'path') s.parts[share] = a.part; else if (a.kind === 'error') s.bad = a.message
        if (--s.busy) return
        if (s.skip === 1) s.full = performance.now() - s.sent
        if (!s.bad) {
          const made = gather(s.now, s.parts), last = s.whole?.stats
          if (s.skip === 1) s.whole = made
          else if (last) made.stats = { ...made.stats, speed: last.speed, seconds: last.seconds, grams: last.grams, tower: last.tower, flush: last.flush } // a preview cannot be weighed
          setPath(made)
        }
        setError(s.bad)
        if (s.next) ask(s.next); else if (s.skip > 1) s.timer = window.setTimeout(() => ask(s.now, true), 140)
      }
      e.onerror = () => setError('The engine stopped. Reload the page; your design is kept.')
      return e
    })
    return () => { clearTimeout(s.timer); w.current.forEach(e => e.terminate()); s.busy = 0 }
  }, [ask])
  useEffect(() => {
    const s = state.current, last = s.next ?? s.now
    if (s.whole && (Object.keys(design) as (keyof Design)[]).every(k => k === 'name' || k === 'section' || design[k] === last[k])) return // a new name draws nothing new
    if (s.busy) s.next = design; else ask(design)
  }, [design, ask])
  const gcode = (d: Design) => new Promise<Extract<Answer, { kind: 'gcode' }>>((ok, no) => {
    const s = state.current; s.jobs.set(++s.id, { ok, no }); w.current[0].postMessage({ kind: 'gcode', id: s.id, design: d, machine: machine(d.print.printer) } satisfies Ask)
  })
  /** One version of a design for the Stitcher. The engines take turns, so several are made at once. */
  const version = (order: Order) => new Promise<Extract<Answer, { kind: 'version' }>>((ok, no) => {
    const s = state.current; s.jobs.set(++s.id, { ok, no }); w.current[s.id % w.current.length].postMessage({ kind: 'version', id: s.id, order } satisfies Ask)
  })
  /** The path as the plastic really settles, for pictures. */
  const settled = useCallback((p: Shown, d: Design) => new Promise<Extract<Answer, { kind: 'real' }>>((ok, no) => {
    const s = state.current; s.jobs.set(++s.id, { ok, no }); w.current[w.current.length - 1].postMessage({ kind: 'real', id: s.id, path: p, print: d.print, most: TOUCH ? 1_200_000 : 2_500_000 } satisfies Ask)
  }), [])
  return { path, error, gcode, version, settled }
}

function App({ onPart }: { onPart: () => void }) {
  const d = useDesign(), { path, error, gcode, version, settled } = useEngine(d), [packing, setPacking] = useState('')
  const [step, setStep] = useState<Step | null>('design'), [brush, setBrush] = useState<Brush>({ on: false, tool: 1, size: 10 })
  const [band, setBand] = useState<number | null>(null), [upto, setUpto] = useState(1), [playing, setPlaying] = useState(false), [busy, setBusy] = useState(false)
  const [toast, say] = useState(''), [resets, setResets] = useState(0), [menu, setMenu] = useState<'File' | 'Edit' | 'View' | ''>(''), [wanted, setSize] = useState(startSize), [sizes, setSizes] = useState(sizesHere), size = Math.min(wanted, sizes[sizes.length - 1]), [fail, setFail] = useState('')
  const [look, setLook] = useState<Look>(() => startLook(d.print.material)), [photo, setPhoto] = useState(false), [done, setDone] = useState(0)
  const [shot, setShot] = useState<{ url: string; picture: Blob; solid: boolean; of: Design } | null>(null)
  const [life, setLife] = useState(0), tries = useRef(0)
  const [printTab, setPrintTab] = useState<PrintTab>('save')
  const host = useRef<HTMLDivElement>(null), view = useRef<Viewer>(null), file = useRef<HTMLInputElement>(null)
  const tab = STEPS.find(x => x[0] === step)
  const [wall, setWall] = useState<Wall>('parts'), [part, setPart] = useState(0), placing = !photo && step === 'pattern' && wall === 'parts', nth = STEPS.findIndex(x => x[0] === step), next = STEPS[nth + 1]
  const painting = !photo && step === 'pattern' && brush.on

  useEffect(() => {
    let v: Viewer
    // a phone may take the graphics away, from memory trouble or while another app is open: then the view is built again, by itself
    const again = () => { tries.current++; const go = () => { if (document.hidden) return; document.removeEventListener('visibilitychange', go); setLife(n => n + 1) }; document.addEventListener('visibilitychange', go); setTimeout(go, 300 * tries.current ** 2) }
    try { v = view.current = new Viewer(host.current!) } catch {
      view.current = null
      if (life && tries.current < 6) again(); else setFail('This browser cannot show 3D. Turn on hardware acceleration, or try another browser.')
      return
    }
    v.onLost = () => { if (tries.current > 5) return setFail('The 3D view stopped. Reload the page; your design is kept.'); setPhoto(false); again() }
    const calm = setTimeout(() => { tries.current = 0 }, 20000)
    const theme = () => { const c = getComputedStyle(document.documentElement); v.setTheme(c.getPropertyValue('--table').trim(), c.getPropertyValue('--table-side').trim()) }
    theme(); v.onProgress = setDone
    // the angle set by hand is the shot
    v.onAngle = x => setLook(l => ({ ...l, shots: l.shots.map((s, i) => (i === l.at ? { ...s, ...x, on: true } : s)) }))
    const q = matchMedia('(prefers-color-scheme: dark)'), mo = new MutationObserver(theme)
    q.addEventListener('change', theme); mo.observe(document.documentElement, { attributeFilter: ['data-theme'] })
    return () => { q.removeEventListener('change', theme); mo.disconnect(); clearTimeout(calm); v.dispose() }
  }, [life])
  useEffect(() => { try { view.current?.setStudio(photo ? look : null) } catch (e) { setPhoto(false); say((e as Error).message) } }, [photo, look, life])
  const shown = useRef(d); shown.current = d
  useEffect(() => { if (path) view.current?.setPath(path, shown.current) }, [path, life])
  useEffect(() => {
    if (!photo || !path || path.skip > 1) return
    let on = true
    settled(path, shown.current).then(r => { if (on) view.current?.setReal(path, r) }, e => { if (on) { view.current?.setReal(path, null); say(e.message) } })
    return () => { on = false }
  }, [photo, path, life, settled])
  useEffect(() => { view.current?.setColors(d.color.palette) }, [d.color.palette, life])
  useEffect(() => { view.current?.setPaint(d.pattern.paint, painting) }, [d.pattern.paint, painting, life])
  useEffect(() => { view.current?.show(upto) }, [upto, path, life])
  const spots = useMemo(() => (d.candle && d.glass.on && d.candle.cups > 1 ? cups(d, d.glass)?.spots : undefined), [d.candle, d.glass, d.shape, d.print]) // eslint-disable-line
  useEffect(() => { view.current?.setGlass(d.glass.on && upto >= 1 ? d.glass : null, Math.max(4, d.print.floor) * d.print.lh, spots) }, [d.glass, d.print.floor, d.print.lh, upto, life, spots])
  useEffect(() => { const b = !photo && step === 'layers' && d.bands.find(x => x.id === band); view.current?.setFocus(b ? [b.from, b.to] : null) }, [photo, step, band, d.bands, life])
  useEffect(() => { view.current?.setBed(!photo && step === 'print' ? [PRINTERS[d.print.printer].bed[0], PRINTERS[d.print.printer].bed[1]] : null, path?.stats.box) }, [photo, step, d.print.printer, path, life])
  useEffect(() => { try { localStorage.setItem(SIZE, String(wanted)) } catch { /* storage off or full */ } }, [wanted])
  useEffect(() => { const f = () => setSizes(sizesHere()); addEventListener('resize', f); return () => removeEventListener('resize', f) }, [])
  useEffect(() => { if (!toast) return; const t = setTimeout(() => say(''), 5000); return () => clearTimeout(t) }, [toast])
  useEffect(() => {
    if (!playing) return
    let f = 0, t0 = performance.now(); const from = upto >= 1 ? 0 : upto
    const tick = (t: number) => { const k = Math.min(1, from + (t - t0) / 6000); setUpto(k); if (k < 1) f = requestAnimationFrame(tick); else setPlaying(false) }
    f = requestAnimationFrame(tick); return () => cancelAnimationFrame(f)
  }, [playing])

  // elements are dragged on the piece itself; anywhere else turns it
  useEffect(() => { view.current?.setMarks(placing ? d.shape : null, part) }, [placing, part, d.shape, life])
  useEffect(() => {
    const v = view.current, el = host.current!; if (!v || !placing) return
    let held: { id: number; i: number; du: number; dt: number; key: string } | null = null
    const at = (e: PointerEvent) => v.find(e.clientX, e.clientY, current().shape)
    const over = (e: PointerEvent) => { const S = current().shape, p = at(e); return p && p[2] < 60 ? { p, i: touched(S, p[0], p[1], profile(S, p[1])) } : null }
    const start = (e: PointerEvent) => {
      if (held) { e.stopPropagation(); return }
      const hit = e.button === 0 && e.isPrimary ? over(e) : null; if (!hit || hit.i < 0) return
      e.stopPropagation(); v.canvas.setPointerCapture(e.pointerId); const q = current().shape.parts[hit.i]
      held = { id: e.pointerId, i: hit.i, du: q.u - hit.p[0], dt: q.t - hit.p[1], key: `part${hit.i}.${Date.now()}.paint` }; setPart(hit.i); v.canvas.style.cursor = 'grabbing'
    }
    const move = (e: PointerEvent) => {
      if (!held) { if (e.pointerType === 'mouse' && !e.buttons) v.canvas.style.cursor = (over(e)?.i ?? -1) < 0 ? 'grab' : 'move'; return }
      if (e.pointerId !== held.id) return
      e.stopPropagation(); const p = at(e), S = current().shape; if (!p || !S.parts[held.i]) return
      const u = p[0] + held.du, t = Math.min(1, Math.max(0, p[1] + held.dt)), i = held.i
      patch('shape', { parts: S.parts.map((x, k) => (k === i ? { ...x, u: u - Math.floor(u), t } : x)) }, held.key)
    }
    const end = (e: PointerEvent) => { if (held?.id === e.pointerId) { held = null; v.canvas.style.cursor = 'grab' } }
    el.addEventListener('pointerdown', start, true); el.addEventListener('pointermove', move, true); addEventListener('pointerup', end); addEventListener('pointercancel', end)
    return () => { el.removeEventListener('pointerdown', start, true); el.removeEventListener('pointermove', move, true); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); v.canvas.style.cursor = 'grab' }
  }, [placing, life])
  /** How far round the side is that faces the viewer now. */
  const front = () => { const r = host.current!.getBoundingClientRect(); return view.current?.find(r.left + r.width / 2, r.top + r.height / 2, current().shape)?.[0] ?? 0.816 }

  // painting on the piece
  useEffect(() => {
    const v = view.current; if (!v) return
    v.setPaintMode(painting); v.canvas.style.cursor = painting ? 'crosshair' : 'grab'
    if (!painting) return
    let last: [number, number] | null = null, down = false, stroke = 0
    const dab = (e: PointerEvent) => {
      const at = v.pick(e.clientX, e.clientY); if (!at) { last = null; return }
      const now = current(), S = now.shape, grid = now.pattern.paint ? now.pattern.paint.slice() : new Uint8Array(PAINT * PAINT)
      let du = last ? at[0] - last[0] : 0; du -= Math.round(du)
      const dv = last ? at[1] - last[1] : 0, n = Math.max(1, Math.ceil(Math.hypot(du, dv) * PAINT / 2)), from = last ?? at
      for (let i = 1; i <= n; i++) {
        const u = from[0] + (du * i) / n, w = from[1] + (dv * i) / n
        const ru = (brush.size / 2 / (Math.PI * 2 * profile(S, w))) * PAINT, rv = (brush.size / 2 / S.height) * PAINT
        for (let y = Math.max(0, Math.floor(w * PAINT - rv)); y <= Math.min(PAINT - 1, w * PAINT + rv); y++) for (let x = Math.floor(u * PAINT - ru); x <= u * PAINT + ru; x++)
          if (((x + 0.5 - u * PAINT) / ru) ** 2 + ((y + 0.5 - w * PAINT) / rv) ** 2 <= 1) grid[y * PAINT + ((x % PAINT) + PAINT) % PAINT] = brush.tool
      }
      last = at; patch('pattern', { paint: grid.some(Boolean) ? grid : null }, `paint${stroke}`)
    }
    let touches = 0
    const start = (e: PointerEvent) => { touches++; if (e.button !== 0 || touches > 1) { down = false; return } down = true; last = null; stroke = Date.now(); v.canvas.setPointerCapture(e.pointerId); dab(e) }
    const move = (e: PointerEvent) => { if (down) dab(e) }, end = () => { touches = Math.max(0, touches - 1); down = false }
    v.canvas.addEventListener('pointerdown', start); v.canvas.addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end)
    return () => { v.canvas.removeEventListener('pointerdown', start); v.canvas.removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end) }
  }, [painting, brush.tool, brush.size])

  const attempt = async (f: () => Promise<unknown>, done: (x: any) => string) => { try { const x = await f(); if (x !== false) say(done(x)) } catch (e) { say(e instanceof Error ? e.message : String(e)) } }
  /** A trophy whose top prints by itself saves as two files in one zip unless one part is asked for. */
  const save = async (kind: 'gcode' | '3mf', part?: SavePart) => {
    setBusy(true)
    await attempt(async () => {
      const now = dyed(current(), spoolsOf(current().print.printer)), two = pieces(now)
      if (part === 'plaque') return saveFiles('', { [`${fileName(now)}-plaque.dxf`]: plaqueDxf(now.shape.trophy!) })
      const designs = part === 'container' ? [liner(now)] : part === 'seat' ? [seat(now, now.candle!)!] : part === 'crown' ? [crown(now, now.lamp!)] : part === 'test' ? [testPiece(now)] : part === 'extreme' ? [extremePiece(now)] : part === 'tilt' ? [tiltPiece(now)] : part ? [two![part]] : two ? [two.body, two.top] : [now], files: Record<string, string | Uint8Array> = {}
      for (const design of designs) {
        const a = await gcode(design)
        files[`${fileName(design)}.gcode${kind === '3mf' ? '.3mf' : ''}`] = kind === '3mf' ? to3mf(design, a.text, a.stats, await view.current!.photo()) : a.text
      }
      return saveFiles(fileName(now), files)
    }, file => `Saved as ${file}.${unzip(file)}`)
    setBusy(false)
  }
  /** Sends the piece to its printer. Of two parts, only the first is started. */
  const send = async (print: boolean) => {
    setBusy(true)
    await attempt(async () => {
      const now = dyed(current(), spoolsOf(current().print.printer)), two = pieces(now)
      for (const [i, design] of (two ? [two.body, two.top] : [now]).entries()) await sendPrint(now.print.printer, `${fileName(design)}.gcode`, (await gcode(design)).text, print && !i)
      setPrintTab('live'); return two
    }, two => two ? print ? 'Both parts are sent. The body prints first.' : 'Both parts are sent.' : 'The print is on its way.')
    setBusy(false)
  }
  /** Every design in the library as G-code in one zip if there are several, a trophy's body and top as two files. */
  const batch = async (items: Design[]) => {
    setBusy(true)
    await attempt(async () => {
      const files: Record<string, string> = {}
      for (const x of items) {
        const now = dyed(x, spoolsOf(current().print.printer)), two = pieces(now)
        for (const design of two ? [two.body, two.top] : [now]) files[`${fileName(design)}.gcode`] = (await gcode(design)).text
        if (now.shape.trophy?.plaque) files[`${fileName(now)}-plaque.dxf`] = plaqueDxf(now.shape.trophy)
      }
      return saveFiles(`weavex-batch-${new Date().toISOString().slice(0, 10)}-${Object.keys(files).length}`, files)
    }, file => `Saved ${items.length === 1 ? 'the design' : `${items.length} designs`} as ${file}.${unzip(file)}`)
    setBusy(false)
  }
  /** The design in every version that is asked for, in one zip for Nexify Stitcher. */
  const packUp = async (w: Variant[]) => {
    setBusy(true); setPacking('Weaving…')
    await attempt(async () => {
      const now = dyed(current(), spoolsOf(current().print.printer)), all = orders(now, w); let ready = 0
      const made = await Promise.allSettled(all.map(o => version(o).then(a => { setPacking(`Weaving ${++ready} of ${all.length}…`); return a.made })))
      const why = made.find(m => m.status === 'rejected'), files: Record<string, Uint8Array> = {}, versions: Version[] = []
      made.forEach((m, i) => { if (m.status === 'rejected') return; const { design: _, ...o } = all[i], { bytes, ...rest } = m.value; files[o.file] = bytes; versions.push({ ...o, ...rest }) })
      if (!versions.length) throw new Error((why as PromiseRejectedResult).reason.message)
      const name = await savePack({ stitcher: 1, name: now.name.trim() || 'Weavex design', colors: now.color.palette, versions }, files, fileName(now).replace(`-${now.print.printer}-`, '-'))
      return name && [name, all.length - versions.length, (why as PromiseRejectedResult | undefined)?.reason.message]
    }, ([name, out, why]) => `Saved as ${name}.${out ? ` ${out} left out: ${why}` : ''}`)
    setPacking(''); setBusy(false)
  }
  /** Every chosen shot in turn: one is shown to keep or not, more are each saved as soon as they are ready. */
  const shoot = async (solid: boolean) => {
    const v = view.current!, list = look.shots.filter(x => x.on), now = current(), many = list.length > 1
    if (!list.length) return
    let saved = 0, failed = '', saving = Promise.resolve()
    setBusy(true); setDone(0)
    await attempt(async () => {
      for (const [k, x] of list.entries()) {
        v.onProgress = f => setDone((k + f) / list.length); v.aim(x)
        const picture = await v.shoot(look.size, solid); if (!picture) break
        if (!many) { setShot({ url: URL.createObjectURL(picture), picture, solid, of: now }); return false }
        // one save at a time, while the next picture is being made
        saving = saving.then(() => savePicture(now, picture, solid, `${String(k + 1).padStart(2, '0')}-${x.id}`)).then(ok => { if (ok) saved++ }, e => { failed = (e as Error).message })
      }
      return many
    }, () => '')
    v.onProgress = setDone; v.aim(look.shots[look.at]); setBusy(false)
    await saving; if (many) { if (failed || saved) say(failed || `Saved ${saved} of ${list.length} pictures.`) }
  }
  useEffect(() => () => { if (shot) URL.revokeObjectURL(shot.url) }, [shot])
  useEffect(() => setShot(null), [d, photo]) // the picture shows a design as it was
  const keep = () => attempt(() => saveProject(d, toJSON(d)), file => `Saved as ${file}.`)
  /** Puts a copy in the person's own library, and gives the open design the name it got there. */
  const shelve = () => attempt(async () => { const now = current(), x = await keepDesign(now); if (x.fresh && x.name !== now.name && current() === now) commit({ ...now, name: x.name }); return x }, x => x.fresh ? `${x.name} is in My designs.` : `This is already in My designs, as ${x.name}.`)
  const open = async (f?: File) => { if (f) await attempt(async () => { commit(inFilaments(fromJSON(JSON.parse(await f.text())))) }, () => 'Design opened.') }
  /** Puts everything in the open tab back to its starting settings, as one step that can be undone. */
  const reset = () => {
    const now = current(), b = defaultDesign()
    commit({
      design: inFilaments({ ...b, print: now.print, glass: now.glass }), shape: { ...onShape(now, b.shape.preset), glass: b.glass, print: { ...now.print, loops: b.print.loops } }, stitch: { ...now, stitch: b.stitch }, pattern: { ...now, pattern: b.pattern, shape: { ...now.shape, puff: 'none' as const, puffPic: null, parts: [] } },
      colour: inFilaments({ ...now, color: PRINTERS[now.print.printer].multi ? b.color : { ...b.color, mode: 'solid' as const } }), layers: { ...now, bands: [] }, print: { ...now, print: freshPrint(now.print) },
    }[step!])
    setBrush({ ...brush, on: false }); setBand(null); setPart(0); setResets(resets + 1); say(`${tab![1]} is reset. Undo brings your settings back.`)
  }
  const roll = (n = 1000 + Math.floor(Math.random() * 99000)) => { commit(inFilaments(surprise(n, current()))); setBand(null); setUpto(1) }
  useKeys(e => {
    if (photo && busy) return // the picture being saved must not change
    if ((e.target as HTMLElement).matches?.('input:not([type=range]):not([type=checkbox])')) return
    const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase()
    if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo() } else if (mod && k === 'y') { e.preventDefault(); redo() } else if (mod && k === 's') { e.preventDefault(); shelve() } else if (mod && k === 'o') { e.preventDefault(); file.current!.click() } else if (k === 'escape') setMenu('')
  })
  const fresh = () => { commit(inFilaments({ ...defaultDesign(), print: current().print })); setStep('design'); setBand(null); setPart(0); setUpto(1); setPhoto(false) }
  const pick = (f: () => void) => () => { setMenu(''); f() }, bambu = PRINTERS[d.print.printer].flavor === 'bambu'
  const s = path?.stats, stop = s?.warnings.filter(w => w.level === 'stop').length ?? 0, layer = s ? Math.max(1, Math.round(upto * s.layers)) : 0

  return <div className={`app ${photo ? 'open photo' : step ? 'open' : ''} ${photo || step === 'print' ? 'right' : ''} ${innerWidth / size < 370 ? 'narrow' : ''}`} style={{ '--k': size } as CSSProperties}>
    <div className="stage" ref={host} aria-label="3D view of the piece" role="img" />
    {shot && <div className="stage shot"><img className={shot.solid ? '' : 'clear'} src={shot.url} alt={`Rendered picture of ${shot.of.name}`} /></div>}
    {fail && <p className="broken">{fail}</p>}
    {menu && <div className="veil" onClick={() => setMenu('')} />}
    <header inert={photo && busy}>
      <h1>Weavex</h1>
      <Part now="gcodnex" onPart={onPart} />
      <div className="menus" role="menubar" aria-label="Menu">{(['File', 'Edit', 'View'] as const).map(m => <div key={m}>
        <button role="menuitem" aria-haspopup="menu" aria-expanded={menu === m} onClick={() => setMenu(menu === m ? '' : m)} onPointerEnter={e => { if (menu && e.pointerType === 'mouse') setMenu(m) }}>{m}</button>
        {menu === m && <div className="menu" role="menu" aria-label={m}>
          {m === 'File' && <><Item icon="plus" onClick={pick(fresh)}>New design</Item><Item icon="open" keys={`${MOD}O`} onClick={pick(() => file.current!.click())}>Open a design file</Item><hr />
            <Item icon="heart" keys={`${MOD}S`} onClick={pick(shelve)}>Save to My designs</Item><Item icon="save" onClick={pick(keep)}>Save as a design file</Item><hr />
            <Item icon="print" disabled={!s || !!stop || busy} onClick={pick(() => save(bambu ? '3mf' : 'gcode'))}>Save G-code</Item></>}
          {m === 'Edit' && <><Item icon="undo" keys={`${MOD}Z`} disabled={!canUndo()} onClick={undo}>Undo</Item><Item icon="redo" keys={`${MOD}Y`} disabled={!canRedo()} onClick={redo}>Redo</Item><hr />
            <Item icon="reset" disabled={photo || !tab} onClick={pick(reset)}>{tab && !photo ? `Reset ${tab[1]}` : 'Reset'}</Item><hr />
            <Item icon="dice" onClick={pick(() => roll())}>Surprise me</Item>
            <form onSubmit={e => { e.preventDefault(); const n = Number(new FormData(e.currentTarget).get('n')); if (n > 0) { roll(Math.floor(n)); setMenu('') } }}>
              <label htmlFor="design-number">Surprise number</label><input id="design-number" name="n" inputMode="numeric" placeholder="48213" /><button>Go</button></form></>}
          {m === 'View' && <><div className="sides">{(['home', 'side', 'top', 'under'] as const).map(v => <button key={v} role="menuitem" onClick={pick(() => view.current?.view(v))}>{{ home: '3D', side: 'Side', top: 'Top', under: 'Under' }[v]}</button>)}</div>
            <Item icon={playing ? 'pause' : 'play'} disabled={photo} onClick={pick(() => setPlaying(!playing))}>{playing ? 'Pause' : 'Watch it print'}</Item>
            <Item icon={step ? 'close' : 'tune'} disabled={photo} onClick={pick(() => setStep(step ? null : 'design'))}>{step ? 'Hide the panel' : 'Show the panel'}</Item>
            <Item icon="camera" disabled={photo && busy} onClick={pick(() => { setPhoto(false); setStep('print'); setPrintTab('live') })}>Printers</Item><hr />
            <div className="scale" role="group" aria-label="Interface size"><span>Interface size</span>
              <button aria-label="Smaller interface" disabled={size === sizes[0]} onClick={() => setSize(sizes[sizes.indexOf(size) - 1])}>−</button><button aria-label="Normal size" onClick={() => setSize(1)}>{Math.round(size * 100)}%</button><button aria-label="Larger interface" disabled={size === sizes[sizes.length - 1]} onClick={() => setSize(sizes[sizes.indexOf(size) + 1])}>+</button></div></>}
        </div>}</div>)}</div>
      <input id="design-name" aria-label="Design name" value={d.name} maxLength={60} size={Math.max(6, d.name.length)} onChange={e => commit({ ...d, name: e.target.value }, 'name')} />
      <nav aria-label="Design">
        <button aria-label="Undo" title="Undo" disabled={!canUndo()} onClick={undo}><Icon name="undo" /></button>
        <button aria-label="Redo" title="Redo" disabled={!canRedo()} onClick={redo}><Icon name="redo" /></button>
        <button className="roll" aria-label="Surprise me" title="Surprise me" onClick={() => roll()}><Icon name="dice" /></button>
        <button className="go" data-step="print" aria-label="Print" aria-pressed={!photo && step === 'print'} onClick={() => { setPhoto(false); setStep(step === 'print' && !photo ? null : 'print') }}><Icon name="print" /><span>Print</span></button>
        <button className="render" aria-label="Render" aria-pressed={photo} disabled={!path || busy} onClick={() => setPhoto(!photo)}><Icon name="camera" /><span>Render</span></button>
      </nav>
      <input ref={file} type="file" accept=".json,application/json" hidden onChange={e => { open(e.target.files?.[0]); e.target.value = '' }} />
    </header>
    {!photo && <button className={`status ${stop || error ? 'bad' : ''}`} onClick={() => setStep('print')}>
      {error || !s ? error || 'Weaving…' : stop ? s.warnings.find(w => w.level === 'stop')!.text : `${clock(s.seconds)} · ${Math.round(s.grams.reduce((a, b) => a + b))} g`}</button>}

    {photo && <aside data-step="print" aria-label="Render">
      <div className="head"><Icon name="camera" /><h2>Render</h2>
        <button aria-label="Reset Render" title="Reset Render" disabled={busy || !!shot} onClick={() => setLook(startLook(d.print.material))}><Icon name="reset" /></button>
        <button aria-label="Close" title="Close" disabled={busy} onClick={() => setPhoto(false)}><Icon name="close" /></button></div>
      <RenderStep look={look} set={x => setLook({ ...look, ...x })} aim={x => view.current?.aim(x)} busy={busy} done={done} onShoot={shoot} onStop={() => view.current?.stopShoot()} ready={!!shot} onBack={() => setShot(null)}
        onSave={() => attempt(() => savePicture(shot!.of, shot!.picture, shot!.solid), file => `Saved as ${file}.`)} /></aside>}
    {!photo && tab && <aside key={step + String(resets)} data-step={step} aria-label={tab[1]}>
      <div className="head"><Icon name={tab[0]} /><h2>{nth < 4 && <small>Step {nth + 1} of 4</small>}{tab[1]}</h2>
        <button aria-label={`Reset ${tab[1]}`} title={`Reset ${tab[1]}`} onClick={reset}><Icon name="reset" /></button>
        <button aria-label="Close" title="Close" onClick={() => setStep(null)}><Icon name="close" /></button></div>
      {step === 'design' && <DesignStep d={d} say={say} onKeep={shelve} busy={busy} onBatch={batch} />}
      {step === 'shape' && <ShapeStep d={d} free={path?.stats.glass ?? null} busy={busy} onSave={save} />}
      {step === 'stitch' && <StitchStep d={d} />}
      {step === 'pattern' && <PatternStep d={d} brush={brush} setBrush={setBrush} say={say} wall={wall} setWall={setWall} part={part} pick={setPart} front={front} />}
      {step === 'colour' && <ColorStep d={d} say={say} toLayers={() => setStep('layers')} />}
      {step === 'layers' && <LayersStep d={d} path={path} picked={band} pick={setBand} />}
      {step === 'print' && <PrintStep d={d} path={path} busy={busy} onSave={save} onSend={send} onPack={packUp} packing={packing} say={say} tab={printTab} setTab={setPrintTab} />}
      <div className="walk">{nth > 0 && <button aria-label={`Back to ${STEPS[nth - 1][1]}`} onClick={() => setStep(STEPS[nth - 1][0])}><Icon name="down" />{STEPS[nth - 1][1]}</button>}{next && <button className="next" onClick={() => setStep(next[0])}>Next: {next[1]}<Icon name="down" /></button>}</div>
    </aside>}

    {!photo && <div className="rail">
      <button aria-label={playing ? 'Pause' : 'Watch it print'} title={playing ? 'Pause' : 'Watch it print'} onClick={() => setPlaying(!playing)}><Icon name={playing ? 'pause' : 'play'} /></button>
      <input type="range" id="layer-rail" aria-label="Show layers up to" aria-valuetext={`Layer ${layer}`} min={0} max={1} step={0.002} value={upto} onChange={e => { setPlaying(false); setUpto(Number(e.target.value)) }} />
      <output>{layer}</output>
    </div>}
    {!photo && <footer role="toolbar" aria-label="Steps">{STEPS.filter(x => x[0] !== 'print').map(([id, label], i) => <button key={id} className={id === 'layers' || (id === 'colour' && !PRINTERS[d.print.printer].multi) ? 'minor' : ''} data-step={id} aria-pressed={id === step} onClick={() => setStep(id === step ? null : id)}>{i < 4 && <b>{i + 1}</b>}<Icon name={id} />{label}</button>)}</footer>}
    <p className="toast" role="status">{toast}</p>
  </div>
}
/** Gcodnex writes G-code itself; Stlnex saves models for any slicer. The one last open comes back. */
function Root() {
  const [part, setPart] = useState(() => { try { return localStorage.getItem('weavex.part') === 'stlnex' ? 'stlnex' : 'gcodnex' } catch { return 'gcodnex' } })
  const flip = () => { const n = part === 'stlnex' ? 'gcodnex' : 'stlnex'; try { localStorage.setItem('weavex.part', n) } catch { /* kept for this visit only */ } setPart(n) }
  return part === 'stlnex' ? <Stlnex onPart={flip} size={startSize()} /> : <App onPart={flip} />
}
createRoot(document.getElementById('root')!).render(<Root />)
