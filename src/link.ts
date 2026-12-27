import { useEffect, useSyncExternalStore } from 'react'
import type { PrinterId } from './engine/design.ts'
import { PRINTERS } from './engine/printers.ts'
import { OFFLINE, type Order, type Status, address, isFile, pack, unpack, workshop } from './hub.ts'

/** Prints travel through the person's private storage: any device leaves a job there, and the computer beside the printers picks it up. */
export interface Job { id: string; kind: 'send' | Order; printer: PrinterId; file: string; print: boolean; parts: number; size: number; at: number; state: 'waiting' | 'sending' | 'done' | 'failed'; note: string; started: boolean }
/** off: not the installed app. ask: the app still needs permission. */
type Here = 'off' | 'ask' | 'denied' | 'on'
export interface Link {
  ready: 'looking' | 'yes' | 'no'; here: Here; install: 'available' | 'installed' | 'unavailable'
  addresses: Partial<Record<PrinterId, string>>; hub: { at: number; printers: Partial<Record<PrinterId, Status>> } | null; jobs: Job[]; watch: { at: number; printer: string } | null
}
export const LINKED = (Object.keys(PRINTERS) as PrinterId[]).filter(id => PRINTERS[id].flavor === 'klipper')

const KEY = 'weavex.printers', claude = (window as any).claude, STALE = 150000, IDLE = 60000, WATCHED = 45000
const readKept = (): Link['addresses'] => { try { const x = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return Object.fromEntries(LINKED.flatMap(id => { const a = typeof x?.[id] === 'string' && address(x[id]); return a ? [[id, a]] : [] })) } catch { return {} } }

let state: Link = { ready: 'looking', here: 'off', install: 'unavailable', addresses: readKept(), hub: null, jobs: [], watch: null }
const listeners = new Set<() => void>()
const set = (x: Partial<Link>) => { state = { ...state, ...x }; listeners.forEach(f => f()) }
const at = () => state
export const linkNow = at
export const alive = (l: Link) => !!l.hub && Date.now() - l.hub.at < STALE
export const statusOf = (l: Link, id: PrinterId): Status | null => l.hub?.printers[id] ? alive(l) ? l.hub.printers[id]! : OFFLINE : null
export function useLink() { useEffect(() => { connect() }, []); return useSyncExternalStore(f => { listeners.add(f); return () => { listeners.delete(f) } }, at) }

let desktop: any = null, box: any = null, code: any = null, cams: any = null, begun = false
async function connect() {
  if (begun) return; begun = true
  if (!claude?.use) return set({ ready: 'no' })
  claude.use('desktop').then(async (d: any) => {
    desktop = d; if (!d) return
    if (!d.fs) return set({ install: await d.install?.state() ?? 'unavailable' })
    d.app.dock.setIcon(icon()).catch(() => {})
    set({ here: (await d.permissions.state('full-access')) === 'denied' ? 'denied' : 'ask' }); open()
  }).catch(() => {})
  const slow = setTimeout(() => { if (state.ready === 'looking') set({ ready: 'no' }) }, 15000)
  try {
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]), id = await user?.id()
    if (!db || !id) throw 0
    const lists = `data/users/${id}/lists`; box = db.collection(`${lists}/printing`); code = db.collection(`${lists}/gcode`); cams = db.collection(`${lists}/camera`)
    box.onSnapshot((s: any) => {
      const docs = s.docs.map((x: any) => ({ ...x.data(), id: x.id })), get = (n: string) => docs.find((x: any) => x.id === n) ?? null, hub = get('hub')
      set({ hub: hub && Number.isFinite(hub.at) && hub.printers ? hub : null, watch: get('watch'), jobs: docs.filter((x: any) => x.kind && LINKED.includes(x.printer) && Number.isFinite(x.at)).sort((a: Job, b: Job) => b.at - a.at), ...(s.metadata.fromCache ? {} : { ready: 'yes' as const }) })
      if (!s.metadata.fromCache) { clearTimeout(slow); open(); beat() }
    }, () => set({ ready: 'no' }))
  } catch { clearTimeout(slow); set({ ready: 'no' }) }
}

// ---- any device ----
const job = (x: Partial<Job>) => ({ kind: 'send', printer: 'n4m', file: '', print: false, parts: 0, size: 0, at: Date.now(), state: 'waiting', note: '', started: false, ...x })

export async function sendPrint(printer: PrinterId, file: string, text: string, print: boolean) {
  if (!box) throw new Error('Weavex cannot reach your account now. Try again, or save the G-code as a file.')
  const id = `job-${crypto.randomUUID()}`, { parts, size } = await pack(text), names = parts.map((_, i) => `${id}-${i}`)
  // shortcut: 60 MB packed at once, as the storage holds 100 MB in all; larger prints go by file
  if (parts.length * parts[0].length > 60e6) throw new Error('This print is too large to send. Save the G-code as a file.')
  try {
    for (let i = 0; i < parts.length; i += 4) await Promise.all(parts.slice(i, i + 4).map((data, k) => code.doc(names[i + k]).set({ data, at: Date.now() })))
    await box.doc(id).set(job({ printer, file, print, parts: parts.length, size }))
  } catch { clear(names); throw new Error('The print could not be sent. Try again.') }
}
export const command = async (kind: Order, printer: PrinterId, file = '') => { try { await box.doc(`job-${crypto.randomUUID()}`).set(job({ kind, printer, file })) } catch { throw new Error('The printer could not be reached. Try again.') } }
/** Takes a job back, unless the computer already has it. */
export async function takeBack(j: Job) { if (j.state === 'waiting') { await box.doc(j.id).delete(); await clear(Array.from({ length: j.parts }, (_, i) => `${j.id}-${i}`)) } }
const clear = async (names: string[]) => { for (const n of names) await code.doc(n).delete().catch(() => {}) }

/** Asks for the camera of one printer for as long as someone looks. */
export function watchCamera(printer: PrinterId, onPicture: (p: { at: number; url: string } | null) => void) {
  if (!cams) return () => {}
  const ping = () => { if (!document.hidden) box.doc('watch').set({ at: Date.now(), printer }).catch(() => {}) }
  ping(); const t = setInterval(ping, 20000); document.addEventListener('visibilitychange', ping)
  const off = cams.doc(printer).onSnapshot((s: any) => { const x = s.exists && s.data(); onPicture(x && typeof x.url === 'string' && x.url.startsWith('data:image/jpeg;base64,') && Date.now() - x.at < 30000 ? x : null) }, () => onPicture(null))
  return () => { clearInterval(t); document.removeEventListener('visibilitychange', ping); off() }
}
export const install = async () => { const how = state.install === 'installed' && desktop.install.open ? 'open' : 'request', r = await desktop.install[how](); if (r === 'installed') set({ install: r }) }

// ---- the computer beside the printers ----
let shop: ReturnType<typeof workshop> | null = null, busy = false, again = false, told = 0, tidied = 0
const mine = new Set<string>()
/** Starts serving the printers once the app may, and has an address to serve. */
async function open(click = false) {
  if (!desktop?.fs || shop || !box) return
  const has = click ? (await desktop.permissions.request(['full-access', 'menu-bar']))['full-access'] : await desktop.permissions.state('full-access')
  if (has !== 'granted') return set({ here: has === 'denied' ? 'denied' : 'ask' })
  if (shop) return
  shop = workshop(desktop); set({ here: 'on' })
  desktop.tray.set({ icon: icon(), iconIsTemplate: false, toolTip: 'Connected to your printers', click: () => desktop.window.show() }).catch(() => {})
  // a window out of sight has its timers slowed down, but not those of a worker
  try { new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),1500)'], { type: 'text/javascript' }))).onmessage = beat } catch { setInterval(beat, 1500) }
  beat()
}
export async function allow() { if (state.here === 'denied') { await desktop.permissions.manage(); await open() } else await open(true) }
export function setAddress(id: PrinterId, text: string) {
  const a = address(text); if (text.trim() && !a) throw new Error('That is not an address. It looks like 192.168.1.50.')
  const { [id]: _, ...rest } = state.addresses, addresses = a ? { ...rest, [id]: a } : rest
  try { localStorage.setItem(KEY, JSON.stringify(addresses)) } catch { /* storage off or full */ }
  set({ addresses }); told = 0; beat()
}

async function beat() {
  if (!shop || !Object.keys(state.addresses).length) return
  if (busy) { again = true; return }
  busy = true; again = false
  try {
    for (const j of state.jobs.filter(j => !mine.has(j.id)).reverse()) {
      if (j.state === 'waiting') await carry(j)
      else if (j.state === 'sending') { mine.add(j.id); await box.doc(j.id).update({ state: 'failed', note: 'The computer stopped while sending. Check the printer.' }) }
    }
    const now = Date.now(), seen = state.watch && now - state.watch.at < WATCHED
    if (now - told > (seen ? 4000 : IDLE)) {
      told = now
      const printers = Object.fromEntries(await Promise.all(Object.entries(state.addresses).map(async ([id, a]) => [id, await shop!.status(a!).catch((e: Error) => ({ ...OFFLINE, note: e.message }))])))
      await box.doc('hub').set({ at: Date.now(), printers })
    }
    const id = seen ? LINKED.find(x => x === state.watch!.printer) : null, a = id && state.addresses[id]
    if (id && a) { const p = await shop.picture(id, a, id === 'u1').catch(() => null), url = p && await small(p); if (url) await cams.doc(id).set({ at: Date.now(), url }) }
    if (now - tidied > 3600000) { tidied = now; await tidy() }
  } catch (e) { console.error(e) } finally { busy = false }
  if (again) beat()
}
/** Does one job. A print is only started while its order is fresh: hours later the bed may no longer be empty. */
async function carry(j: Job) {
  const a = state.addresses[j.printer]; if (!a) return
  mine.add(j.id)
  const old = Math.abs(Date.now() - j.at) > (j.kind === 'send' ? 600000 : 120000), names = Array.from({ length: Math.min(300, j.parts) }, (_, i) => `${j.id}-${i}`)
  let end: Partial<Job>
  try {
    await box.doc(j.id).update({ state: 'sending' })
    if (j.kind === 'send') {
      if (!isFile(j.file)) throw new Error('The file name is not right.')
      const parts: string[] = []; for (const n of names) { const s = await code.doc(n).get(); if (!s.exists) throw new Error('The file did not arrive whole. Send it again.'); parts.push(String(s.data().data)) }
      const go = j.print && !old, started = await shop!.send(a, j.file, await unpack(parts, j.size), go)
      end = { state: 'done', started, note: j.print && !started ? old ? 'Sent late, so it was not started.' : 'It is on the printer, but did not start.' : '' }
    } else {
      if (old) throw new Error('This came too late, so nothing was done.')
      await shop!.order(a, j.kind, j.file); end = { state: 'done', started: j.kind === 'start' }
    }
  } catch (e) { end = { state: 'failed', note: e instanceof Error ? e.message : String(e) } }
  told = 0
  await box.doc(j.id).update(end).catch(() => {}); await clear(names)
}
/** Keeps the last few jobs, and drops pieces of files whose sending was broken off. */
async function tidy() {
  for (const j of state.jobs.filter(j => j.state === 'done' || j.state === 'failed').slice(6)) await box.doc(j.id).delete().catch(() => {})
  const s = await code.get(); await clear(s.docs.filter((x: any) => Date.now() - x.data().at > 3600000 && !state.jobs.some(j => j.state === 'waiting' && x.id.startsWith(j.id))).map((x: any) => x.id))
}
/** The camera picture, small enough for one record. */
async function small(b: Uint8Array): Promise<string | null> {
  const p = await createImageBitmap(new Blob([b as BlobPart])), k = Math.min(1, 960 / p.width), c = document.createElement('canvas')
  c.width = p.width * k; c.height = p.height * k; c.getContext('2d')!.drawImage(p, 0, 0, c.width, c.height); p.close()
  for (const q of [0.7, 0.45, 0.2]) { const url = c.toDataURL('image/jpeg', q); if (url.length < 230000) return url }
  return null
}
function icon() {
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = 256
  g.fillStyle = '#6b2f7a'; g.beginPath(); g.roundRect(8, 8, 240, 240, 54); g.fill(); g.translate(28, 28); g.scale(6.25, 6.25)
  g.strokeStyle = '#fff'; g.lineWidth = 2.2; g.lineCap = g.lineJoin = 'round'; g.stroke(new Path2D('M9 4h14l-3 7c6 4 7 14 1 17H11C5 25 6 15 12 11zM8 17c4 3 12 3 16 0M8 22c4 3 12 3 16 0'))
  return c.toDataURL('image/png')
}
if (Object.keys(state.addresses).length) connect() // the computer beside the printers serves them from the start
