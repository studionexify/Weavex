// Stlnex's 3D view: the mesh in its paint colours, on a turntable. A lamp shade is shown hanging, the way it is used.
import * as THREE from 'three'
import { Stage } from '../stage.ts'
import { Studio } from '../studio.ts'
import type { Mesh } from './mesh.ts'
import { corners } from './photo.ts'

/** Flat triangles coloured by their filament, for a view or a thumbnail. */
export function geometry(m: Mesh, colors: string[]) {
  const n = m.tri.length, p = new Float32Array(n * 3), c = new Float32Array(n * 3), cs = colors.map(x => new THREE.Color(x))
  for (let q = 0; q < n; q++) {
    const v = m.tri[q], col = cs[m.slot[Math.floor(q / 3)]] ?? cs[0]
    p[3 * q] = m.pos[3 * v]; p[3 * q + 1] = m.pos[3 * v + 1]; p[3 * q + 2] = m.pos[3 * v + 2]
    c[3 * q] = col.r; c[3 * q + 1] = col.g; c[3 * q + 2] = col.b
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals()
  if (m.flipped) { g.rotateX(Math.PI); g.translate(0, 0, m.box[2]) }
  return g
}

const lit = (scene: THREE.Scene) => {
  scene.add(new THREE.HemisphereLight(0xffffff, 0x5f636a, 1.4))
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(-300, -500, 700); scene.add(key)
  const rim = new THREE.DirectionalLight(0xffffff, 0.9); rim.position.set(400, 500, 200); scene.add(rim)
}
const material = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0, side: THREE.DoubleSide, flatShading: false })

/** How the working view shows the piece: its paint, one clay colour, how steeply each face looks down, cut in half, or its triangles. */
export type Display = 'colour' | 'clay' | 'slope' | 'section' | 'wire'
export type Side = 'home' | 'front' | 'side' | 'top' | 'under'
const CLAY = new THREE.Color('#c9ccd1'), FINE = new THREE.Color('#c6cad0'), NEAR = new THREE.Color('#e8b04a'), OVER = new THREE.Color('#d2452f')

/** Each triangle coloured by how far it leans out over the layer below, as it stands on the printer (a shade shown hanging prints the other way up): grey up to 45°, amber to 55°, red past 55°. Flat undersides stand on the bed or the plinth and stay grey. */
function slopes(g: THREE.BufferGeometry, flipped: boolean) {
  const p = g.getAttribute('position'), c = g.getAttribute('color'), a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3()
  for (let q = 0; q < p.count; q += 3) {
    a.fromBufferAttribute(p, q); b.fromBufferAttribute(p, q + 1).sub(a); d.fromBufferAttribute(p, q + 2).sub(a); const n = b.cross(d).normalize()
    const z = flipped ? -n.z : n.z, lean = z < 0 && z > -0.9999 ? (Math.asin(Math.min(1, -z)) * 180) / Math.PI : 0
    const col = lean > 55.5 ? OVER : lean > 45 ? NEAR : FINE
    for (let k = 0; k < 3; k++) c.setXYZ(q + k, col.r, col.g, col.b)
  }
  c.needsUpdate = true
}

/** The layers a slicer makes of the piece in a picture: line width and layer height in mm. */
const LINE = 0.45, LAYER = 0.2

export class MeshView extends Stage {
  private shown = new THREE.Mesh(new THREE.BufferGeometry(), material()); private size = 0
  /** The inside of a cut, seen through the open half, and the triangles' edges. */
  private inside = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0x2757d6, side: THREE.BackSide }))
  private edges = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0x1c1f24, wireframe: true, transparent: true, opacity: 0.18 }))
  private ring: THREE.Object3D; private cut = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); private mode: Display = 'colour'; private last: { m: Mesh; colors: string[] } | null = null
  private plate = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 4, 96).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xeceef1, roughness: 0.9 }))
  private uniforms = { size: { value: new THREE.Vector2(LINE, LAYER) }, extra: { value: 0 }, colors: { value: [0, 1, 2, 3].map(() => new THREE.Color()) } }
  /** The piece for the studio, made when it is first asked for. */
  private make = (_whole: boolean): Mesh | null => null; private photos: { draft?: THREE.BufferGeometry; whole?: THREE.BufferGeometry } = {}
  constructor(host: HTMLElement) {
    super(host, 2, Math.PI)
    lit(this.scene); this.scene.add(this.shown, this.plate, this.inside, this.edges); this.ring = this.outline(this.plate, 2); this.begin()
    this.gl.localClippingEnabled = true; this.inside.visible = this.edges.visible = false
  }
  protected tick() { if (this.dirty) { this.dirty = false; this.seeThrough(this.plate, this.ring, 0); this.gl.render(this.scene, this.cam) } }
  protected makeStudio() { return new Studio(this.gl, this.uniforms, [], true) }
  protected stage(whole = false) {
    if (!this.frameShape || !this.size) return
    const key = whole ? 'whole' : 'draft'
    if (!this.photos[key]) {
      const m = this.make(whole); if (!m) return
      const c = corners(m), g = this.photos[key] = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(c.place, 3)); g.setAttribute('normal', new THREE.BufferAttribute(c.normal, 3, true)); g.setAttribute('tone', new THREE.BufferAttribute(c.tone, 1))
      this.radius = c.reach; this.height = m.box[2]
    }
    this.studio!.setPiece(this.photos[key], this.height, this.radius, 0)
  }
  /** Lets the page show that it is working before the fine model is made. */
  protected whole() { return new Promise(ok => setTimeout(ok, 30)) }
  protected leave() { this.forget(); this.home() }
  private forget() { this.photos.draft?.dispose(); this.photos.whole?.dispose(); this.photos = {} }
  private home() { const s = this.size, z = this.height / 2; this.orbit.target.set(0, 0, z); this.cam.position.set(0.5 * s, -s * 3.1, z + s * 0.9); this.dirty = true }
  /** make: the piece as printed for a picture, light or whole. fresh: a different design, framed afresh; otherwise the user's view stays. */
  show(m: Mesh, colors: string[], make: (whole: boolean) => Mesh, fresh = false) {
    this.last = { m, colors }; this.paint(); this.make = make; this.forget()
    colors.forEach((c, i) => this.uniforms.colors.value[i].set(c))
    const r = Math.max(m.box[0], m.box[1]) / 2, first = fresh || !this.size
    this.plate.scale.set(r * 1.35, r * 1.35, 1); this.plate.position.z = -2
    this.size = Math.max(m.box[2], 2 * r); this.height = m.box[2]; this.radius = r
    if (this.frameShape) { this.stage(); this.aim(this.studio!.look.shots[this.studio!.look.at]) } else if (first) this.home()
    this.dirty = true
  }
  /** The piece's triangles in the colours the display asks for; the cut and the edges share them. */
  private paint() {
    if (!this.last) return
    const { m, colors } = this.last, g = geometry(m, this.mode === 'clay' || this.mode === 'section' ? colors.map(() => '#' + CLAY.getHexString()) : colors)
    if (this.mode === 'slope') slopes(g, m.flipped)
    this.shown.geometry.dispose(); this.shown.geometry = this.inside.geometry = this.edges.geometry = g
    const cut = this.mode === 'section' ? [this.cut] : [];(this.shown.material as THREE.Material).clippingPlanes = cut; (this.inside.material as THREE.Material).clippingPlanes = cut
    this.inside.visible = this.mode === 'section'; this.edges.visible = this.mode === 'wire'; this.dirty = true
  }
  display(mode: Display) { if (mode !== this.mode) { this.mode = mode; this.paint() } }
  /** Looks at the piece straight from the front, the side or above, or from the usual angle; each fits the whole piece in. */
  look(side: Side) {
    const s = this.size, z = this.height / 2, far = s * 3.3; this.goal = null; this.orbit.target.set(0, 0, z)
    if (side === 'home') return this.home()
    this.cam.position.set(side === 'side' ? far : 0, side === 'front' ? -far : side === 'top' || side === 'under' ? -0.001 : 0, side === 'top' ? z + far : side === 'under' ? z - far : z); this.orbit.update(); this.dirty = true
  }
  dispose() { this.forget(); this.shown.geometry.dispose(); this.plate.geometry.dispose(); super.dispose() }
}

let shared: { gl: THREE.WebGLRenderer; scene: THREE.Scene; cam: THREE.PerspectiveCamera; mesh: THREE.Mesh } | null = null
/** A small picture of a mesh, for the galleries. */
export function picture(m: Mesh, colors: string[], w = 176, h = 160) {
  if (!shared) {
    const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, w / h, 5, 6000), mesh = new THREE.Mesh(new THREE.BufferGeometry(), material())
    gl.setSize(w, h); gl.outputColorSpace = THREE.SRGBColorSpace; cam.up.set(0, 0, 1); lit(scene); scene.add(mesh); shared = { gl, scene, cam, mesh }
  }
  const { gl, scene, cam, mesh } = shared, size = Math.max(m.box[2], m.box[0])
  mesh.geometry.dispose(); mesh.geometry = geometry(m, colors)
  cam.position.set(0.3 * size, -size * 2.6, m.box[2] / 2 + size * 0.45); cam.lookAt(0, 0, m.box[2] / 2)
  gl.render(scene, cam)
  return gl.domElement.toDataURL()
}
