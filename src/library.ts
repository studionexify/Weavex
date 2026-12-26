import { useSyncExternalStore } from 'react'
import { type Design, type PrinterId, MATERIALS } from './engine/design.ts'
import { PRINTERS, type Spool, match } from './engine/printers.ts'
import { freeName, fromJSON, toJSON } from './engine/project.ts'

/** One saved design. design is the project file as text. */
export interface Kept { id: string; name: string; at: number; design: string }
/** looking: waiting for the account. account: kept with the person's claude.ai account. browser: kept on this device only. */
type Place = 'looking' | 'account' | 'browser'

const KEY = 'weavex.library', claude = (window as any).claude
const good = (x: any): x is Kept => typeof x?.id === 'string' && typeof x.name === 'string' && typeof x.design === 'string' && Number.isFinite(x.at)
const fromBrowser = (): Kept[] => { try { const a = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(a) ? a.filter(good) : [] } catch { return [] } }
const toBrowser = (list: Kept[]) => localStorage.setItem(KEY, JSON.stringify(list))

/** The filaments loaded in each printer. It sits beside the designs, and is not one of them. */
interface Loaded { at: number; auto: boolean; by: Partial<Record<PrinterId, Spool[]>> }
const LOADED = 'filaments'
function read(text: unknown): Loaded {
  const out: Loaded = { at: 0, auto: true, by: {} }
  try {
    const x = JSON.parse(String(text)); out.at = Number(x.at) || 0; out.auto = x.auto !== false
    for (const id of Object.keys(PRINTERS) as PrinterId[]) {
      const l = x.by?.[id]
      if (Array.isArray(l) && l.length === 4 && l.every(s => /^#[0-9a-f]{6}$/.test(s?.color) && Object.hasOwn(MATERIALS, s.type))) out.by[id] = l.map(({ color, type }) => ({ color, type }))
    }
  } catch { /* nothing kept yet */ }
  return out
}
const loadedHere = () => { try { return localStorage.getItem(`weavex.${LOADED}`) } catch { return null } }

let shelf: any = null, online: Kept[] = [], state: { items: Kept[]; place: Place; loaded: Loaded } = { loaded: read(loadedHere()), items: fromBrowser().sort((a, b) => b.at - a.at), place: claude?.use ? 'looking' : 'browser' }
const listeners = new Set<() => void>()
function tell(place = state.place) {
  const here = fromBrowser(), ids = new Set(online.map(x => x.id))
  state = { ...state, place, items: [...online, ...here.filter(x => !ids.has(x.id))].sort((a, b) => b.at - a.at) }
  listeners.forEach(f => f())
}
export const useLibrary = () => useSyncExternalStore(f => { listeners.add(f); return () => { listeners.delete(f) } }, () => state)

async function connect() {
  const slow = setTimeout(() => tell('browser'), 12000), off = () => { clearTimeout(slow); shelf = null; tell('browser') }
  try {
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]), id = await user?.id()
    if (!db || !id) return off()
    const mine = db.collection(`data/users/${id}`) // private to this person, even from the owner of the page
    mine.onSnapshot((s: any) => {
      const theirs = read(s.docs.find((x: any) => x.id === LOADED)?.data().text)
      if (theirs.at > state.loaded.at) state = { ...state, loaded: theirs }
      online = s.docs.map((x: any) => ({ ...x.data(), id: x.id })).filter(good)
      if (s.metadata.fromCache) return tell()
      clearTimeout(slow)
      const first = !shelf; shelf = mine; tell('account')
      if (first) { moveUp(); if (state.loaded.at > theirs.at) shelf.doc(LOADED).set({ text: JSON.stringify(state.loaded) }).catch(() => {}) }
    }, off)
  } catch { off() }
}
/** Designs saved while the account was out of reach go there as soon as it answers. Each leaves the browser only once it is safely stored. */
async function moveUp() {
  for (const { id, ...x } of fromBrowser()) try { await shelf.doc(id).set({ ...x, name: freeName(x.name, online.filter(y => y.id !== id).map(y => y.name)) }); toBrowser(fromBrowser().filter(y => y.id !== id)) } catch { return }
}
if (claude?.use) connect()

/** Remembers filaments, or whether new designs use them. Kept with the account where there is one, and always on this device. */
export async function setLoaded(set: Partial<Pick<Loaded, 'auto' | 'by'>>) {
  const now = { ...state.loaded, ...set, by: { ...state.loaded.by, ...set.by }, at: Date.now() }, text = JSON.stringify(now)
  state = { ...state, loaded: now }; tell()
  let safe = false
  try { localStorage.setItem(`weavex.${LOADED}`, text); safe = true } catch { /* storage off: the account may still take it */ }
  if (shelf) try { await shelf.doc(LOADED).set({ text }); safe = true } catch { /* it goes up when the page is next opened */ }
  if (!safe) throw new Error('Your filaments could not be saved here, so they last only until you close the page.')
}
/** A new design, in the filaments loaded in its printer if they are known. */
export function inLoaded(d: Design): Design {
  const l = state.loaded.by[d.print.printer]
  return l && state.loaded.auto && PRINTERS[d.print.printer].multi ? match(d, l) : d
}

const FULL = 'Your library is full. Remove a design you no longer need, then try again.'
/** Keeps a copy and gives back the name it got, which no other design in the library has. */
export async function keepDesign(d: Design): Promise<{ name: string; fresh: boolean }> {
  const same = state.items.find(x => x.design === JSON.stringify(toJSON(d)))
  if (same) return { name: same.name, fresh: false }
  const name = freeName(d.name, state.items.map(x => x.name)), item = { name, at: Date.now(), design: JSON.stringify(toJSON({ ...d, name })) }, id = crypto.randomUUID()
  if (shelf) try { await shelf.doc(id).set(item) } catch (e: any) {
    throw new Error(e?.code === 'quota_exceeded' ? FULL : 'The design could not be saved to your library. Try again, or save it as a file.')
  } else try { toBrowser([...fromBrowser(), { id, ...item }]) } catch (e: any) {
    throw new Error(e?.name === 'QuotaExceededError' ? FULL : 'This browser does not allow saving here. Save the design as a file.')
  }
  tell()
  return { name, fresh: true }
}
export async function dropDesign(id: string) {
  if (online.some(x => x.id === id)) try { await shelf.doc(id).delete() } catch { throw new Error('The design could not be removed. Try again.') }
  if (fromBrowser().some(x => x.id === id)) toBrowser(fromBrowser().filter(x => x.id !== id))
  tell()
}
/** Opens as saved. Only the limits set for each machine stay as they are now. */
export function openKept(x: Kept, now: Design): Design {
  const d = fromJSON(JSON.parse(x.design))
  return { ...d, name: x.name, print: { ...d.print, machines: now.print.machines } }
}
