import { type Candle, type Design, type Lamp, type FromType, type Insert, type Part, type Picture, type PlaqueForm, type StitchType, type Trophy, OLD_PATTERNS, OLD_STITCHES, PAINT, PATTERNS, PUFFS, SECTIONS, STITCHES, INSERTS, clamp, defaultDesign, freshCandle, freshLamp, freshTrophy } from './design.ts'
import { PARTS } from './parts.ts'
import { KINDS } from './materials.ts'
import { PRINTERS, heat, speedOf } from './printers.ts'
import { md5 } from '../md5.ts'

const pack = (a: Uint8Array) => { let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s) }
const unpack = (s: unknown, n: number) => {
  if (typeof s !== 'string') return null
  try { const b = Uint8Array.from(atob(s), c => c.charCodeAt(0)); return b.length === n ? b : null } catch { return null }
}

const keep = (m: Picture | null) => m && { ...m, data: pack(m.data) }
const picture = (m: any): Picture | null => {
  if (!(m && m.w > 0 && m.h > 0 && m.w * m.h <= 262144)) return null
  const data = unpack(m.data, m.w * m.h); return data && { w: m.w, h: m.h, data }
}
const STITCH_IDS = [...STITCHES.map(s => s[0]), ...OLD_STITCHES], PATTERN_IDS: string[] = [...PATTERNS, ...OLD_PATTERNS].map(p => p[0]), FROM: FromType[] = ['round', 'heart', 'drop', 'leaf', 'cross', 'cloud', 'gear', 'bean', 'house']
/** Most sets of elements on one piece. */
export const MOST_PARTS = 24
const part = (p: any): Part[] => {
  if (!p || !Object.hasOwn(PARTS, p.kind)) return []
  const n = (k: string, low: number, high: number, or: number) => (typeof p[k] === 'number' && Number.isFinite(p[k]) ? clamp(p[k], low, high) : or), size = n('size', 5, 250, 30)
  return [{ kind: p.kind, u: n('u', 0, 1, 0.8), t: n('t', 0, 1, 0.5), size, out: n('out', -20, 30, 8), wide: n('wide', 0.3, 3, 1), turn: n('turn', -180, 180, 0), full: n('full', 0, 1, 0.5), around: Math.round(n('around', 1, 40, 1)), rows: Math.round(n('rows', 1, 30, 1)),
    step: n('step', 3, 200, size), shift: n('shift', 0, 1, 0.5), arc: n('arc', 0.05, 1, 1), grow: n('grow', -1, 1, 0), mix: n('mix', 0, 1, 0), flip: p.flip === true }]
}
export const toJSON = (d: Design) => ({
  ...d, shape: { ...d.shape, puffPic: keep(d.shape.puffPic) }, pattern: { ...d.pattern, paint: d.pattern.paint && pack(d.pattern.paint), image: keep(d.pattern.image) },
})

/** Name for a saved file. The code at the end comes from every setting, so two different designs never share a name and a print can be traced back. */
export const fileName = (d: Design) => `${d.name.trim().replace(/[^\w -]+/g, '').replace(/\s+/g, '-').toLowerCase() || 'weavex'}-${d.print.printer}-${md5(new TextEncoder().encode(JSON.stringify(toJSON(d)))).slice(0, 8)}`
/** The name itself, or with the next free number if it is taken. */
export function freeName(name: string, taken: string[]) {
  const base = name.trim().replace(/ \d{1,3}$/, '').slice(0, 55) || 'Design'
  if (name.trim() && !taken.includes(name.trim())) return name.trim()
  let n = 2; while (taken.includes(`${base} ${n}`)) n++
  return `${base} ${n}`
}

/** Reads a saved project. Anything missing or of the wrong kind falls back to a safe value. */
export function fromJSON(raw: any): Design {
  if (!raw || raw.v !== 1 || !raw.shape || !raw.stitch) throw new Error('This file is not a Weavex design.')
  const d = defaultDesign() as any
  for (const part of ['shape', 'stitch', 'pattern', 'color', 'print', 'glass'] as const) for (const k in d[part]) {
    const v = raw[part]?.[k], was = d[part][k]
    if (typeof v === typeof was && was !== null && !Array.isArray(was) && (typeof v !== 'number' || Number.isFinite(v))) d[part][k] = v
  }
  if (raw.trial === true) d.trial = true
  if (typeof raw.name === 'string') d.name = raw.name.slice(0, 60)
  if (Array.isArray(raw.shape.pts) && raw.shape.pts.length > 3 && raw.shape.pts.length < 21 && raw.shape.pts.every(Number.isFinite)) d.shape.pts = raw.shape.pts.map((x: number) => clamp(x, 0.1, 1.6))
  const S = d.shape
  S.height = clamp(S.height, 20, 476); S.width = clamp(S.width, 20, 416)
  for (const k of ['necks', 'legs', 'bulges', 'sides', 'lobes']) S[k] = clamp(Math.round(S[k]), 0, 24)
  S.ribs = clamp(Math.round(S.ribs), 0, 60); S.ribDepth = clamp(S.ribDepth, 0, 6); S.swingCount = clamp(S.swingCount, 0.5, 6)
  S.necks = clamp(S.necks, 1, 6); S.legs = clamp(S.legs, 1, 6)
  if (!Object.hasOwn(PUFFS, S.puff)) S.puff = 'none'
  if (!FROM.includes(S.from)) S.from = 'round'
  if (Array.isArray(raw.shape.parts)) S.parts = raw.shape.parts.slice(0, MOST_PARTS).flatMap(part)
  S.puffOut = clamp(S.puffOut, 0, 20); S.puffAround = clamp(Math.round(S.puffAround), 1, 24); S.puffUp = clamp(S.puffUp, 1, 20); S.puffSize = clamp(S.puffSize, 0, 1.6)
  S.puffFull = clamp(S.puffFull, 0, 1); S.puffTurn = clamp(S.puffTurn, -2, 2); S.puffMix = clamp(S.puffMix, 0, 1); S.puffEdge = clamp(S.puffEdge, 0, 0.25); S.puffFade = clamp(S.puffFade, -1, 1); S.puffAt = clamp(S.puffAt, 0, 1)
  S.puffPic = picture(raw.shape.puffPic)
  S.knots = Array.isArray(raw.shape.knots) && raw.shape.knots.length >= 2 && raw.shape.knots.length <= 40 ? raw.shape.knots.map((k: any) => ({ z: clamp(Number(k?.z) || 0, 0, 1), r: clamp(Number(k?.r) || 0.5, 0.05, 2), line: k?.line === true })) : null
  if (S.knots) { S.knots.sort((a: { z: number }, b: { z: number }) => a.z - b.z); S.knots[0].z = 0; S.knots[S.knots.length - 1].z = 1 }
  S.trophy = trophyOf(raw.shape.trophy); S.win = null; S.solid = null; S.open = raw.shape.open === true
  if (SECTIONS.some(x => x.id === raw.section)) d.section = raw.section
  d.candle = candleOf(raw.candle)
  d.lamp = lampOf(raw.lamp)
  d.stitch.count = clamp(Math.round(d.stitch.count), 6, 400); d.stitch.every = clamp(Math.round(d.stitch.every), 1, 12); d.stitch.tall = clamp(Math.round(d.stitch.tall), 1, 20)
  d.stitch.extra = clamp(d.stitch.extra, 0, 1.5)
  d.stitch.sides = clamp(d.stitch.sides, 0, 1); d.stitch.sway = clamp(d.stitch.sway, -12, 12); d.stitch.swayCount = clamp(d.stitch.swayCount, 0.5, 6); S.sideFade = clamp(S.sideFade, -1, 1)
  const T = d.stitch
  T.cross = clamp(T.cross, -40, 40); T.moire = clamp(Math.round(T.moire), 0, 24); T.stream = clamp(T.stream, 0, 8); T.streamCount = clamp(Math.round(T.streamCount), 1, 16); T.streamUp = clamp(T.streamUp, 0, 8); T.streamTurn = clamp(T.streamTurn, -3, 3); T.fork = clamp(Math.round(T.fork), -3, 3)
  T.bunch = clamp(T.bunch, 0, 1); T.bunchCount = clamp(Math.round(T.bunchCount), 1, 24); T.bunchTurn = clamp(T.bunchTurn, -3, 3); T.bunchUp = clamp(T.bunchUp, 1, 24)
  if (!['round', 'zigzag', 'steps', 'wander'].includes(T.swayForm)) T.swayForm = 'round'
  if (!['groups', 'weave', 'ripple', 'whirl', 'scallop', 'fan', 'petal', 'braid', 'ball', 'stairs', 'spray'].includes(T.bunchForm)) T.bunchForm = 'groups'
  T.hug = clamp(T.hug, 0, 1); T.on = clamp(T.on, -1, 1); T.rough = clamp(T.rough, 0, 1); T.calm = clamp(T.calm, 0, 0.45)
  T.lift = clamp(T.lift, 0, 6); T.liftCount = clamp(Math.round(T.liftCount), 1, 24); T.liftTurn = clamp(T.liftTurn, -3, 3); T.liftBeat = clamp(T.liftBeat, 0, 12); T.tie = clamp(T.tie, 0, 1); T.climb = clamp(T.climb, -4, 4); T.climbWide = clamp(Math.round(T.climbWide), 1, 8)
  if (!['round', 'peaks', 'arches', 'leaning', 'terraces', 'twin'].includes(T.liftForm)) T.liftForm = 'round'
  const G = d.glass
  G.foot = clamp(G.foot, 0.4, 1); if (![0, 4, 6].includes(G.sides)) G.sides = 0
  G.width = clamp(G.width, 20, 300); G.height = clamp(G.height, 20, 476); G.gap = clamp(G.gap, 0, 10); G.loops = clamp(Math.round(G.loops), 1, 6); G.slot = clamp(Math.round(G.slot), 0, 3)
  d.pattern.size = clamp(d.pattern.size, 1, 60)
  const P = d.print
  P.tip = clamp(P.tip, 0.2, 1.2); P.wide = clamp(P.wide, 1, 3); P.flow = clamp(P.flow, 1, 60)
  P.lh = clamp(P.lh, 0.06, P.tip * 0.8); P.lw = clamp(P.lw, P.tip, P.tip * P.wide); P.floor = clamp(Math.round(P.floor), 4, 12); P.brim = clamp(Math.round(P.brim), 0, 20)
  P.loops = clamp(Math.round(raw.print?.liner === true ? 2 : P.loops), 1, 6) // 'liner' was the old name for one extra loop
  if (Array.isArray(raw.print?.at) && [0, 1, 2, 3].every(i => raw.print.at.includes(i)) && raw.print.at.length === 4) P.at = [...raw.print.at]
  if (Array.isArray(raw.print?.types)) P.types = P.types.map((_: unknown, i: number) => (KINDS.includes(raw.print.types[i]) ? raw.print.types[i] : null))
  P.nozzle = clamp(P.nozzle, 180, 270); P.bed = clamp(P.bed, 0, 90)
  const def = defaultDesign()
  if (!(P.printer in PRINTERS)) P.printer = def.print.printer
  if (!KINDS.includes(P.material)) P.material = 'PLA'
  if (typeof raw.print?.flow !== 'number') P.flow = heat(P.printer, P.material).flow // saved before the limit could be changed
  P.machines = {}
  for (const [k, v] of Object.entries(raw.print?.machines ?? {})) {
    const m = /^(\w+)\.(?:(tip)|(wide)|(\w+)\.flow|(prime)|(speed))$/.exec(k)
    if (m && m[1] in PRINTERS && (!m[4] || KINDS.includes(m[4] as (typeof KINDS)[number])) && typeof v === 'number' && Number.isFinite(v)) P.machines[k] = m[2] ? clamp(v, 0.2, 1.2) : m[3] ? clamp(v, 1, 3) : m[5] ? clamp(v, 10, 60) : m[6] ? clamp(v, 5, 200) : clamp(v, 1, 60)
  }
  P.speed = speedOf(P, P.printer) // it belongs to the machine, not to the design
  if (!STITCH_IDS.includes(d.stitch.type)) d.stitch.type = 'bead'
  if (!PATTERN_IDS.includes(d.pattern.type)) d.pattern.type = 'all'
  if (!PATTERN_IDS.includes(d.pattern.also)) d.pattern.also = 'none'
  if (!['add', 'cut', 'swap', 'edge'].includes(d.pattern.how)) d.pattern.how = 'cut'
  d.pattern.edge = clamp(d.pattern.edge, 0, 0.45); d.pattern.stretch = clamp(d.pattern.stretch, 0.25, 4)
  if (!['solid', 'stripes', 'duet', 'blend', 'mosaic', 'sunset'].includes(d.color.mode)) d.color.mode = 'solid'
  const slot = (x: any) => clamp(Math.round(Number(x) || 0), 0, 3)
  d.color.a = slot(d.color.a); d.color.b = slot(d.color.b)
  if (Array.isArray(raw.color?.palette) && raw.color.palette.length === 4 && raw.color.palette.every((c: any) => /^#[0-9a-f]{6}$/i.test(c))) d.color.palette = [...raw.color.palette]
  if (Array.isArray(raw.color?.own) && raw.color.own.length === 4 && raw.color.own.every((c: any) => /^#[0-9a-f]{6}$/i.test(c))) d.color.own = [...raw.color.own]
  if (Array.isArray(raw.color?.stripes) && raw.color.stripes.length) d.color.stripes = raw.color.stripes.slice(0, 99).map((s: any) => ({ slot: slot(s?.slot), h: clamp(Number(s?.h) || 5, 0.5, 200) }))
  if (Array.isArray(raw.bands)) d.bands = raw.bands.slice(0, 24).map((b: any, id: number) => ({
    id, from: clamp(Number(b?.from) || 0, 0, 1), to: clamp(Number(b?.to) || 0, 0, 1), size: clamp(Number(b?.size ?? 1) || 0, 0, 3),
    type: STITCH_IDS.includes(b?.type as StitchType) ? b.type : null, slot: b?.slot == null ? null : slot(b.slot),
  }))
  d.pattern.paint = unpack(raw.pattern?.paint, PAINT * PAINT)
  d.pattern.image = picture(raw.pattern?.image)
  d.pattern.cast = Array.isArray(raw.pattern?.cast) ? raw.pattern.cast.filter((m: unknown) => typeof m === 'string' && m.length < 24).slice(0, 12) : []
  if (!d.pattern.image) d.pattern.cast = []
  return d
}

function lampOf(l: any): Lamp | null {
  if (!l || typeof l !== 'object') return null
  const f = freshLamp(), n = (k: keyof Lamp, a: number, b: number) => (typeof l[k] === 'number' && Number.isFinite(l[k]) ? clamp(l[k], a, b) : f[k] as number)
  return {
    kind: ['pendant', 'table', 'floor', 'sconce', 'lantern'].includes(l.kind) ? l.kind : f.kind, join: ['tube', 'socket', 'plate', 'ring'].includes(l.join) ? l.join : f.join,
    rod: n('rod', 4, 60), rise: n('rise', 0, 150), screw: n('screw', 2, 10), spacing: n('spacing', 10, 300), ring: n('ring', 40, 500), wire: n('wire', 2, 20), parts: Math.round(n('parts', 1, 4)), holder: typeof l.holder === 'string' ? l.holder.slice(0, 8) : f.holder, mount: ['ring', 'nipple', 'snap'].includes(l.mount) ? l.mount : f.mount, spider: l.spider === true,
    skirt: n('skirt', 10, 80), body: n('body', 10, 80), length: n('length', 5, 150), nipple: n('nipple', 4, 20), cable: n('cable', 3, 20), bulbD: n('bulbD', 0, 200), bulbL: n('bulbL', 0, 300), lip: n('lip', 3, 30), thick: n('thick', 3, 12),
  }
}

function candleOf(c: any): Candle | null {
  if (!c || typeof c !== 'object' || !Object.hasOwn(INSERTS, c.insert)) return null
  const f = freshCandle(c.insert), n = (k: 'width' | 'height', a: number, b: number) => (typeof c[k] === 'number' && Number.isFinite(c[k]) ? clamp(c[k], a, b) : f[k])
  return { insert: c.insert, flame: c.flame === true && INSERTS[c.insert as Insert].flame, seat: c.seat === true && c.insert !== 'taper', width: n('width', 10, 250), height: n('height', 0, 400), cups: c.insert === 'taper' ? 1 : [1, 3, 4, 5, 6].includes(c.cups) ? c.cups : 1 }
}

const FORMS: PlaqueForm[] = ['rect', 'rounded', 'oval', 'arch', 'shield', 'cut']
function trophyOf(t: any): Trophy | null {
  if (!t || typeof t !== 'object') return null
  const f = freshTrophy(), n = (k: keyof Trophy, a: number, b: number) => (typeof t[k] === 'number' && Number.isFinite(t[k]) ? clamp(t[k], a, b) : f[k] as number)
  return {
    plaque: t.plaque !== false, form: FORMS.includes(t.form) ? t.form : f.form, w: n('w', 10, 300), h: n('h', 10, 300), thick: n('thick', 0.5, 8), at: n('at', 0, 1), turn: n('turn', -180, 180),
    flat: t.flat !== false, top: t.top === true, split: n('split', 0.3, 0.95), fit: n('fit', 0, 1),
  }
}
