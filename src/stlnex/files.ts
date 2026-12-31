// Stlnex files: binary STL, and 3MF with the paint that Bambu Studio, Orca Slicer and PrusaSlicer read.
import { strToU8, zipSync } from 'fflate'
import type { Mesh } from './mesh.ts'

/** One solid in binary STL, in mm, standing on the bed. */
export function stl(m: Mesh, name: string) {
  const n = m.tri.length / 3, b = new ArrayBuffer(84 + 50 * n), v = new DataView(b), head = strToU8(`Weavex Stlnex ${name}`.slice(0, 79))
  new Uint8Array(b).set(head, 0); v.setUint32(80, n, true)
  for (let q = 0; q < n; q++) {
    const o = 84 + 50 * q, [a, c, d] = [m.tri[3 * q], m.tri[3 * q + 1], m.tri[3 * q + 2]].map(i => 3 * i)
    const ux = m.pos[c] - m.pos[a], uy = m.pos[c + 1] - m.pos[a + 1], uz = m.pos[c + 2] - m.pos[a + 2], wx = m.pos[d] - m.pos[a], wy = m.pos[d + 1] - m.pos[a + 1], wz = m.pos[d + 2] - m.pos[a + 2]
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l
    v.setFloat32(o, nx, true); v.setFloat32(o + 4, ny, true); v.setFloat32(o + 8, nz, true)
    for (const [k, i] of [a, c, d].entries()) for (let e = 0; e < 3; e++) v.setFloat32(o + 12 + 12 * k + 4 * e, m.pos[i + e], true)
  }
  return new Uint8Array(b)
}

/** How the slicers write a painted triangle: filament 1 is 4, 2 is 8, 3 and up are C followed by the number less 3. */
export const paintCode = (slot: number) => slot === 0 ? '4' : slot === 1 ? '8' : `${(slot - 2).toString(16).toUpperCase()}C`

/** The model as a 3MF: one object, or more side by side (a trophy and its plinth), their triangles painted with up to four filaments, and the colours named so any viewer shows them. */
export function threeMF(m: Mesh, name: string, colors: string[], centre: [number, number] = [128, 128], more: { mesh: Mesh; name: string }[] = []) {
  const all = [{ mesh: m, name }, ...more], head = '<?xml version="1.0" encoding="UTF-8"?>\n', clean = (x: string) => x.replace(/[<>&"]/g, ''), safe = clean(name)
  const gap = 10, wide = all.reduce((w, o) => w + o.mesh.box[0] + gap, -gap); let x0 = centre[0] - wide / 2
  const parts: string[] = [head, '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:slic3rpe="http://schemas.slic3r.org/3mf/2017/06" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021">\n',
    ` <metadata name="Application">Weavex Stlnex</metadata>\n <metadata name="Title">${safe}</metadata>\n <metadata name="BambuStudio:3mfVersion">1</metadata>\n <metadata name="slic3rpe:MmPaintingVersion">1</metadata>\n <resources>\n`,
    `  <basematerials id="1">\n${colors.map((c, i) => `   <base name="Filament ${i + 1}" displaycolor="${c.toUpperCase()}FF"/>\n`).join('')}  </basematerials>\n`]
  const items: string[] = [], settings: string[] = []
  all.forEach(({ mesh: o, name: n }, k) => {
    const id = k + 2, used = [...new Set(o.slot)].sort(), multi = used.length > 1, chunk: string[] = []
    parts.push(`  <object id="${id}" type="model" pid="1" pindex="${used[0] ?? 0}" name="${clean(n)}">\n   <mesh>\n    <vertices>\n`)
    for (let i = 0; i < o.pos.length; i += 3) chunk.push(`     <vertex x="${o.pos[i].toFixed(3)}" y="${o.pos[i + 1].toFixed(3)}" z="${o.pos[i + 2].toFixed(3)}"/>\n`)
    parts.push(chunk.join(''), '    </vertices>\n    <triangles>\n'); chunk.length = 0
    for (let q = 0; q < o.tri.length; q += 3) {
      const s = o.slot[q / 3], code = paintCode(s)
      chunk.push(`     <triangle v1="${o.tri[q]}" v2="${o.tri[q + 1]}" v3="${o.tri[q + 2]}" pid="1" p1="${s}"${multi ? ` paint_color="${code}" slic3rpe:mmu_segmentation="${code}"` : ''}/>\n`)
      if (chunk.length > 50_000) { parts.push(chunk.join('')); chunk.length = 0 }
    }
    parts.push(chunk.join(''), '    </triangles>\n   </mesh>\n  </object>\n')
    const x = all.length > 1 ? x0 + o.box[0] / 2 : centre[0]; x0 += o.box[0] + gap
    items.push(`  <item objectid="${id}" transform="1 0 0 0 1 0 0 0 1 ${x.toFixed(2)} ${centre[1]} 0" printable="1"/>\n`)
    settings.push(`  <object id="${id}">\n    <metadata key="name" value="${clean(n)}"/>\n    <metadata key="extruder" value="${(used[0] ?? 0) + 1}"/>\n  </object>\n`)
  })
  parts.push(' </resources>\n', ` <build>\n${items.join('')} </build>\n</model>\n`)
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(head + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>\n <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>\n <Default Extension="config" ContentType="text/xml"/>\n</Types>\n'),
    '_rels/.rels': strToU8(head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n <Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>\n</Relationships>\n'),
    '3D/3dmodel.model': strToU8(parts.join('')),
    // which filament each painted part is given, and its colour, for Bambu Studio and Orca Slicer
    'Metadata/model_settings.config': strToU8(head + `<config>\n${settings.join('')}</config>\n`),
    'Metadata/project_settings.config': strToU8(JSON.stringify({ filament_colour: colors.map(c => c.toUpperCase()), filament_type: colors.map(() => 'PLA') }, null, 1)),
  }
  return zipSync(files, { level: 6 })
}
