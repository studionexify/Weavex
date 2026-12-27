import { type Design, type Picture, clamp, hash } from '../engine/design.ts'

/** Draws in black on white and hands back the darkness map. */
function draw(w: number, h: number, f: (g: CanvasRenderingContext2D) => void): Picture {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = g.strokeStyle = '#000'; f(g)
  const p = g.getImageData(0, 0, w, h).data
  return { w, h, data: Uint8Array.from({ length: w * h }, (_, i) => 0.3 * p[4 * i] + 0.59 * p[4 * i + 1] + 0.11 * p[4 * i + 2]) }
}

/** The four colours that stand for a picture. */
export async function dyesOf(file: File): Promise<string[]> {
  const b = new Image(), url = URL.createObjectURL(file); b.src = url
  try { await b.decode() } finally { URL.revokeObjectURL(url) }
  const c = document.createElement('canvas'); c.width = c.height = 48; const g = c.getContext('2d')!; g.drawImage(b, 0, 0, 48, 48)
  const d = g.getImageData(0, 0, 48, 48).data, px = Array.from({ length: 2304 }, (_, i) => [d[4 * i], d[4 * i + 1], d[4 * i + 2]]).filter((_, i) => d[4 * i + 3] > 128), far = (a: number[], b: number[]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2
  if (!px.length) throw new Error('empty')
  const mid = [px[0]]; while (mid.length < 4) mid.push(px.reduce((a, x) => (Math.min(...mid.map(m => far(m, x))) > Math.min(...mid.map(m => far(m, a))) ? x : a))) // each start as far from the others as it gets
  for (let k = 0; k < 8; k++) { const sum = mid.map(() => [0, 0, 0, 0]); for (const x of px) { let q = 0; for (let i = 1; i < 4; i++) if (far(mid[i], x) < far(mid[q], x)) q = i; for (let e = 0; e < 3; e++) sum[q][e] += x[e]; sum[q][3]++ } sum.forEach((s, i) => { if (s[3]) mid[i] = s.slice(0, 3).map(v => v / s[3]) }) }
  return mid.map(m => '#' + m.map(v => Math.round(v).toString(16).padStart(2, '0')).join(''))
}
export async function fromFile(file: File, most: number) {
  const b = new Image(), url = URL.createObjectURL(file); b.src = url
  try { await b.decode() } finally { URL.revokeObjectURL(url) }
  const k = Math.min(1, most / Math.max(b.width, b.height)), w = Math.max(1, Math.round(b.width * k)), h = Math.max(1, Math.round(b.height * k))
  // the right edge melts into the left one, so a photo meets itself round the piece without a line
  const over = Math.ceil(w * 0.12), p = draw(w + over, h, g => g.drawImage(b, 0, 0, w + over, h)), data = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * p.w + x, k = x / over
    data[y * w + x] = k < 1 ? p.data[i + w] * (1 - k) + p.data[i] * k : p.data[i]
  }
  return { w, h, data }
}

export const letters = (text: string, w: number, h: number) => draw(w, h, g => {
  g.textAlign = 'center'; g.textBaseline = 'middle'
  const font = (px: number) => { g.font = `800 ${px}px Gabarito, system-ui, sans-serif` }
  font(100); font(Math.min(h * 0.6, (100 * w * 0.86) / g.measureText(text).width)); g.fillText(text, w / 2, h / 2)
})

/** Folk drawings in a 32 x 32 box. Holes come from the even-odd rule. */
export const MOTIFS = {
  person: ['Person', 'M10 7h12v2h2v2H8V9h2zM11 12h10v5l-3 3h-4l-3-3zM13 13h2v2h-2zM17 13h2v2h-2zM12 21h8l5 3 2 8h-4l-1-4v4H10v-4l-1 4H5l2-8zM15 22v9h2v-9z'],
  bird: ['Bird', 'M3 10l4-2c1-3 6-3 7 1l1 4 13-6-2 4 4 0-5 4 4 1-7 3c-2 4-5 5-8 5v6h-2v-6h-2v6H8v-7c-4-3-4-7-3-11zM8 9h1.6v1.6H8z'],
  squirrel: ['Squirrel', 'M5 12l2-5 2 3c4 1 4 4 3 6 3 1 5 4 5 7 2-3 0-6-1-9-1-6 3-11 8-10 5 1 7 7 3 10-2 1-4 0-4-2 0-1 1-2 2-1-1-3-5-1-4 3 1 5 3 9-1 13-2 2-4 2-6 2H7v-2h4c-3-2-4-5-3-8H4v-2h4c-3 0-5-2-3-5zM7.4 11H9v1.6H7.4z'],
  cat: ['Cat', 'M8 4l3 4h5l3-4v9c0 3-1 4-2 5 4 2 6 6 5 10h2c3-2 1-6 0-9 0-3 4-4 6-1l-2 1c-1-1-2 0-1 1 2 5 1 10-4 10H8c0-4 0-8 2-12-2-2-2-4-2-6zM10.5 10.500h2v2h-2zM15 10.500h2v2h-2z'],
  deer: ['Deer', 'M6 2v4h2V3h2v5h2l2 3-1 2h-3l1 3h13l3 2-1 3v9h-2v-7l-2-2h-8v9h-2v-9l-3-2-2-7-4-1V8l3-1-2-5zM17 18h2v2h-2zM21 17h2v2h-2z'],
  fish: ['Fish', 'M2 16c5-8 15-9 21-2l7-6c-2 5-2 11 0 16l-7-6c-6 7-16 6-21-2zM7 13.500h2v2H7zM12 11h1.600v10H12zM16 11.500h1.600v9H16z'],
  heart: ['Heart', 'M16 29C6 21 2 16 3 10 4 4 12 3 16 9 20 3 28 4 29 10c1 6-3 11-13 19zM10 11h2v2h-2zM15 14h2v2h-2zM20 11h2v2h-2zM12.500 17h2v2h-2zM17.500 17h2v2h-2zM15 21h2v2h-2z'],
  flower: ['Flower', 'M16 2c3 0 4 3 3 5 2-2 6-1 6 2s-4 4-6 3c2 2 1 5-2 6v3c2-3 5-4 9-4-1 5-5 7-9 7v6h-2v-6c-4 0-8-2-9-7 4 0 7 1 9 4v-3c-3-1-4-4-2-6-2 1-6 0-6-3s4-4 6-2c-1-2 0-5 3-5zM15 9h2v2h-2z'],
  tree: ['Tree', 'M16 1l6 8h-3l6 7h-4l7 9H18v6h-4v-6H4l7-9H7l6-7h-3zM15 11h2v2h-2zM12 19h2v2h-2zM18 19h2v2h-2z'],
  house: ['House', 'M16 3l13 11h-3v15H6V14H3zM10 17h4v4h-4zM19 17h4v12h-4zM15 9h2v3h-2z'],
  star: ['Star', 'M16 1l4 9 9-4-4 9 6 1-6 1 4 9-9-4-4 9-4-9-9 4 4-9-6-1 6-1-4-9 9 4zM14.500 14.500h3v3h-3z'],
  lady: ['Lady', 'M14 2c4-1 6 2 5 5l-1 2 3 2 5-5 1.500 1.500-5.500 6.500-3 .5 1 5 3 11h-13l3-11-.500-5-3 3 1 5h-2l-1.500-6L10 11l3-2c-2-2-2-6 1-7zM15.500 20l-1.500 9h1.500l1-9zM18 20l1 9h1.500l-1.500-9z'],
  amphora: ['Amphora', 'M12 2h8v2l-1.500 2v2c5 1 7 5 6 9-1 5-4 7-6 9l2.500 2v2H11v-2l2.500-2c-2-2-5-4-6-9-1-4 1-8 6-9V6L12 4zM10 5v1.500C7 7 7 10 7 12l-2-1c0-4 2-6 5-6zM22 5v1.500c3 .5 3 3.500 3 5.500l2-1c0-4-2-6-5-6zM9.500 13h13v1.500h-13zM10 17h12v1.500H10z'],
  lyre: ['Lyre', 'M8 3c-5 6-4 15 4 19v3h-3v4h14v-4h-3v-3c8-4 9-13 4-19l-2.500 1.500c3 5 2 11-2.500 14.500h-6C8.500 15.500 7.500 9.500 10.500 4.500zM11 6h10v1.800H11zM12.500 9h1.300v9h-1.300zM15.300 9h1.400v9h-1.400zM18.200 9h1.300v9h-1.300z'],
  pillar: ['Pillar', 'M6 2h20v3h-2v2H8V5H6zM9.500 8h13v18h-13zM7 27h18v3H7zM12 10h1.500v14H12zM15.300 10h1.500v14h-1.500zM18.600 10h1.500v14h-1.500z'],
  palmette: ['Palmette', 'M16 1c3 4 3 9 1 14 2-5 5-9 9-9 0 5-3 9-7 11 4-1 7 0 9 3-4 2-8 2-11-1v8h4v2H11v-2h4v-8c-3 3-7 3-11 1 2-3 5-4 9-3-4-2-7-6-7-11 4 0 7 4 9 9-2-5-2-10 1-14z'],
  horse: ['Horse', 'M7 29V19l-2 3-2-1 3-8 9-1 4-8 2 1 4 1 4 6-2 2-5-1-1 5v11h-3v-8h-8v8z'],
  leaf: ['Branch', 'M15 31V20l-7-4V11l7 5V11L9 7V2l7 6 7-6v5l-6 4v5l7-5v5l-7 4v11z'],
} as const
export type Motif = keyof typeof MOTIFS

/** A frieze of drawings that goes once around the piece, with small marks between, clear of any border. */
export function story(kinds: Motif[], d: Design): Picture {
  const w = 256, h = Math.round(clamp((w * d.shape.height) / (Math.PI * d.shape.width), 64, 1024)), edge = d.pattern.also !== 'none' && d.pattern.how === 'edge' ? d.pattern.edge * h : 0
  const across = 6, wide = w / across, rows = Math.max(1, Math.round((h - 2 * edge) / 46)), step = (h - 2 * edge) / rows
  return draw(w, h, g => {
    for (let r = 0; r < rows; r++) for (let c = 0; c < across; c++) {
      const x = ((c + (r % 2) / 2 + 0.25) % across) * wide, y = edge + (r + 0.5) * step, k = Math.min(wide / 37, step / 34), flip = hash(c, r, 5) < 0.5 ? -1 : 1
      const kind = kinds[(c + r * (1 + Math.floor(kinds.length / 2))) % kinds.length]
      for (const at of [x, x - 256, x + 256]) {
        g.save(); g.translate(at, y); g.scale(k * flip, k); g.translate(-16, -16); g.fill(new Path2D(MOTIFS[kind][1]), 'evenodd'); g.restore()
        g.fillRect(at + wide / 2 - 2, y + step / 2 - 1, 4, 2); g.fillRect(at + wide / 2 - 1, y + step / 2 - 3, 2, 6)
      }
    }
  })
}
