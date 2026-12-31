// Stlnex: a plinth for a trophy, printed on its own, with a recess on its front for a name plate.
import { type Model, freshDeform, freshModel } from './model.ts'
import { type Mesh, build, outlineAt } from './mesh.ts'

/** The angle, in degrees, of the face nearest the front, where the view looks from (about 280 degrees). */
const front = (n: number) => n ? 180 / n + Math.round((280 - 180 / n) / (360 / n)) * (360 / n) : 270

/** The plinth as a design of its own: a closed block, its plate recess sunk 1.2 mm into the middle of one face. None for a lamp shade, or when it is off. */
export function plinthModel(m: Model): Model | null {
  const B = m.plinth; if (!B.on || m.kind === 'shade') return null
  const f = freshModel(), n = B.sides, width = B.width || Math.round(m.width * outlineAt(m, 0) * 1.35 + 16)
  return {
    ...f, name: `${m.name} plinth`, kind: 'trophy', wall: 'solid', thick: 3, cover: true, height: B.height, width, pts: [0, 1, 2, 3, 4].map(i => 1 - (B.taper * i) / 4), sides: n, soft: n ? 0.03 : 0.3,
    deforms: B.plate ? [freshDeform({ type: 'panel', amount: -1.2, count: n || 4, up: 13, turn: front(n) / 180 })] : [],
    paint: { ...f.paint, colors: m.paint.colors, a: B.slot },
  }
}

/** Two pieces as they stand: top on base. */
export function joined(top: Mesh, base: Mesh): Mesh {
  const lift = base.box[2], n = base.pos.length / 3, pos = new Float32Array(base.pos.length + top.pos.length), tri = new Uint32Array(base.tri.length + top.tri.length)
  pos.set(base.pos); for (let i = 0; i < top.pos.length; i++) pos[base.pos.length + i] = top.pos[i] + (i % 3 === 2 ? lift : 0)
  tri.set(base.tri); for (let i = 0; i < top.tri.length; i++) tri[base.tri.length + i] = top.tri[i] + n
  const slot = new Uint8Array(base.slot.length + top.slot.length); slot.set(base.slot); slot.set(top.slot, base.slot.length)
  return { ...top, pos, tri, slot, box: [Math.max(top.box[0], base.box[0]), Math.max(top.box[1], base.box[1]), lift + top.box[2]], volume: top.volume + base.volume }
}

/** The plinth's own mesh, or none. */
export const plinthMesh = (m: Model, cell = 1, most = 200_000) => { const p = plinthModel(m); return p ? build(p, cell, most) : null }
/** The piece on its plinth, for looking at. */
export const onPlinth = (m: Model, piece: Mesh, cell = 1.2) => { const p = plinthMesh(m, cell, 120_000); return p ? joined(piece, p) : piece }
