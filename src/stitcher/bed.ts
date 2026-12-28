import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { Printer } from '../engine/printers.ts'
import type { Shown } from '../engine/thin.ts'
import { STILL, Strand, TOUCH, frag, vert } from '../strand.ts'
import type { Version } from './pack.ts'
import type { Suited } from './stitch.ts'

const QUICK = TOUCH ? 100_000 : 300_000
/** The printer's bed with the piece on it. The middle of the bed is 0, 0. */
export class BedView {
  private gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(28, 1, 5, 8000); private orbit: OrbitControls
  private mat: THREE.ShaderMaterial; private mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>
  private quick = new Strand(); private still = new Strand(); private bed = new THREE.Group(); private shade: THREE.Mesh
  private plate = new THREE.MeshBasicMaterial(); private rim = new THREE.MeshBasicMaterial(); private fine = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.35 }); private bold = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.8 }); private off = new THREE.MeshBasicMaterial({ color: 0xc8321f, transparent: true, opacity: 0.35 })
  private path?: Shown; private size = [220, 220]; private lh = 0.3; private mid = [0, 0]; private shift = [0, 0]; private upto = 1
  private dirty = true; private calm = false; private moved = 0; private frame = 0; private goal: THREE.Vector3 | null = null; private ro: ResizeObserver
  private steady = matchMedia('(prefers-reduced-motion: reduce)').matches
  /** Hears where a dragged piece should go, mm from the middle. */ onMove = (_x: number, _y: number) => {}
  /** Hears that the device took the graphics away. */ onLost = () => {}

  constructor(private host: HTMLElement) {
    this.gl.setPixelRatio(Math.min(devicePixelRatio, TOUCH ? 1.5 : 2)); this.gl.outputColorSpace = THREE.LinearSRGBColorSpace // the shader does its own gamma
    const el = this.gl.domElement; host.append(el)
    el.addEventListener('webglcontextlost', e => { e.preventDefault(); this.onLost() })
    this.cam.up.set(0, 0, 1)
    this.orbit = new OrbitControls(this.cam, el); this.orbit.enableDamping = !this.steady; this.orbit.dampingFactor = 0.09
    this.orbit.minDistance = 60; this.orbit.maxDistance = 4000; this.orbit.maxPolarAngle = Math.PI * 0.495
    this.orbit.addEventListener('change', () => { this.dirty = true; this.moved = performance.now() }); this.orbit.addEventListener('start', () => { this.goal = null })
    this.mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vert, fragmentShader: frag, side: THREE.DoubleSide, uniforms: {
      size: { value: new THREE.Vector2(0.6, 0.3) }, stand: { value: new THREE.Vector2() }, pick: { value: false }, px: { value: 800 }, tower: { value: true }, extra: { value: 0 }, colors: { value: [0, 1, 2, 3].map(() => new THREE.Color()) }, focus: { value: new THREE.Vector2(0, 1) }, focusOn: { value: false },
      paint: { value: null }, painting: { value: false }, duo: { value: new THREE.Vector4() }, hollowAt: { value: 1 }, key: { value: new THREE.Vector3(-0.5, -0.62, 0.6).normalize() } } })
    this.mesh = new THREE.Mesh(this.quick.geo, this.mat); this.mesh.frustumCulled = false; this.mesh.visible = false
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 20, 64, 64, 64)
    r.addColorStop(0, 'rgba(40,10,25,.5)'); r.addColorStop(0.55, 'rgba(40,10,25,.2)'); r.addColorStop(1, 'rgba(40,10,25,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128)
    this.shade = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); this.shade.visible = false
    this.scene.add(this.bed, this.shade, this.mesh); this.drag(el)
    this.ro = new ResizeObserver(() => { const w = host.clientWidth || 1, h = host.clientHeight || 1; this.gl.setSize(w, h, false); this.mat.uniforms.px.value = el.height; this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.dirty = true }); this.ro.observe(host)
    this.loop()
  }
  private loop = () => {
    this.frame = requestAnimationFrame(this.loop)
    if (this.goal) { this.cam.position.lerp(this.goal, this.steady ? 1 : 0.16); this.dirty = true; this.moved = performance.now(); if (this.cam.position.distanceTo(this.goal) < 0.5) this.goal = null }
    this.orbit.update()
    const calm = performance.now() - this.moved > 180
    if (this.dirty || calm !== this.calm) { this.dirty = false; this.calm = calm; this.draw(calm) }
  }
  /** Every line when things are still, fewer and thicker ones while they move. */
  private draw(calm: boolean) {
    if (this.path) {
      const s = calm && this.path.count > QUICK ? this.still : this.quick
      s.load(this.path, s === this.still ? STILL : QUICK); s.upto(Math.max(1, Math.round(this.upto * this.path.layerTop.length)))
      this.mesh.geometry = s.geo; this.mesh.visible = true; this.mat.uniforms.size.value.y = this.lh * s.skip
    }
    this.gl.render(this.scene, this.cam)
  }
  /** A finger or the left button moves the piece while this is on, and two fingers or the right button turn the view. */
  setMoving(on: boolean) {
    this.moving = on; this.host.style.cursor = on ? 'grab' : ''
    Object.assign(this.orbit.mouseButtons, { LEFT: on ? null : THREE.MOUSE.ROTATE, RIGHT: on ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN }); Object.assign(this.orbit.touches, { ONE: on ? null : THREE.TOUCH.ROTATE, TWO: on ? THREE.TOUCH.DOLLY_ROTATE : THREE.TOUCH.DOLLY_PAN })
  }
  private moving = false
  private drag(el: HTMLElement) {
    const floor = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), ray = new THREE.Raycaster(), hit = new THREE.Vector3(); let from: number[] | null = null; const down = new Set<number>()
    const on = (e: PointerEvent) => { const r = el.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.cam); return ray.ray.intersectPlane(floor, hit) }
    el.addEventListener('pointerdown', e => { down.add(e.pointerId); from = this.moving && e.button === 0 && down.size === 1 && on(e) ? [hit.x - this.shift[0], hit.y - this.shift[1]] : null })
    el.addEventListener('pointermove', e => { if (from && on(e)) this.onMove(hit.x - from[0], hit.y - from[1]) })
    const up = (e: PointerEvent) => { down.delete(e.pointerId); from = null }
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up)
  }
  setTheme(css: CSSStyleDeclaration) {
    const c = (k: string) => css.getPropertyValue(k).trim()
    this.plate.color.set(c('--plate')).convertLinearToSRGB(); this.rim.color.set(c('--plate-rim')).convertLinearToSRGB(); for (const m of [this.fine, this.bold]) m.color.set(c('--plate-line')).convertLinearToSRGB(); this.dirty = true
  }
  setColors(hex: string[]) { hex.forEach((h, i) => this.mat.uniforms.colors.value[i].set(h)); this.dirty = true }
  setPrinter(p: Printer) {
    const [w, d] = p.bed, same = this.size[0] === w && this.size[1] === d; this.size = [w, d]
    for (const o of this.bed.children as THREE.Mesh[]) o.geometry.dispose(); this.bed.clear()
    const box = new THREE.Mesh(new THREE.BoxGeometry(w + 6, d + 6, 4), [this.rim, this.rim, this.rim, this.rim, this.plate, this.rim]); box.position.z = -2.4
    const grid = (step: number, m: THREE.LineBasicMaterial, skip: number) => { const at: number[] = []; for (const [n, o, x] of [[w, d, 1], [d, w, 0]]) for (let k = 0; k <= n + 1e-6; k += step) { if (skip && k % skip < 1e-6) continue; const a = k - n / 2, b = o / 2; at.push(...(x ? [a, -b, 0, a, b, 0] : [-b, a, 0, b, a, 0])) } const l = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)), m); l.position.z = -0.35; return l }
    this.bed.add(box, grid(10, this.fine, 50), grid(50, this.bold, 0))
    if (p.ban) { const b = new THREE.Mesh(new THREE.PlaneGeometry(...p.ban), this.off); b.position.set(-w / 2 + p.ban[0] / 2, -d / 2 + p.ban[1] / 2, -0.3); this.bed.add(b) }
    if (!same || !this.path) this.view('home'); this.dirty = true
  }
  setPath(s: Suited, v: Version) {
    const { pos, meta, layerStart, layerTop, layerSlot } = s.path, first = !this.path
    // floor and block keep rows of two colours together when some are left out of a quick view
    this.path = { pos, meta, count: s.path.flow.length, layerStart, layerTop, layerSlot, skip: 1, floor: Math.min(v.floor, layerTop.length), block: v.block, stats: { layers: layerTop.length } } as unknown as Shown
    this.lh = v.lh; this.mat.uniforms.size.value.x = v.lw; this.mat.uniforms.extra.value = v.extra; this.mid = [(s.box[0] + s.box[2]) / 2, (s.box[1] + s.box[3]) / 2]; this.height = s.top; this.reach = s.reach
    this.shade.visible = true; this.shade.scale.setScalar(s.reach * 1.35); this.place(this.shift); if (first) this.view('home'); this.moved = performance.now(); this.dirty = true
  }
  private height = 0; private reach = 0
  place(shift: number[]) {
    this.shift = shift; const x = shift[0] - this.mid[0], y = shift[1] - this.mid[1]
    this.mat.uniforms.stand.value.set(x, y); this.shade.position.set(x, y, -0.2); this.dirty = true
  }
  show(f: number) { this.upto = f; this.moved = performance.now(); this.dirty = true }
  view(which: 'home' | 'top' | 'side' | 'piece') {
    const near = which === 'piece', half = near ? this.reach * 1.25 : Math.max(...this.size) * 0.62, tall = Math.max(this.height, near ? 0 : half * 0.6), at = near ? [this.mat.uniforms.stand.value.x, this.mat.uniforms.stand.value.y] : [0, 0]
    this.orbit.target.set(at[0], at[1], which === 'top' ? 0 : near ? this.height * 0.47 : this.height * 0.4)
    const far = Math.max(half / Math.min(1, this.cam.aspect), tall * 0.72) / Math.tan((this.cam.fov * Math.PI) / 360) * 1.06, dir = new THREE.Vector3(...({ home: [0.34, -0.82, 0.52], piece: [0.34, -0.86, 0.36], side: [0, -1, 0.03], top: [0, -0.02, 1] } as const)[which]).normalize()
    const to = dir.multiplyScalar(far).add(this.orbit.target); if (this.cam.position.lengthSq() < 1) this.cam.position.copy(to); this.goal = to
  }
  /** The piece on its bed, 512 px, as PNG bytes. */
  async photo(): Promise<Uint8Array> {
    const was = [this.cam.position.clone(), this.orbit.target.clone(), this.upto, this.goal] as const
    this.upto = 1; this.view('piece'); this.cam.position.copy(this.goal!); this.cam.lookAt(this.orbit.target); this.draw(true) // drawn and copied in the same frame, or the buffer is already empty
    const from = this.gl.domElement, c = document.createElement('canvas'), k = 512 / Math.min(from.width, from.height); c.width = c.height = 512
    c.getContext('2d')!.drawImage(from, 256 - (from.width * k) / 2, 256 - (from.height * k) / 2, from.width * k, from.height * k)
    this.cam.position.copy(was[0]); this.orbit.target.copy(was[1]); this.upto = was[2]; this.goal = was[3]; this.orbit.update(); this.dirty = true
    return new Uint8Array(await (await new Promise<Blob>((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('No picture'))), 'image/png'))).arrayBuffer())
  }
  dispose() { cancelAnimationFrame(this.frame); this.ro.disconnect(); this.orbit.dispose(); this.quick.geo.dispose(); this.still.geo.dispose(); this.mat.dispose(); this.gl.dispose(); this.gl.domElement.remove() }
}
