import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { type Design, type Glass, PAINT } from './engine/design.ts'
import { tube } from './engine/glass.ts'
import { outlines } from './engine/shape.ts'
import type { Toolpath } from './engine/path.ts'
import { FRAMES, type Look, Studio } from './studio.ts'

/**
 * Draws every printed line as one camera-facing quad shaded like a round bead.
 * Two triangles per segment keeps half a million segments smooth.
 */
const vert = /* glsl */ `
uniform vec2 size; uniform bool tower; uniform float extra; uniform float px;
in vec3 a; in vec3 b; in vec4 ma; in vec4 mb;
out float vx; out vec3 vN; out vec3 vE; out vec2 vUV; flat out int slot; out float push; flat out int piece; flat out float rise; out vec3 world;
void main() {
  slot = int(ma.z + .5);
  if (slot > 3 || (!tower && ma.y > 65534.5)) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec3 A = a, B = b; vec3 dir = B - A; float len = length(dir);
  dir = len > 1e-5 ? dir / len : vec3(1., 0., 0.);
  vec3 p = mix(A, B, position.y);
  vec3 view = isOrthographic ? vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : normalize(cameraPosition - p);
  vec3 e = cross(dir, view); float l = length(e); e = l > 1e-4 ? e / l : vec3(0., 0., 1.);
  float r = length(vec2(length(e.xy) * size.x * (1. + extra * mix(ma.w, mb.w, position.y) / 65535.), e.z * size.y)) * .5;
  // lines only a few pixels wide overlap more, so no light slips between them
  float wide = r * 2. * projectionMatrix[1][1] * px * .5 / -(viewMatrix * vec4(p, 1.)).z;
  p += e * position.x * r * mix(1.6, 1.06, smoothstep(2., 6., wide)) + dir * (position.y * 2. - 1.) * size.y * .35;
  world = p; vx = position.x; vE = e; vN = normalize(view - dir * dot(view, dir));
  float du = mb.x - ma.x;
  vUV = vec2(ma.x + (abs(du) > 32767. ? 0. : du * position.y), ma.y) / 65534.;
  piece = ma.y > 65534.5 ? 0 : 1;
  push = mix(ma.w, mb.w, position.y) / 65535.; rise = mb.w - ma.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`
const frag = /* glsl */ `
precision highp float;
uniform vec3 colors[4]; uniform vec2 focus; uniform bool focusOn; uniform bool pick; uniform sampler2D paint; uniform bool painting;
uniform float hollowAt; uniform vec3 key; uniform vec4 duo; // two-tone: stitch colour, background colour, 1 if both stitch, 2 if they stand side by side, 3 if they cross
in float vx; in vec3 vN; in vec3 vE; in vec2 vUV; flat in int slot; in float push; flat in int piece; flat in float rise; in vec3 world;
out vec4 color;
void main() {
  if (pick) {
    if (piece == 0) discard;
    float u = floor(vUV.x * 65535.), v = floor(vUV.y * 65535.);
    color = vec4(floor(u / 256.), mod(u, 256.), floor(v / 256.), mod(v, 256.)) / 255.; return;
  }
  float far = smoothstep(.3, .75, fwidth(vx)); // lines thinner than a pixel or two shade as one surface
  float x = clamp(vx, -1., 1.) * (1. - far), up = sqrt(1. - x * x);
  vec3 n = normalize(vE * x + vN * up);
  vec3 c = colors[slot];
  // two colours in lines too thin to see would shimmer into rings, so from afar they blend by how far they come out
  if (duo.z > 2.5) c = mix(c, mix(colors[int(slot == int(duo.x) ? duo.y : duo.x)], c, smoothstep(.1, .7, push)), far); // crossing cords: whichever is further out
  else if (duo.z > 1.5) c = mix(c, colors[int(rise > 0. ? duo.x : duo.y)], far * .92); // the side of each cord that faces us
  else if (duo.w > .5 && (slot == int(duo.x) || slot == int(duo.y))) {
    float s = slot == int(duo.x) ? push : 1. - push * (duo.z > .5 ? 1. : 2.);
    c = mix(c, mix(colors[int(duo.y)], colors[int(duo.x)], mix(duo.z > .5 ? .06 : .16, .95, clamp(s, 0., 1.))), far);
  }
  bool under = cameraPosition.z < 0.; // seen from below, the light moves below too, and the logo's hollow lies in shade
  float d = max(dot(n, under ? vec3(key.xy, -key.z) : key), 0.), sky = .5 + .5 * (under ? -n.z : n.z);
  float hollow = mix(mix(.42, 1., up), .86, far) * mix(mix(.66, 1.08, push), .95, duo.w * far);
  vec3 lit = c * (d * vec3(1.25, 1.17, 1.05) + mix(vec3(.3, .22, .24), vec3(.5, .5, .56), sky)) * hollow;
  float spec = pow(max(dot(n, normalize(key + vN)), 0.), 40.) * .13;
  lit += spec;
  if (under && piece == 1 && world.z > hollowAt) lit *= .42;
  if (focusOn && (piece == 0 || vUV.y < focus.x || vUV.y > focus.y)) lit = mix(lit, vec3(.62, .5, .48), .78);
  if (painting && piece == 1) {
    float m = texture(paint, vUV).r * 255.;
    if (m > .5) lit = mix(lit, m < 1.5 ? vec3(.95, .2, .1) : vec3(.12, .09, .2), .45);
  }
  color = vec4(pow(lit, vec3(1. / 2.2)), 1.);
}`

export class Viewer {
  private gl: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private cam = new THREE.PerspectiveCamera(28, 1, 5, 6000)
  private orbit: OrbitControls
  private mat: THREE.ShaderMaterial
  private mesh?: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>
  private table: THREE.Mesh; private shade: THREE.Mesh; private bed: THREE.LineSegments
  private pickTarget = new THREE.WebGLRenderTarget(1, 1)
  private paintTex = new THREE.DataTexture(new Uint8Array(PAINT * PAINT), PAINT, PAINT, THREE.RedFormat)
  private glass = new THREE.Group()
  private drew = false; private last = 0; private slow = 0; private coarse = false
  private dirty = true; private frame = 0; private height = 0; private radius = 0
  private goal: THREE.Vector3 | null = null
  private path?: Toolpath
  private upto = 1
  private ro: ResizeObserver
  private studio?: Studio; private frameShape = 0; private told = -1
  /** Hears how far the realistic picture is, 0..1. */
  onProgress = (_: number) => {}
  private still = matchMedia('(prefers-reduced-motion: reduce)').matches

  constructor(private host: HTMLElement) {
    this.gl = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    this.gl.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.gl.outputColorSpace = THREE.LinearSRGBColorSpace // the shader does its own gamma
    host.append(this.gl.domElement)
    this.cam.up.set(0, 0, 1); this.cam.position.set(260, -620, 330)
    this.orbit = new OrbitControls(this.cam, this.gl.domElement)
    this.orbit.enableDamping = !this.still; this.orbit.dampingFactor = 0.09
    this.orbit.minDistance = 60; this.orbit.maxDistance = 2600; this.orbit.maxPolarAngle = Math.PI * 0.56
    this.orbit.addEventListener('change', () => { this.dirty = true })
    this.orbit.addEventListener('start', () => { this.goal = null })
    this.mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: vert, fragmentShader: frag, side: THREE.DoubleSide,
      uniforms: {
        size: { value: new THREE.Vector2(0.6, 0.3) }, pick: { value: false }, px: { value: 800 }, tower: { value: false }, extra: { value: 0 },
        colors: { value: [0, 1, 2, 3].map(() => new THREE.Color()) }, focus: { value: new THREE.Vector2(0, 1) }, focusOn: { value: false },
        paint: { value: this.paintTex }, painting: { value: false }, duo: { value: new THREE.Vector4() }, hollowAt: { value: 1 }, key: { value: new THREE.Vector3(-0.5, -0.62, 0.6).normalize() },
      },
    })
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
    this.scene.add(this.table, this.shade, this.bed, this.glass)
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
      this.cam.position.lerp(this.goal, this.still ? 1 : 0.16); this.dirty = true
      if (this.cam.position.distanceTo(this.goal) < 0.5) this.goal = null
    }
    this.orbit.update()
    // a graphics card that cannot keep up draws fewer pixels while things move, and all of them once they stop
    const now = performance.now(), gap = now - this.last, moving = this.dirty
    if (moving) { this.last = now; if (this.drew && !this.frameShape) this.slow = gap > 30 ? this.slow + 1 : 0 }
    this.drew = moving
    if (this.coarse ? !moving && gap > 150 : this.slow > 2 && !this.frameShape) {
      if (this.coarse) this.slow = 2
      this.sharp(this.coarse); this.resize()
    }
    if (this.frameShape) {
      const f = this.studio!.frame(this.cam, this.dirty); this.dirty = false
      if (f !== this.told) this.onProgress(this.told = f)
    } else if (this.dirty) { this.dirty = false; this.gl.render(this.scene, this.cam) }
  }

  private sharp(on: boolean) { this.coarse = !on; this.gl.setPixelRatio(Math.min(devicePixelRatio, 2) * (on ? 1 : 0.5)) }

  /** Turns the photo studio on with these settings, or off with null. */
  setStudio(look: Look | null) {
    const was = this.frameShape; this.frameShape = look ? FRAMES[look.frame][0] : 0
    if (look) {
      if (!this.studio) { try { this.studio = new Studio(this.gl, this.mat.uniforms, this.glass.children as THREE.Mesh[]) } catch (e) { this.frameShape = 0; throw e } }
      if (!was) { this.sharp(true); this.stage() }
      this.studio.set(look)
    } else if (was) this.studio!.rest()
    if (was !== this.frameShape) { this.orbit.maxPolarAngle = Math.PI * (look ? 0.497 : 0.56); this.table.visible = this.shade.visible = true; this.resize(); this.view(was && look ? 'keep' : 'home') }
    this.dirty = true
  }
  private stage() { if (this.frameShape && this.mesh && this.path) this.studio?.setPath(this.mesh.geometry, this.path.stats.top, this.path.stats.reach, this.mat.uniforms.size.value.y) }
  async shoot(long: number, solid: boolean) { while (this.path!.skip > 1) await new Promise(ok => setTimeout(ok, 50)); return this.studio!.shoot(this.cam, long, solid, f => this.onProgress(f)) }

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

  setPath(path: Toolpath, { print, stitch, color, pattern }: Design) {
    this.path = path
    this.mesh?.geometry.dispose(); if (this.mesh) this.scene.remove(this.mesh)
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3])
    const pos = new THREE.InstancedInterleavedBuffer(path.pos, 3), meta = new THREE.InstancedInterleavedBuffer(path.meta, 4)
    g.setAttribute('a', new THREE.InterleavedBufferAttribute(pos, 3, 0)); g.setAttribute('b', new THREE.InterleavedBufferAttribute(pos, 3, 3))
    g.setAttribute('ma', new THREE.InterleavedBufferAttribute(meta, 4, 0)); g.setAttribute('mb', new THREE.InterleavedBufferAttribute(meta, 4, 4))
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false
    this.mat.uniforms.size.value.set(print.lw, print.lh * path.skip); this.mat.uniforms.extra.value = stitch.extra
    this.mat.uniforms.hollowAt.value = print.lh * 2.4
    this.mat.uniforms.duo.value.set(color.a, color.b, color.mode === 'duet' && pattern.type === 'all' && (stitch.cross || stitch.moire) ? 3 : stitch.sides ? 2 : stitch.both || stitch.type === 'line' ? 1 : 0, color.mode === 'duet' ? 1 : 0)
    this.scene.add(this.mesh); this.show(this.upto)
    this.stage(); const r = path.stats.reach
    this.table.scale.set(r * 1.35 + 14, r * 1.35 + 14, 7); this.table.position.z = -4
    this.shade.scale.setScalar(r * 1.5)
    const first = !this.height
    if (first || Math.abs(path.stats.top - this.height) > this.height * 0.12 || Math.abs(r - this.radius) > this.radius * 0.3) {
      this.height = path.stats.top; this.radius = r; this.view(first ? 'home' : 'keep')
    } else this.orbit.target.z = path.stats.top * 0.42
    this.dirty = true
  }
  private peek = 0
  /** The container shows through the wall for a moment, so a short one can be seen while it changes. */
  setGlass(g: Glass | null, z: number) {
    this.glass.visible = !!g
    if (g) {
      const s = tube(g), [low, top] = [0, 1].map(t => outlines(s, t, 96)[0]), n = top.length / 2, [pane, ...rims] = this.glass.children as THREE.Mesh[]
      const at = (o: Float32Array, i: number, h: number) => new THREE.Vector3(o[2 * (i % n)], o[2 * (i % n) + 1], h), up = Array.from({ length: n }, (_, i) => at(top, i, g.height))
      const side = up.flatMap((p, i) => { const a = at(low, i, 0), b = at(low, i + 1, 0), q = up[(i + 1) % n]; return [a, b, q, a, q, p] })
      pane.geometry.dispose(); pane.geometry = new THREE.BufferGeometry().setFromPoints(side)
      rims.forEach((rim, k) => { rim.geometry.dispose(); rim.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(k ? up.map((_, i) => at(low, i, 0)) : up, true), n, 0.6, 6, true) })
      const through = (on: boolean) => { for (const m of [pane, ...rims]) { (m.material as THREE.Material).depthTest = !on; m.renderOrder = on ? 2 : 0 } this.dirty = true }
      through(true); clearTimeout(this.peek); this.peek = window.setTimeout(() => through(false), 1800)
      this.glass.position.z = z
    }
    this.dirty = true
  }
  /** Shows the piece printed up to this fraction of its layers. */
  show(f: number) {
    this.upto = f
    if (!this.mesh || !this.path) return
    const j = Math.max(1, Math.round(f * this.path.stats.layers))
    this.mesh.geometry.instanceCount = Math.max(0, Math.min(this.path.count - 1, this.path.layerStart[j]))
    this.dirty = true
  }
  view(which: 'home' | 'side' | 'top' | 'under' | 'close' | 'keep') {
    // from below the table would be in the way
    if (which !== 'keep') { const under = which === 'under'; this.table.visible = this.shade.visible = !under; this.orbit.maxPolarAngle = Math.PI * (under ? 1 : this.frameShape ? 0.497 : 0.56) }
    const t = this.orbit.target.set(0, 0, which === 'under' ? 0 : this.height * 0.42)
    const fit = Math.max(which === 'under' ? 0 : this.height * 0.78, this.radius * 1.5 / Math.min(1, this.cam.aspect)) / Math.tan((this.cam.fov * Math.PI) / 360) * (which === 'close' ? 0.3 : this.frameShape ? 0.96 : 1.12)
    const dir = { home: [0.38, -0.86, 0.36], side: [0, -1, 0.02], close: [0.3, -0.9, 0.3], top: [0, -0.02, 1], under: [0, 0.12, -1], keep: this.cam.position.clone().sub(t).toArray() }[which]
    this.goal = new THREE.Vector3(...(dir as [number, number, number])).normalize().multiplyScalar(fit).add(t)
    if (which === 'home' && !this.mesh) this.cam.position.copy(this.goal)
  }
  /** Which spot of the piece is under the pointer: around (0..1) and up (0..1). */
  pick(clientX: number, clientY: number): [number, number] | null {
    const r = this.gl.domElement.getBoundingClientRect()
    if (!this.mesh) return null
    const others = [this.table, this.shade, this.bed, this.glass], was = others.map(o => o.visible)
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
    this.gl.render(this.scene, this.cam) // draw and copy in the same frame, or the buffer is already empty
    const from = this.gl.domElement, c = document.createElement('canvas'); c.width = c.height = 512
    const k = 512 / Math.min(from.width, from.height)
    c.getContext('2d')!.drawImage(from, 256 - (from.width * k) / 2, 256 - (from.height * k) / 2, from.width * k, from.height * k)
    return new Uint8Array(await (await new Promise<Blob>((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('No picture'))), 'image/png'))).arrayBuffer())
  }
  get canvas() { return this.gl.domElement }
  dispose() { cancelAnimationFrame(this.frame); this.studio?.dispose(); this.ro.disconnect(); this.orbit.dispose(); this.mesh?.geometry.dispose(); this.mat.dispose(); this.gl.dispose(); this.gl.domElement.remove() }
}
