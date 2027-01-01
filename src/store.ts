import { useSyncExternalStore } from 'react'
import { type Design, type PrinterId, MATERIALS, defaultDesign } from './engine/design.ts'
import { PRINTERS, type Spool, inStep, match, places, wear } from './engine/printers.ts'
import { fromJSON, toJSON } from './engine/project.ts'

/** The filaments loaded in each printer, by place, and when they were last set (0: never by hand). They rule over the colours of a design. */
export interface Loaded { at: number; by: Partial<Record<PrinterId, Spool[]>> }
export function readLoaded(text: unknown): Loaded {
  const out: Loaded = { at: 0, by: {} }
  try {
    const x = JSON.parse(String(text)); out.at = Number(x.at) || 0
    for (const id of Object.keys(PRINTERS) as PrinterId[]) {
      const l = x.by?.[id]
      if (Array.isArray(l) && l.length === 4 && l.every(s => /^#[0-9a-f]{6}$/.test(s?.color) && Object.hasOwn(MATERIALS, s.type))) out.by[id] = l.map(({ color, type }) => ({ color, type }))
    }
  } catch { /* nothing kept yet */ }
  return out
}

const KEY = 'weavex.design', LOADED = 'weavex.filaments', ORIGIN = 'weavex.origin'
const hot = (window as any).claude?.hot
interface Moment { design: Design; loaded: Loaded }
let design = defaultDesign(), loaded = readLoaded(null), past: Moment[] = [], future: Moment[] = [], lastKey = '', lastTime = 0, saveTimer = 0
const listeners = new Set<() => void>()

try {
  loaded = readLoaded(localStorage.getItem(LOADED))
  const kept = hot?.data?.design ?? JSON.parse(localStorage.getItem(KEY) ?? 'null')
  if (kept) design = fromJSON(kept)
} catch { /* nothing kept, or storage is off: start with the default */ }
hot?.snapshot?.(() => ({ design: toJSON(design) }))
/** The design as it was opened, which each step of the model tree can be put back to. */
let origin = design
try { const o = localStorage.getItem(ORIGIN); if (o) origin = fromJSON(JSON.parse(o)) } catch { /* none kept: the design as it loads */ }
if (!Object.keys(loaded.by).length) { loaded = { at: 0, by: { [design.print.printer]: places(design) } }; keepLoaded() } // the first colours seen stay until the user changes them
design = wear(design, spoolsOf(design.print.printer))

function keepLoaded() { try { localStorage.setItem(LOADED, JSON.stringify(loaded)) } catch { /* storage off or full */ } }
function tell() {
  listeners.forEach(f => f())
  clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => { keepLoaded(); try { localStorage.setItem(KEY, JSON.stringify(toJSON(design))) } catch { /* storage off or full */ } }, 400)
}
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }

/** What is loaded in this printer. One never set up starts with the filaments of another. */
export function spoolsOf(id: PrinterId): Spool[] {
  const l = loaded.by[id] ?? Object.values(loaded.by)[0]
  return PRINTERS[id].multi || l.every(s => s.type === l[0].type) ? l : l.map(s => ({ ...s, type: l[0].type }))
}
/** A design as it is opened: in the filaments of its printer, whatever its own colours. */
export const inFilaments = (d: Design) => match(d, spoolsOf(d.print.printer))

/** Changes made with the same key in quick succession, such as dragging one slider, undo as one step.
 *  A paint stroke has its own key, so it is one step however long it takes. */
export function commit(next: Design, key = '', filaments = loaded) {
  const t = Date.now()
  if (!key || key !== lastKey || (t - lastTime > 900 && !key.includes('.paint'))) { past.push({ design, loaded }); if (past.length > 100) past.shift() }
  lastKey = key; lastTime = t; future = []; loaded = filaments; design = wear(next, spoolsOf(next.print.printer)); tell()
}
type Part = 'shape' | 'stitch' | 'pattern' | 'color' | 'print'
export const patch = <K extends Part>(part: K, set: Partial<Design[K]>, key = '') =>
  commit({ ...design, [part]: { ...design[part], ...set } }, key && `${part}.${key}`)
/** Sets what is loaded in the printer in use, and the design with it. */
export const load = (spools: Spool[], next = design, key = '') => commit(next, key, { at: Date.now(), by: { ...loaded.by, [design.print.printer]: spools } })
/** Takes over filaments set on another device. */
export function adopt(theirs: Loaded) {
  if (theirs.at <= loaded.at || !Object.keys(theirs.by).length) return
  const id = design.print.printer, step = inStep(design, spoolsOf(id))
  loaded = theirs; for (const x of [...past, ...future]) x.loaded = theirs
  design = step ? inFilaments(design) : wear(design, spoolsOf(id)); tell()
}
function go(from: Moment[], to: Moment[]) {
  const x = from.pop(); if (!x) return
  to.push({ design, loaded })
  if (x.loaded !== loaded) loaded = { ...x.loaded, at: Date.now() }
  design = wear(x.design, spoolsOf(x.design.print.printer))
  lastKey = ''; tell()
}
export const undo = () => go(past, future)
export const redo = () => go(future, past)
export const current = () => design
export const filaments = () => loaded
export const onChange = (f: () => void) => subscribe(f)
export const useDesign = () => useSyncExternalStore(subscribe, () => design)
export const useLoaded = () => useSyncExternalStore(subscribe, () => loaded)
export const canUndo = () => past.length > 0
export const canRedo = () => future.length > 0

/** Opens a design: a change like any other, and from now on what the steps of the model tree put back. */
export function opened(next: Design) {
  commit(next); origin = design
  try { localStorage.setItem(ORIGIN, JSON.stringify(toJSON(origin))) } catch { /* storage off or full */ }
}
export const originOf = () => origin
