import * as THREE from 'three'

/**
 * Photographs the piece. Every printed line is a real bead with its own bumps, lit by many light samples that each cast a true shadow.
 * The picture is ready at once and gets finer with every sample, so it stays quick on any computer.
 */
export const FINISHES = {
  basic: { label: 'Standard', note: 'Soft shine, like everyday PLA', rough: 0.34, tint: 0, gleam: 1.15, clear: 0.42, sparkle: 0 },
  matte: { label: 'Matte', note: 'Chalky, no shine', rough: 0.8, tint: 0, gleam: 0.5, clear: 0.34, sparkle: 0 },
  silk: { label: 'Silk', note: 'Bright, metallic streaks', rough: 0.27, tint: 0.62, gleam: 1, clear: 0.12, sparkle: 0 },
  clear: { label: 'Glossy PETG', note: 'Wet shine, light passes through', rough: 0.17, tint: 0, gleam: 1.3, clear: 1.1, sparkle: 0 },
  sparkle: { label: 'Sparkle', note: 'Glitter inside the plastic', rough: 0.36, tint: 0, gleam: 1, clear: 0.3, sparkle: 1 },
}
type Lamp = { from: [turn: number, up: number]; size: number; power: number; color: [number, number, number] }
/** Lamps are placed against the camera, like a turntable: the piece turns, the light stays. */
export const LIGHTS: Record<'studio' | 'window' | 'sun' | 'moody' | 'lit', { label: string; note: string; lamps: Lamp[]; sky: [number, number, number]; glow: number }> = {
  studio: { label: 'Studio', note: 'Big soft lamps, true colours', sky: [0.44, 0.455, 0.49], glow: 0, lamps: [{ from: [-48, 48], size: 0.36, power: 2.2, color: [1, 0.97, 0.93] }, { from: [70, 22], size: 0.5, power: 0.4, color: [0.9, 0.95, 1] }, { from: [150, 48], size: 0.3, power: 0.55, color: [1, 1, 1] }] },
  window: { label: 'Window', note: 'Daylight from one side', sky: [0.36, 0.4, 0.47], glow: 0, lamps: [{ from: [-82, 30], size: 0.5, power: 2.5, color: [0.97, 0.98, 1] }] },
  sun: { label: 'Sunshine', note: 'Warm, from low down', sky: [0.42, 0.5, 0.66], glow: 0, lamps: [{ from: [-60, 37], size: 0.13, power: 2.7, color: [1, 0.87, 0.68] }] },
  moody: { label: 'Dramatic', note: 'Dark, with lit edges', sky: [0.09, 0.1, 0.13], glow: 0, lamps: [{ from: [-112, 34], size: 0.28, power: 2.5, color: [1, 0.93, 0.84] }, { from: [122, 26], size: 0.25, power: 1.3, color: [0.68, 0.8, 1] }] },
  lit: { label: 'Lit lamp', note: 'A warm bulb inside', sky: [0.17, 0.17, 0.21], glow: 1, lamps: [{ from: [-55, 45], size: 0.5, power: 0.42, color: [0.85, 0.9, 1] }] },
}
export const TABLES = { sweep: 'Plain', plaster: 'Plaster', wood: 'Wood', bed: 'Print bed', mirror: 'Mirror' }
export const FRAMES = { square: [1, 'Square'], portrait: [4 / 5, 'Portrait'], story: [9 / 16, 'Story'], wide: [16 / 9, 'Wide'] } as const
export const SIZES = { 1080: 'HD', 2160: 'Large', 3840: '4K' }
export const BACKDROPS = ['#efece6', '#ffffff', '#e8d5c4', '#e6bdb0', '#b9c4ac', '#a9bccb', '#77716d', '#26262b']
export const PAPERS = { sweep: 'Seamless', horizon: 'Wall and floor', blinds: 'Blind shadows', spot: 'Spotlight' }
/** One camera place: degrees round from the front and up from the table, how far as a share of what fits the piece, where it aims as a share of its height, lens in degrees. */
export interface Shot { id: string; label: string; az: number; el: number; zoom: number; lift: number; lens: number; on: boolean; /** Where it aims beside the middle, as a share of the height, once the view was moved sideways. */ x?: number; y?: number }
const shot = (id: string, label: string, az: number, el: number, zoom = 1, lift = 0.45, lens = 35, on = false): Shot => ({ id, label, az, el, zoom, lift, lens, on })
export const SHOTS: Shot[] = [
  shot('hero', 'Hero', 32, 18, 1, 0.45, 35, true), shot('front', 'Front', 0, 4, 1, 0.48, 30, true), shot('side', 'Profile', 90, 3, 1, 0.48, 30), shot('back', 'Back three-quarter', 150, 18),
  shot('left', 'Left three-quarter', -38, 16), shot('high', 'High angle', 28, 42), shot('top', 'Top down', 0, 86, 1.05, 0.6, 35), shot('overhead', 'Overhead three-quarter', 60, 62),
  shot('low', 'Low hero', 25, 2, 0.95, 0.38, 26), shot('rim', 'Rim close-up', 30, 24, 0.55, 0.86, 35, true), shot('macro', 'Texture macro', 18, 6, 0.17, 0.52, 30, true), shot('foot', 'Foot close-up', 35, 14, 0.4, 0.12, 35),
  shot('wide', 'Wide room', 35, 14, 1.9, 0.4, 35), shot('tele', 'Flat long lens', 22, 8, 1, 0.47, 14), shot('drama', 'Dramatic low side', -64, 5, 1.05, 0.4, 24),
]
/** Ready studios: light, backdrop, table and its look together. */
export const STUDIOS: Record<string, { label: string; light: keyof typeof LIGHTS; backdrop: string; table: keyof typeof TABLES; paper: keyof typeof PAPERS; bright?: number; turn?: number }> = {
  white: { label: 'Seamless white', light: 'studio', backdrop: '#f4f3f1', table: 'sweep', paper: 'sweep' },
  paper: { label: 'Warm paper', light: 'studio', backdrop: '#ece4d8', table: 'sweep', paper: 'sweep' },
  blinds: { label: 'Grey with blinds', light: 'window', backdrop: '#d8d8d6', table: 'sweep', paper: 'blinds', turn: -20 },
  velvet: { label: 'Black velvet', light: 'moody', backdrop: '#141416', table: 'sweep', paper: 'spot' },
  gallery: { label: 'Gallery daylight', light: 'window', backdrop: '#fafafa', table: 'sweep', paper: 'horizon' },
  saffron: { label: 'Saffron wall', light: 'studio', backdrop: '#e3a139', table: 'sweep', paper: 'sweep', bright: 1.05 },
  rose: { label: 'Rose wall', light: 'studio', backdrop: '#b4566b', table: 'sweep', paper: 'sweep', bright: 1.1 },
  terracotta: { label: 'Terracotta shelf', light: 'sun', backdrop: '#b0502e', table: 'plaster', paper: 'horizon' },
  sage: { label: 'Sage room', light: 'window', backdrop: '#b6c2aa', table: 'sweep', paper: 'horizon' },
  concrete: { label: 'Concrete', light: 'studio', backdrop: '#8e8b87', table: 'plaster', paper: 'horizon' },
  oak: { label: 'Oak table', light: 'window', backdrop: '#e6dccf', table: 'wood', paper: 'horizon' },
  stone: { label: 'Sunlit stone', light: 'sun', backdrop: '#e4d9c8', table: 'plaster', paper: 'blinds', turn: 25 },
  mirror: { label: 'Black mirror', light: 'moody', backdrop: '#121214', table: 'mirror', paper: 'spot' },
  gloss: { label: 'White gloss', light: 'studio', backdrop: '#f2f1ef', table: 'mirror', paper: 'sweep' },
  night: { label: 'Night lamp', light: 'lit', backdrop: '#24242a', table: 'sweep', paper: 'spot' },
}
const FINISH_OF: Partial<Record<string, string>> = { PETG: 'clear', PETGClear: 'clear', PETGCF: 'matte', Matte: 'matte', Stone: 'matte', Wood: 'matte', Silk: 'silk', TriSilk: 'silk', Rainbow: 'silk', Metallic: 'silk', Starlight: 'sparkle' }
export const freshLook = (material = 'PLA') => ({
  finish: (FINISH_OF[material] ?? 'basic') as keyof typeof FINISHES, light: 'studio' as keyof typeof LIGHTS, table: 'sweep' as keyof typeof TABLES, frame: 'square' as keyof typeof FRAMES,
  size: 2160 as keyof typeof SIZES, backdrop: '#f4f3f1', flaws: 0.5, bright: 1, turn: 0, blur: 0.2, shadow: true,
  studio: 'white', paper: 'sweep' as keyof typeof PAPERS, quality: 'standard' as keyof typeof QUALITY, shots: SHOTS.map(s => ({ ...s })), at: 0,
})
export type Look = ReturnType<typeof freshLook>

/** Light samples per picture: more is smoother light and softer shadows, and slower. */
export const QUALITY = { draft: { label: 'Draft', n: 48 }, standard: { label: 'Standard', n: 96 }, high: { label: 'High', n: 256 }, ultra: { label: 'Ultra', n: 512 } }
/** Light samples and longest side of the draft. */
const DRAFT = 24, DRAFT_SIDE = 900
const frac = (x: number) => x - Math.floor(x), GOLD = 0.618034
/** soft: how wide its shadow on the table spreads with distance. 0 casts none there: only the main lamp and the sky do, so the piece has one shadow. */
interface Ray { dir: THREE.Vector3; color: THREE.Vector3; soft: number }
/** The lamps and the sky as single rays, mixed so that any first few already look like the whole. Directions are turned to the camera later. */
export function rays({ light, turn, backdrop, quality }: Look) {
  const SAMPLES = QUALITY[quality].n
  const L = LIGHTS[light], floor = new THREE.Color(backdrop), lum = (c: number[]) => c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1
  // the last two are the sky, and what the table throws back up
  const under = [floor.r, floor.g, floor.b].map((f, i) => f * (0.3 * L.sky[i] + 0.12 * L.lamps.reduce((a, l) => a + l.power * l.color[i], 0)) + 0.02)
  const sources = [...L.lamps.map(l => ({ l, color: l.color.map(c => c * l.power), up: 0 })), { l: null, color: L.sky.map(x => x * 2), up: 1 }, { l: null, color: under.map(x => x * 2), up: -1 }]
  const share = sources.map(s => 0.35 + lum(s.color)), all = share.reduce((a, b) => a + b), used = sources.map(() => 0)
  const out: Ray[] = [], who: number[] = []
  for (let i = 0; i < SAMPLES; i++) { // whichever source is furthest behind its share goes next
    let k = 0; sources.forEach((_, q) => { if (((i + 1) * share[q]) / all - used[q] > ((i + 1) * share[k]) / all - used[k]) k = q })
    const { l, color, up } = sources[k], n = ++used[k], a = frac(n * 0.754878 + 0.3), b = frac(n * 0.56984 + 0.5), dir = new THREE.Vector3()
    if (l) {
      const t = ((l.from[0] + turn - 90) * Math.PI) / 180, e = (l.from[1] * Math.PI) / 180, r = l.size * Math.sqrt(a), w = b * Math.PI * 2
      dir.set(Math.cos(t) * Math.cos(e), Math.sin(t) * Math.cos(e), Math.sin(e))
      const side = new THREE.Vector3(-Math.sin(t), Math.cos(t), 0), over = dir.clone().cross(side)
      dir.addScaledVector(side, r * Math.cos(w)).addScaledVector(over, r * Math.sin(w)).normalize()
    } else { const z = 0.02 + 0.98 * a, w = b * Math.PI * 2, r = Math.sqrt(1 - z * z); dir.set(r * Math.cos(w), r * Math.sin(w), z * up) }
    out.push({ dir, color: new THREE.Vector3(...color), soft: l ? (k ? 0 : l.size) : up > 0 ? 0.6 : 0 }); who.push(k)
  }
  out.forEach((o, i) => o.color.divideScalar(used[who[i]] / SAMPLES))
  return out
}

const noise = /* glsl */ `
uint mixed(uvec3 q) { q = q * 1664525u + 1013904223u; q.x += q.y * q.z; q.y += q.z * q.x; q.z += q.x * q.y; q ^= q >> 16u; q.x += q.y * q.z; return q.x; }
float hash(vec3 p) { return float(mixed(uvec3(ivec3(floor(p)) + 40000)) >> 8u) / 16777216.; }
float wave(vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z) * 2. - 1.; }
`
const vert = /* glsl */ `${noise}
uniform vec2 size; uniform float extra; uniform float flaws;
uniform bool real; uniform float ground; in vec3 before; in vec3 a; in vec3 b; in vec3 after; in vec4 ma; in vec4 mb;
#ifdef MIRROR
vec3 M(vec3 p) { return vec3(p.xy, 2. * ground - p.z); }
#else
vec3 M(vec3 p) { return p; }
#endif
out vec3 vDir; flat out int slot; out vec3 mid; out vec3 spot; out vec2 half_;
// no layer lands exactly on the last: the frame shakes a little, and each layer sits a hair to one side
vec3 shaken(vec3 p) { float z = p.z / size.y; vec3 q = vec3(p.xy * .05, z * .93), s = vec3(p.xy * .42, z);
  return p + flaws * vec3(vec2(wave(q), wave(q + 71.)) * .08 + vec2(wave(s), wave(s + 37.)) * .035, 0.); }
// the plastic comes out a little unevenly, and now and then leaves a small blob
float swell(vec3 p) { vec3 q = vec3(p.xy, p.z / size.y); return 1. + flaws * (.13 * wave(q * vec3(.3, .3, 1.)) + .5 * smoothstep(.7, .95, wave(q * vec3(.55, .55, 1.) + 11.))); }
void main() {
  int tone = int(ma.z + .5); slot = tone & 255; vec3 A = M(a), B = M(b); float len = distance(A, B);
  if (ma.y > 65534.5) { gl_Position = vec4(2., 2., 2., 1.); return; }
  if (slot > 3) { gl_Position = vec4(2., 2., 2., 1.); return; } // the nozzle wipes and pulls back before it moves without printing, so no hairs
  vec3 dir = len > 1e-5 ? (B - A) / len : vec3(1., 0., 0.); mid = mix(A, B, position.y);
  // both lines that meet at a point end across the same line there, so a bend has no corners
  vec3 other = position.y < .5 ? A - M(before) : M(after) - B; float ol = length(other); bool bent = real && ol > 1e-5 && dot(other, dir) > .2 * ol && ol < 9.;
  if (bent) dir = normalize(dir + other / ol); vDir = dir;
  // the simulation says how thick the thread is here
  vec2 fat = real ? mix(vec2(floor(ma.x / 256.), mod(ma.x, 256.)), vec2(floor(mb.x / 256.), mod(mb.x, 256.)), position.y) / 64. : vec2(1.);
  float wide = 1. + extra * mix(ma.w, mb.w, position.y) / 65535.;
#ifndef SHADE
  wide *= swell(mid); mid = shaken(mid); // too small to change a shadow
#endif
  float less = mix(float(tone >> 8), float(int(mb.z + .5) >> 8), position.y) / 200.; mid.z += .5 * size.y * less; fat *= step(less, .94) * vec2(1., 1. - less); // a line thinner than its layer
  half_ = size * .5 * vec2(wide, 1.3) * fat; // each layer melts a little into the last
  vec3 view = isOrthographic ? vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : normalize(cameraPosition - mid);
  // the line as the camera sees it: a stretch that runs towards the camera is short on screen, so it grows into the round end of the bead instead of vanishing
  vec3 s1 = dir - view * dot(dir, view); float pl = length(s1);
  s1 = pl > 1e-3 ? s1 / pl : normalize(abs(view.z) < .9 ? cross(view, vec3(0., 0., 1.)) : cross(view, vec3(1., 0., 0.)));
  vec3 e = normalize(cross(s1, view)); float end = position.y * 2. - 1.;
  mid += dir * end * half_.y * (bent ? .04 : .7) + s1 * end * length(vec2(length(s1.xy) * half_.x, s1.z * half_.y)) * (1. - pl);
  spot = mid + e * position.x * length(vec2(length(e.xy) * half_.x, e.z * half_.y)) * 1.02;
  gl_Position = projectionMatrix * viewMatrix * vec4(spot, 1.);
}`
/** A solid model from Stlnex: smooth faces, on which the light shows the layers a slicer will print. */
const solid_ = /* glsl */ `
uniform float ground; in float tone; out vec3 out_; out vec3 spot; flat out int slot;
void main() {
  slot = int(tone + .5); vec3 p = position; out_ = normal;
#ifdef MIRROR
  p.z = 2. * ground - p.z; out_.z = -out_.z;
#endif
  spot = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`
const light = /* glsl */ `
uniform highp sampler2D dark; uniform mat4 toLamp; uniform float depth; uniform vec3 lamp; uniform vec3 power; uniform vec4 bulb; uniform float slack, veil; // slack = what a coarse shadow map cannot tell apart, veil = how much of the light a shadow takes
/** How many millimetres of the piece lie between here and the lamp. */
float behind(vec3 p, vec2 off) { vec4 q = toLamp * vec4(p, 1.); vec2 uv = q.xy * .5 + .5 + off; if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) return -1.; float z = texture(dark, uv).r; return z > .99999 ? -1. : (q.z * .5 + .5 - z) * depth; }
`
const frag = /* glsl */ `
precision highp float; precision highp int;${noise}${light}
uniform mat4 projectionMatrix; uniform vec3 colors[4]; uniform float flaws, rough, tint, gleam, clear, sparkle, fill, ground, mirror; uniform vec2 size; uniform vec3 room;
flat in int slot; in vec3 spot;
#ifdef MESH
in vec3 out_;
#else
in vec3 vDir; in vec3 mid; in vec2 half_;
#endif
out vec4 color;
void main() {
#ifdef MESH
  // the face, with a rounded bead for every layer; flat tops have none, and from far off they melt together
  vec3 V = normalize(cameraPosition - spot), H = normalize(out_), hit = spot; float flat_ = length(H.xy), layer_ = hit.z / size.y, far_ = smoothstep(.6, 1.4, fwidth(layer_));
  vec3 along = flat_ > 1e-3 ? vec3(-H.y, H.x, 0.) / flat_ : vec3(1., 0., 0.), U = cross(H, along); vec2 half_ = size * vec2(.5, .65);
  float bead = (fract(layer_) * 2. - 1.) / 1.3 * flat_; vec2 q = vec2(sqrt(1. - bead * bead), bead);
  vec3 n = normalize(mix(normalize(H * q.x / half_.x + U * q.y / half_.y), H, far_)); q.y = mix(q.y, .42 * flat_, far_);
#else
  // where this ray meets the rounded bead
  vec3 along = normalize(vDir);
  vec3 V = normalize(cameraPosition - spot), H = cross(vec3(0., 0., 1.), along); float hl = length(H); H = hl > 1e-3 ? H / hl : vec3(1., 0., 0.); vec3 U = cross(along, H);
  vec3 o = spot - mid; vec2 O = vec2(dot(o, H), dot(o, U)) / half_, D = vec2(dot(V, H), dot(V, U)) / half_;
  float A = dot(D, D), B = dot(O, D), C = dot(O, O) - 1., disc = B * B - A * C;
  // seen along its length the ray never leaves the bead: it meets the round end where it is
  if (A < 1e-4 ? C > 0. : disc < 0.) discard;
  float t = A < 1e-4 ? 0. : (-B + sqrt(disc)) / A;
  vec2 q = O + D * t; vec3 hit = spot + V * clamp(t, -2., 2.), n = normalize(H * q.x / half_.x + U * q.y / half_.y);
  vec4 clip = projectionMatrix * viewMatrix * vec4(hit, 1.); gl_FragDepth = clip.z / clip.w * .5 + .5;
#endif
#ifdef MIRROR
  vec3 Lp = vec3(lamp.xy, -lamp.z), at = vec3(hit.xy, 2. * ground - hit.z); // lit as the real piece is, seen in the floor
#else
  vec3 Lp = lamp, at = hit;
#endif

  // the nozzle drags fine lines along the bead, and cooling leaves some stretches duller than others
  float round_ = atan(q.y, q.x), layer = hit.z / size.y;
  float drag = wave(vec3(round_ * 5.5, dot(hit.xy, vec2(.13, .11)) , layer * .7)), grain = wave(hit * 14.), patch_ = wave(vec3(hit.xy * .09, layer * .8));
  n = normalize(n + flaws * (U * drag * .16 + H * grain * .05 + along * wave(hit * vec3(3.1, 3.1, 5.)) * .07));
  float rg = clamp(rough * (1. + flaws * (.45 * patch_ + .2 * grain)), .12, 1.);
  vec3 c = colors[slot] * (1. + flaws * .05 * patch_), deep = pow(c, vec3(1.35));

  float nl = dot(n, Lp), d = behind(at, vec2(0.)), open = d < slack ? 1. : exp(-(d - slack) / clear) * .55;
  float wrap = max(0., (nl + .12) / 1.12); // light creeps a little way round inside the plastic
  vec3 E = power * wrap * open, lit = mix(c, deep, d < slack ? 0. : 1.) * E * (1. - tint * .55);
  lit += deep * power * max(-nl, 0.) * exp(-max(d, half_.y * 1.6) / clear) * .8; // and through a thin wall from behind
  vec3 h = normalize(Lp + V); float nh = max(dot(n, h), 0.), nv = max(dot(n, V), .02), a2 = rg * rg; a2 *= a2;
  float den = nh * nh * (a2 - 1.) + 1., ggx = a2 / (3.1416 * den * den), l0 = max(nl, 0.), k = rg * rg * .5, vis = .25 / ((nv * (1. - k) + k) * (l0 * (1. - k) + k));
  vec3 f0 = mix(vec3(.045), c * .9 + .06, tint), F = f0 + (1. - f0) * pow(1. - max(dot(h, V), 0.), 5.);
  vec3 shine = F * min(ggx * vis, 14.) * l0 * gleam * 3.1416;
  if (sparkle > 0.) { vec3 g = floor(hit * 5.); float s = hash(g); if (s > .86) { vec3 m = normalize(n + (vec3(hash(g + 7.), hash(g + 19.), hash(g + 43.)) - .5) * 1.7); shine += (colors[slot] * .5 + .5) * pow(max(dot(m, h), 0.), 60.) * 5.; } }
  lit += shine * power * (d < slack ? 1. : 0.);
  // where one bead tucks under the next, little light gets in: the fine dark lines that show every layer up close
  float tuck = smoothstep(.35, 1., abs(q.y)), seam = 1. - .62 * tuck * tuck;
  lit *= mix(1., seam, .7);
  lit += c * (.35 + .65 * c) * fill * (.75 + .25 * n.z) * seam * seam; // light that has bounced around between the walls
  // the room is seen mirrored in the plastic, faintly head on and strongly at a glance: this is what shows the form of a dark piece
  vec3 face = H * sign(dot(H, V) + 1e-4), nr = normalize(n + face * 1.4), R = reflect(-V, nr); float up_ = mix(R.z, nr.z, rg * .7), side = dot(R, normalize(vec3(-.67, -.3, .55))), Fe = .045 + .955 * pow(1. - nv, 5.);
  lit += mix(f0, vec3(1.), Fe) * room * (.22 + .78 * smoothstep(-.35, .65, up_) + 2.4 * smoothstep(.55, .95, side)) * (1. - .6 * rg) * seam * (d < slack ? 1. : .4); // and the big lamp on the left, as a soft window
  if (bulb.w > 0.) { // a bulb inside: lines glow where they are thin, and brightest in the grooves between them
    vec3 to = bulb.xyz - hit; float far = length(to), near = dot(n, normalize(to)); vec3 warm = vec3(1., .72, .42) * bulb.w * 235. / (far + 45.);
    lit += near > 0. ? c * warm * near * 1.5 : pow(c, vec3(.8)) * mix(vec3(1.), c, .5) * warm * (.32 + .75 * pow(abs(q.y), 3.)) * mix(.55, 1., -near) * (1. + flaws * .16 * patch_);
  }
  // a dark piece gets white cards close round it, as a photographer would, so its form reads instead of sinking into black
  lit *= 1. + 1.8 * (1. - smoothstep(.015, .25, dot(colors[slot], vec3(.3, .6, .1))));
#ifdef MIRROR
  float seen_ = mirror * exp(-(ground - hit.z) / 45.); color = vec4(min(lit, vec3(9.)) * seen_, seen_); // fades as it goes deeper
#else
  color = vec4(min(lit, vec3(9.)), 1.);
#endif
}`
const plane = /* glsl */ `out vec3 at; void main() { at = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.); }`
// a plain table only darkens what is behind it, so its shadow also works without a background
const ground = /* glsl */ `
precision highp float; precision highp int;${noise}${light}
uniform float even, reach, seed, soft, span; // span = width of the shadow map in mm
uniform int table; uniform vec3 back; uniform bool shadow; in vec3 at; out vec4 color;
vec2 ring_(int i, float n, float turn) { float a = float(i) * 2.39996 + turn; return vec2(cos(a), sin(a)) * sqrt((float(i) + .5) / n); }
// sharp where the piece touches the table, wider the further away what blocks the light is
float lightAt(float turn) {
  if (soft <= 0.) return 1.;
  float sum = 0., n = 0., wide = min(soft * depth * .5, span * .25), clear_ = 0.;
  for (int i = 0; i < 16; i++) { vec2 o = ring_(i, 16., turn) * wide; float d = behind(at, o / span); if (d > slack && length(o) <= soft * d + slack) { sum += d; n++; } }
  if (n < .5) return 1.;
  wide = max(soft * sum / n, slack);
  for (int i = 0; i < 24; i++) clear_ += behind(at, ring_(i, 24., turn + 1.) * wide / span) < slack ? 1. : 0.;
  return clear_ / 24.;
}
void main() {
  float r = length(at.xy) / reach, w = hash(vec3(gl_FragCoord.xy, seed)) * 6.2832;
  vec3 n = vec3(0., 0., 1.), c = back; float shine = 0.;
  if (table == 1) { float b = wave(at * .05) * .6 + wave(at * .16) * .3 + wave(at * .9) * .14; n = normalize(vec3(wave(at * .3) * .05 + wave(at * 1.7) * .05, wave(at.yxz * .3) * .05 + wave(at.yxz * 1.7) * .05, 1.)); c = back * (.93 + .09 * b) - .05 * smoothstep(.78, .9, wave(at * .7)); }
  if (table == 2) { float board = floor(at.y / 95. + .4), x = at.x + board * 317., y = at.y + wave(vec3(x * .007, board, 3.)) * 7.;
    float ring = wave(vec3(x * .006, y * .3, board)), fine = wave(vec3(x * .05, y * 2.4, board)); vec3 k = mix(vec3(.42, .24, .12), vec3(.56, .35, .19), smoothstep(-.8, .8, ring + .3 * wave(vec3(x * .01, y * .4, 5.))));
    float gap = abs(fract(at.y / 95. + .4) - .5); c = k * (.9 + .13 * fine + .1 * (hash(vec3(board, 1., 1.)) - .5)) * mix(.3, 1., smoothstep(0., .006, .5 - gap)); n = normalize(vec3(0., fine * .05, 1.)); shine = .5; }
  if (table == 3) { float g = wave(at * 2.6) * .6 + wave(at * 5.5) * .4; n = normalize(vec3(g * .32, wave(at.yxz * 2.6 + 5.) * .32, 1.)); vec2 l = abs(fract(at.xy / 25. + .5) - .5) * 25.; c = mix(vec3(.1, .083, .058), vec3(.26, .2, .125), .5 + .5 * g); c = mix(c, vec3(.5, .45, .36), .3 * (1. - smoothstep(.12, .3, min(l.x, l.y)))); shine = 1.; }
  if (table == 4) { c = back * .55; shine = .9; }
  float open = 1. - veil * (1. - lightAt(w)), lift = max(lamp.z, 0.) * even; // even = how much one sample counts
  float seen = dot(power, vec3(.3, .6, .1)) * lift * open, fade = table == 0 ? 0. : 1. - smoothstep(1.5, 4.2, r);
  vec3 lit = c * power * max(dot(n, lamp), 0.) * step(0., lamp.z) * even * open;
  if (shine > 0. && lamp.z > 0.) lit += power * even * open * shine * .05 * pow(max(dot(n, normalize(lamp + normalize(cameraPosition - at))), 0.), 24.) * 4.;
  vec3 glow = bulb.w * vec3(1., .66, .36) * mix(back, c, fade) * .5 / (1. + 3. * r * r);
  float hide = shadow || fade > 0. ? 1. - seen : 0.;
  color = vec4(lit * fade + (shadow || fade > 0. ? glow : vec3(0.)), mix(hide, 1., fade));
}`
const pane = /* glsl */ `
precision highp float; uniform vec3 power, lamp, sky; in vec3 at; out vec4 color;
void main() {
  vec3 V = normalize(cameraPosition - at), n = normalize(cross(dFdx(at), dFdy(at))); if (dot(n, V) < 0.) n = -n;
  float f = .05 + .95 * pow(1. - dot(n, V), 4.), s = pow(max(dot(n, normalize(lamp + V)), 0.), 500.);
  color = vec4(sky * f * .8 + power * s * 1.6 + vec3(.01, .02, .018), f * .55 + .05);
}`
const flat_ = /* glsl */ `out vec2 uv_; void main() { uv_ = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`
const finish = /* glsl */ `
precision highp float; precision highp int;${noise}
uniform sampler2D sum; uniform vec3 scale; uniform float bright, halo, aspect; uniform vec3 back; uniform bool clear_, flip; uniform int paper; in vec2 uv_; out vec4 color;
vec3 film(vec3 c) { // keeps filament colours true and only rolls off the brightest spots
  float x = min(c.r, min(c.g, c.b)), o = x < .08 ? x - 6.25 * x * x : .04; c -= o; float p = max(c.r, max(c.g, c.b)); if (p < .76) return c;
  float d = .24, q = 1. - d * d / (p + d - .76); c *= q / p; return mix(c, vec3(q), 1. - 1. / (.15 * (p - q) + 1.)); }
void main() {
  vec2 uv = flip ? vec2(uv_.x, 1. - uv_.y) : uv_; vec4 s = texture(sum, uv) * vec4(scale, scale.g);
  if (halo > 0.) { vec3 g = vec3(0.); float t = hash(vec3(gl_FragCoord.xy, 1.)) * 6.28; for (int i = 0; i < 40; i++) { float r = (float(i) + .5) / 40., a = float(i) * 2.4 + t; g += max(texture(sum, uv + vec2(cos(a), sin(a) * aspect) * r * r * .13).rgb * scale - .7, 0.) * (1. - r); } s.rgb += g * halo * .035; }
  float a = clamp(s.a, 0., 1.); vec3 c = a > .001 ? film(s.rgb * bright / a) * a : s.rgb * bright;
  if (clear_) { color = vec4(a > .001 ? pow(clamp(c / a, 0., 1.), vec3(1. / 2.2)) : vec3(0.), a); return; }
  vec2 m = uv - vec2(.42, .62); vec3 b = back * mix(1.05, .74, smoothstep(.1, 1.05, length(m * vec2(1., .85)))) * mix(1., .42, halo);
  float wall = smoothstep(.3, .46, uv.y); // where the table meets the wall, softly
  if (paper == 1) b *= mix(1.06, .86, wall);
  if (paper == 2) b *= mix(1.04, .9, wall) * (1. - .2 * wall * smoothstep(-.35, .35, sin((uv.y * 34. + uv.x * 3.) * 3.1416)) * smoothstep(.25, .9, 1. - abs(uv.x - .5)));
  if (paper == 3) b *= mix(1.9, .3, smoothstep(.04, .62, length((uv - vec2(.5, .55)) * vec2(aspect, 1.) * vec2(.8, 1.))));
  c = pow(clamp(c + b * (1. - a), 0., 1.), vec3(1. / 2.2)); // a trace of grain hides the steps in smooth backgrounds
  color = vec4(c + (hash(vec3(gl_FragCoord.xy, 5.)) - .5) * .012, 1.);
}`

const half = (w: number, h: number, depthBuffer: boolean) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter })
/** What one picture needs: the latest sample, and the sum of all so far. */
class Film {
  now: THREE.WebGLRenderTarget; sum: THREE.WebGLRenderTarget; n = 0; w: number; h: number
  constructor(w: number, h: number) { this.w = w; this.h = h; this.now = half(w, h, true); this.sum = half(w, h, false) }
  size(w: number, h: number) { if (w === this.w && h === this.h) return; this.w = w; this.h = h; this.now.setSize(w, h); this.sum.setSize(w, h); this.n = 0 }
  dispose() { this.now.dispose(); this.sum.dispose() }
}

export class Studio {
  look = freshLook()
  private scene = new THREE.Scene(); private shade = new THREE.Scene(); private sheet = new THREE.Scene()
  private sun = new THREE.OrthographicCamera(); private flat = new THREE.OrthographicCamera(); private eye = new THREE.PerspectiveCamera()
  private dark: THREE.WebGLRenderTarget; private film = new Film(1, 1)
  private bead: THREE.ShaderMaterial; private seen: THREE.ShaderMaterial; private mirrored?: THREE.Mesh; private cast: THREE.ShaderMaterial; private floor: THREE.ShaderMaterial; private glass: THREE.ShaderMaterial; private add: THREE.ShaderMaterial; private out: THREE.ShaderMaterial
  private table: THREE.Mesh; private page: THREE.Mesh; private lines?: THREE.Mesh; private caster?: THREE.Mesh; private panes: THREE.Mesh[]
  private samples = rays(this.look); private weigh: number[] = []; private box = { height: 100, reach: 60, z: 0 }
  private side: number; private drafted = 0; private detail = 1; private sent = 0; private fence: WebGLSync | null = null; private busy = false; private halt = false
  /** Marks the work sent so far, and tells whether the graphics card has finished it. */
  private mark() { const g = this.gl.getContext() as WebGL2RenderingContext; const f = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0); g.flush(); return f }
  private ready(f: WebGLSync | null) { const g = this.gl.getContext() as WebGL2RenderingContext; if (f && g.clientWaitSync(f, 0, 0) === g.TIMEOUT_EXPIRED) return false; if (f) g.deleteSync(f); return true }

  private gl: THREE.WebGLRenderer; private source: THREE.Mesh[]

  /** mesh: the piece is a solid model with a filament number `tone` at each point, not a printed path. */
  constructor(gl: THREE.WebGLRenderer, shared: Record<string, THREE.IUniform>, glass: THREE.Mesh[] = [], mesh = false) {
    this.gl = gl; this.source = glass
    if (!gl.extensions.has('EXT_color_buffer_float') && !gl.extensions.has('EXT_color_buffer_half_float')) throw new Error('This browser cannot make realistic pictures. Try a newer one.')
    const side = this.side = matchMedia('(pointer:coarse)').matches ? 2048 : 4096
    this.dark = new THREE.WebGLRenderTarget(side, side, { depthTexture: new THREE.DepthTexture(side, side, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
    const v = (value: any) => ({ value }), lamp = { dark: v(this.dark.depthTexture), toLamp: v(new THREE.Matrix4()), depth: v(1), lamp: v(new THREE.Vector3()), power: v(new THREE.Vector3()), bulb: v(new THREE.Vector4()), slack: v(0.12), veil: v(1) }
    const { size, extra, colors } = shared, real = v(false), mat = (vertexShader: string, fragmentShader: string, uniforms: any, more: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms, side: THREE.DoubleSide, ...more })
    const flaws = v(0.5), shape = mesh ? solid_ : vert, kind: Record<string, number> = mesh ? { MESH: 1 } : {}
    this.bead = mat(shape, frag, { ...lamp, size, extra, colors, flaws, real, rough: v(0.4), tint: v(0), gleam: v(1), clear: v(0.4), sparkle: v(0), fill: v(0), ground: v(0), mirror: v(0), room: { value: new THREE.Vector3() } }, { defines: kind })
    this.seen = mat(shape, frag, this.bead.uniforms, { defines: { ...kind, MIRROR: 1 }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, transparent: true, depthWrite: false })
    this.cast = mat(shape, 'precision highp float; out vec4 color; void main() { color = vec4(1.); }', { size, extra, flaws, real, ground: v(0) }, { defines: { SHADE: 1 } })
    this.floor = mat(plane, ground, { ...lamp, even: v(1), reach: v(60), seed: v(0), soft: v(0), span: v(1), table: v(0), back: v(new THREE.Color()), shadow: v(true) })
    const over = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, transparent: true, depthWrite: false }
    this.glass = mat(plane, pane, { power: lamp.power, lamp: lamp.lamp, sky: v(new THREE.Vector3()) }, over)
    this.add = mat(flat_, 'precision highp float; uniform sampler2D now; in vec2 uv_; out vec4 color; void main() { color = texture(now, uv_); }', { now: v(null) }, { ...over, blendDst: THREE.OneFactor, depthTest: false })
    this.out = mat(flat_, finish, { sum: v(null), scale: v(new THREE.Vector3()), bright: v(1), halo: v(0), aspect: v(1), back: v(new THREE.Color()), clear_: v(false), flip: v(false), paper: v(0) }, { depthTest: false, depthWrite: false })
    this.table = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.floor); this.page = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.add); this.page.frustumCulled = false
    this.panes = glass.map(() => { const m = new THREE.Mesh(new THREE.BufferGeometry(), this.glass); m.frustumCulled = false; return m })
    this.scene.add(this.table, ...this.panes); this.sheet.add(this.page)
    this.scene.matrixWorldAutoUpdate = true; this.set(this.look)
  }

  /** Puts the piece on the table, which lies at z = floor. real: a path as its plastic settles. */
  setPiece(g: THREE.BufferGeometry, height: number, reach: number, floor: number, real = false) {
    this.bead.uniforms.real.value = real
    if (this.lines) { this.scene.remove(this.lines, this.mirrored!); this.shade.remove(this.caster!) }
    this.lines = new THREE.Mesh(g, this.bead); this.caster = new THREE.Mesh(g, this.cast); this.lines.frustumCulled = this.caster.frustumCulled = false
    this.mirrored = new THREE.Mesh(g, this.seen); this.mirrored.frustumCulled = false; this.mirrored.renderOrder = 2
    this.scene.add(this.lines, this.mirrored); this.shade.add(this.caster); this.bead.uniforms.ground.value = floor
    this.box = { height, reach, z: floor }; this.table.position.z = floor; this.table.scale.setScalar(reach * 60); this.floor.uniforms.reach.value = reach
    this.set(this.look)
  }
  set(look: Look) {
    this.look = look; this.samples = rays(look)
    const f = FINISHES[look.finish], L = LIGHTS[look.light], b = this.bead.uniforms, g = this.floor.uniforms, o = this.out.uniforms
    for (const k of ['rough', 'tint', 'gleam', 'clear', 'sparkle'] as const) b[k].value = f[k]
    b.flaws.value = look.flaws * 2
    const shiny = look.table === 'mirror'; b.mirror.value = shiny ? 0.5 : 0; this.floor.depthWrite = !shiny
    g.table.value = Object.keys(TABLES).indexOf(look.table); g.shadow.value = look.shadow; g.back.value.set(look.backdrop); o.back.value.set(look.backdrop)
    o.bright.value = look.bright * 0.58; o.paper.value = Object.keys(PAPERS).indexOf(look.paper); o.halo.value = L.glow; this.glass.uniforms.sky.value.set(...L.sky)
    // the first few samples are weighed against the whole, so the picture never flickers while it settles
    let sum = 0; this.weigh = this.samples.map(s => sum += (0.3 * s.color.x + 0.6 * s.color.y + 0.1 * s.color.z) * (0.25 + Math.max(0, s.dir.z)))
    b.fill.value = 0.16 * (L.sky[1] * 0.8 + L.lamps.reduce((a, l) => a + l.power, 0) * 0.3)
    const wall = new THREE.Color(look.backdrop); b.room.value.set(wall.r, wall.g, wall.b).multiplyScalar(b.fill.value * 2.2 + 0.05)
    this.drafted = 0
  }

  /** All the light in one go, for a scene that is moving: the main lamp with its shadow, and the rest as an even glow. */
  private draft(cam: THREE.PerspectiveCamera) {
    const { lamps: [key, ...more], sky } = LIGHTS[this.look.light], lum = (c: number[]) => c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1, own = lum(key.color) * key.power
    const t = ((key.from[0] + this.look.turn - 90) * Math.PI) / 180, e = (key.from[1] * Math.PI) / 180, dir = new THREE.Vector3(Math.cos(t) * Math.cos(e), Math.sin(t) * Math.cos(e), Math.sin(e))
    const soft = lum(sky) + more.reduce((a, l) => a + lum(l.color) * l.power * 0.35, 0), up = own * dir.z, { fill, veil } = { fill: this.bead.uniforms.fill, veil: this.floor.uniforms.veil }, was = fill.value
    fill.value = was + soft; veil.value = (0.7 * up) / (up + soft)
    this.film.n = 0; this.sample(cam, this.film, true, { dir, color: new THREE.Vector3(...key.color).multiplyScalar(key.power), soft: key.size }, 1 / up); this.film.n = 0
    fill.value = was; veil.value = 1
    this.develop(this.film, null, true, false, 1)
  }
  private sample(cam: THREE.PerspectiveCamera, film: Film, solid: boolean, s = this.samples[film.n], share = 0) {
    const { gl, eye, sun, box } = this, i = film.n, target = new THREE.Vector3(0, 0, box.height / 2), far = cam.position.distanceTo(target)
    // light: turned with the camera, and its shadows drawn only as wide as the camera sees
    const spin = Math.atan2(cam.position.x, -cam.position.y), dir = s.dir.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), spin)
    const whole = Math.hypot(box.reach, box.height / 2) * 1.04, ahead = cam.getWorldDirection(new THREE.Vector3()), centre = cam.position.clone().addScaledVector(ahead, ahead.dot(target.clone().sub(cam.position)))
    const sees = far * Math.tan((cam.fov * Math.PI) / 360) * Math.max(1, cam.aspect) * 1.7, close = sees < whole * 0.7, r = close ? sees : whole, aim = close ? centre : target
    sun.left = sun.bottom = -r; sun.right = sun.top = r; sun.near = 0; sun.far = whole * 4; sun.position.copy(aim).addScaledVector(dir, whole * 2); sun.up.set(0, Math.abs(dir.z) > 0.95 ? 1 : 0, Math.abs(dir.z) > 0.95 ? 0 : 1); sun.lookAt(aim); sun.updateProjectionMatrix(); sun.updateMatrixWorld()
    const u = this.bead.uniforms; u.depth.value = sun.far; u.toLamp.value.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse); u.lamp.value.copy(dir); u.power.value.copy(s.color)
    u.slack.value = Math.max(0.12, (r * 3) / this.dark.width)
    const L = LIGHTS[this.look.light]; u.bulb.value.set(0, 0, box.height * 0.45, L.glow)
    const even = this.samples.reduce((a, q) => a + (0.3 * q.color.x + 0.6 * q.color.y + 0.1 * q.color.z) * Math.max(0, q.dir.z), 0); this.floor.uniforms.even.value = share || this.samples.length / even; this.floor.uniforms.seed.value = i; this.floor.uniforms.soft.value = s.soft; this.floor.uniforms.span.value = r * 2
    gl.setClearColor(0, 0); gl.setRenderTarget(this.dark); gl.clear(); gl.render(this.shade, sun)
    // camera: moved inside its lens for depth of field, and inside the pixel for smooth edges
    eye.copy(cam); eye.clearViewOffset(); eye.near = Math.max(1, far - whole * 2); eye.far = far + box.reach * 60; eye.updateProjectionMatrix()
    const P = eye.projectionMatrix.elements, w = (i + 0.5) * GOLD * Math.PI * 2 * 1.618034, lens = Math.sqrt(frac((i + 0.5) * GOLD)) * this.look.blur ** 2 * far * 0.03, dx = Math.cos(w) * lens, dy = Math.sin(w) * lens, sharp = Math.max(eye.near, far - box.reach * 0.75)
    P[8] += ((frac(i * 0.754878) - 0.5) * 2.6) / film.w - (P[0] * dx) / sharp; P[9] += ((frac(i * 0.56984) - 0.5) * 2.6) / film.h - (P[5] * dy) / sharp
    eye.position.add(new THREE.Vector3(dx, dy, 0).applyQuaternion(eye.quaternion)); eye.updateMatrixWorld()
    this.floor.uniforms.table.value = solid ? Object.keys(TABLES).indexOf(this.look.table) : 0
    if (this.mirrored) this.mirrored.visible = solid && this.look.table === 'mirror'
    this.panes.forEach((m, k) => { m.geometry = this.source[k].geometry; m.position.copy(this.source[k].parent!.position); m.visible = this.source[k].parent!.visible })
    gl.setRenderTarget(film.now); gl.clear(); gl.render(this.scene, eye)
    this.page.material = this.add; this.add.uniforms.now.value = film.now.texture
    const auto = gl.autoClear; gl.autoClear = false; gl.setRenderTarget(film.sum); if (!i) gl.clear(); gl.render(this.sheet, this.flat); gl.autoClear = auto; film.n++
  }
  private develop(film: Film, to: THREE.WebGLRenderTarget | null, solid: boolean, flip: boolean, scale = 0) {
    const o = this.out.uniforms, n = film.n, all = this.weigh[this.samples.length - 1]; o.sum.value = film.sum.texture; o.aspect.value = film.w / film.h; o.clear_.value = !solid; o.flip.value = flip
    o.scale.value.setScalar(scale || all / (this.weigh[n - 1] * this.samples.length))
    this.page.material = this.out; this.gl.setRenderTarget(to); this.gl.render(this.sheet, this.flat); this.gl.setRenderTarget(null)
  }
  /** One screen frame of the scene being set up: a small, quick draft that never does more than one light sample at a time, and rests when it is good enough to judge. */
  frame(cam: THREE.PerspectiveCamera, moved: boolean) {
    if (this.busy || !this.lines) return
    if (moved) this.drafted = 0
    if ((this.drafted && this.film.n >= DRAFT) || !this.ready(this.fence)) return // still busy with the last one, so the page stays quick
    this.fence = null; const now = performance.now()
    if (!this.drafted) {
      // a device that takes long over a draft gets a coarser one
      if (this.sent && now - this.sent > 45 && now - this.sent < 1000) this.detail = Math.max(0.5, this.detail * 0.85)
      const el = this.gl.domElement, k = Math.min(1, (DRAFT_SIDE * this.detail) / Math.max(el.width, el.height)); this.film.size(Math.round(el.width * k), Math.round(el.height * k))
      if (this.dark.width !== this.side / 2) this.dark.setSize(this.side / 2, this.side / 2)
      this.draft(cam); this.drafted = this.sent = now
    } else {
      this.sent = 0; if (now - this.drafted < 200) return
      this.sample(cam, this.film, true); if (this.film.n >= DRAFT / 2) this.develop(this.film, null, true, false)
    }
    this.fence = this.mark()
  }
  /** Gives up the picture being made. */
  stop() { this.halt = true }
  /** The finished picture as a PNG, its long side this many pixels, with or without its background. */
  async shoot(cam: THREE.PerspectiveCamera, long: number, solid: boolean, tell: (f: number) => void): Promise<Blob | null> {
    const side = Math.min(long, this.gl.capabilities.maxTextureSize), w = Math.round(cam.aspect >= 1 ? side : side * cam.aspect), h = Math.round(cam.aspect >= 1 ? side / cam.aspect : side)
    const film = new Film(w, h), out = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false }), still = cam.clone(); this.busy = true; this.halt = false
    this.film.size(1, 1); this.dark.setSize(this.side, this.side)
    try {
      let batch = 1
      while (film.n < this.samples.length) {
        const t = performance.now(); for (let k = 0; k < batch && film.n < this.samples.length; k++) this.sample(still, film, solid)
        this.gl.setRenderTarget(null); const f = this.mark(); do await new Promise(ok => setTimeout(ok)); while (!this.ready(f))
        if (this.gl.getContext().isContextLost()) throw new Error('The graphics ran out of memory, so the picture was not saved. Pick a smaller size.')
        if (this.halt) return null
        tell(film.n / this.samples.length); batch = performance.now() - t < 50 ? Math.min(16, batch * 2) : Math.max(1, batch >> 1)
      }
      this.develop(film, out, solid, true)
      const data = new Uint8ClampedArray(w * h * 4); await this.gl.readRenderTargetPixelsAsync(out, 0, 0, w, h, data as any)
      const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d')!.putImageData(new ImageData(data, w, h), 0, 0)
      return await new Promise<Blob>((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('This picture is too large for this device. Pick a smaller size.'))), 'image/png'))
    } finally { this.busy = false; this.drafted = 0; film.dispose(); out.dispose() }
  }
  /** Gives the graphics memory back until the next picture, so the rest of the app keeps it. */
  rest() { this.gl.setRenderTarget(null) /* the last sample may still be its target */; this.film.dispose(); this.film = new Film(1, 1); this.dark.dispose() }
  dispose() { this.film.dispose(); this.dark.depthTexture?.dispose(); this.dark.dispose(); for (const m of [this.bead, this.seen, this.cast, this.floor, this.glass, this.add, this.out]) m.dispose(); this.table.geometry.dispose(); this.page.geometry.dispose() }
}
