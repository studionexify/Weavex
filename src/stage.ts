// What every 3D view shares: the canvas, the camera, and the photo studio with its shots. Gcodnex (viewer.ts) and Stlnex (stlnex/view.ts) both stand on it, so a change to Render reaches both.
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { FRAMES, type Look, type Shot, type Studio } from './studio.ts'

export abstract class Stage {
  protected gl: THREE.WebGLRenderer
  protected scene = new THREE.Scene()
  protected cam = new THREE.PerspectiveCamera(28, 1, 5, 6000)
  protected orbit: OrbitControls
  /** The piece in mm: how tall, and how far it reaches from its middle. */
  protected height = 0; protected radius = 0
  protected dirty = true; protected goal: THREE.Vector3 | null = null
  protected studio?: Studio; /** Width over height of the picture being set up, or 0 outside Render. */ protected frameShape = 0
  protected steady = matchMedia('(prefers-reduced-motion: reduce)').matches
  private frame = 0; private ro: ResizeObserver
  /** Hears how far the realistic picture is, 0..1. */
  onProgress = (_: number) => {}
  /** Hears where the camera is once the user has turned, moved or zoomed the scene being photographed. */
  onAngle = (_: ReturnType<Stage['angle']>) => {}
  /** Hears that the device took the graphics away. This view is of no use after that. */
  onLost = () => {}

  /** maxPolar: how far under the piece the camera may go outside Render. */
  constructor(protected host: HTMLElement, ratio: number, private maxPolar: number) {
    this.gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
    this.gl.setPixelRatio(Math.min(devicePixelRatio, ratio))
    host.append(this.gl.domElement)
    this.gl.domElement.addEventListener('webglcontextlost', this.lost)
    this.cam.up.set(0, 0, 1); this.cam.position.set(260, -620, 330)
    this.orbit = new OrbitControls(this.cam, this.gl.domElement)
    this.orbit.enableDamping = !this.steady; this.orbit.dampingFactor = 0.09
    this.orbit.minDistance = 60; this.orbit.maxDistance = 2600; this.orbit.maxPolarAngle = maxPolar
    this.orbit.addEventListener('change', () => { this.dirty = true })
    this.orbit.addEventListener('start', () => { this.goal = null })
    this.orbit.addEventListener('end', () => { if (this.frameShape) this.onAngle(this.angle()) })
    this.ro = new ResizeObserver(() => this.resize())
  }
  /** Starts drawing, once the view has all its parts. */
  protected begin() { this.ro.observe(this.host); this.resize(); this.loop() }

  /** The plate's edge, drawn when the camera goes under it. top: its top face in the plate's own units. */
  protected outline(plate: THREE.Mesh, top: number) {
    const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 128 }, (_, i) => new THREE.Vector3(Math.cos((i / 128) * Math.PI * 2), Math.sin((i / 128) * Math.PI * 2), top))), new THREE.LineBasicMaterial({ color: 0x5b626d }))
    ring.visible = false; plate.add(ring); return ring
  }
  /** Seen from below, as in a slicer, the plate turns see-through and only its edge stays, so the underside of the piece shows. */
  protected seeThrough(plate: THREE.Mesh, ring: THREE.Object3D, top: number) {
    if (!ring) return // not made yet: the view draws once as it starts
    const under = plate.visible && this.cam.position.z < top, mats = ([] as THREE.Material[]).concat(plate.material)
    if (ring.visible === under) return
    ring.visible = under; for (const m of mats) { m.transparent = under; m.opacity = under ? 0.08 : 1; m.depthWrite = !under; m.needsUpdate = true }
  }

  /** One screen frame outside Render. */
  protected abstract tick(): void
  /** A studio for this view's kind of piece. */
  protected abstract makeStudio(): Studio
  /** Hands the piece to the studio: lighter for setting the scene, whole for the picture. */
  protected abstract stage(whole?: boolean): void
  /** Waits until the whole piece can be handed over. */
  protected abstract whole(): Promise<unknown>
  /** Back from Render: gives up what only the studio needed, and shows the piece as at the start. */
  protected abstract leave(): void
  /** Hears that the canvas has a new size. */
  protected sized() {}
  /** Hears that the graphics were lost, before anyone else. */
  protected strained() {}

  protected resize() {
    let w = this.host.clientWidth || 1, h = this.host.clientHeight || 1; const el = this.gl.domElement, a = this.frameShape
    if (a) { if (w / h > a) w = Math.round(h * a); else h = Math.round(w / a) }
    el.style.width = a ? `${w}px` : ''; el.style.height = a ? `${h}px` : ''
    this.gl.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.dirty = true; this.sized()
  }
  private loop = () => {
    this.frame = requestAnimationFrame(this.loop)
    if (this.goal) {
      this.cam.position.lerp(this.goal, this.steady ? 1 : 0.16); this.dirty = true
      if (this.cam.position.distanceTo(this.goal) < 0.5) { this.goal = null; if (this.frameShape) this.onAngle(this.angle()) }
    }
    this.orbit.update()
    if (this.frameShape) { this.studio!.frame(this.cam, this.dirty); this.dirty = false } else this.tick()
  }
  private lost = (e: Event) => { e.preventDefault(); cancelAnimationFrame(this.frame); this.gl.domElement.style.visibility = 'hidden'; this.strained(); this.onLost() }

  /** Turns the photo studio on with these settings, or off with null. */
  setStudio(look: Look | null) {
    const was = this.frameShape; this.frameShape = look ? FRAMES[look.frame][0] : 0
    if (look) {
      if (!this.studio) { try { this.studio = this.makeStudio() } catch (e) { this.frameShape = 0; throw e } }
      if (!was) this.stage()
      this.studio.set(look)
    } else if (was) { this.studio!.rest(); this.cam.fov = 28; this.cam.updateProjectionMatrix() }
    if (was !== this.frameShape) { this.orbit.enableDamping = !look && !this.steady; /* no gliding on after the angle is kept */ this.orbit.maxPolarAngle = look ? Math.PI * 0.497 : this.maxPolar; this.resize(); if (look) this.aim(look.shots[look.at]); else this.leave() }
    this.dirty = true
  }
  async shoot(long: number, solid: boolean) { await this.whole(); this.stage(true); this.orbit.enabled = false; try { return await this.studio!.shoot(this.cam, long, solid, f => this.onProgress(f)) } finally { this.orbit.enabled = true; this.stage() } }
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
  get canvas() { return this.gl.domElement }
  dispose() {
    cancelAnimationFrame(this.frame); this.studio?.dispose(); this.ro.disconnect(); this.orbit.dispose(); this.gl.dispose()
    const el = this.gl.domElement; el.removeEventListener('webglcontextlost', this.lost); if (!this.gl.getContext().isContextLost()) this.gl.forceContextLoss(); el.remove()
  }
}
