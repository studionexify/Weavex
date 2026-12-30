// Stlnex's 3D view: the mesh in its paint colours, on a turntable. A lamp shade is shown hanging, the way it is used.
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { Mesh } from './mesh.ts'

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

export class MeshView {
  private gl = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(28, 1, 5, 6000); private orbit: OrbitControls
  private shown = new THREE.Mesh(new THREE.BufferGeometry(), material()); private ro: ResizeObserver; private dirty = true; private frame = 0; private size = 0
  constructor(private host: HTMLElement) {
    this.gl.setPixelRatio(Math.min(devicePixelRatio, 2)); this.gl.outputColorSpace = THREE.SRGBColorSpace; host.append(this.gl.domElement)
    this.cam.up.set(0, 0, 1); this.cam.position.set(260, -620, 330)
    this.orbit = new OrbitControls(this.cam, this.gl.domElement); this.orbit.enableDamping = true; this.orbit.minDistance = 60; this.orbit.maxDistance = 2600
    this.orbit.addEventListener('change', () => { this.dirty = true })
    lit(this.scene)
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 4, 96).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xfbf6fb, roughness: 0.9 })); plate.name = 'plate'
    this.scene.add(this.shown, plate)
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(host); this.resize(); this.loop()
  }
  private resize() { const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1; this.gl.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.dirty = true }
  private loop = () => { this.frame = requestAnimationFrame(this.loop); this.orbit.update(); if (this.dirty) { this.dirty = false; this.gl.render(this.scene, this.cam) } }
  /** fresh: a different design, framed afresh; otherwise the user's view stays. */
  show(m: Mesh, colors: string[], fresh = false) {
    this.shown.geometry.dispose(); this.shown.geometry = geometry(m, colors)
    const plate = this.scene.getObjectByName('plate')!, r = Math.max(m.box[0], m.box[1]) / 2
    plate.scale.set(r * 1.35, r * 1.35, 1); plate.position.z = -2
    const size = Math.max(m.box[2], 2 * r)
    if (fresh || !this.size) {
      this.size = size; this.orbit.target.set(0, 0, m.box[2] / 2)
      this.cam.position.set(0.5 * size, -size * 3.1, m.box[2] / 2 + size * 0.9)
    }
    this.dirty = true
  }
  dispose() { cancelAnimationFrame(this.frame); this.ro.disconnect(); this.orbit.dispose(); this.gl.dispose(); this.gl.domElement.remove() }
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
