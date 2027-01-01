import * as THREE from 'three'
import { fewer } from './engine/fewer.ts'
import type { Shown } from './engine/thin.ts'

/**
 * Draws every printed line as one camera-facing quad shaded like a round bead.
 * Two triangles per segment; how many are drawn has a limit, so no design can choke a graphics card.
 */
export const vert = /* glsl */ `
uniform vec2 size; uniform vec2 stand; // stand: how far the piece is moved over the bed
 uniform bool tower; uniform float extra; uniform float px;
in vec3 before; in vec3 a; in vec3 b; in vec3 after; in vec4 ma; in vec4 mb;
out float vx; out float face; out vec2 vUV; flat out int slot; out float push; flat out int piece; flat out float rise; out vec3 world;
#ifdef ROUND
out float bulge;
#endif
void main() {
  int tone = int(ma.z + .5); slot = tone & 255;
  if (slot > 3 || (!tower && ma.y > 65534.5)) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec3 A = a, B = b; vec3 dir = B - A; float len = length(dir);
  dir = len > 1e-5 ? dir / len : vec3(1., 0., 0.);
  vec3 p = mix(A, B, position.y);
  vec3 view = isOrthographic ? vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : normalize(cameraPosition - p - vec3(stand, 0.));
  // where the line runs on, both parts turn halfway towards each other, so they meet without a gap or a crease
  vec3 other = position.y < .5 ? a - before : after - b; float ol = length(other);
  // by the corner as it shows from here: a flat corner seen from its side hardly bends, and the line must not swell there
  vec3 flatDir = dir - view * dot(dir, view), flatOther = other - view * dot(other, view); float fd = length(flatDir), fo = length(flatOther);
  bool bent = ol > 1e-5 && ol < 9. && fd > .02 && fo > .02 * ol && dot(flatDir, flatOther) > .2 * fd * fo;
  vec3 way = bent ? normalize(flatOther / fo + flatDir / fd) : dir;
  vec3 e = cross(way, view); float l = length(e); e = l > 1e-4 ? e / l : vec3(0., 0., 1.);
  // a line thinner than its layer still has its top where the nozzle was
  float less = mix(float(tone >> 8), float(int(mb.z + .5) >> 8), position.y) / 200.; p.z += .5 * size.y * less;
  float r = length(vec2(length(e.xy) * size.x * (1. + extra * mix(ma.w, mb.w, position.y) / 65535.), e.z * size.y * (1. - less))) * .5 * step(less, .94);
  // lines only a few pixels wide overlap more, so no light slips between them
  float wide = r * 2. * projectionMatrix[1][1] * px * .5 / -(viewMatrix * vec4(p + vec3(stand, 0.), 1.)).z;
  p += e * position.x * r * mix(1.6, 1.06, smoothstep(2., 6., wide)) / (bent ? dot(way, flatDir) / fd : 1.) + (bent ? vec3(0.) : dir * (position.y * 2. - 1.) * size.y * .35 * (1. - less));
  // a long line keeps its own shade up to a sharp turn, or the turn would smear along it
  float turn = 1. - dot(other, dir) / max(ol, 1e-5);
  vec3 lie = bent && turn < 1.9 ? normalize(mix(normalize(other / ol + dir), dir, max(smoothstep(1., 3., len) * smoothstep(.02, .08, turn), smoothstep(.12, .25, turn)))) : dir;
  world = p; vx = position.x; face = length(cross(lie, view)); // 1 where the line is seen from its side, 0 where it runs straight at the viewer
  float du = mb.x - ma.x;
  vUV = vec2(ma.x + (abs(du) > 32767. ? 0. : du * position.y), ma.y) / 65534.;
  piece = ma.y > 65534.5 ? 0 : 1;
  push = mix(ma.w, mb.w, position.y) / 65535.; rise = mb.w - ma.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(p + vec3(stand, 0.), 1.);
#ifdef ROUND
  vec3 v = view - dir * dot(view, dir); vec4 q = projectionMatrix * viewMatrix * vec4(p + vec3(stand, 0.) + view * .5 * length(vec2(length(v.xy) * size.x, v.z * size.y * (1. - less))), 1.);
  bulge = .5 * (q.z / q.w - gl_Position.z / gl_Position.w);
#endif
}`
export const frag = /* glsl */ `
precision highp float;
uniform vec3 colors[4]; uniform vec2 focus; uniform bool focusOn; uniform bool pick; uniform bool cut; uniform sampler2D paint; uniform bool painting;
uniform float hollowAt; uniform vec4 duo; // two-tone: stitch colour, background colour, 1 if both stitch, 2 if they stand side by side, 3 if they cross
in float vx; in float face; in vec2 vUV; flat in int slot; in float push; flat in int piece; flat in float rise; in vec3 world;
#ifdef ROUND
in float bulge;
#endif
out vec4 color;
void main() {
#ifdef ROUND
  // flat strips cut through each other where lines lie side by side, which shows as ticks; round ones meet in the groove between them
  gl_FragDepth = gl_FragCoord.z + bulge * sqrt(max(0., 1. - vx * vx));
#endif
  if (cut && world.y < 0.) discard; // the section view: the front half is taken away
  if (pick) {
    if (piece == 0) discard;
    float u = floor(vUV.x * 65535.), v = floor(vUV.y * 65535.);
    color = vec4(floor(u / 256.), mod(u, 256.), floor(v / 256.), mod(v, 256.)) / 255.; return;
  }
  float far = smoothstep(.3, .75, fwidth(vx)); // lines thinner than a pixel or two shade as one surface
  float x = clamp(vx, -1., 1.) * (1. - far), up = sqrt(1. - x * x);
  vec3 c = colors[slot];
  // two colours in lines too thin to see would shimmer into rings, so from afar they blend by how far they come out
  if (duo.z > 2.5) c = mix(c, mix(colors[int(slot == int(duo.x) ? duo.y : duo.x)], c, smoothstep(.1, .7, push)), far); // crossing cords: whichever is further out
  else if (duo.z > 1.5) c = mix(c, colors[int(rise > 0. ? duo.x : duo.y)], far * .92); // the side of each cord that faces us
  else if (duo.w > .5 && (slot == int(duo.x) || slot == int(duo.y))) {
    float s = slot == int(duo.x) ? push : 1. - push * (duo.z > .5 ? 1. : 2.);
    c = mix(c, mix(colors[int(duo.y)], colors[int(duo.x)], mix(duo.z > .5 ? .06 : .16, .95, clamp(s, 0., 1.))), far);
  }
  bool under = cameraPosition.z < 0.; // seen from below, the logo's hollow is darker, so it can be read
  float hollow = mix(mix(.42, 1., up), .86, far) * mix(mix(.66, 1.08, push), .95, duo.w * far);
  // no light source: only what turns away from the viewer is darker, so every side looks the same
  vec3 lit = (c + .015) * mix(.25, 1.34, up * face * face) * hollow; // the bit added keeps lines apart in black filament
  if (under && piece == 1 && world.z > hollowAt) lit *= .42;
  if (focusOn && (piece == 0 || vUV.y < focus.x || vUV.y > focus.y)) lit = mix(lit, vec3(.62, .5, .48), .78);
  if (painting && piece == 1) {
    float m = texture(paint, vUV).r * 255.;
    if (m > .5) lit = mix(lit, m < 1.5 ? vec3(.95, .2, .1) : vec3(.12, .09, .2), .45);
  }
  color = vec4(pow(lit, vec3(1. / 2.2)), 1.);
}`

/** The same look with each line as deep as a round one, for a view at rest: it asks more of the graphics card than turning a piece allows. */
export const roundOf = (m: THREE.ShaderMaterial) => { const r = m.clone(); r.uniforms = m.uniforms; r.defines = { ROUND: 1 }; return r }

export const TOUCH = matchMedia('(pointer:coarse)').matches
/** Lines drawn in a still picture: more would not fit in a phone's graphics memory. */
export const STILL = TOUCH ? 900_000 : 1_500_000 // never so few that layers are left out of a design at rest

/** Lines on the graphics card. The same memory is filled again for each new path, never claimed anew unless it is too small. */
export class Strand {
  geo = new THREE.InstancedBufferGeometry(); of?: Shown; skip = 1; low = 0; high = 0; start: Uint32Array = new Uint32Array(1); most = 0
  private pos = new THREE.InstancedInterleavedBuffer(new Float32Array(0), 3); private meta = new THREE.InstancedInterleavedBuffer(new Uint16Array(0), 4)
  load(path: Shown, most: number, low = 0, high = path.layerTop.length) {
    if (this.of === path && this.most === most && this.low === low && this.high === high) return
    const got = fewer(path, most, n => {
      if (3 * n + 6 > this.pos.array.length) {
        const cap = Math.ceil(n * 1.25) + 2, g = this.geo; g.dispose()
        this.pos = new THREE.InstancedInterleavedBuffer(new Float32Array(3 * cap), 3); this.meta = new THREE.InstancedInterleavedBuffer(new Uint16Array(4 * cap), 4)
        for (const b of [this.pos, this.meta]) b.setUsage(THREE.DynamicDrawUsage)
        g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3])
        // a line knows its neighbours, so that a thread can bend smoothly from one to the next
        ;['before', 'a', 'b', 'after'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.pos, 3, 3 * i)));['ma', 'mb'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.meta, 4, 4 * i + 4)))
      }
      for (const b of [this.pos, this.meta]) { b.clearUpdateRanges(); b.addUpdateRange(0, (n + 2) * b.stride); b.needsUpdate = true }
      return { pos: (this.pos.array as Float32Array).subarray(3), meta: (this.meta.array as Uint16Array).subarray(4) }
    }, low, high)
    const p = this.pos.array as Float32Array, end = 3 * got.count; p.copyWithin(0, 3, 6); p.copyWithin(end + 3, end, end + 3)
    this.of = path; this.most = most; this.low = low; this.high = high; this.skip = got.skip; this.start = got.layerStart
  }
  /** Shows this many layers. */
  upto(j: number) { this.geo.instanceCount = Math.max(0, Math.min(this.start[this.start.length - 1] - 1, this.start[j])) }
}
