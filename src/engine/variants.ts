import { KINDS } from './materials.ts'
import { clamp } from './clamp.ts'
import type { Design, Material } from './design.ts'
import { allowed, fixed } from './versions.ts'

/** What a package offers, as options with values, like a product in a shop. It fits any design, so it can be kept as a profile. */
export interface Offer { tips: number[]; lhs: number[]; /** Heights in mm, or shares of the design's own height in %. */ sizes: number[]; unit: 'mm' | '%'; materials: Material[]; /** Variants switched off, by key. */ off: string[] }
export interface Variant { key: string; k: number; tall: number; tip: number; lh: number; material: Material }
export interface Profile { name: string; offer: Offer }

export const TIPS = [0.2, 0.4, 0.6, 0.8, 1]
export const LIMITS = { lh: [0.06, 0.8], mm: [20, 500], '%': [25, 400] } as const
/** More would take too long to make and to carry. */
export const MOST = 200
const two = (v: number) => Math.round(v * 100) / 100, sorted = (a: number[]) => [...new Set(a)].sort((x, y) => x - y)
/** The same limits as in the print settings. */
export const suits = (tip: number, lh: number) => lh >= tip * 0.2 - 1e-6 && lh <= tip * 0.8 + 1e-6

/** What is on offer until something else is set: the design as it is. */
export const plain = (d: Design): Offer => ({ tips: [d.print.tip], lhs: [two(d.print.lh)], sizes: [Math.round(d.shape.height)], unit: 'mm', materials: [allowed(d).includes(d.print.material) ? d.print.material : allowed(d)[0]], off: [] })

/** Numbers typed with commas or spaces between them, less those out of range. */
export const numbers = (text: string, [low, high]: readonly [number, number], whole: boolean) =>
  sorted(text.split(/[\s,;]+/).filter(Boolean).map(Number).filter(v => v >= low && v <= high).map(v => (whole ? Math.round(v) : two(v))))

/** Every combination that can be printed. */
export function variants(d: Design, o: Offer): Variant[] {
  const h = d.shape.height, own = Math.round(h), sizes = fixed(d) ? [own] : sorted(o.sizes.map(s => (o.unit === 'mm' ? s : Math.round((h * s) / 100)))), can = allowed(d).filter(m => o.materials.includes(m))
  return sizes.flatMap(tall => sorted(o.tips).flatMap(tip => sorted(o.lhs).filter(lh => suits(tip, lh)).flatMap(lh => can.map(material => {
    const size = fixed(d) ? 'own' : o.unit === 'mm' ? `${tall} mm` : `${o.sizes.find(s => Math.round((h * s) / 100) === tall)}%`
    return { key: [size, tip, lh, material].join('/'), k: tall === own ? 1 : tall / h, tall, tip, lh, material }
  }))))
}

/** Profiles as they were kept, whatever is in there. */
export function readProfiles(x: any): Profile[] {
  const nums = (v: any, [low, high]: readonly [number, number]) => sorted((Array.isArray(v) ? v : []).filter((n: any) => Number.isFinite(n)).map((n: number) => two(clamp(n, low, high)))).slice(0, 40)
  return (Array.isArray(x) ? x : []).filter(p => typeof p?.name === 'string' && p.name.trim() && p.offer).slice(0, 100).map(({ name, offer: o }): Profile => {
    const unit = o.unit === '%' ? '%' : 'mm'
    return { name: name.trim().slice(0, 40), offer: { tips: nums(o.tips, [0.1, 1.2]), lhs: nums(o.lhs, LIMITS.lh), sizes: nums(o.sizes, LIMITS[unit]), unit, materials: KINDS.filter(m => Array.isArray(o.materials) && o.materials.includes(m)), off: (Array.isArray(o.off) ? o.off : []).filter((k: any) => typeof k === 'string').slice(0, 2000) } }
  })
}
