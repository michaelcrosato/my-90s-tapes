import * as THREE from 'three/webgpu'
import { Fn, wgslFn, texture, sampler, uniform, attribute, varyingProperty, cameraIndex, cameraViewMatrix, cameraProjectionMatrix, screenCoordinate, vec4 } from 'three/tsl'
import { lib, LIGHTS } from './light.js'
import { Solid, floorOf } from './solid.js'

// The room: ordinary triangles, but the light on them was worked out by a path tracer beforehand, for every lamp on its own.
export const gunzip = async (b) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
// one long file with many in it
export const pak = (bin, meta) => (name) => bin.subarray(meta.files[name][0], meta.files[name][0] + meta.files[name][1])
// triangles, one column after the other; numbers of two bytes as two planes
export async function solid(z, m) {
  const raw = await gunzip(z), n = m.verts, a0 = new Uint16Array(n * 4), a1 = new Uint8Array(n * 4), a2 = new Uint16Array(n * 4), a3 = new Uint8Array(n * 4), idx = new Uint32Array(m.tris * 3)
  let o = 0
  const two = (to, k, ch, diff) => { for (let i = 0, p = 0; i < n; i++) { const v = raw[o + i] | (raw[o + n + i] << 8); p = diff ? (p + v) & 65535 : v; to[i * k + ch] = p } o += 2 * n },
    one = (to, k, ch) => { for (let i = 0; i < n; i++) to[i * k + ch] = raw[o + i]; o += n }
  for (let c = 0; c < 4; c++) two(a0, 4, c, true)
  for (let c = 0; c < 4; c++) one(a1, 4, c)
  for (let c = 0; c < 4; c++) two(a2, 4, c, true)
  for (let c = 0; c < 4; c++) one(a3, 4, c)
  const N = m.tris * 3
  for (let i = 0, p = 0; i < N; i++) { p = (p + (raw[o + i] | (raw[o + N + i] << 8) | (raw[o + 2 * N + i] << 16))) & 0xffffff; idx[i] = p }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(a0, 4, true))
  g.setAttribute('a1', new THREE.BufferAttribute(a1, 4, true))
  g.setAttribute('a2', new THREE.BufferAttribute(a2, 4, true))
  g.setAttribute('a3', new THREE.BufferAttribute(a3, 4, true))
  g.setIndex(new THREE.BufferAttribute(idx, 1))
  return g
}
// the same once more in metres, for whoever walks into it
export const corners = (g, lo, size) => {
  const a = g.attributes.position.array, P = new Float32Array((a.length / 4) * 3)
  for (let i = 0, j = 0; i < a.length; i += 4, j += 3) for (let k = 0; k < 3; k++) P[j + k] = lo[k] + (a[i + k] / 65535) * size[k]
  return P
}
const picture = (b) => createImageBitmap(new Blob([b]), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
const pixels = async (b, w, h) => {
  const im = await picture(b), c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true })
  g.drawImage(im, 0, 0, w, h)
  im.close()
  return g.getImageData(0, 0, w, h).data
}
const flat = (t, repeat) => {
  t.colorSpace = THREE.NoColorSpace
  t.magFilter = THREE.LinearFilter
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping
  t.needsUpdate = true
  return t
}
export async function stack(files, w, h, repeat) {
  const a = new Uint8Array(w * h * 4 * files.length)
  for (let i = 0; i < files.length; i++) a.set(await pixels(files[i], w, h), i * w * h * 4)
  const t = new THREE.DataArrayTexture(a, w, h, files.length)
  t.format = THREE.RGBAFormat
  t.type = THREE.UnsignedByteType
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.anisotropy = 8
  return flat(t, repeat)
}
const single = async (b) => {
  const t = new THREE.Texture(await picture(b))
  t.flipY = false
  t.generateMipmaps = false
  t.minFilter = THREE.LinearFilter
  return flat(t)
}
export const black = () => {
  const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
  t.magFilter = t.minFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}

const vert = wgslFn(/* wgsl */ `
fn roomV(P: vec3f, P2: vec3f, V: mat4x4f, U: mat4x4f, Pm: mat4x4f, size: vec2f) -> mat4x4f { let v = V * vec4f(P, 1.0); let c = Pm * v; let v2 = U * vec4f(P2, 1.0); let w2 = max(-v2.z, 0.03); let w1 = max(-v.z, 0.03);
  let mv = clamp((v2.xy / w2 - v.xy / w1) * vec2f(Pm[0][0], Pm[1][1]) * 0.5 * size, vec2f(-90.0), vec2f(90.0)); return mat4x4f(c, vec4f(mv, 0.0, 0.0), vec4f(0.0), vec4f(0.0)); }`)
const octo = wgslFn(/* wgsl */ `fn octo(e0: vec2f) -> vec3f { let e = e0 * 2.0 - 1.0; var n = vec3f(e.xy, 1.0 - abs(e.x) - abs(e.y)); let t = clamp(-n.z, 0.0, 1.0); n.x += select(t, -t, n.x >= 0.0); n.y += select(t, -t, n.y >= 0.0); return normalize(n); }`)
// what a surface sends to the eye. The room's own light is looked up. Doors and drawers have that light, too, as long as they are shut, and get the
// light of the place they are in the further they open; what is inside of them keeps its own. Whatever is carried about always has the light of where it is
const surface = (moving) => wgslFn(/* wgsl */ `
fn surface${moving ? 'M' : 'R'}(P: vec3f, N0: vec3f, uv: vec2f, lm: vec2f, col: vec4f, m: vec2f, mv: vec2f, id: vec2f, lens: vec4f, T: texture_2d<f32>, H: texture_2d<f32>, layers: texture_2d_array<f32>, ls: sampler, live: texture_2d<f32>, vs: sampler, env: texture_2d_array<f32>, es: sampler, tv: texture_2d<f32>) -> vec4f {
  let ux = dpdx(uv); let uy = dpdy(uv); let eye = lt(T, 10).xyz; let D = eye - P; let d = length(D); let V = D / d; var N = normalize(N0); if (dot(N, V) < 0.0) { N = -N; } let layer = i32(round(col.w * 255.0)); let made = lt(T, 14).x;
  var A = pow(col.rgb, vec3f(2.2));
  // paint and pictures get blurred the way the camera moves and as far as they are out of focus: sixteen exposures alone would show as sixteen edges
  if (layer < 100) { let q = max(1.0, lens.x * abs(1.0 / d - 1.0 / lens.y) * lens.z); let l = length(mv); var gx = ux * q; var gy = uy * q; if (l > q) { let u = mv / l; gx = (ux * u.x + uy * u.y) * l; gy = (uy * u.x - ux * u.y) * q; } A *= pow(textureSampleGrad(layers, ls, uv, layer, gx, gy).rgb, vec3f(2.2)); }
${moving ? '' : `  if (P.y > 3.2) { let q = P.xz - vec2f(-0.36, 0.76); let e = q + 0.035 * vec2f(sin(q.y * 11.0 + 1.0) + 0.5 * sin(q.y * 27.0), sin(q.x * 13.0 + 2.0) + 0.5 * sin(q.x * 23.0 + q.y * 9.0)); let r2 = dot(e, e); A *= clamp(1.0 - lt(T, 14).y * (0.72 * exp(-r2 * 17.0) + 0.34 * exp(-r2 * 3.2)), 0.06, 1.0); }\n`}  // lamps, what is outside the window, and the television, which shows what the camera has just recorded
  if (layer >= 200) { let on = lt(T, select(17 + layer - 200, 22 + layer - 203, layer > 202)).w; if (layer == 203) { let c = pow(textureSampleLevel(tv, ls, vec2f(uv.x, uv.y) * 0.94 + 0.03, 0.0).rgb, vec3f(2.2)); let e = uv * 2.0 - 1.0; if (on > 0.0) { return vec4f(enc((c * (0.86 + 0.14 * cos(uv.y * 1508.0)) + 0.012) * on * (1.0 - 0.35 * dot(e * e, e * e))), 1.0); } A = vec3f(0.013); } else if (on > 0.0) { return vec4f(enc(A * on), 1.0); } else if (layer == 205) { A *= 0.16; } }
  let rough = max(m.x, 0.04); let metal = m.y; var E = vec3f(0.0);
${moving ? `  let y = i32(round(id.x)); let k = select(textureLoad(H, vec2i(17, y), 0).x, 0.0, id.y > 0.5); if (k < 0.999) { E += (1.0 - k) * (textureSampleLevel(live, vs, lm, 0.0).rgb + mine(T, P, N)); } if (k > 0.001) { E += k * carried(T, H, y, P, N, 0.0); }` : `  E = textureSampleLevel(live, vs, lm, 0.0).rgb + mine(T, P, N);`}
  A = mix(A, vec3f(0.62), made); let dull = metal * (1.0 - made);
  // what it reflects: the room as it looks from its middle, pulled to where the ray really ends
  let R = reflect(-V, N); let C = lt(T, 11); let lo = lt(T, 12).xyz; let hi = lt(T, 13).xyz; let k3 = max((hi - P) / R, (lo - P) / R); let far = max(min(k3.x, min(k3.y, k3.z)), 0.05); let q = normalize(P + R * far - C.xyz);
  let e = vec2f(atan2(q.x, -q.z) * 0.15915494 + 0.5, acos(clamp(q.y, -1.0, 1.0)) * 0.31830989); let lod = C.w * sqrt(rough) * 1.15 - 0.6; var S = vec3f(0.0); for (var i = 0; i < ${LIGHTS}; i++) { let w = lt(T, 24 + i).rgb; if (w.x + w.y + w.z > 0.0) { let g = textureSampleLevel(env, es, e, i, lod); S += g.rgb * g.rgb * g.rgb * w * lt(T, 21).x; } }
  let nv = clamp(dot(N, V), 0.0, 1.0); let F0 = mix(vec3f(0.04), A, dull); let F = F0 + (max(vec3f(1.0 - rough), F0) - F0) * pow(1.0 - nv, 5.0); if (m.x > 0.03) { S *= clamp(lumi(E) * lt(T, 21).y + 0.06, 0.0, 1.0); }
  let K = lt(T, 2); if (K.w > 0.0) { let L = K.xyz - P; let r2 = dot(L, L); let l = L / sqrt(r2); let c = lt(T, 3); S += c.rgb * (K.w * 3.14 * ggx(N, V, l, max(rough, 0.12)) / r2 * smoothstep(c.w - 0.06, c.w + 0.06, l.y)) / max(F0, vec3f(0.04)) * F0 * clamp(lumi(E) * 12.0, 0.0, 1.0); }
  let f = lt(T, 4); if (f.w > 0.0) { let c = lt(T, 5); let a = f.xyz - vec3f(0.0, c.w, 0.0) - P; let up = vec3f(0.0, 2.0 * c.w, 0.0); let ru = dot(R, up); let s = clamp((dot(R, a) * ru - dot(a, up)) / max(dot(up, up) - ru * ru, 1e-5), 0.0, 1.0); let L = a + up * s; let r2 = dot(L, L) + 0.004; S += c.rgb * (f.w * 3.14 * ggx(N, V, normalize(L), max(rough, 0.16)) / r2) * clamp(lumi(E) * 6.0, 0.0, 1.0); }
  let O = A * (1.0 - dull) * E * (1.0 - F * (1.0 - made)) + S * F * (1.0 - made); return vec4f(enc(O), 1.0); }`, [lib])

export const target = (w, h, o = {}) => {
  const t = new THREE.RenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...o })
  t.texture.generateMipmaps = false
  t.texture.minFilter = t.texture.magFilter = THREE.LinearFilter
  return t
}
export const quad = (node) => {
  const m = new THREE.NodeMaterial()
  m.fragmentNode = node
  m.depthTest = m.depthWrite = m.fog = m.lights = false
  return new THREE.QuadMesh(m)
}
// who stands in whose light, for every spot of the room: red the sun or the lamp, green the fire, blue the third lamp, alpha how closed in it is.
// Inside of something that is all one number: how far it is open
const fnShade = wgslFn(/* wgsl */ `
fn shade(p: vec2f, pos: texture_2d<f32>, nor: texture_2d<f32>, T: texture_2d<f32>, rest: texture_2d<f32>) -> vec4f { let a = textureLoad(pos, vec2i(p), 0); if (a.w < 0.5) { return vec4f(1.0); } if (a.w > 1.5) { return vec4f(opened(T, i32(a.w - 1.5))); } let P = a.xyz; let N = textureLoad(nor, vec2i(p), 0).xyz;
  let S = lt(T, 0); let K = lt(T, 2); let F = lt(T, 4); var o = vec4f(1.0); o.w = close(T, P, N); let Q = P + N * 0.002;
  if (S.w > 0.0) { if (dot(N, S.xyz) > 0.0) { o.x = rods(T, Q, S.xyz * 4.0, 0.012, 0.0); } } else if (K.w > 0.0) { let L = K.xyz - Q; if (dot(N, L) > 0.0) { o.x = rods(T, Q, L, 0.03, 0.0); } }
  if (F.w > 0.0) { let L = F.xyz - Q; if (dot(N, L) > 0.0) { o.y = rods(T, Q, L, 0.09, 0.0); } }
  let H = lt(T, 16); if (H.w > 0.0) { let L = H.xyz - Q; if (dot(N, L) > 0.0) { o.z = rods(T, Q, L, 0.12, 0.0); } } return o * textureLoad(rest, vec2i(p), 0); }`, [lib])
// the same for everything that lies about: worked out again only when something has been taken or put down
export const LYING = 64
const fnRest = wgslFn(/* wgsl */ `
fn resting(p: vec2f, pos: texture_2d<f32>, nor: texture_2d<f32>, T: texture_2d<f32>, Q: texture_2d<f32>) -> vec4f { let a = textureLoad(pos, vec2i(p), 0); if (a.w < 0.5 || a.w > 1.5) { return vec4f(1.0); } let P = a.xyz; let N = textureLoad(nor, vec2i(p), 0).xyz; let S = lt(T, 0); let K = lt(T, 2); let F = lt(T, 4); let H = lt(T, 16); var o = vec4f(1.0); var cl = 0.0;
  let L0 = select(K.xyz - P, S.xyz * 3.0, S.w > 0.0); let L1 = F.xyz - P; let L2 = H.xyz - P; let n = i32(textureLoad(Q, vec2i(${LYING}, 0), 0).x);
  for (var i = 0; i < n; i++) { let c = textureLoad(Q, vec2i(i, 0), 0); let e = textureLoad(Q, vec2i(i, 1), 0).xyz - c.xyz; let w0 = P - c.xyz; let C = max(dot(e, e), 1e-6); let u = clamp(dot(w0, e) / C, 0.0, 1.0); let d = c.xyz + e * u - P; let r2 = c.w * c.w; let l2 = max(dot(d, d), r2); if (l2 < 36.0 * r2) { cl += r2 / l2 * clamp(dot(N, d) / sqrt(l2) + 0.15, 0.0, 1.0); }
    if (dot(N, L0) > 0.0) { o.x *= past(w0, L0, e, C, c.w, 0.03); } if (F.w > 0.0 && dot(N, L1) > 0.0) { o.y *= past(w0, L1, e, C, c.w, 0.09); } if (H.w > 0.0 && dot(N, L2) > 0.0) { o.z *= past(w0, L2, e, C, c.w, 0.12); } }
  o.w = clamp(1.0 - 0.85 * cl, 0.12, 1.0); return o; }`, [lib])
// all lamps together. part: how much of the first three lamps' light comes straight from them and can be stood in the way of
const fnLive = (J) => wgslFn(/* wgsl */ `
fn live(p: vec2f, ${J.lights.map((_, i) => `l${i}: texture_2d<f32>, `).join('')}part: texture_2d<f32>, sh: texture_2d<f32>, ss: sampler, size: vec2f, T: texture_2d<f32>, tv: texture_2d<f32>) -> vec4f { let u = p / size; let s = textureSampleLevel(sh, ss, u, 0.0); let f = textureSampleLevel(part, ss, u, 0.0).rgb; var o = vec3f(0.0); let ao = mix(1.0, s.w, 0.9);
${J.lights.map((n, i) => {
  const z = J.blocks[i], w = n === 'tv' ? `lt(T, ${24 + i}).rgb * pow(textureSampleLevel(tv, ss, vec2f(0.5), 9.0).rgb, vec3f(2.2))` : `lt(T, ${24 + i}).rgb`, part = i < 3 && z >= 0 ? `(f.${'xyz'[i]} * s.${'xyz'[z]} + (1.0 - f.${'xyz'[i]}) * ao)` : 'ao'
  return `  { let w = ${w}; if (w.x + w.y + w.z > 0.0) { o += unlog(textureSampleLevel(l${i}, ss, u, 0.0).rgb) * w * ${J.scale[i].toFixed(5)} * ${part}; } }`
}).join('\n')}
  return vec4f(o, 1.0); }`, [lib])

export const COLS = 20 // one line for each thing: where it was a picture ago (0 to 3), where it is (4 to 7), its light from all sides (8 to 16), how much of that counts, what it stands on, how high it is, how dark it gets below (17), what sees it: sun, lamp, fire (18)
const locate = wgslFn(/* wgsl */ `fn locate(a: vec4f, lo: vec3f, sz: vec3f) -> vec3f { return lo + a.xyz * sz; }`)
const widen = wgslFn(/* wgsl */ `fn widen(u: vec4f, k: f32) -> vec4f { return vec4f(u.xy * k * 2.0 - k, u.zw); }`)
const which = wgslFn(/* wgsl */ `fn which(w: f32) -> vec2f { let i = round(w * 65535.0); return vec2f(i % 1024.0, step(1023.5, i)); }`)
const held = wgslFn(/* wgsl */ `fn held(p: vec3f, w: f32, id: vec2f, t: f32, H: texture_2d<f32>) -> vec3f { let y = i32(id.x); var o = vec3f(0.0); for (var k = 0; k < 2; k++) { let q = o; let x = k * 4; o = textureLoad(H, vec2i(x, y), 0).xyz * p.x + textureLoad(H, vec2i(x + 1, y), 0).xyz * p.y + textureLoad(H, vec2i(x + 2, y), 0).xyz * p.z + textureLoad(H, vec2i(x + 3, y), 0).xyz * w; if (k == 1) { o = mix(q, o, t); } } return o; }`)
// where a corner is: positions are kept as shares of the box they are all in
const corner = (m) => locate({ a: attribute('position', 'vec4'), lo: uniform(new THREE.Vector3(...m.lo)), sz: uniform(new THREE.Vector3(...m.size)) })
// where the table of light has every lamp, and whether it is a colour or only a strength that is written there
const LAMPS = [24, 25, 26, 27, 28, 29, 30, 31, 9].map((i) => [i, true]).concat([0, 2, 4].map((i) => [i, false]))
// One place of any kind: a table with a line for everything in it that can move, and a list of what lies about
export class Place {
  // names: whatever has a line
  table(names) {
    const N = names.length
    this.names = names
    this.things = new Float32Array(N * COLS * 4)
    this.lying = new Float32Array((LYING + 1) * 2 * 4)
    const t = (a, w, h) => { const t = new THREE.DataTexture(a, w, h, THREE.RGBAFormat, THREE.FloatType); t.magFilter = t.minFilter = THREE.NearestFilter; return t }
    this.thingT = t(this.things, COLS, N)
    this.lyingT = t(this.lying, LYING + 1, 2)
    this.inside = {}
    for (let i = 0; i < N; i++) this.put(i, new THREE.Matrix4())
  }
  // how high the ground is
  ground() {
    return 0
  }
  // where a thing is: a matrix, and what it was a picture ago
  put(name, M) {
    const i = typeof name === 'number' ? name : this.names.indexOf(name)
    if (i < 0) return
    const e = M.elements, D = this.things, o = i * COLS * 4
    D.copyWithin(o, o + 16, o + 32)
    for (let c = 0; c < 4; c++) for (let k = 0; k < 3; k++) D[o + 16 + c * 4 + k] = e[c * 4 + k]
  }
  // the light it is in: nine colours (light.js), and the rest of its line
  lit(i, sh, k, floor, size, dark, see) {
    const D = this.things, o = (i * COLS + 8) * 4
    for (let c = 0; c < 9; c++) for (let q = 0; q < 3; q++) D[o + c * 4 + q] = sh[c * 3 + q] || 0
    D.set([k, floor, size, dark, see[0], see[1], see[2], 0], o + 36)
  }
  cut() {
    for (let i = 0; i < this.names.length; i++) { const o = i * COLS * 4; this.things.copyWithin(o, o + 16, o + 32) }
  }
  step() {
    this.thingT.needsUpdate = true
  }
  // Works out all the light together, or for every picture only the next of so many strips of it: a shadow that comes a few sixtieths of a second
  // late is not seen. A lamp that is switched on is, so then all of it is done at once. jobs: [what works it out, where to]
  freshen(...jobs) {
    const R = this.renderer, A = this.light.a, clear = R.autoClear,
      now = LAMPS.map(([i, colour]) => (colour ? A[i * 4] + A[i * 4 + 1] + A[i * 4 + 2] : A[i * 4 + 3])),
      n = this.whole || !this.last || now.some((v, i) => Math.abs(v - this.last[i]) > 0.4 * Math.max(v, this.last[i]) + 0.004) ? 1 : this.parts || 1
    if (n === 1) { this.last = now; this.whole = false }
    this.strip = ((this.strip || 0) + 1) % n
    R.autoClear = n === 1
    for (const [q, t] of jobs) {
      const h = Math.ceil(t.height / n), y = this.strip * h
      t.scissor.set(0, y, t.width, Math.min(h, t.height - y))
      t.scissorTest = n > 1
      R.setRenderTarget(t)
      q.render(R)
    }
    R.autoClear = clear
  }
  // everything that lies about, as rods: [from, to, how thick]
  lie(list) {
    const D = this.lying, n = Math.min(LYING, list.length)
    for (let i = 0; i < n; i++) { const [a, b, r] = list[i]; D.set([...a, r], i * 4); D.set([...b, 0], (LYING + 1 + i) * 4) }
    D[LYING * 4] = n
    this.lyingT.needsUpdate = true
    this.stale = true
  }
  // how its triangles are drawn, those that stand still and those that have a line in the table. cams: what the exposures share (splats.js);
  // live: the light on what stands still
  coat({ cams, light, live, layers, env, tv }) {
    const J = this.meta, T = texture(light.tex), L = texture(layers), E = texture(env), H = texture(this.thingT), V = texture(live), feed = texture(tv)
    const at = attribute('position', 'vec4'), a1 = attribute('a1', 'vec4'), a2 = attribute('a2', 'vec4'), a3 = attribute('a3', 'vec4'),
      vP = varyingProperty('vec3', 'vP'), vN = varyingProperty('vec3', 'vN'), vU = varyingProperty('vec4', 'vU'), vC = varyingProperty('vec4', 'vC'), vM = varyingProperty('vec4', 'vM'), vI = varyingProperty('vec2', 'vI')
    return (moving) => {
      const m = new THREE.NodeMaterial(), u = cams, here = corner(moving ? J.moving : J), n0 = octo({ e0: a1.xy }), t = u.time.element(cameraIndex), id = which({ w: at.w })
      const P = moving ? held({ p: here, w: 1, id, t, H }) : here, P2 = moving ? held({ p: here, w: 1, id, t: t.add(u.dT), H }) : here, N = moving ? held({ p: n0, w: 0, id, t, H }) : n0
      m.vertexNode = Fn(() => {
        const o = vert({ P, P2, V: cameraViewMatrix, U: u.next.element(cameraIndex), Pm: cameraProjectionMatrix, size: u.size }).toVar()
        vP.assign(P); vN.assign(N); vU.assign(widen({ u: a2, k: J.wide })); vC.assign(a3); vM.assign(vec4(a1.zw, o.element(1).xy)); vI.assign(id)
        return o.element(0)
      })()
      m.fragmentNode = surface(moving)({ P: vP, N0: vN, uv: vU.xy, lm: vU.zw, col: vC, m: vM.xy, mv: vM.zw, id: vI, lens: u.blur, T, H, layers: L, ls: sampler(L), live: V, vs: sampler(V), env: E, es: sampler(E), tv: feed })
      m.side = THREE.DoubleSide
      m.fog = m.lights = false
      return m
    }
  }
}
export const show = (scene, g, m) => {
  const mesh = new THREE.Mesh(g, m)
  mesh.frustumCulled = mesh.matrixAutoUpdate = false
  scene.add(mesh)
  return mesh
}

export class Room extends Place {
  // light: the table (light.js); cams: what the exposures share (splats.js): where the camera is next, how big a picture is, the lens; from: a place on the floor where somebody can stand
  // tv: the picture that was recorded last
  static async open(renderer, scene, bin, meta, light, cams, small, from, tv) {
    const r = new Room(), f = pak(bin, meta), J = meta
    Object.assign(r, { renderer, meta, light })
    const [still, moving, layers, env, ...lights] = await Promise.all([solid(f('still'), J.still), solid(f('moving'), J.moving), stack(J.layers.map(f), J.layerSize, J.layerSize, true), stack(J.env.map(f), J.envSize[0], J.envSize[1], false), ...J.lights.map((n) => single(f('light-' + n))), single(f('part'))])
    env.wrapS = THREE.RepeatWrapping
    await r.feel(still, f, from)
    const part = lights.pop(), T = texture(light.tex)
    r.table(J.names)
    // where every spot of the light map is in the room: asked once
    const S = small ? 512 : 1024, near = (t) => { t.texture.minFilter = t.texture.magFilter = THREE.NearestFilter; return t }
    r.pos = near(target(S, S)); r.nor = near(target(S, S)); r.rest = near(target(S, S, { type: THREE.UnsignedByteType }))
    r.shade = target(S, S, { type: THREE.UnsignedByteType })
    const LS = small ? 1024 : J.lightSize
    r.live = target(LS, LS)
    r.LS = LS
    r.wide = uniform(new THREE.Vector2(LS, LS))
    const p = screenCoordinate.xy, sh = texture(r.shade.texture), feed = texture(tv), pn = { p, pos: texture(r.pos.texture), nor: texture(r.nor.texture), T }
    r.qShade = quad(fnShade({ ...pn, rest: texture(r.rest.texture) }))
    r.qRest = quad(fnRest({ ...pn, Q: texture(r.lyingT) }))
    r.qLive = quad(fnLive(J)({ p, ...Object.fromEntries(lights.map((t, i) => ['l' + i, texture(t)])), part: texture(part), sh, ss: sampler(sh), size: r.wide, T, tv: feed }))
    const a1 = attribute('a1', 'vec4'), a2 = attribute('a2', 'vec4'), at = attribute('position', 'vec4'), place = (moving) => corner(moving ? J.moving : J), material = r.coat({ cams, light, live: r.live.texture, layers, env, tv }), mat = material(false), some = (from, n) => {
      const g = new THREE.BufferGeometry()
      for (const k in still.attributes) g.setAttribute(k, still.attributes[k])
      g.setIndex(still.index)
      g.setDrawRange(from * 3, n * 3)
      return g
    }
    // what is inside of something is only drawn when that is open
    r.still = show(scene, some(0, J.still.first), mat)
    r.inside = Object.fromEntries(J.still.ranges.map(([k, from, n]) => [k, show(scene, some(from, n), mat)]))
    r.moving = show(scene, moving, material(true))
    // the light map's own picture of the room
    const flatScene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), lay = (node, w) => {
      const m = new THREE.NodeMaterial()
      m.vertexNode = wgslFn(/* wgsl */ `fn unfold(u: vec4f) -> vec4f { return vec4f(u.z * 2.0 - 1.0, 1.0 - u.w * 2.0, 0.5, 1.0); }`)({ u: a2 })
      m.fragmentNode = Fn(() => vec4(node, w))()
      m.side = THREE.DoubleSide
      m.depthTest = m.depthWrite = m.fog = m.lights = false
      return m
    }, spot = wgslFn(/* wgsl */ `fn spot(id: vec2f, moving: f32) -> f32 { return 1.0 + select(id.x, id.y * (id.x + 1.0), moving > 0.5); }`)
    const both = [[still, false], [moving, true]]
    for (const [t, ...nodes] of [[r.pos, ...both.map(([, m], i) => [place(m).toVarying('uP' + i), spot({ id: which({ w: at.w }), moving: uniform(m ? 1 : 0) }).toVarying('uW' + i)])], [r.nor, ...both.map((_, i) => [octo({ e0: a1.xy }).toVarying('uN' + i), 1])]]) {
      flatScene.clear()
      both.forEach(([g], i) => { const mesh = new THREE.Mesh(g, lay(...nodes[i])); mesh.frustumCulled = false; flatScene.add(mesh) })
      renderer.setRenderTarget(t)
      renderer.clear()
      renderer.render(flatScene, cam)
    }
    renderer.setRenderTarget(null)
    r.stale = true
    return r
  }
  // what one bumps into, where one can walk, and the light in the air: everything about a place that has nothing to do with looking at it
  async feel(still, file, from) {
    const J = this.meta, P = corners(still, J.lo, J.size), I = still.index.array, hi = J.lo.map((v, k) => v + J.size[k])
    this.solid = new Solid(P, I, J.lo, hi)
    // window panes: one looks through them, and nothing else goes through
    for (const [lo, hi] of J.panes || []) { const b = { M: new THREE.Matrix4(), lo, hi, on: true, snd: 'glass' }; this.solid.boxes.set(b, b) }
    // shelves made of wire: one looks and reaches through them, but nothing falls through
    for (const [lo, hi] of J.racks || []) { const b = { M: new THREE.Matrix4(), lo, hi, on: true, rack: true, snd: 'steel' }; this.solid.boxes.set(b, b) }
    this.floor = floorOf(P, I, J.lo, hi, from, Object.values(J.hinges).flatMap((h) => h.boxes))
    this.air = await gunzip(file('grid'))
  }
  // a place nobody can see, to try things out in (tools/play.mjs)
  static async blind(bin, meta, from) {
    const r = new Room(), f = pak(bin, meta)
    r.meta = meta
    r.table(meta.names)
    await r.feel(await solid(f('still'), meta.still), f, from)
    return r
  }
  // the light on whoever stands where he always stands was worked out for that place
  around(T, w, who, tape) {
    T.around(this.meta.round, tape.shaded ? w.map((v, i) => v.map((x) => x * (tape.shaded[i] ?? 1))) : w)
  }
  // before the picture is taken: who stands in whose light, and all the light together
  relight() {
    const R = this.renderer
    if (this.stale) {
      this.stale = false
      R.setRenderTarget(this.rest)
      this.qRest.render(R)
    }
    this.freshen([this.qShade, this.shade], [this.qLive, this.live])
  }
  // how much work the light is: strips it is done in, and the size of the light map, 1 being all it has
  ease(parts, size) {
    this.parts = parts
    const w = this.LS * size
    if (this.live.width === w) return
    this.live.setSize(w, w)
    this.wide.value.set(w, w)
    this.whole = true
  }
}
