import * as THREE from 'three/webgpu'
import { wgslFn, texture, uniform, screenCoordinate } from 'three/tsl'
import { lib } from './light.js'
import { axes, SCENERY } from './splats.js'
import { Place, pak, gunzip, solid, stack, show, target, quad, black, LYING } from './room.js'
import { Solid, Floor } from './solid.js'

// A place out in the open: a scan of a real one, made of half a million soft coloured blobs (place/yard/pack.py). They are drawn and sorted together
// with whoever stands among them (splats.js). Here is what light they get, once for every picture, and what one can walk on and bump into.
//
// The scan has the light of its afternoon in it already. By day that is what one sees, and shadows are taken out of it; at night it is what things
// are painted with, and all the light comes from lamps.
const two = (raw, o, n, i) => raw[o + i] | (raw[o + n + i] << 8)
const S0 = -9.21034, S1 = 0.0478669 // how long a blob is, on a scale of 255 steps from a tenth of a millimetre to 20 metres

// small: on a phone only the 300,000 that matter most
export function blobs(raw, J, small) {
  const n = J.n, S = J.squeeze, u = new Uint16Array(n * 3), col = (k) => raw.subarray(6 * n + k * n, 7 * n + k * n), flag = col(11)
  for (let j = 0; j < 3; j++) for (let i = 0, p = 0; i < n; i++) u[i * 3 + j] = p = (p + two(raw, j * 2 * n, n, i)) & 65535
  // what can move comes last: a cone, then the disc of the switch stand
  const order = [], ends = []
  for (const part of [0, 1, 2]) { for (let i = 0; i < n; i++) if ((flag[i] & 3) === part && (!small || part || flag[i] & 8)) order.push(i); ends.push(order.length) }
  const m = order.length, H = Math.ceil(m / SCENERY), T = new Uint32Array(SCENERY * 2 * 4 * H), F = new Float32Array(T.buffer), pos = new Float32Array(m * 3), rad = new Float32Array(m), [a, b, c, q0, q1, q2, q3, al, r, g, bl] = Array.from({ length: 11 }, (_, k) => col(k))
  const long = Float32Array.from({ length: 256 }, (_, k) => Math.exp(S0 + S1 * k))
  for (let k = 0; k < m; k++) {
    const i = order[k], o = k * 8
    let [x, y, z] = [0, 1, 2].map((j) => (u[i * 3 + j] / 65535 - 0.5) * 4 * S)
    const far = Math.hypot(x, y, z)
    if (far > S) { const w = (S * S) / Math.max(1e-3, 2 * S - far) / far; x *= w; y *= w; z *= w }
    pos[k * 3] = F[o] = x; pos[k * 3 + 1] = F[o + 1] = y; pos[k * 3 + 2] = F[o + 2] = z
    T[o + 3] = q0[i] | (q1[i] << 8) | (q2[i] << 16) | (q3[i] << 24)
    T[o + 4] = a[i] | (b[i] << 8) | (c[i] << 16) | (al[i] << 24)
    T[o + 5] = r[i] | (g[i] << 8) | (bl[i] << 16) | (flag[i] << 24)
    rad[k] = 2.6 * Math.hypot(long[a[i]], long[b[i]], long[c[i]])
  }
  // the half of them that matters most
  return { n: m, ends, T, W: SCENERY * 2, H, pos, rad, main: Uint8Array.from(order, (i) => flag[i] & 11) }
}

// one blob out of its two dots: P where, R how it is turned, N which way it faces, c its colour
const ONE = `let k = u32(at.x) + u32(at.y) * 1024u; if (k >= n) { return vec4f(0.0); } let g = vec2i(i32(k & ${SCENERY - 1}u) * 2, i32(k / ${SCENERY}u)); let a = textureLoad(geo, g, 0); let b = textureLoad(geo, g + vec2i(1, 0), 0); var P = bitcast<vec3f>(a.xyz); let flag = b.y >> 24u; let R = axes(a.w); let s = bytes(b.x);
  var N = R[2]; if (s.x <= min(s.y, s.z)) { N = R[0]; } else if (s.y < s.z) { N = R[1]; } if ((flag & 4u) != 0u) { N = -N; } let lit = f32(flag >> 7u);
  if (k >= ends.x) { let row = select(parts.x, parts.y, k >= ends.y); let M = mat3x3f(moved(H, row, 0, 1.0), moved(H, row, 1, 1.0), moved(H, row, 2, 1.0)); P = M * P + moved(H, row, 3, 1.0); N = M * N; }`
const ARGS = 'at: vec2f, n: u32, ends: vec2u, parts: vec2i, geo: texture_2d<u32>, H: texture_2d<f32>, T: texture_2d<f32>'
// the engine stands in the way of light: a few boxes along it
const hull = (J) => {
  const v = (a) => `vec3f(${a.map((x) => x.toFixed(3)).join(', ')})`, { a, n, c } = J.frame, IN = 0.1
  return `
fn slab(o: vec3f, d: vec3f, lo: vec3f, hi: vec3f) -> bool { let i = 1.0 / select(d, vec3f(1e-6), abs(d) < vec3f(1e-6)); let p = (lo - o) * i; let q = (hi - o) * i; let e = min(p, q); let f = max(p, q); return max(max(e.x, e.y), max(e.z, 0.0)) < min(min(f.x, f.y), min(f.z, 1.0)); }
fn hull(P: vec3f, L: vec3f) -> f32 { let q = P.xz - vec2f(${c[0]}, ${c[1]}); let A = vec2f(${a[0]}, ${a[1]}); let B = vec2f(${n[0]}, ${n[1]}); let o = vec3f(dot(q, A), P.y, dot(q, B)); let d = vec3f(dot(L.xz, A), L.y, dot(L.xz, B));
  ${J.boxes.map((b) => `if (slab(o, d, ${v([b.u[0] + IN, b.y[0], b.v[0] + IN])}, ${v([b.u[1] - IN, b.y[1] - IN, b.v[1] - IN])})) { return 0.0; }`).join(' ')} return 1.0; }`
}
// what everything looks like in the light there is. tint, gain: how the afternoon is filmed (the brightest is brighter than a photograph can say);
// S: how much of its own light there is. Whoever stands close keeps some of the sky off, and a shadow falls where the sun shines
const fnScenery = (J) => wgslFn(/* wgsl */ `
fn scenery(${ARGS}, rest: texture_2d<f32>, tint: vec3f, gain: vec3f) -> vec4f { ${ONE}
  var c = max(bytes(b.y) * (1.3 / 255.0) - 0.05, vec3f(0.0)); let S = lt(T, 9).rgb; let sun = lt(T, 0); let lie = textureLoad(rest, vec2i(at), 0); var A = dec(min(c, vec3f(1.0))); if (lit > 0.0 && sun.w <= 0.0) { A *= vec3f(0.13, 0.15, 0.29); c = c * vec3f(0.42, 0.44, 0.58); } else { A = dec(min(c * pow(tint, vec3f(1.6)), vec3f(1.0))); } // (paint in the shade looks bluer than it is)
  var D = dec(c * tint * (1.0 + gain * f32((flag >> 4u) & 7u) / 7.0)) * S;
  if (lit > 0.0 && sun.w > 0.0) { D *= mix(vec3f(0.13, 0.16, 0.24), vec3f(1.0), rods(T, P + N * 0.004, sun.xyz * 6.0, 0.010, 0.0) * lie.x); }
  D *= mix(1.0, close(T, P, N) * lie.w, 0.85);
  // the lamp in the cab, a lantern, and the lamp on the camera
  var E = vec3f(0.0); let K = lt(T, 2); if (K.w > 0.0) { let L = K.xyz - P; let d2 = max(dot(L, L), 0.2); let q = K.w * max(dot(N, L) / sqrt(d2) * 0.85 + 0.15, 0.0) / d2; if (q > 0.0008) { E += lt(T, 3).rgb * q; } }
  let F = lt(T, 4); if (F.w > 0.0) { let L = F.xyz - P; let d2 = dot(L, L) + 0.01; let q = F.w * max(dot(N, L) / sqrt(d2) * 0.88 + 0.12, 0.0) / d2; if (q > 0.0008) { E += lt(T, 5).rgb * q * rods(T, P, L, 0.05, 0.0) * hull(P + N * 0.06, L * 0.96); } }
  let G = mine(T, P, N); if (G.x > 0.0006) { E += G * rods(T, P, lt(T, 6).xyz - P, 0.02, 0.0); }
  return vec4f(enc(D + A * E), 1.0); }
${hull(J)}`, [lib, axes])
// the shadows of all that lies about, worked out again when something has moved: red from the sun, alpha from the sky
const fnRest = wgslFn(/* wgsl */ `
fn restY(${ARGS}, Q: texture_2d<f32>) -> vec4f { ${ONE} let S = lt(T, 0); var o = 1.0; var cl = 0.0; if (P.y > 3.5) { return vec4f(1.0); }
  let m = i32(textureLoad(Q, vec2i(${LYING}, 0), 0).x); for (var i = 0; i < m; i++) { let c = textureLoad(Q, vec2i(i, 0), 0); let e = textureLoad(Q, vec2i(i, 1), 0).xyz - c.xyz; let w0 = P - c.xyz; let C = max(dot(e, e), 1e-6); if (dot(w0, w0) > 30.0) { continue; }
    let u = clamp(dot(w0, e) / C, 0.0, 1.0); let d = c.xyz + e * u - P; let r2 = c.w * c.w; let l2 = max(dot(d, d), r2); if (l2 < 36.0 * r2) { cl += r2 / l2 * clamp(dot(N, d) / sqrt(l2) + 0.15, 0.0, 1.0); } if (lit > 0.0 && S.w > 0.0) { o *= past(w0, S.xyz * 5.0, e, C, c.w, 0.010); } }
  return vec4f(o, 1.0, 1.0, clamp(1.0 - 0.85 * cl, 0.12, 1.0)); }`, [lib, axes])

export class Yard extends Place {
  static async open(renderer, scene, bin, meta, light, cams, small, from, tv) {
    const r = new Yard(), f = pak(bin, meta), J = meta
    Object.assign(r, { renderer, meta, light })
    const raw = await gunzip(f('blobs')), b = (r.cloud = blobs(raw, J, small)), [moving, layers, env] = await Promise.all([solid(f('moving'), J.moving), stack(J.layers.map(f), J.layerSize, J.layerSize, true), stack(J.env.map(f), J.envSize[0], J.envSize[1], false)])
    env.wrapS = THREE.RepeatWrapping
    await r.feel(raw, f, from)
    r.table(J.names)
    r.moving = show(scene, moving, r.coat({ cams, light, live: black(), layers, env, tv })(true))
    const data = (b.tex = new THREE.DataTexture(b.T, b.W, b.H, THREE.RGBAIntegerFormat, THREE.UnsignedIntType)), rows = Math.ceil(b.n / 1024)
    data.magFilter = data.minFilter = THREE.NearestFilter
    data.generateMipmaps = false
    data.needsUpdate = true
    const dots = (type) => { const t = target(1024, rows, { type }); t.texture.minFilter = t.texture.magFilter = THREE.NearestFilter; return t }
    b.lit = dots(THREE.HalfFloatType)
    b.rest = dots(THREE.UnsignedByteType)
    b.parts = ['cone', 'disc'].map((n) => J.names.indexOf(n))
    b.moves = () => r.moves(b.parts)
    r.tint = uniform(new THREE.Vector3(1, 1, 1))
    r.gain = uniform(new THREE.Vector3())
    const p = { at: screenCoordinate.xy, n: uniform(b.n, 'uint'), ends: uniform(new THREE.Vector2(...b.ends), 'uvec2'), parts: uniform(new THREE.Vector2(...b.parts), 'ivec2'), geo: texture(data), H: texture(r.thingT), T: texture(light.tex) }
    r.qLit = quad(fnScenery(J)({ ...p, rest: texture(b.rest.texture), tint: r.tint, gain: r.gain }))
    r.qRest = quad(fnRest({ ...p, Q: texture(r.lyingT) }))
    r.stale = true
    return r
  }
  static async blind(bin, meta, from) {
    const r = new Yard(), f = pak(bin, meta)
    r.meta = meta
    r.table(meta.names)
    await r.feel(await gunzip(f('blobs')), f, from)
    return r
  }
  // what one bumps into and where one can walk: the ground, the engine and everything round it as boxes
  async feel(raw, file, from) {
    const J = this.meta, { ground: g, floor: f, frame, columns } = J, o = 18 * J.n, bits = f.w * f.h, full = new Uint8Array(bits), h0 = o + Math.ceil(bits / 8), N = g.w * g.h
    this.heights = new Float32Array(N)
    for (let i = 0; i < bits; i++) full[i] = (raw[o + (i >> 3)] >> (7 - (i & 7))) & 1
    for (let i = 0; i < N; i++) this.heights[i] = two(raw, h0, N, i) / 1000 - 4
    const P = [], I = [], at = (u, v) => [frame.c[0] + frame.a[0] * u + frame.n[0] * v, frame.c[1] + frame.a[1] * u + frame.n[1] * v]
    for (let j = 0; j < g.h; j++) for (let i = 0; i < g.w; i++) P.push(g.x0 + (i + 0.5) * g.step, this.heights[i + j * g.w], g.z0 + (j + 0.5) * g.step)
    for (let j = 0; j < g.h - 1; j++) for (let i = 0; i < g.w - 1; i++) { const a = i + j * g.w; I.push(a, a + g.w, a + 1, a + 1, a + g.w, a + g.w + 1) }
    const box = (c, y0, y1) => { const s = P.length / 3; for (const y of [y0, y1]) for (const [x, z] of c) P.push(x, y, z); for (const [a, b, d, e] of [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) I.push(s + a, s + b, s + d, s + a, s + d, s + e) }
    for (const b of J.boxes) box([at(b.u[0], b.v[0]), at(b.u[1], b.v[0]), at(b.u[1], b.v[1]), at(b.u[0], b.v[1])], ...b.y)
    for (const b of J.stands) box(b.at, ...b.y)
    for (const [x, z, h] of columns) { const y = this.high(x, z), c = J.cell / 2; box([[x - c, z - c], [x + c, z - c], [x + c, z + c], [x - c, z + c]], y - 0.3, y + h) }
    const A = Float32Array.from(P), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]
    for (let i = 0; i < A.length; i++) { lo[i % 3] = Math.min(lo[i % 3], A[i] - 0.01); hi[i % 3] = Math.max(hi[i % 3], A[i] + 0.01) }
    this.solid = new Solid(A, Uint32Array.from(I), lo, hi, 0.4)
    // what has been put there stands in the way as well
    for (const { at: q } of J.stands) for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) { const x = f.x0 + (i + 0.5) * f.step, z = f.z0 + (j + 0.5) * f.step; if (q.every(([px, pz], k) => { const [qx, qz] = q[(k + 1) % 4]; return (qx - px) * (z - pz) - (qz - pz) * (x - px) >= -0.02 }) || q.every(([px, pz], k) => { const [qx, qz] = q[(k + 1) % 4]; return (qx - px) * (z - pz) - (qz - pz) * (x - px) <= 0.02 })) full[i + j * f.w] = 1 }
    // two floors: the ground, and the walkway round the engine's hood
    const up = new Uint8Array(bits).fill(1)
    for (let j = 0; j < f.h; j++) for (let i = 0; i < f.w; i++) { const x = f.x0 + (i + 0.5) * f.step - frame.c[0], z = f.z0 + (j + 0.5) * f.step - frame.c[1], u = x * frame.a[0] + z * frame.a[1], v = x * frame.n[0] + z * frame.n[1]; if (J.deck.some((b) => u > b.u[0] && u < b.u[1] && v > b.v[0] && v < b.v[1])) up[i + j * f.w] = 0 }
    this.floors = [new Floor(full, f.w, f.h, f.x0, f.z0, f.step, from), new Floor(up, f.w, f.h, f.x0, f.z0, f.step, at(...J.top))]
    this.level = 0
    this.air = await gunzip(file('grid'))
  }
  // from along the engine and across it to where that is
  along(u, v) {
    const { a, n, c } = this.meta.frame
    return [c[0] + a[0] * u + n[0] * v, c[1] + a[1] * u + n[1] * v]
  }
  get floor() {
    return this.floors[this.level]
  }
  high(x, z) {
    const g = this.meta.ground, H = this.heights, u = Math.max(0, Math.min(g.w - 1.001, (x - g.x0) / g.step - 0.5)), v = Math.max(0, Math.min(g.h - 1.001, (z - g.z0) / g.step - 0.5)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = i + j * g.w
    return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + g.w] * (1 - a) + H[k + g.w + 1] * a) * b
  }
  ground(x, z) {
    return this.level ? this.meta.frame.deck : this.high(x, z)
  }
  // Whoever stands in it has the light of where he is. see: how much of the sun, the cab's lamp and the lantern
  around(T, w, who, tape, glow) {
    const sh = (this.sh ||= new Float32Array(27)).fill(0)
    glow.at([who.at[0], who.floor + 1, who.at[1]], w, 1, sh)
    this.lit(this.names.indexOf('who'), sh, 1, who.floor, 1.2, 0.35, who.see || [0, 1, 1])
  }
  // what it sounds like where something lands
  sounds(at) {
    const { a, n, c } = this.meta.frame, x = at.x - c[0], z = at.z - c[1], u = x * a[0] + z * a[1], v = x * n[0] + z * n[1]
    if (at.y > 0.9 && this.meta.boxes.some((b) => u > b.u[0] - 0.1 && u < b.u[1] + 0.1 && v > b.v[0] - 0.1 && v < b.v[1] + 0.1 && at.y < b.y[1] + 0.1)) return 'iron'
    return at.y - this.high(at.x, at.z) < 0.12 ? 'gravel' : 'wood'
  }
  // for the sorter: where the parts that move have got to, three rows of four each
  moves(parts) {
    const D = this.things, o = (this.out ||= new Float32Array(24))
    parts.forEach((row, p) => { const e = row * 20 * 4 + 16; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o[p * 12 + r * 4 + c] = D[e + c * 4 + r] })
    return o
  }
  get far() {
    return 300
  }
  // how the afternoon is filmed: a touch warmer than the scan has it, and the brightest brighter than that could say
  film(look, none) {
    this.tint.value.set(...(none ? look.tint.map((v) => 1 + (v - 1) * 0.55) : look.tint))
    this.gain.value.set(...(none ? [0, 0, 0] : look.boost))
  }
  relight() {
    const R = this.renderer, b = this.cloud
    if (this.stale) {
      this.stale = false
      R.setRenderTarget(b.rest)
      this.qRest.render(R)
    }
    this.freshen([this.qLit, b.lit])
  }
  // how much work it is: strips the light is done in (fewer when the lamp on the camera wanders over it), and whether all the blobs are drawn
  ease(parts, size, few) {
    this.parts = this.light.a[6 * 4 + 3] > 0 ? Math.min(2, parts) : parts
    this.cloud.few = few
  }
}
