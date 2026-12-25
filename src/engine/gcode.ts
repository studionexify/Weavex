import { type Design, MATERIALS } from './design.ts'
import { type Toolpath, TRAVEL, beadArea } from './path.ts'
import { PRINTERS } from './printers.ts'
import { type Vars, render } from './template.ts'

export interface Machine { start: string; change: string; end: string }
const FILAMENT = Math.PI * (1.75 / 2) ** 2
/** Filament flushed per colour change on single-nozzle printers, mm3. */
export const FLUSH = 280

export function makeGcode(d: Design, path: Toolpath, tpl: Machine): string {
  const blocked = path.stats.warnings.find(w => w.level === 'stop')
  if (blocked) throw new Error(blocked.text)
  const P = d.print, pr = PRINTERS[P.printer], mat = MATERIALS[P.material], { pos, meta, flow, layerStart, layerSlot, stats } = path
  const [x0, y0, x1, y1] = stats.box
  const cx = pr.origin[0] + pr.bed[0] / 2 - (x0 + x1) / 2, cy = pr.origin[1] + pr.bed[1] / 2 - (y0 + y1) / 2
  const area = beadArea(P.lw, P.lh), speed = Math.min(P.speed, mat.maxFlow / area)
  const four = <T>(v: T) => [v, v, v, v]
  const count = Math.max(1, Math.round(FLUSH / 135)), flush = FLUSH / FILAMENT / count
  const first = layerSlot[0], used = [...new Set(layerSlot)].sort()
  const mesh = (v: number) => Math.min(8, Math.max(4, Math.ceil(v / 35)))
  const lo = [Math.max(pr.origin[0] + 3, x0 + cx - 5), Math.max(pr.origin[1] + 3, y0 + cy - 5)]
  const hi = [Math.min(pr.origin[0] + pr.bed[0] - 3, x1 + cx + 5), Math.min(pr.origin[1] + pr.bed[1] - 3, y1 + cy + 5)]
  const vars: Vars = {
    current: first, initial_extruder: first, initial_no_support_extruder: first, initial_tool: first,
    filament_type: four(P.material), nozzle_temperature: four(P.nozzle), nozzle_temperature_initial_layer: four(P.nozzle),
    bed_temperature: four(P.bed), bed_temperature_initial_layer: four(P.bed), bed_temperature_initial_layer_single: P.bed,
    nozzle_temperature_range_high: four(P.nozzle + 20), flush_temperatures: four(P.nozzle + 10), flush_volumetric_speeds: four(mat.maxFlow),
    outer_wall_volumetric_speed: speed * area, nozzle_diameter: 0.4, curr_bed_type: pr.bedType, min_vitrification_temperature: mat.tg,
    long_retractions_when_cut: four(false), retraction_distances_when_cut: four(18),
    old_filament_temp: P.nozzle, new_filament_temp: P.nozzle, old_retract_length_toolchange: 2, new_retract_length_toolchange: 2,
    flush_length: FLUSH / FILAMENT, ...Object.fromEntries([1, 2, 3, 4].map(i => [`flush_length_${i}`, i <= count ? flush : 0])),
    // the safe default route from BambuStudio, clear of the P1S cutter
    travel_point_1_x: 54, travel_point_1_y: 0, travel_point_2_x: 54, travel_point_2_y: 0, travel_point_3_x: 54, travel_point_3_y: 245,
    initial_layer_print_height: P.lh, initial_layer_acceleration: 500, default_acceleration: 3000,
    first_layer_print_min: lo, first_layer_print_size: [hi[0] - lo[0], hi[1] - lo[1]],
    first_layer_center_no_wipe_tower: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2],
    adaptive_bed_mesh_min: lo, adaptive_bed_mesh_max: hi, bed_mesh_algo: 'bicubic', bed_mesh_probe_count: [mesh(hi[0] - lo[0]), mesh(hi[1] - lo[1])],
    print_bed_max: [pr.origin[0] + pr.bed[0], pr.origin[1] + pr.bed[1]], printable_height: pr.bed[2], travel_speed: 200,
    total_layer_count: stats.layers, spiral_mode: true, print_sequence: 'by layer', max_layer_z: 0, layer_z: 0, layer_num: 0, toolchange_count: 1,
    previous_extruder: first, next_extruder: first, x_after_toolchange: 0, y_after_toolchange: 0, z_after_toolchange: 0,
  }
  const out: string[] = []
  const say = (s: string) => { out.push(s) }
  const mins = Math.round(stats.seconds / 60), clock = `${Math.floor(mins / 60)}h ${mins % 60}m 0s`
  say('; HEADER_BLOCK_START')
  say('; Weavex')
  say(`; model printing time: ${clock}; total estimated time: ${clock}`)
  say(`; total layer number: ${stats.layers}`)
  say(`; filament_density: ${used.map(() => mat.density).join(',')}`)
  say('; filament_diameter: ' + used.map(() => 1.75).join(','))
  say(`; max_z_height: ${stats.top.toFixed(2)}`)
  say('; HEADER_BLOCK_END')
  say('; CONFIG_BLOCK_START')
  say(`; filament_colour = ${d.color.palette.map(c => c.toUpperCase()).join(';')}`)
  say(`; filament_type = ${four(P.material).join(';')}`)
  say(`; printer_model = ${pr.flavor === 'bambu' ? pr.name.replace('Bambu', 'Bambu Lab') : pr.name}`)
  say(`; layer_height = ${P.lh}`)
  say('; CONFIG_BLOCK_END')
  say(render(tpl.start, vars))
  say('G90'); say('M83'); say('G92 E0')
  if (pr.flavor === 'bambu') say(`M204 S3000`)

  let slot = first, retracted = 0, F = 0, X = 0, Y = 0, Z = 0, top = 0, swaps = 1, owe = 0, jump = true
  const held = [0, 0, 0, 0] // filament pulled back in each toolhead
  const feed = (mmps: number) => { const f = Math.round(mmps * 60); if (f === F) return ''; F = f; return ` F${f}` }
  const pull = (mm: number) => { if (retracted < mm) { say(`G1 E-${(mm - retracted).toFixed(2)}${feed(30)}`); retracted = mm } }
  const go = (x: number, y: number, z: number) => {
    // rise above everything printed so far, cross, then come down
    const near = Math.hypot(x - X, y - Y) < 1.2 && Math.abs(z - Z) < 0.5
    if (!near) {
      pull(pr.retract)
      const up = Math.min(pr.bed[2], Math.max(top, z) + 0.8)
      say(`G1 Z${up.toFixed(3)}${feed(15)}`)
      say(`G1 X${x.toFixed(3)} Y${y.toFixed(3)}${feed(200)}`)
      say(`G1 Z${z.toFixed(3)}${feed(15)}`)
    } else say(`G1 X${x.toFixed(3)} Y${y.toFixed(3)} Z${z.toFixed(3)}${feed(60)}`)
    if (retracted) { say(`G1 E${retracted.toFixed(2)}${feed(30)}`); retracted = 0 }
    X = x; Y = y; Z = z
  }
  const inside = (x: number, y: number, z: number) =>
    x >= pr.origin[0] && y >= pr.origin[1] && x <= pr.origin[0] + pr.bed[0] && y <= pr.origin[1] + pr.bed[1] && z > 0 && z <= pr.bed[2]

  for (let j = 0; j < stats.layers; j++) {

    say(`;LAYER:${j + 1}`)
    if (pr.flavor === 'bambu') { say(`M73 L${j + 1} P${Math.floor((j / stats.layers) * 100)} R${Math.round(mins * (1 - j / stats.layers))}`); say(`M991 S0 P${j}`) }
    else if (P.printer === 'u1') say(`SET_PRINT_STATS_INFO TOTAL_LAYER=${stats.layers} CURRENT_LAYER=${j + 1}`)
    if (layerSlot[j] !== slot) {
      const next = layerSlot[j]
      pull(pr.toolRetract); held[slot] = retracted
      Object.assign(vars, { previous_extruder: slot, next_extruder: next, current: next, max_layer_z: top, layer_z: (j + 1) * P.lh, layer_num: j, toolchange_count: ++swaps })
      say(render(tpl.change, vars)); say('G90'); say('M83'); say('G92 E0')
      if (P.printer === 'u1') { retracted = held[next] } else retracted = pr.toolRetract
      slot = next; F = 0; jump = true
      if (j) fan(j)
    }
    if (j === 1 || j === 2) fan(j)
    for (let i = layerStart[j]; i < layerStart[j + 1]; i++) {
      const x = pos[3 * i] + cx, y = pos[3 * i + 1] + cy, z = pos[3 * i + 2]
      if (!inside(x, y, z)) throw new Error(`The path leaves the ${pr.name} bed. Make the piece smaller.`)
      if (jump) { go(x, y, z); owe = 0 } else {
        const l = Math.hypot(x - X, y - Y, z - Z)
        owe += l * area * flow[i - 1] / FILAMENT
        if (l < 0.02) { if (meta[4 * i + 2] === TRAVEL) jump = true; continue }
        const v = j === 0 ? 20 : speed
        say(`G1 X${x.toFixed(3)} Y${y.toFixed(3)}${z.toFixed(3) !== Z.toFixed(3) ? ` Z${z.toFixed(3)}` : ''} E${owe.toFixed(5)}${feed(v)}`)
        owe = 0; X = x; Y = y; Z = z
      }
      top = Math.max(top, z)
      jump = meta[4 * i + 2] === TRAVEL
    }
  }
  pull(pr.retract)
  Object.assign(vars, { max_layer_z: top, current: slot })
  say(render(tpl.end, vars))
  return out.join('\n') + '\n'

  function fan(j: number) { say(`M106 ${pr.flavor === 'bambu' ? 'P1 ' : ''}S${Math.round(mat.fan * (j >= 2 ? 1 : 0.5))}`) }
}
