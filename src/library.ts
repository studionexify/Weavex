import { useMemo, useSyncExternalStore } from 'react'
import type { Design } from './engine/design.ts'
import { speedOf } from './engine/printers.ts'
import { freeName, fromJSON, toJSON } from './engine/project.ts'
import { adoptProfiles, onProfiles, profiles, read } from './profiles.ts'
import { adopt, filaments, onChange, readLoaded } from './store.ts'

/** One saved design. design is the project file as text. */
export interface Kept { id: string; name: string; at: number; design: string }
/** looking: waiting for the account. account: kept with the person's claude.ai account. browser: kept on this device only. */
type Place = 'looking' | 'account' | 'browser'

const KEY = 'weavex.library', claude = (window as any).claude
const good = (x: any): x is Kept => typeof x?.id === 'string' && typeof x.name === 'string' && typeof x.design === 'string' && Number.isFinite(x.at)
const fromBrowser = (): Kept[] => { try { const a = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(a) ? a.filter(good) : [] } catch { return [] } }
const toBrowser = (list: Kept[]) => localStorage.setItem(KEY, JSON.stringify(list))

let shelf: any = null, online: Kept[] = [], state: { items: Kept[]; place: Place } = { items: fromBrowser().sort((a, b) => b.at - a.at), place: claude?.use ? 'looking' : 'browser' }
const listeners = new Set<() => void>()
function tell(place = state.place) {
  const here = fromBrowser(), ids = new Set(online.map(x => x.id))
  state = { place, items: [...online, ...here.filter(x => !ids.has(x.id))].sort((a, b) => b.at - a.at) }
  listeners.forEach(f => f())
}
const useAll = () => useSyncExternalStore(f => { listeners.add(f); return () => { listeners.delete(f) } }, () => state)
/** Stlnex designs share the shelf with those of Gcodnex; their text starts with this. */
const SOLID = '{"stlnex":1,', isSolid = (x: Kept) => x.design.startsWith(SOLID)
export const useLibrary = () => { const s = useAll(); return useMemo(() => ({ ...s, items: s.items.filter(x => !isSolid(x)) }), [s]) }
export const useSolids = () => { const s = useAll(); return useMemo(() => ({ ...s, items: s.items.filter(isSolid) }), [s]) }

async function connect() {
  const slow = setTimeout(() => tell('browser'), 12000), off = () => { clearTimeout(slow); shelf = null; tell('browser') }
  try {
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]), id = await user?.id()
    if (!db || !id) return off()
    const mine = db.collection(`data/users/${id}`) // private to this person, even from the owner of the page
    mine.onSnapshot((s: any) => {
      const theirs = readLoaded(s.docs.find((x: any) => x.id === LOADED)?.data().text)
      adopt(theirs); const offers = read(s.docs.find((x: any) => x.id === OFFERS)?.data().text); adoptProfiles(offers)
      online = s.docs.map((x: any) => ({ ...x.data(), id: x.id })).filter(good)
      if (s.metadata.fromCache) return tell()
      clearTimeout(slow)
      const first = !shelf; shelf = mine; tell('account')
      if (first) { moveUp(); sent = theirs.at; send(); sentOffers = offers.at; sendOffers() }
    }, off)
  } catch { off() }
}
/** Designs saved while the account was out of reach go there as soon as it answers. Each leaves the browser only once it is safely stored. */
async function moveUp() {
  for (const { id, ...x } of fromBrowser()) try { await shelf.doc(id).set({ ...x, name: freeName(x.name, online.filter(y => y.id !== id).map(y => y.name)) }); toBrowser(fromBrowser().filter(y => y.id !== id)) } catch { return }
}

/** The filaments go along with the account. They sit beside the designs, and are not one of them. */
const LOADED = 'filaments'
let sent = 0, timer = 0
function send() { const l = filaments(); if (shelf && l.at > sent) { sent = l.at; shelf.doc(LOADED).set({ text: JSON.stringify(l) }).catch(() => { sent = 0 }) } }
onChange(() => { clearTimeout(timer); timer = window.setTimeout(send, 800) })

/** So do the package profiles. */
const OFFERS = 'profiles'
let sentOffers = 0
function sendOffers() { const l = profiles(); if (shelf && l.at > sentOffers) { sentOffers = l.at; shelf.doc(OFFERS).set({ text: JSON.stringify(l) }).catch(() => { sentOffers = 0 }) } }
onProfiles(sendOffers)

const FULL = 'Your library is full. Remove a design you no longer need, then try again.'
/** Keeps a copy and gives back the name it got, which no other design in the library has. */
export const keepDesign = (d: Design) => keep(d.name, name => JSON.stringify(toJSON({ ...d, name })))
export const keepSolid = (m: { name: string }) => keep(m.name, name => SOLID + JSON.stringify({ ...m, name }).slice(1))
async function keep(called: string, text: (name: string) => string): Promise<{ name: string; fresh: boolean }> {
  const same = state.items.find(x => x.design === text(called))
  if (same) return { name: same.name, fresh: false }
  const name = freeName(called, state.items.map(x => x.name)), item = { name, at: Date.now(), design: text(name) }, id = crypto.randomUUID()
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
  return { ...d, name: x.name, print: { ...d.print, machines: now.print.machines, speed: speedOf(now.print, d.print.printer) } }
}
if (claude?.use) connect()
