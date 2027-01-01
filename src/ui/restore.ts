// What each step of the Gcodnex model tree covers, whether it differs from the design as opened, and that step put back on its own.
import type { Design } from '../engine/design.ts'
import type { Model } from '../stlnex/model.ts'

type Step = 'design' | 'shape' | 'stitch' | 'pattern' | 'colour' | 'layers' | 'print'
/** The raised pattern and the elements on the wall live in the shape but belong to the Pattern step. */
const onWall = (s: Design['shape']) => Object.fromEntries(Object.entries(s).filter(([k]) => k.startsWith('puff') || k === 'parts'))
const ofShape = (s: Design['shape']) => Object.fromEntries(Object.entries(s).filter(([k]) => !(k.startsWith('puff') || k === 'parts')))
const part = (id: string, d: Design): unknown => ({
  shape: [ofShape(d.shape), d.lamp, d.glass, d.candle], stitch: d.stitch, pattern: [d.pattern, onWall(d.shape)], colour: d.color, layers: d.bands, print: d.print,
} as Record<string, unknown>)[id]

/** Deep sameness that stops at the first difference; a picture or other byte array counts as the same only if it is the same one, so no slider waits on comparing pixels. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || ArrayBuffer.isView(a) || ArrayBuffer.isView(b)) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const ka = Object.keys(a), kb = Object.keys(b)
  return ka.length === kb.length && ka.every(k => same((a as any)[k], (b as any)[k]))
}
export const changed = (id: Step, d: Design, o: Design) => id !== 'design' && !same(part(id, d), part(id, o))

export function restored(id: Step, d: Design, o: Design): Design {
  switch (id) {
    case 'shape': return { ...d, shape: { ...o.shape, ...onWall(d.shape) } as Design['shape'], lamp: o.lamp, glass: o.glass, candle: o.candle }
    case 'pattern': return { ...d, pattern: o.pattern, shape: { ...d.shape, ...onWall(o.shape) } as Design['shape'] }
    case 'stitch': return { ...d, stitch: o.stitch }
    case 'colour': return { ...d, color: o.color }
    case 'layers': return { ...d, bands: o.bands }
    case 'print': return { ...d, print: o.print }
    default: return d
  }
}

/** The same for the Stlnex model tree. Shape is everything the other steps do not cover. */
const SOLID: Record<string, readonly string[]> = { deform: ['deforms'], texture: ['textures'], colour: ['paint'], plinth: ['plinth'], lamp: ['lamp'] }
const OTHERS = new Set(['name', 'kind', 'v', ...Object.values(SOLID).flat()])
const solidKeys = (id: string, m: object) => SOLID[id] ?? (id === 'shape' ? Object.keys(m).filter(k => !OTHERS.has(k)) : [])
export const solidChanged = (id: string, m: Model, o: Model) => { const keys = solidKeys(id, m); return keys.length > 0 && keys.some(k => !same((m as any)[k], (o as any)[k])) }
export const solidRestored = (id: string, m: Model, o: Model): Partial<Model> => Object.fromEntries(solidKeys(id, m).map(k => [k, (o as any)[k]]))
