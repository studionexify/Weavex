/** Talks to the Klipper printers (Moonraker) from the computer beside them. Runs only in the installed desktop app, which alone can reach the local network. */

export type State = 'offline' | 'idle' | 'printing' | 'paused' | 'done' | 'stopped' | 'error'
export interface Status { state: State; file: string; part: number; left: number | null; layer: string; nozzle: [number, number]; bed: [number, number]; note: string }
export type Order = 'pause' | 'resume' | 'stop' | 'start'

const STATES: Record<string, State> = { standby: 'idle', printing: 'printing', paused: 'paused', complete: 'done', cancelled: 'stopped', error: 'error' }
export const OFFLINE: Status = { state: 'offline', file: '', part: 0, left: null, layer: '', nozzle: [0, 0], bed: [0, 0], note: '' }
export const isFile = (name: unknown): name is string => typeof name === 'string' && /^[\w-]{1,150}\.gcode$/.test(name)
export const active = (s?: State) => s === 'printing' || s === 'paused'

/** What the user typed or pasted as host or host:port, or null if it is not an address. */
export function address(text: string): string | null {
  const a = text.trim().replace(/^https?:\/\//i, '').replace(/[/?#].*$/, '')
  return /^[a-z0-9]([a-z0-9.-]{0,100}[a-z0-9])?(:\d{1,5})?$/i.test(a) ? a : null
}
/** Moonraker answers on 7125; on the Neptune 4 that port may be closed, and the web page on 80 passes it on. */
const doors = (a: string) => a.includes(':') ? [`http://${a}`] : [`http://${a}:7125`, `http://${a}`]

export function readStatus(o: any): Status {
  const p = o?.print_stats ?? {}, n = (v: any) => Number(v) || 0, heat = (h: any): [number, number] => [Math.round(n(h?.temperature)), Math.round(n(h?.target))]
  const part = Math.min(1, Math.max(0, n(o?.virtual_sdcard?.progress))), ran = n(p.print_duration), l = p.info ?? {}
  const state = STATES[p.state] ?? 'error'
  return {
    state, file: String(p.filename ?? '').slice(0, 200), part: state === 'done' ? 1 : part, left: active(state) && part > 0.02 ? Math.round(ran / part - ran) : null,
    layer: n(l.total_layer) ? `${n(l.current_layer)} / ${n(l.total_layer)}` : '', nozzle: heat(o?.[o?.toolhead?.extruder] ?? o?.extruder), bed: heat(o?.heater_bed), note: String(p.message ?? '').slice(0, 200),
  }
}

/** The U1 lets its camera sleep. This wakes it, over a web socket, which curl on Windows cannot open. The address has only letters, digits, dots, dashes and a colon. */
const wakeScript = (a: string) => `$c=(New-Object Threading.CancellationTokenSource 6000).Token;$w=New-Object Net.WebSockets.ClientWebSocket;$w.ConnectAsync([Uri]'ws://${a.includes(':') ? a : `${a}:7125`}/websocket',$c).Wait();`
  + `$b=[Text.Encoding]::UTF8.GetBytes('{~jsonrpc~:~2.0~,~method~:~camera.start_monitor~,~params~:{~domain~:~lan~,~interval~:0,~req_id~:1001},~id~:1001}'.Replace('~',[string][char]34));`
  + `$w.SendAsync((New-Object ArraySegment[byte] -ArgumentList @(,$b)),'Text',$true,$c).Wait();$r=New-Object byte[] 4096;$w.ReceiveAsync((New-Object ArraySegment[byte] -ArgumentList @(,$r)),$c).Wait();Start-Sleep 1;$w.Dispose()`

export function workshop(desktop: any) {
  const open = new Map<string, string>(), last = new Map<string, { size: number; sum: number; woke: number }>()
  let folder = ''
  const run = (program: string, args: string[], cwd?: string) => new Promise<{ code: number | null; out: string }>((ok, no) => {
    let out = ''; const p = desktop.childProcess.spawn(program, args, cwd ? { cwd } : {})
    p.stdout.on('data', (s: string) => { out += s }); p.stderr.on('data', () => {}); p.on('error', no); p.on('close', (code: number | null) => ok({ code, out }))
  })
  const curl = async (url: string, more: string[] = [], seconds = 10, cwd?: string) => {
    const { code, out } = await run('curl.exe', ['-sS', '--noproxy', '*', '--connect-timeout', '3', '--max-time', String(seconds), '-w', '\n%{http_code}', ...more, url], cwd), cut = out.lastIndexOf('\n')
    return { met: code === 0, code: Number(out.slice(cut + 1)), body: out.slice(0, Math.max(0, cut)) }
  }
  const json = (text: string) => { try { return JSON.parse(text) } catch { return null } }
  /** Finds the open door first, so that nothing which starts a print is ever sent twice. */
  async function door(a: string) {
    const known = open.get(a); if (known) return known
    for (const d of doors(a)) if (json((await curl(`${d}/server/info`, [], 5)).body)?.result) { open.set(a, d); return d }
    throw new Error('The printer does not answer. Check that it is on, and that its address is right.')
  }
  async function ask(a: string, path: string, more: string[] = [], seconds?: number, cwd?: string) {
    const r = await curl(await door(a) + path, more, seconds, cwd), j = json(r.body)
    if (!r.met) { open.delete(a); throw new Error('The printer stopped answering.') }
    if (r.code === 401) throw new Error('The printer asks for a login. Allow this computer in the printer’s network settings.')
    if (r.code >= 400 || !j) throw new Error(String(j?.error?.message ?? 'The printer refused.').slice(0, 200))
    return j.result ?? j
  }
  const status = async (a: string) => readStatus((await ask(a, '/printer/objects/query?print_stats&virtual_sdcard&toolhead&heater_bed&extruder&extruder1&extruder2&extruder3')).status)
  const temp = async () => { if (!folder) { folder = `${(await desktop.os.info()).tmpdir}/weavex`; await desktop.fs.mkdir(folder, { recursive: true }) } return folder }
  const free = async (a: string) => { const s = await status(a); if (active(s.state)) throw new Error('The printer is busy with another print.'); if (s.state === 'error' && !s.file) throw new Error(s.note || 'The printer is not ready.') }

  return {
    status,
    /** Puts a file on the printer, and starts it if asked. Says whether it started. */
    async send(a: string, name: string, text: Uint8Array, print: boolean): Promise<boolean> {
      if (!isFile(name)) throw new Error('The file name is not right.')
      if (print) await free(a)
      const dir = await temp(), path = `${dir}/${name}`, step = 4 << 20
      try {
        await desktop.fs.writeFile(path, text.subarray(0, step))
        for (let i = step; i < text.length; i += step) await desktop.fs.appendFile(path, text.subarray(i, i + step))
        const r = await ask(a, '/server/files/upload', ['-F', `file=@${name}`, '-F', 'root=gcodes', '-F', `print=${print}`], 1800, dir)
        return r.print_started === true
      } finally { await desktop.fs.rm(path, { force: true }).catch(() => {}) }
    },
    async order(a: string, what: Order, file = '') {
      if (what === 'start') { if (!isFile(file)) throw new Error('The file name is not right.'); await free(a) }
      await ask(a, `/printer/print/${what === 'stop' ? 'cancel' : what}${what === 'start' ? `?filename=${encodeURIComponent(file)}` : ''}`, ['-X', 'POST', '-H', 'Content-Length: 0'], 90)
    },
    /** The newest camera picture, or null when there is none. */
    async picture(id: string, a: string, sleeps: boolean): Promise<Uint8Array | null> {
      const host = a.replace(/:.*/, ''), web = a.includes(':') ? `http://${a}` : `http://${host}`
      let url = `${await door(a)}/server/files/camera/monitor.jpg`
      if (!sleeps) {
        const cam = (await ask(a, '/server/webcams/list')).webcams?.find((w: any) => w?.enabled !== false && w?.snapshot_url)
        const u = new URL(String(cam?.snapshot_url ?? '/webcam/?action=snapshot'), web)
        if (!/^https?:$/.test(u.protocol)) return null
        if (/^(localhost|127\.0\.0\.1)$/.test(u.hostname)) u.hostname = host
        url = u.href
      }
      const dir = await temp(), name = `camera-${id}.jpg`, was = last.get(id) ?? { size: 0, sum: 0, woke: 0 }
      const r = await curl(url, ['-o', name], 10, dir), b: Uint8Array | null = r.met && r.code === 200 ? await desktop.fs.readFile(`${dir}/${name}`) : null
      let sum = 0; if (b) for (let i = 0; i < b.length; i += 7) sum = (sum * 31 + b[i]) | 0
      const old = !b || (b.length === was.size && sum === was.sum) // a camera at work never gives the same picture twice
      let woke = was.woke
      if (sleeps && old && Date.now() - woke > 10000) { woke = Date.now(); await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', wakeScript(a)]).catch(() => {}) }
      last.set(id, { size: b?.length ?? 0, sum, woke })
      if (sleeps && old) return null // never pass an old picture off as now
      return b && ((b[0] === 0xff && b[1] === 0xd8) || (b[0] === 0x89 && b[1] === 0x50)) ? b : null
    },
  }
}

// A print on its way through the storage, whose records hold 256 KB at most: packed, as text, in pieces.
const CHUNK = 240000
const b64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s) }
const through = async (b: BlobPart, t: any) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(t)).arrayBuffer())
export async function pack(text: string): Promise<{ parts: string[]; size: number }> {
  const b = new TextEncoder().encode(text), s = b64(await through(b, new CompressionStream('gzip'))), parts: string[] = []
  for (let i = 0; i < s.length; i += CHUNK) parts.push(s.slice(i, i + CHUNK))
  return { parts, size: b.length }
}
export async function unpack(parts: string[], size: number): Promise<Uint8Array> {
  const b = await through(Uint8Array.from(atob(parts.join('')), c => c.charCodeAt(0)), new DecompressionStream('gzip'))
  if (b.length !== size) throw new Error('The file did not arrive whole. Send it again.')
  return b
}
