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
  scene.add(new THREE.HemisphereLight(0xffffff, 0x6a5560, 1.4))
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(-300, -500, 700); scene.add(key)
  const rim = new THREE.DirectionalLight(0xffeedd, 0.9); rim.position.set(400, 500, 200); scene.add(rim)
}
const material = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0, side: THREE.DoubleSide, flatShading: false })

/** The layers a slicer makes of the piece in a picture: line width and layer height in mm. */
const LINE = 0.45, LAYER = 0.2

export class MeshView extends Stage {
  private shown = new THREE.Mesh(new THREE.BufferGeometry(), material()); private size = 0
  private plate = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 4, 96).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xfbf6fb, roughness: 0.9 }))
  private uniforms = { size: { value: new THREE.Vector2(LINE, LAYER) }, extra: { value: 0 }, colors: { value: [0, 1, 2, 3].map(() => new THREE.Color()) } }
  /** The piece for the studio, made when it is first asked for. */
  private make = (_whole: boolean): Mesh | null => null; private photos: { draft?: THREE.BufferGeometry; whole?: THREE.BufferGeometry } = {}
  constructor(host: HTMLElement) {
    super(host, 2, Math.PI)
    lit(this.scene); this.scene.add(this.shown, this.plate); this.begin()
  }
  protected tick() { if (this.dirty) { this.dirty = false; this.gl.render(this.scene, this.cam) } }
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
    this.shown.geometry.dispose(); this.shown.geometry = geometry(m, colors); this.make = make; this.forget()
    colors.forEach((c, i) => this.uniforms.colors.value[i].set(c))
    const r = Math.max(m.box[0], m.box[1]) / 2, first = fresh || !this.size
    this.plate.scale.set(r * 1.35, r * 1.35, 1); this.plate.position.z = -2
    this.size = Math.max(m.box[2], 2 * r); this.height = m.box[2]; this.radius = r
    if (this.frameShape) { this.stage(); this.aim(this.studio!.look.shots[this.studio!.look.at]) } else if (first) this.home()
    this.dirty = true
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
