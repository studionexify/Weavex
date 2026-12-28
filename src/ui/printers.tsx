import { type ReactNode, useEffect, useState } from 'react'
import type { PrinterId } from '../engine/design.ts'
import { PRINTERS } from '../engine/printers.ts'
import { type Order, type State, active, isFile } from '../hub.ts'
import { type Job, LINKED, alive, allow, command, install, setAddress, statusOf, takeBack, useLink, watchCamera } from '../link.ts'
import { Choice, Icon, type IconName, Pages } from './bits.tsx'

const WORDS: Record<State, string> = { offline: 'Not reachable', idle: 'Ready', printing: 'Printing', paused: 'Paused', done: 'Finished', stopped: 'Stopped', error: 'Needs attention' }
const DID: Record<Job['kind'], string> = { send: 'Sent', pause: 'Paused', resume: 'Resumed', stop: 'Stopped', start: 'Started' }
const span = (s: number) => { const m = Math.max(1, Math.round(s / 60)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min` }
const temp = ([now, to]: [number, number]) => to ? `${now} / ${to} °C` : `${now} °C`

/** A button that asks before it acts. */
function Sure({ icon, label, ask, yes, main, disabled, onYes }: { icon: IconName; label: string; ask: string; yes: string; main?: boolean; disabled?: boolean; onYes: () => void }) {
  const [asking, setAsking] = useState(false)
  if (!asking) return <button className={main ? 'main' : 'soft'} disabled={disabled} onClick={() => setAsking(true)}><Icon name={icon} />{label}</button>
  return <div className="sure" role="group" aria-label={ask}><p>{ask}</p><button className="main" autoFocus disabled={disabled} onClick={() => { setAsking(false); onYes() }}>{yes}</button><button className="soft" onClick={() => setAsking(false)}>Not now</button></div>
}

export function SendPrint({ printer, off, busy, onSend, toLive }: { printer: PrinterId; off: boolean; busy: boolean; onSend: (print: boolean) => void; toLive: () => void }) {
  const link = useLink(), s = statusOf(link, printer)
  if (!LINKED.includes(printer) || link.ready === 'no') return null
  if (!s) return <button className="soft" onClick={toLive}><Icon name="machine" />Connect the printer</button>
  return <>
    <Sure main icon="machine" label={busy ? 'Sending…' : 'Send and print'} ask={active(s.state) ? 'It is printing now. Send only, and start this one later.' : 'Is the bed empty and clean?'} yes="Yes, print" disabled={off || busy || s.state !== 'idle' && s.state !== 'done' && s.state !== 'stopped'} onYes={() => onSend(true)} />
    <button className="soft" disabled={off || busy} onClick={() => onSend(false)}><Icon name="save" />Send only</button></>
}

function Address({ id, say }: { id: PrinterId; say: (s: string) => void }) {
  const link = useLink(), kept = link.addresses[id] ?? '', s = kept ? statusOf(link, id) : null, [text, setText] = useState(kept)
  return <form className="address" onSubmit={e => { e.preventDefault(); try { setAddress(id, text) } catch (x) { say((x as Error).message) } }}>
    <label htmlFor={`at-${id}`}>{PRINTERS[id].name}</label><span><input id={`at-${id}`} value={text} placeholder="192.168.1.50" autoCapitalize="none" spellCheck={false} onChange={e => setText(e.target.value)} />
      <button className="soft" disabled={text === kept}>{kept && !text.trim() ? 'Remove' : 'Connect'}</button></span>
    {s && <small role="status">{s.state === 'offline' ? s.note || WORDS.offline : WORDS[s.state]}</small>}</form>
}

/** The printers as they are now: the camera, how far the print is, and its controls. On the computer beside them, also their addresses. */
export function LivePrinters({ printer, say }: { printer: PrinterId; say: (s: string) => void }) {
  const link = useLink(), known = LINKED.filter(id => link.hub?.printers[id]), [want, setWant] = useState(printer), id = known.includes(want) ? want : known[0]
  const [shot, setShot] = useState<{ at: number; url: string } | null>(null), [wide, setWide] = useState(false), [, tick] = useState(0), [setup, setSetup] = useState(false)
  useEffect(() => { const t = setInterval(() => tick(n => n + 1), 5000); return () => clearInterval(t) }, []) // what is old must look old
  useEffect(() => { setShot(null); if (id && link.ready === 'yes') return watchCamera(id, setShot) }, [id, link.ready])
  const attempt = async (f: () => Promise<unknown>) => { try { await f() } catch (e) { say((e as Error).message) } }
  const here = link.here !== 'off', s = id ? statusOf(link, id) : null, on = active(s?.state), jobs = link.jobs.filter(j => j.printer === id), job = jobs[0]
  const waiting = jobs.find(j => j.state === 'waiting' || j.state === 'sending'), ready = jobs.find(j => j.kind === 'send' && j.state === 'done' && isFile(j.file))
  const order = (k: Order, file = '') => attempt(() => command(k, id, file)), fresh = shot && Date.now() - shot.at < 30000 ? shot : null

  if (here && (setup || link.here !== 'on' || !known.length)) return <Pages lead={setup ? <button className="back" onClick={() => setSetup(false)}><Icon name="down" />Printers</button> : undefined}>
    {link.here === 'on' ? LINKED.map(x => <Address key={x} id={x} say={say} />)
      : <div className="empty"><Icon name="machine" /><p>{link.here === 'denied' ? 'Weavex may not use this computer.' : 'Let Weavex reach the printers from this computer.'}</p><button className="main" onClick={() => attempt(allow)}>{link.here === 'denied' ? 'Change permission' : 'Allow'}</button></div>}</Pages>
  if (!s) return <Pages><div className="empty"><Icon name="machine" /><p>{link.ready === 'looking' ? 'Looking for your printers…' : link.ready === 'no' ? 'Sign in to Claude to use your printers here.' : 'No printer is connected. On the computer near the printers, open Weavex in the Claude desktop app and install it as an app.'}</p>
    {link.install !== 'unavailable' && <button className="main" onClick={() => attempt(install)}>{link.install === 'installed' ? 'Open the Weavex app' : 'Install as app'}</button>}</div></Pages>

  const facts: [IconName, string, ReactNode][] = [['clock', 'Time left', s.left != null ? span(s.left) : '–'], ['layers', 'Layer', s.layer || '–'], ['heat', 'Nozzle', temp(s.nozzle)], ['base', 'Bed', temp(s.bed)]]
  return <Pages>
    {(known.length > 1 || here) && <div className="which">{known.length > 1 && <Choice label="Printer" options={known.map(x => ({ id: x, label: PRINTERS[x].name }))} value={id} onPick={setWant} />}
      {here && <button className="soft" aria-label="Printer addresses" title="Printer addresses" onClick={() => setSetup(true)}><Icon name="tune" /></button>}</div>}
    <button className={`cam ${wide ? 'wide' : ''}`} aria-label={wide ? 'Smaller camera picture' : 'Larger camera picture'} disabled={!fresh} onClick={() => setWide(!wide)}>
      {fresh ? <img src={fresh.url} alt={`Camera of the ${PRINTERS[id].name}`} /> : <span><Icon name="camera" />{s.state === 'offline' ? 'No picture' : 'Waiting for the camera'}</span>}
      <b data-state={s.state}>{WORDS[s.state]}</b></button>
    {!alive(link) ? <p role="status">The computer near the printers is not answering. Check that it is on and Weavex is open there.</p> : s.note && (s.state === 'error' || s.state === 'offline') ? <p role="status">{s.note}</p> : null}
    {s.file && s.state !== 'offline' && <div className="run"><span>{s.file.replace(/\.gcode$/, '')}</span><b>{Math.floor(s.part * 100)}%</b><progress max={1} value={s.part} aria-label="Printed so far" /></div>}
    {on && <div className="row"><button className="soft" disabled={!!waiting} onClick={() => order(s.state === 'paused' ? 'resume' : 'pause')}><Icon name={s.state === 'paused' ? 'play' : 'pause'} />{s.state === 'paused' ? 'Resume' : 'Pause'}</button>
      <Sure icon="close" label="Stop" ask="Stop this print for good?" yes="Stop the print" onYes={() => order('stop')} /></div>}
    {s.state !== 'offline' && <dl className="four">{facts.map(([icon, label, v]) => <div key={label}><dt><Icon name={icon} />{label}</dt><dd>{v}</dd></div>)}</dl>}
    {job && <div className="job" role="status"><span>{job.state === 'waiting' ? alive(link) ? 'Waiting' : 'Waiting for the computer' : job.state === 'sending' ? 'Sending' : job.state === 'failed' ? 'Failed' : job.started ? 'Started' : DID[job.kind]}{job.file && `: ${job.file.replace(/\.gcode$/, '')}`}{job.note && <small>{job.note}</small>}</span>
      {job.state === 'waiting' && <button className="soft" onClick={() => attempt(() => takeBack(job))}>Cancel</button>}</div>}
    {ready && !ready.started && !on && s.state !== 'offline' && s.file !== ready.file && !waiting && <Sure main icon="play" label="Print the file sent" ask="Is the bed empty and clean?" yes="Yes, print" onYes={() => order('start', ready.file)} />}
  </Pages>
}
