import { test } from 'node:test'
import assert from 'node:assert/strict'
import { type IncomingMessage, createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { address, pack, readStatus, unpack, workshop } from '../src/hub.ts'

/** The desktop app's own calls, on this machine, with its real curl. */
const desktop = {
  os: { info: async () => ({ tmpdir: tmpdir() }) }, fs,
  childProcess: { spawn: (p: string, args: string[], o: object) => { const c = spawn(p === 'curl.exe' ? 'curl' : 'false', args, o); c.stdout.setEncoding('utf8'); return c } },
}
const JPG = Buffer.from([0xff, 0xd8, 1, 2, 3])
async function printer(state = 'standby') {
  const seen: { path: string; body: string }[] = [], me = { state, seen, login: false }
  const s = createServer(async (q: IncomingMessage, r) => {
    let body = ''; q.setEncoding('latin1'); for await (const x of q) body += x
    if (q.method === 'POST') seen.push({ path: q.url!, body })
    const say = (x: unknown, code = 200) => { r.statusCode = code; r.end(JSON.stringify(x)) }, u = q.url!
    if (u === '/server/info') return say({ result: { klippy_state: 'ready' } })
    if (me.login) return say({ error: { message: 'Unauthorized' } }, 401)
    if (u.startsWith('/printer/objects/query')) return say({ result: { status: { print_stats: { state: me.state, filename: me.state === 'printing' ? 'a.gcode' : '', print_duration: 600, info: { current_layer: 5, total_layer: 20 } }, virtual_sdcard: { progress: 0.25 }, toolhead: { extruder: 'extruder1' }, extruder: { temperature: 30, target: 0 }, extruder1: { temperature: 219.6, target: 220 }, heater_bed: { temperature: 60, target: 60 } } } })
    if (u === '/server/files/upload') return say({ item: {}, print_started: /name="print"\r\n\r\ntrue/.test(body), action: 'create_file' }, 201)
    if (u === '/server/webcams/list') return say({ result: { webcams: [{ enabled: true, snapshot_url: '/snap' }] } })
    if (u === '/snap' || u === '/server/files/camera/monitor.jpg') return r.end(JPG)
    if (u.startsWith('/printer/print/')) return say({ result: 'ok' })
    say({ error: { message: 'Not found' } }, 404)
  }).listen(0)
  await new Promise(ok => s.once('listening', ok))
  return Object.assign(me, { at: `127.0.0.1:${(s.address() as any).port}`, close: () => s.close() })
}

test('addresses are cleaned, and nothing else gets through', () => {
  assert.equal(address(' http://192.168.1.50/#/dash '), '192.168.1.50'); assert.equal(address('u1.local:7125'), 'u1.local:7125')
  for (const x of ['', '-o x', 'a b', "a'b", 'a;b', '1.2.3.4:x', 'a@b']) assert.equal(address(x), null, x)
})
test('a print goes over whole, and starts only when asked', async () => {
  const p = await printer(), shop = workshop(desktop), text = 'G1 X1 Y1\n'.repeat(700000)
  const { parts, size } = await pack(text), back = await unpack(parts, size)
  assert.ok(parts.every(x => x.length <= 240000)); assert.equal(new TextDecoder().decode(back), text); await assert.rejects(unpack(parts, size + 1))
  assert.equal(await shop.send(p.at, 'vase-n4m-1.gcode', back, false), false); assert.equal(await shop.send(p.at, 'vase-n4m-1.gcode', back, true), true)
  assert.ok(p.seen[0].body.includes(text) && p.seen[0].body.includes('filename="vase-n4m-1.gcode"')); assert.ok(p.seen[0].body.includes('gcodes'))
  await assert.rejects(fs.access(`${tmpdir()}/weavex/vase-n4m-1.gcode`)) // the copy is cleared away
  await assert.rejects(shop.send(p.at, '../x.gcode', back, true)); p.close()
})
test('a busy printer is never given a second print', async () => {
  const p = await printer('printing'), shop = workshop(desktop)
  await assert.rejects(shop.send(p.at, 'a.gcode', new Uint8Array(3), true), /busy/); await assert.rejects(shop.order(p.at, 'start', 'a.gcode'), /busy/); assert.equal(p.seen.length, 0)
  for (const [k, path] of [['pause', 'pause'], ['resume', 'resume'], ['stop', 'cancel']] as const) { await shop.order(p.at, k); assert.equal(p.seen.at(-1)!.path, `/printer/print/${path}`) }
  p.close()
})
test('status, camera and faults are read right', async () => {
  const p = await printer('printing'), shop = workshop(desktop), s = await shop.status(p.at)
  assert.deepEqual([s.state, s.part, s.left, s.layer, s.nozzle, s.bed], ['printing', 0.25, 1800, '5 / 20', [220, 220], [60, 60]])
  assert.deepEqual([...(await shop.picture('n4m', p.at, false))!], [...JPG])
  assert.ok(await shop.picture('u1', p.at, true)); assert.equal(await shop.picture('u1', p.at, true), null) // the same picture again is an old one
  p.login = true; await assert.rejects(shop.status(p.at), /login/); p.close()
  await assert.rejects(workshop(desktop).status('127.0.0.1:9'), /does not answer/); assert.equal(readStatus({}).state, 'error')
})
