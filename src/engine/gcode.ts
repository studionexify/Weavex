import type { Toolpath } from './path.ts'
import type { Printer, spool } from './printers.ts'
import { type Vars, render } from './template.ts'
import { TRAVEL, beadArea, flushed } from './bead.ts'

export interface Machine { start: string; change: string; end: string; /** Runs at every layer. */ layer?: string }
/** A colour of the piece: where it sits in the printer, and how its filament prints. */
export type Loaded = Omit<ReturnType<typeof spool>, 'maxFlow'> & { maxFlow: number; color: string }
/** All that turns a path into a file for one printer. */
export interface Job {
  name: string; printer: Printer; tip: number; lw: number; lh: number; spools: Loaded[]
  /** Several necks or legs, with open air between them. */ apart: boolean
  /** mm away from the middle of the bed. */ shift: [number, number]
}
export type Printed = Pick<Toolpath, 'pos' | 'meta' | 'flow' | 'layerStart' | 'layerTop' | 'layerSlot'> & { stats: Pick<Toolpath['stats'], 'box' | 'speed' | 'layers' | 'seconds' | 'top'> }
/** mm the nozzle wipes along the wall before it leaves, as in the owner's own sliced files. */
const WIPE = 2
const FILAMENT = Math.PI * (1.75 / 2) ** 2

export function writeGcode({ name, printer: pr, tip, lw, lh, spools, apart, shift }: Job, path: Printed, tpl: Machine): string {
  const { pos, meta, flow, layerStart, layerSlot, stats } = path
  const [x0, y0, x1, y1] = stats.box
  const cx = pr.origin[0] + pr.bed[0] / 2 - (x0 + x1) / 2 + shift[0], cy = pr.origin[1] + pr.bed[1] / 2 - (y0 + y1) / 2 + shift[1]
  const area = beadArea(lw, lh), speed = path.stats.speed
  /** Colours are numbered as in the design, and the printer by where each one sits. */
  const placed = [...spools].sort((a, b) => a.at - b.at), hot = (s: Loaded) => Math.max(s.nozzle, s.hottest)
  /** Each colour has a nozzle of its own. */
  const heads = pr.multi && !pr.flush
  const four = <T>(v: T) => [v, v, v, v]
  /** The purge into the chute, split the way BambuStudio splits it. */
  const flush = (from: number, to: number) => {
    const v = flushed(spools[from].color, spools[to].color, pr.flush), count = Math.min(4, Math.max(1, Math.round(v / 135)))
    return { flush_length: v / FILAMENT, ...Object.fromEntries([1, 2, 3, 4].map(i => [`flush_length_${i}`, i <= count ? v / FILAMENT / count : 0])) }
  }
  const first = layerSlot[0], start = spools[first], used = placed.filter(s => layerSlot.includes(spools.indexOf(s)))
  const lo = [Math.max(pr.origin[0] + 3, x0 + cx - 5), Math.max(pr.origin[1] + 3, y0 + cy - 5)]
  const hi = [Math.min(pr.origin[0] + pr.bed[0] - 3, x1 + cx + 5), Math.min(pr.origin[1] + pr.bed[1] - 3, y1 + cy + 5)]
  const vars: Vars = {
    current: start.at, initial_extruder: start.at, initial_no_support_extruder: start.at, initial_tool: start.at,
    filament_type: placed.map(s => s.type), nozzle_temperature: placed.map(s => s.nozzle), nozzle_temperature_initial_layer: placed.map(s => s.nozzle),
    bed_temperature: placed.map(s => s.bed), bed_temperature_initial_layer: placed.map(s => s.bed), bed_temperature_initial_layer_single: start.bed,
    nozzle_temperature_range_high: placed.map(hot), flush_temperatures: placed.map(hot), flush_volumetric_speeds: placed.map(s => Math.min(s.flow, s.maxFlow)),
    outer_wall_volumetric_speed: speed * area, nozzle_diameter: tip, curr_bed_type: pr.bedType, chamber_cooling_mode: used.some(s => s.tg <= 50) ? 2 : 1,
    long_retractions_when_cut: four(false), retraction_distances_when_cut: four(18),
    old_filament_temp: start.nozzle, new_filament_temp: start.nozzle, old_retract_length_toolchange: 2, new_retract_length_toolchange: 2,
    ...flush(first, first),
    // the safe default route from BambuStudio, clear of the P1S cutter
    travel_point_1_x: 54, travel_point_1_y: 0, travel_point_2_x: 54, travel_point_2_y: 0, travel_point_3_x: 54, travel_point_3_y: 245,
    initial_layer_print_height: lh, initial_layer_acceleration: 500, default_acceleration: 3000,
    first_layer_print_min: lo, first_layer_print_size: [hi[0] - lo[0], hi[1] - lo[1]],
    first_layer_print_max: hi, print_bed_max: [pr.origin[0] + pr.bed[0], pr.origin[1] + pr.bed[1]], printable_height: pr.bed[2], travel_speed: pr.travel, outer_wall_acceleration: pr.accel, scan_first_layer: false,
    retraction_length: four(pr.retract), min_vitrification_temperature: Math.min(...used.map(s => s.tg)),
    // the bed is measured under the piece, about every 50 mm, as OrcaSlicer does
    adaptive_bed_mesh_min: lo.map(v => Math.max(3, v)), adaptive_bed_mesh_max: hi.map(v => Math.min(267, v)), bed_mesh_algo: 'bicubic', bed_mesh_probe_count: [0, 1].map(i => Math.max(4, Math.ceil((hi[i] - lo[i]) / 50) + 1)),
    first_layer_center_no_wipe_tower: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2],
    total_layer_count: stats.layers, spiral_mode: true, print_sequence: 'by layer', max_layer_z: 0, layer_z: 0, layer_num: 0, toolchange_count: 1,
    previous_extruder: start.at, next_extruder: start.at, x_after_toolchange: 0, y_after_toolchange: 0, z_after_toolchange: 0,
  }
  const out: string[] = []
  const say = (s: string) => { out.push(s) }
  const mins = Math.round(stats.seconds / 60), clock = `${Math.floor(mins / 60)}h ${mins % 60}m 0s`
  say('; HEADER_BLOCK_START')
  say('; Weavex')
  say(`; design: ${name}`)
  say(`; model printing time: ${clock}; total estimated time: ${clock}`)
  say(`; total layer number: ${stats.layers}`)
  say(`; filament_density: ${used.map(s => s.density).join(',')}`)
  say('; filament_diameter: ' + used.map(() => 1.75).join(','))
  say(`; max_z_height: ${stats.top.toFixed(2)}`)
  say('; HEADER_BLOCK_END')
  say('; CONFIG_BLOCK_START')
  say(`; filament_colour = ${placed.map(s => s.color).join(';')}`)
  say(`; filament_type = ${placed.map(s => s.type).join(';')}`)
  say(`; printer_model = ${pr.flavor === 'bambu' ? pr.name.replace('Bambu', 'Bambu Lab') : pr.name}`)
  say(`; layer_height = ${lh}`)
  say('; CONFIG_BLOCK_END')
  say(render(tpl.start, vars))
  say('G90'); say('M83'); say('G92 E0')
  say('M106 S0'); if (pr.flavor === 'klipper') say('M106 P2 S0')
  say('M204 S500')

  let slot = first, retracted = 0, F = 0, X = 0, Y = 0, Z = 0, top = 0, swaps = 1, owe = 0, jump = true
  const held = [0, 0, 0, 0] // filament pulled back in each toolhead
  const feed = (mmps: number) => { const f = Math.round(mmps * 60); if (f === F) return ''; F = f; return ` F${f}` }
  const pull = (mm: number) => { if (retracted < mm) { say(`G1 E-${(mm - retracted).toFixed(2)}${feed(30)}`); retracted = mm } }
  /** Lets go of the wall as a slicer does: back over the line just printed while the filament is pulled in, so whatever still oozes stays on the piece and no hair is drawn across the gap. */
  const wipe = (i: number, mm: number) => {
    const more = pr.retract - retracted; let left = WIPE; const back: number[][] = []
    for (let q = i; left > 1e-3 && !Number.isNaN(X) && q > 0 && meta[4 * q - 2] !== TRAVEL; q--) {
      const ax = pos[3 * q], ay = pos[3 * q + 1], az = pos[3 * q + 2], dx = pos[3 * q - 3] - ax, dy = pos[3 * q - 2] - ay, dz = pos[3 * q - 1] - az, l = Math.hypot(dx, dy); if (l < 1e-4) continue
      const k = Math.min(1, left / l); back.push([ax + dx * k + cx, ay + dy * k + cy, az + dz * k, l * k]); left -= l * k
    }
    const gone = WIPE - left
    if (more > 0 && gone > 0.4) { for (const [x, y, z, l] of back) say(`G1 X${x.toFixed(3)} Y${y.toFixed(3)} Z${Math.max(z, Z).toFixed(3)} E-${((more * l) / gone).toFixed(5)}${feed(Math.min(50, (30 * gone) / more))}`); retracted = pr.retract; [X, Y] = back[back.length - 1] }
    pull(mm)
  }
  // between necks or legs (apart) every move from wall to wall crosses open air
  const go = (i: number, x: number, y: number, z: number, wall: boolean) => {
    // rise above everything printed so far, cross, then come down
    const near = Math.hypot(x - X, y - Y) < (wall && !apart ? 6 : 1.2) && Math.abs(z - Z) < (wall ? 1 : 0.5)
    if (!near) {
      if (i) wipe(i - 1, pr.retract)
      const up = Math.min(pr.bed[2], Math.max(top, z) + 0.4)
      say(`G1 Z${up.toFixed(3)}${feed(15)}`)
      say(`G1 X${x.toFixed(3)} Y${y.toFixed(3)}${feed(pr.travel)}`)
      say(`G1 Z${z.toFixed(3)}${feed(15)}`)
    } else say(`G1 X${x.toFixed(3)} Y${y.toFixed(3)} Z${z.toFixed(3)}${feed(60)}`)
    if (retracted) { say(`G1 E${retracted.toFixed(2)}${feed(30)}`); retracted = 0 }
    X = x; Y = y; Z = z
  }
  const inside = (x: number, y: number, z: number) =>
    x >= pr.origin[0] && y >= pr.origin[1] && x <= pr.origin[0] + pr.bed[0] && y <= pr.origin[1] + pr.bed[1] && z > 0 && z <= pr.bed[2] &&
    !(pr.ban && x < pr.ban[0] && y < pr.ban[1])

  for (let j = 0; j < stats.layers; j++) {

    say(`;LAYER:${j + 1}`)
    if (pr.flavor === 'bambu') { say(`M73 L${j + 1} P${Math.floor((j / stats.layers) * 100)} R${Math.round(mins * (1 - j / stats.layers))}`); say(`M991 S0 P${j}`) }
    else if (heads) say(`SET_PRINT_STATS_INFO TOTAL_LAYER=${stats.layers} CURRENT_LAYER=${j + 1}`)
    if (layerSlot[j] !== slot) {
      const next = layerSlot[j]
      wipe(layerStart[j] - 1, pr.toolRetract); held[slot] = retracted
      Object.assign(vars, flush(slot, next), { previous_extruder: spools[slot].at, next_extruder: spools[next].at, current: spools[next].at, old_filament_temp: spools[slot].nozzle, new_filament_temp: spools[next].nozzle, max_layer_z: top, layer_z: path.layerTop[j], layer_num: j, toolchange_count: ++swaps })
      say(render(tpl.change, vars)); say('G90'); say('M83'); say('G92 E0')
      if (heads) { retracted = held[next] } else retracted = pr.toolRetract
      slot = next; F = 0; jump = true; X = NaN // the new nozzle comes from its dock: lift first, nothing to wipe
      if (j) fan(j)
    }
    if (tpl.layer) { Object.assign(vars, { layer_num: j }); const s = render(tpl.layer, vars); if (s) say(s) }
    if (j === 1 || j === 2) fan(j)
    if (j === 1) say(`M204 S${pr.accel}`)
    for (let i = layerStart[j]; i < layerStart[j + 1]; i++) {
      const x = pos[3 * i] + cx, y = pos[3 * i + 1] + cy, z = pos[3 * i + 2]
      if (!inside(x, y, z)) throw new Error(`The path leaves the ${pr.name} bed. Make the piece smaller.`)
      if (jump) { go(i, x, y, z, meta[4 * i + 1] > 0 && meta[4 * i + 1] < 65535); owe = 0 } else {
        const l = Math.hypot(x - X, y - Y, z - Z)
        owe += l * area * flow[i - 1] / FILAMENT
        if (l < 0.02) { if (meta[4 * i + 2] === TRAVEL) jump = true; continue }
        const v = j === 0 ? Math.min(20, speed) : j === 2 ? Math.min(30, speed) : speed // the third layer spans the logo
        say(`G1 X${x.toFixed(3)} Y${y.toFixed(3)}${z.toFixed(3) !== Z.toFixed(3) ? ` Z${z.toFixed(3)}` : ''} E${owe.toFixed(5)}${feed(v)}`)
        owe = 0; X = x; Y = y; Z = z
      }
      top = Math.max(top, z)
      jump = meta[4 * i + 2] === TRAVEL
    }
  }
  wipe(layerStart[stats.layers] - 1, pr.retract)
  Object.assign(vars, { max_layer_z: top, current: spools[slot].at })
  say(render(tpl.end, vars))
  return out.join('\n') + '\n'

  function fan(j: number) {
    say(`M106 S${Math.round(spools[slot].fan * (j >= 2 ? 1 : 0.5))}`)
    if (pr.flavor === 'klipper' && (spools[slot].type === 'PLA' || used.length > 1)) say(`M106 P2 S${spools[slot].type === 'PLA' ? 178 : 0}`) // the side fan, as the slicers set it
  }
}
