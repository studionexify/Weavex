import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { type Design, type Glass, type Shape, PAINT, clamp } from './engine/design.ts'
import { tube } from './engine/glass.ts'
import { spots } from './engine/parts.ts'
import { outlines, profile } from './engine/shape.ts'
import { type Lines } from './engine/settle.ts'
import { type Shown } from './engine/thin.ts'
import { STILL, Strand, TOUCH, frag, vert } from './strand.ts'
import { FRAMES, type Look, type Shot, Studio } from './studio.ts'

/** Lines drawn while things move, and pixels per screen pixel. Each step is lighter, and a device that stutters moves one down for good. */
const STEPS = (TOUCH ? [[130e3, 1.5], [80e3, 1.5], [80e3, 1.2], [45e3, 1.2]] : [[400e3, 2], [200e3, 2], [120e3, 1.5], [60e3, 1.25]]) as [number, number][]
let step = 0

export class Viewer {
  private gl: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private cam = new THREE.PerspectiveCamera(28, 1, 5, 6000)
  private orbit: OrbitControls
  private mat: THREE.ShaderMaterial
  private mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>
  private table: THREE.Mesh; private shade: THREE.Mesh; private bed: THREE.LineSegments
  private pickTarget = new THREE.WebGLRenderTarget(1, 1)
  private paintTex = new THREE.DataTexture(new Uint8Array(PAINT * PAINT), PAINT, PAINT, THREE.RedFormat)
  private glass = new THREE.Group()
  private quick = new Strand(); private still = new Strand(); private lh = 0.3
  private moved = 0; private turned = false; private last = 0; private slow = 0; private calm = false
  private dirty = true; private frame = 0; private height = 0; private radius = 0
  private goal: THREE.Vector3 | null = null
  private path?: Shown
  private real: { of: Shown; fine: Shown; draft: Shown } | null = null; private plain?: Shown
  private upto = 1
  private ro: ResizeObserver
  private studio?: Studio; private frameShape = 0
  /** Hears how far the realistic picture is, 0..1. */
  onProgress = (_: number) => {}
  /** Hears where the camera is once the user has turned, moved or zoomed the scene being photographed. */
  onAngle = (_: ReturnType<Viewer['angle']>) => {}
  /** Hears that the device took the graphics away. This view is of no use after that. */
  onLost = () => {}
  private steady = matchMedia('(prefers-reduced-motion: reduce)').matches

  constructor(private host: HTMLElement) {
    this.gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
    this.gl.setPixelRatio(Math.min(devicePixelRatio, STEPS[step][1]))
    this.gl.outputColorSpace = THREE.LinearSRGBColorSpace // the shader does its own gamma
    host.append(this.gl.domElement)
    this.gl.domElement.addEventListener('webglcontextlost', this.lost)
    this.cam.up.set(0, 0, 1); this.cam.position.set(260, -620, 330)
    this.orbit = new OrbitControls(this.cam, this.gl.domElement)
    this.orbit.enableDamping = !this.steady; this.orbit.dampingFactor = 0.09
    this.orbit.minDistance = 60; this.orbit.maxDistance = 2600; this.orbit.maxPolarAngle = Math.PI * 0.56
    this.orbit.addEventListener('change', () => { this.dirty = this.turned = true; this.moved = performance.now() })
    this.orbit.addEventListener('start', () => { this.goal = null })
    this.orbit.addEventListener('end', () => { if (this.frameShape) this.onAngle(this.angle()) })
    this.mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: vert, fragmentShader: frag, side: THREE.DoubleSide,
      uniforms: {
        size: { value: new THREE.Vector2(0.6, 0.3) }, pick: { value: false }, px: { value: 800 }, tower: { value: false }, extra: { value: 0 },
        colors: { value: [0, 1, 2, 3].map(() => new THREE.Color()) }, focus: { value: new THREE.Vector2(0, 1) }, focusOn: { value: false },
        paint: { value: this.paintTex }, painting: { value: false }, duo: { value: new THREE.Vector4() }, hollowAt: { value: 1 }, key: { value: new THREE.Vector3(-0.5, -0.62, 0.6).normalize() },
      },
    })
    this.mesh = new THREE.Mesh(this.quick.geo, this.mat); this.mesh.frustumCulled = false; this.mesh.visible = false; this.scene.add(this.mesh)
    this.table = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 96).rotateX(Math.PI / 2), [
      new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial()])
    const g = document.createElement('canvas'); g.width = g.height = 128
    const c = g.getContext('2d')!, r = c.createRadialGradient(64, 64, 20, 64, 64, 64)
    r.addColorStop(0, 'rgba(70,20,30,.55)'); r.addColorStop(0.55, 'rgba(70,20,30,.22)'); r.addColorStop(1, 'rgba(70,20,30,0)')
    c.fillStyle = r; c.fillRect(0, 0, 128, 128)
    this.shade = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(g), transparent: true, depthWrite: false }))
    this.shade.position.z = -0.3
    this.bed = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x8c4a4e, transparent: true, opacity: 0.4 }))
    this.bed.position.z = -0.1; this.bed.visible = false
    const pane = new THREE.MeshBasicMaterial({ color: 0xcfe6ea, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }), edge = new THREE.MeshBasicMaterial({ color: 0xf4ffff, transparent: true, opacity: 0.75 })
    this.glass.add(new THREE.Mesh(new THREE.BufferGeometry(), pane), new THREE.Mesh(new THREE.BufferGeometry(), edge), new THREE.Mesh(new THREE.BufferGeometry(), edge)); this.glass.visible = false
    this.marks.visible = false; this.scene.add(this.table, this.shade, this.bed, this.glass, this.marks)
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(host)
    this.resize(); this.loop()
  }

  private resize() {
    let w = this.host.clientWidth || 1, h = this.host.clientHeight || 1; const el = this.gl.domElement, a = this.frameShape
    if (a) { if (w / h > a) w = Math.round(h * a); else h = Math.round(w / a) }
    el.style.width = a ? `${w}px` : ''; el.style.height = a ? `${h}px` : ''
    this.gl.setSize(w, h, false); this.mat.uniforms.px.value = this.gl.domElement.height; this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.dirty = true
  }
  private loop = () => {
    this.frame = requestAnimationFrame(this.loop)
    if (this.goal) {
      this.cam.position.lerp(this.goal, this.steady ? 1 : 0.16); this.dirty = true
      if (this.cam.position.distanceTo(this.goal) < 0.5) { this.goal = null; if (this.frameShape) this.onAngle(this.angle()) }
    }
    this.orbit.update()
    if (this.frameShape) {
      this.studio!.frame(this.cam, this.dirty); this.dirty = false
      return
    }
    const now = performance.now(), calm = now - this.moved > 180
    // only turning counts: it needs nothing but the graphics card, so a gap there means that the card cannot keep up
    if (this.turned && this.last && !calm) this.slow = now - this.last > 26 ? this.slow + 1 : Math.max(0, this.slow - 0.5)
    this.last = this.turned ? now : 0; this.turned = false
    if (this.slow > 6 && step < STEPS.length - 1) this.lighter()
    if (this.dirty || calm !== this.calm) { this.dirty = false; this.calm = calm; this.draw(calm) }
  }
  private lighter() { const was = STEPS[step][1]; this.slow = 0; if (step < STEPS.length - 1) step++; if (STEPS[step][1] !== was) { this.gl.setPixelRatio(Math.min(devicePixelRatio, STEPS[step][1])); this.resize() } }
  /** Every line when things are still, fewer and thicker ones while they move. */
  private draw(calm: boolean) {
    if (this.path) {
      const most = STEPS[step][0], light = !calm || this.path.skip > 1 || this.path.count <= most
      if (light) this.use(this.quick, most)
      else {
        // from close by, only the layers in sight are drawn, so none of those has to be left out
        const [low, high] = this.path.count > STILL ? this.inSight() : [0, this.path.layerTop.length], s = this.still, had = s.of === this.path && s.low <= low && s.high >= high && this.path.layerStart[s.high] - this.path.layerStart[s.low] <= Math.max(STILL, this.path.layerStart[high] - this.path.layerStart[low])
        this.use(s, STILL, this.path, had ? s.low : low, had ? s.high : high)
      }
    }
    this.gl.render(this.scene, this.cam)
  }
  /** The first and last layer that show, with a few to spare. */
  private inSight(): [number, number] {
    const { layerTop: top, stats } = this.path!, L = top.length, p = new THREE.Vector3(); let low = L, high = 0
    this.cam.updateMatrixWorld()
    for (let j = 0; j < L; j++) for (let i = 0; i < 25; i++) {
      const a = (i / 12) * Math.PI, r = i === 24 ? 0 : i % 2 ? stats.reach : stats.reach / 2
      p.set(r * Math.cos(a), r * Math.sin(a), top[j]).project(this.cam)
      if (p.z < 1 && Math.abs(p.x) < 1.2 && Math.abs(p.y) < 1.2) { low = Math.min(low, j); high = Math.max(high, j + 1); break }
    }
    return low < high ? [Math.max(0, low - 8), Math.min(L, high + 8)] : [0, L]
  }
  private use(s: Strand, most: number, path = this.path!, low?: number, high?: number) {
    s.load(path, most, low, high); s.upto(Math.max(1, Math.round(this.upto * this.path!.stats.layers)))
    this.mesh.geometry = s.geo; this.mesh.visible = true; this.mat.uniforms.size.value.y = this.lh * s.skip
  }
  private lost = (e: Event) => { e.preventDefault(); cancelAnimationFrame(this.frame); this.gl.domElement.style.visibility = 'hidden'; if (step < STEPS.length - 1) step++; this.onLost() }

  /** Turns the photo studio on with these settings, or off with null. */
  setStudio(look: Look | null) {
    const was = this.frameShape; this.frameShape = look ? FRAMES[look.frame][0] : 0
    if (look) {
      if (!this.studio) { try { this.studio = new Studio(this.gl, this.mat.uniforms, this.glass.children as THREE.Mesh[]) } catch (e) { this.frameShape = 0; throw e } }
      if (!was) this.stage()
      this.studio.set(look)
    } else if (was) { this.studio!.rest(); this.real = null; this.cam.fov = 28; this.cam.updateProjectionMatrix() }
    if (was !== this.frameShape) { this.orbit.enableDamping = !look && !this.steady; /* no gliding on after the angle is kept */ this.orbit.maxPolarAngle = Math.PI * (look ? 0.497 : 0.56); this.table.visible = this.shade.visible = true; this.resize(); if (look) this.aim(look.shots[look.at]); else this.view('home') }
    this.dirty = true
  }
  /** Hands the piece to the studio: lighter for setting the scene, whole for the picture. */
  private stage(whole = false) {
    if (!this.frameShape || !this.path) return
    const s = whole ? this.still : this.quick, real = this.real?.of === this.path ? this.real : null
    this.use(s, whole ? STILL : STEPS[Math.min(step + 1, STEPS.length - 1)][0], real ? (whole ? real.fine : real.draft) : this.path); this.studio?.setPath(s.geo, this.path.stats.top, this.path.stats.reach, this.mat.uniforms.size.value.y, !!real)
  }
  /** The path as the plastic settles, or null if that cannot be told: then the picture shows the plain one. */
  setReal(of: Shown, r: { fine: Lines; draft: Lines } | null) {
    if (of !== this.path) return
    this.real = r && { of, fine: { ...of, ...r.fine }, draft: { ...of, ...r.draft } }; this.plain = r ? undefined : of; this.stage(); this.dirty = true
  }
  async shoot(long: number, solid: boolean) { while (this.path!.skip > 1 || (this.real?.of !== this.path && this.plain !== this.path)) await new Promise(ok => setTimeout(ok, 50)); this.stage(true); this.orbit.enabled = false; try { return await this.studio!.shoot(this.cam, long, solid, f => this.onProgress(f)) } finally { this.orbit.enabled = true; this.stage() } }
  stopShoot() { this.studio?.stop() }
  /** How far away the whole piece just fits the picture, for this lens. */
  private fits() { return Math.max(this.height * 0.78, (this.radius * 1.5) / Math.min(1, this.cam.aspect)) / Math.tan((this.cam.fov * Math.PI) / 360) * 0.96 }
  /** Puts the camera at this shot at once. */
  aim(s: Shot) {
    this.cam.fov = s.lens; this.cam.updateProjectionMatrix()
    const t = this.orbit.target.set((s.x ?? 0) * this.height, (s.y ?? 0) * this.height, this.height * s.lift), a = (s.az * Math.PI) / 180, e = (s.el * Math.PI) / 180
    this.cam.position.set(Math.sin(a) * Math.cos(e), -Math.cos(a) * Math.cos(e), Math.sin(e)).multiplyScalar(this.fits() * s.zoom).add(t)
    this.goal = null; this.orbit.update(); this.dirty = true
  }
  /** Where the camera is now, as a shot. */
  angle(): Pick<Shot, 'az' | 'el' | 'zoom' | 'lift' | 'x' | 'y'> {
    const t = this.orbit.target, v = this.cam.position.clone().sub(t), r = v.length(), round = (x: number, k: number) => Math.round(x * k) / k
    return { az: round((Math.atan2(v.x, -v.y) * 180) / Math.PI, 10), el: round((Math.asin(v.z / r) * 180) / Math.PI, 10), zoom: round(r / this.fits(), 1000), lift: round(t.z / this.height, 1000), x: round(t.x / this.height, 1000), y: round(t.y / this.height, 1000) }
  }

  setTheme(top: string, side: string) {
    const [s, t] = this.table.material as THREE.MeshBasicMaterial[]
    s.color.set(side).convertLinearToSRGB(); t.color.set(top).convertLinearToSRGB(); this.dirty = true
  }
  setColors(hex: string[]) { hex.forEach((h, i) => this.mat.uniforms.colors.value[i].set(h)); this.dirty = true }
  setFocus(range: [number, number] | null) {
    this.mat.uniforms.focusOn.value = !!range; if (range) this.mat.uniforms.focus.value.set(range[0], range[1]); this.dirty = true
  }
  setBed(size: [number, number] | null, box?: number[]) {
    this.bed.visible = this.mat.uniforms.tower.value = !!size
    if (size && box) {
      const [w, h] = size, x = (box[0] + box[2]) / 2, y = (box[1] + box[3]) / 2, p: number[] = []
      const line = (a: number, b: number, c: number, d: number) => p.push(x + a, y + b, 0, x + c, y + d, 0)
      for (let i = 0; i <= 8; i++) { const k = i / 8 - 0.5; line(k * w, -h / 2, k * w, h / 2); line(-w / 2, k * h, w / 2, k * h) }
      this.bed.geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); this.bed.geometry.computeBoundingSphere()
    }
    this.dirty = true
  }
  setPaint(grid: Uint8Array | null, on: boolean) {
    const a = this.paintTex.image.data as Uint8Array
    if (grid) a.set(grid); else a.fill(0)
    this.paintTex.needsUpdate = true; this.mat.uniforms.painting.value = on; this.dirty = true
  }
  /** Lets one finger or the left button paint; two fingers or the right button still turn the piece. */
  setPaintMode(on: boolean) {
    this.orbit.mouseButtons.LEFT = on ? null as any : THREE.MOUSE.ROTATE
    this.orbit.mouseButtons.RIGHT = on ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN
    this.orbit.touches.ONE = on ? null as any : THREE.TOUCH.ROTATE
    this.orbit.touches.TWO = on ? THREE.TOUCH.DOLLY_ROTATE : THREE.TOUCH.DOLLY_PAN
  }

  setPath(path: Shown, { print, stitch, color, pattern }: Design) {
    this.path = path; this.moved = performance.now()
    this.lh = print.lh; this.mat.uniforms.size.value.x = print.lw; this.mat.uniforms.extra.value = stitch.extra
    this.mat.uniforms.hollowAt.value = print.lh * 2.4
    this.mat.uniforms.duo.value.set(color.a, color.b, color.mode === 'duet' && pattern.type === 'all' && (stitch.cross || stitch.moire) ? 3 : stitch.sides ? 2 : stitch.both || stitch.type === 'line' ? 1 : 0, color.mode === 'duet' ? 1 : 0)
    this.stage(); const r = path.stats.reach
    this.table.scale.set(r * 1.35 + 14, r * 1.35 + 14, 7); this.table.position.z = -4
    this.shade.scale.setScalar(r * 1.5)
    const first = !this.height
    if (first || Math.abs(path.stats.top - this.height) > this.height * 0.12 || Math.abs(r - this.radius) > this.radius * 0.3) {
      this.height = path.stats.top; this.radius = r; if (this.frameShape) this.aim(this.studio!.look.shots[this.studio!.look.at]); else this.view(first ? 'home' : 'keep')
    } else if (!this.frameShape) this.orbit.target.z = path.stats.top * 0.42
    this.dirty = true
  }
  private peek = 0
  /** The container shows through the wall for a moment, so a short one can be seen while it changes. */
  private copies: THREE.Object3D[] = []
  /** Shows the container inside, or one at each spot for a piece of several necks. */
  setGlass(g: Glass | null, z: number, spots?: [number, number][]) {
    for (const c of this.copies) this.scene.remove(c)
    this.copies = []
    this.glass.visible = !!g
    this.glass.position.x = this.glass.position.y = 0
    if (g) {
      const s = tube(g), [low, top] = [0, 1].map(t => outlines(s, t, 96)[0]), n = top.length / 2, [pane, ...rims] = this.glass.children as THREE.Mesh[]
      const at = (o: Float32Array, i: number, h: number) => new THREE.Vector3(o[2 * (i % n)], o[2 * (i % n) + 1], h), up = Array.from({ length: n }, (_, i) => at(top, i, g.height))
      const side = up.flatMap((p, i) => { const a = at(low, i, 0), b = at(low, i + 1, 0), q = up[(i + 1) % n]; return [a, b, q, a, q, p] })
      pane.geometry.dispose(); pane.geometry = new THREE.BufferGeometry().setFromPoints(side)
      rims.forEach((rim, k) => { rim.geometry.dispose(); rim.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(k ? up.map((_, i) => at(low, i, 0)) : up, true), n, 0.6, 6, true) })
      const through = (on: boolean) => { for (const m of [pane, ...rims]) { (m.material as THREE.Material).depthTest = !on; m.renderOrder = on ? 2 : 0 } this.dirty = true }
      through(true); clearTimeout(this.peek); this.peek = window.setTimeout(() => through(false), 1800)
      this.glass.position.z = z
      if (spots?.length) {
        this.glass.position.set(spots[0][0], spots[0][1], z)
        // copies share the meshes' geometry and materials, so nothing extra to free
        this.copies = spots.slice(1).map(([x, y]) => { const c = this.glass.clone(); c.position.set(x, y, z); this.scene.add(c); return c })
      }
    }
    this.dirty = true
  }
  /** Shows the piece printed up to this fraction of its layers. */
  show(f: number) {
    this.upto = f; this.moved = performance.now(); this.dirty = true
    if (this.frameShape) this.stage()
  }
  view(which: 'home' | 'side' | 'top' | 'under' | 'close' | 'keep') {
    // from below the table would be in the way
    if (which !== 'keep') { const under = which === 'under'; this.table.visible = this.shade.visible = !under; this.orbit.maxPolarAngle = Math.PI * (under ? 1 : this.frameShape ? 0.497 : 0.56) }
    const t = this.orbit.target.set(0, 0, which === 'under' ? 0 : this.height * 0.42)
    const fit = Math.max(which === 'under' ? 0 : this.height * 0.78, this.radius * 1.5 / Math.min(1, this.cam.aspect)) / Math.tan((this.cam.fov * Math.PI) / 360) * (which === 'close' ? 0.3 : this.frameShape ? 0.96 : 1.12)
    const dir = { home: [0.38, -0.86, 0.36], side: [0, -1, 0.02], close: [0.3, -0.9, 0.3], top: [0, -0.02, 1], under: [0, 0.12, -1], keep: this.cam.position.clone().sub(t).toArray() }[which]
    this.goal = new THREE.Vector3(...(dir as [number, number, number])).normalize().multiplyScalar(fit).add(t)
    if (which === 'home' && !this.path) this.cam.position.copy(this.goal)
  }
  private wall: { of: string; rows: (Float32Array | null)[]; mid: number[][]; h: number } | null = null
  private marks = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 2.6 * Math.min(2.5, devicePixelRatio), sizeAttenuation: false, color: 0x5a35c8 }))
  /** The plain wall under all that is raised, as rows of points. */
  private wallOf(s: Shape) {
    const bare: Shape = { ...s, puff: 'none', parts: [], puffPic: null }, of = JSON.stringify(bare)
    if (this.wall?.of !== of) {
      const rows = Array.from({ length: 49 }, (_, j) => { const o = outlines(bare, j / 48, 180); return o.length === 1 ? o[0] : null })
      this.wall = { of, rows, h: s.height, mid: rows.map(o => { let x = 0, y = 0; for (let i = 0; o && i < o.length; i += 2) { x += o[i]; y += o[i + 1] } const n = o ? o.length / 2 : 1; return [x / n, y / n] }) }
    }
    return this.wall
  }
  /** The place on the wall nearest to the pointer: around (0..1), up (0..1), and how many pixels off. Null where the piece is split. */
  find(clientX: number, clientY: number, s: Shape): [number, number, number] | null {
    const w = this.wallOf(s), r = this.gl.domElement.getBoundingClientRect(), p = new THREE.Vector3(), c = this.cam.position; let best: [number, number, number] | null = null, least = Infinity
    this.cam.updateMatrixWorld()
    const see = (o: Float32Array, i: number, z: number) => { p.set(o[2 * i], o[2 * i + 1], z).project(this.cam); return [r.left + ((p.x + 1) / 2) * r.width - clientX, r.top + ((1 - p.y) / 2) * r.height - clientY] }
    w.rows.forEach((o, j) => {
      if (!o) return
      const n = o.length / 2, z = (j / 48) * w.h, [mx, my] = w.mid[j]
      for (let i = 0; i < n; i++) {
        if ((o[2 * i] - mx) * (c.x - o[2 * i]) + (o[2 * i + 1] - my) * (c.y - o[2 * i + 1]) <= 0) continue // on the far side
        const [x, y] = see(o, i, z), d = Math.hypot(x, y)
        if (d < least) {
          least = d
          // between the points, by the steps to the next ones around and up
          const up = w.rows[j + 1] ?? w.rows[j - 1], way = w.rows[j + 1] ? 1 : -1, [ax, ay] = see(o, (i + 1) % n, z), [bx, by] = up && up.length === o.length ? see(up, i, z + (way * w.h) / 48) : [x, y - 1]
          const e = ax - x, f = ay - y, g = bx - x, h = by - y, det = e * h - f * g, q = Math.abs(det) > 1e-3 ? clamp((-x * h + y * g) / det, -0.6, 0.6) : 0, k = Math.abs(det) > 1e-3 ? clamp((-e * y + f * x) / det, -0.6, 0.6) : 0
          best = [(i + q) / n, clamp((j + k * way) / 48, 0, 1), d]
        }
      }
    })
    return best
  }
  /** Dots around every copy of one element, or none. */
  setMarks(s: Shape | null, index = -1) {
    const part = s?.parts[index]; this.marks.visible = !!part
    if (s && part) {
      const w = this.wallOf(s), dots: number[] = []
      for (const c of spots(part, s.height).slice(0, 60)) for (let q = 0; q < 36; q++) {
        const b = (q / 36) * Math.PI * 2, x = (c.size / 2) * part.wide * Math.cos(b) * 1.06, y = (c.size / 2) * Math.sin(b) * 1.06, z = c.z + y * Math.cos(c.turn) + x * Math.sin(c.turn), side = x * Math.cos(c.turn) - y * Math.sin(c.turn)
        const o = w.rows[Math.round((z / s.height) * 48)]; if (!o) continue
        const u = c.a / (Math.PI * 2) + side / (Math.PI * 2 * profile(s, z / s.height)), n = o.length / 2, i = Math.floor((u - Math.floor(u)) * n) % n, [mx, my] = w.mid[Math.round((z / s.height) * 48)], l = Math.hypot(o[2 * i] - mx, o[2 * i + 1] - my), k = 1 + 3 / l
        dots.push(mx + (o[2 * i] - mx) * k, my + (o[2 * i + 1] - my) * k, z)
      }
      this.marks.geometry.dispose(); this.marks.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(dots, 3))
    }
    this.dirty = true
  }
  /** Which spot of the piece is under the pointer: around (0..1) and up (0..1). */
  pick(clientX: number, clientY: number): [number, number] | null {
    const r = this.gl.domElement.getBoundingClientRect()
    if (!this.path) return null
    this.use(this.quick, STEPS[step][0])
    const others = [this.table, this.shade, this.bed, this.glass, this.marks], was = others.map(o => o.visible)
    others.forEach(o => { o.visible = false })
    this.cam.setViewOffset(r.width, r.height, clientX - r.left, clientY - r.top, 1, 1)
    this.mat.uniforms.pick.value = true
    this.gl.setRenderTarget(this.pickTarget); this.gl.setClearColor(0xffffff, 1); this.gl.clear(); this.gl.render(this.scene, this.cam)
    const px = new Uint8Array(4); this.gl.readRenderTargetPixels(this.pickTarget, 0, 0, 1, 1, px)
    this.gl.setRenderTarget(null); this.gl.setClearColor(0, 0); this.mat.uniforms.pick.value = false; this.cam.clearViewOffset()
    others.forEach((o, i) => { o.visible = was[i] }); this.dirty = true
    const u = px[0] * 256 + px[1], v = px[2] * 256 + px[3]
    return u >= 65535 && v >= 65535 ? null : [u / 65535, v / 65535]
  }
  /** A 512 px picture of the piece as PNG bytes. */
  async photo(): Promise<Uint8Array> {
    this.draw(true) // draw and copy in the same frame, or the buffer is already empty
    const from = this.gl.domElement, c = document.createElement('canvas'); c.width = c.height = 512
    const k = 512 / Math.min(from.width, from.height)
    c.getContext('2d')!.drawImage(from, 256 - (from.width * k) / 2, 256 - (from.height * k) / 2, from.width * k, from.height * k)
    return new Uint8Array(await (await new Promise<Blob>((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('No picture'))), 'image/png'))).arrayBuffer())
  }
  get canvas() { return this.gl.domElement }
  dispose() { cancelAnimationFrame(this.frame); this.studio?.dispose(); this.ro.disconnect(); this.orbit.dispose(); this.quick.geo.dispose(); this.still.geo.dispose(); this.mat.dispose(); this.gl.dispose()
    const el = this.gl.domElement; el.removeEventListener('webglcontextlost', this.lost); if (!this.gl.getContext().isContextLost()) this.gl.forceContextLoss(); el.remove() }
}
