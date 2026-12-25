import { useSyncExternalStore } from 'react'
import { type Design, defaultDesign } from './engine/design.ts'
import { fromJSON, toJSON } from './engine/project.ts'

const KEY = 'weavex.design'
const hot = (window as any).claude?.hot
let design = defaultDesign(), past: Design[] = [], future: Design[] = [], lastKey = '', lastTime = 0, saveTimer = 0
const listeners = new Set<() => void>()

try {
  const kept = hot?.data?.design ?? JSON.parse(localStorage.getItem(KEY) ?? 'null')
  if (kept) design = fromJSON(kept)
} catch { /* nothing kept, or storage is off: start with the default */ }
hot?.snapshot?.(() => ({ design: toJSON(design) }))

function tell() {
  listeners.forEach(f => f())
  clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(toJSON(design))) } catch { /* storage off or full */ } }, 400)
}

/** Changes made with the same key in quick succession, such as dragging one slider, undo as one step.
 *  A paint stroke has its own key, so it is one step however long it takes. */
export function commit(next: Design, key = '') {
  const t = Date.now()
  if (!key || key !== lastKey || (t - lastTime > 900 && !key.includes('.paint'))) { past.push(design); if (past.length > 100) past.shift() }
  lastKey = key; lastTime = t; future = []; design = next; tell()
}
type Part = 'shape' | 'stitch' | 'pattern' | 'color' | 'print'
export const patch = <K extends Part>(part: K, set: Partial<Design[K]>, key = '') =>
  commit({ ...design, [part]: { ...design[part], ...set } }, key && `${part}.${key}`)
export function undo() { const d = past.pop(); if (d) { future.push(design); design = d; lastKey = ''; tell() } }
export function redo() { const d = future.pop(); if (d) { past.push(design); design = d; lastKey = ''; tell() } }
export const current = () => design
export const useDesign = () => useSyncExternalStore(f => { listeners.add(f); return () => { listeners.delete(f) } }, () => design)
export const canUndo = () => past.length > 0
export const canRedo = () => future.length > 0
