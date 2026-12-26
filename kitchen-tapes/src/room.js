import * as THREE from 'three/webgpu'
import { Fn, wgslFn, texture, sampler, uniform, attribute, varyingProperty, cameraIndex, cameraViewMatrix, cameraProjectionMatrix, screenCoordinate, vec4 } from 'three/tsl'
import { lib, W as LW } from './light.js'

// The room: ordinary triangles, but the light on them was worked out by a path tracer beforehand, for every lamp on its own.
const gunzip = async (b) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
// one long file with many in it
export const pak = (bin, meta) => (name) => bin.subarray(meta.files[name][0], meta.files[name][0] + meta.files[name][1])
// triangles, one column after the other; numbers of two bytes as two planes
async function solid(z, m) {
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
async function stack(files, w, h, repeat) {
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
const black = () => {
  const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
  t.needsUpdate = true
  return t
}

const vert = wgslFn(/* wgsl */ `
fn roomV(P: vec3f, P2: vec3f, V: mat4x4f, U: mat4x4f, Pm: mat4x4f, size: vec2f) -> mat4x4f { let v = V * vec4f(P, 1.0); let c = Pm * v; let v2 = U * vec4f(P2, 1.0); let w2 = max(-v2.z, 0.03); let w1 = max(-v.z, 0.03);
  let mv = clamp((v2.xy / w2 - v.xy / w1) * vec2f(Pm[0][0], Pm[1][1]) * 0.5 * size, vec2f(-90.0), vec2f(90.0)); return mat4x4f(c, vec4f(mv, 0.0, 0.0), vec4f(0.0), vec4f(0.0)); }`)
const octo = wgslFn(/* wgsl */ `fn octo(e0: vec2f) -> vec3f { let e = e0 * 2.0 - 1.0; var n = vec3f(e.xy, 1.0 - abs(e.x) - abs(e.y)); let t = clamp(-n.z, 0.0, 1.0); n.x += select(t, -t, n.x >= 0.0); n.y += select(t, -t, n.y >= 0.0); return normalize(n); }`)
// what a surface sends to the eye. moving things get their light here, the room's own is looked up
const surface = (moving) => wgslFn(/* wgsl */ `
fn surface${moving ? 'M' : 'R'}(P: vec3f, N0: vec3f, uv: vec2f, lm: vec2f, col: vec4f, m: vec2f, mv: vec2f, lens: vec4f, T: texture_2d<f32>, layers: texture_2d_array<f32>, ls: sampler, live: texture_2d<f32>, vs: sampler, env: texture_2d_array<f32>, es: sampler) -> vec4f {
  let ux = dpdx(uv); let uy = dpdy(uv); let eye = lt(T, 10).xyz; let D = eye - P; let d = length(D); let V = D / d; var N = normalize(N0); if (dot(N, V) < 0.0) { N = -N; } let layer = i32(round(col.w * 255.0)); let made = lt(T, 14).x;
  var A = pow(col.rgb, vec3f(2.2));
  // paint and pictures get blurred the way the camera moves and as far as they are out of focus: sixteen exposures alone would show as sixteen edges
  if (layer < 100) { let q = max(1.0, lens.x * abs(1.0 / d - 1.0 / lens.y) * lens.z); let l = length(mv); var gx = ux * q; var gy = uy * q; if (l > q) { let u = mv / l; gx = (ux * u.x + uy * u.y) * l; gy = (uy * u.x - ux * u.y) * q; } A *= pow(textureSampleGrad(layers, ls, uv, layer, gx, gy).rgb, vec3f(2.2)); }
${moving ? '' : `  if (P.y > 3.2) { let q = P.xz - vec2f(-0.36, 0.76); let e = q + 0.035 * vec2f(sin(q.y * 11.0 + 1.0) + 0.5 * sin(q.y * 27.0), sin(q.x * 13.0 + 2.0) + 0.5 * sin(q.x * 23.0 + q.y * 9.0)); let r2 = dot(e, e); A *= clamp(1.0 - lt(T, 14).y * (0.72 * exp(-r2 * 17.0) + 0.34 * exp(-r2 * 3.2)), 0.06, 1.0); }\n`}  if (layer >= 200) { return vec4f(enc(A * lt(T, 17 + layer - 200).w), 1.0); }                                     // lamps, and what is outside the window
  let rough = max(m.x, 0.04); let metal = m.y; ${moving ? `var E = reach(T, P, N, lm.x, 1, 0.03);` : `var E = textureSampleLevel(live, vs, lm, 0.0).rgb + mine(T, P, N);`}
  A = mix(A, vec3f(0.62), made); let dull = metal * (1.0 - made);
  // what it reflects: the room as it looks from its middle, pulled to where the ray really ends
  let R = reflect(-V, N); let C = lt(T, 11); let lo = lt(T, 12).xyz; let hi = lt(T, 13).xyz; let k3 = max((hi - P) / R, (lo - P) / R); let far = max(min(k3.x, min(k3.y, k3.z)), 0.05); let q = normalize(P + R * far - C.xyz);
  let e = vec2f(atan2(q.x, -q.z) * 0.15915494 + 0.5, acos(clamp(q.y, -1.0, 1.0)) * 0.31830989); let lod = C.w * sqrt(rough) * 1.15 - 0.6; let w = lt(T, 9); var S = vec3f(0.0); for (var i = 0; i < 3; i++) { if (w[i] > 0.0) { let g = textureSampleLevel(env, es, e, i, lod); S += g.rgb * g.rgb * g.rgb * (w[i] * lt(T, 21).x); } }
  let nv = clamp(dot(N, V), 0.0, 1.0); let F0 = mix(vec3f(0.04), A, dull); let F = F0 + (max(vec3f(1.0 - rough), F0) - F0) * pow(1.0 - nv, 5.0); if (m.x > 0.03) { S *= clamp(lumi(E) * lt(T, 21).y + 0.06, 0.0, 1.0); }
  let K = lt(T, 2); if (K.w > 0.0) { let L = K.xyz - P; let r2 = dot(L, L); let l = L / sqrt(r2); let c = lt(T, 3); S += c.rgb * (K.w * 3.14 * ggx(N, V, l, max(rough, 0.12)) / r2 * smoothstep(c.w - 0.06, c.w + 0.06, l.y)) / max(F0, vec3f(0.04)) * F0; }
  let f = lt(T, 4); if (f.w > 0.0) { let c = lt(T, 5); let a = f.xyz - vec3f(0.0, c.w, 0.0) - P; let up = vec3f(0.0, 2.0 * c.w, 0.0); let ru = dot(R, up); let s = clamp((dot(R, a) * ru - dot(a, up)) / max(dot(up, up) - ru * ru, 1e-5), 0.0, 1.0); let L = a + up * s; let r2 = dot(L, L) + 0.004; S += c.rgb * (f.w * 3.14 * ggx(N, V, normalize(L), max(rough, 0.16)) / r2) * ${moving ? '1.0' : 'clamp(lumi(E) * 6.0, 0.0, 1.0)'}; }
  let O = A * (1.0 - dull) * E * (1.0 - F * (1.0 - made)) + S * F * (1.0 - made); return vec4f(enc(O), 1.0); }`, [lib])

const target = (w, h, o = {}) => {
  const t = new THREE.RenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...o })
  t.texture.generateMipmaps = false
  t.texture.minFilter = t.texture.magFilter = THREE.LinearFilter
  return t
}
const quad = (node) => {
  const m = new THREE.NodeMaterial()
  m.fragmentNode = node
  m.depthTest = m.depthWrite = m.fog = m.lights = false
  return new THREE.QuadMesh(m)
}
// who stands in whose light, for every spot of the room: red the sun or the lamp, green the fire, blue the hood, alpha how closed in it is
const fnShade = wgslFn(/* wgsl */ `
fn shade(p: vec2f, pos: texture_2d<f32>, nor: texture_2d<f32>, T: texture_2d<f32>) -> vec4f { let a = textureLoad(pos, vec2i(p), 0); if (a.w < 0.5) { return vec4f(1.0); } let P = a.xyz; let N = textureLoad(nor, vec2i(p), 0).xyz;
  let S = lt(T, 0); let K = lt(T, 2); let F = lt(T, 4); var o = vec4f(1.0); o.w = close(T, P, N); let Q = P + N * 0.002;
  if (S.w > 0.0) { if (dot(N, S.xyz) > 0.0) { o.x = rods(T, Q, S.xyz * 4.0, 0.012, 0.0); } } else if (K.w > 0.0) { let L = K.xyz - Q; if (dot(N, L) > 0.0) { o.x = rods(T, Q, L, 0.03, 0.0); } }
  if (F.w > 0.0) { let L = F.xyz - Q; if (dot(N, L) > 0.0) { o.y = rods(T, Q, L, 0.09, 0.0); } }
  let H = lt(T, 16); if (H.w > 0.0) { let L = H.xyz - Q; if (dot(N, L) > 0.0) { o.z = rods(T, Q, L, 0.12, 0.0); } } return o; }`, [lib])
// all lamps together. part: how much of each lamp's light comes straight from it and can be stood in the way of
const fnLive = wgslFn(/* wgsl */ `
fn live(p: vec2f, a: texture_2d<f32>, b: texture_2d<f32>, c: texture_2d<f32>, part: texture_2d<f32>, sh: texture_2d<f32>, ss: sampler, size: vec2f, T: texture_2d<f32>, k: vec4f, who: vec4f) -> vec4f { let u = p / size; let w = lt(T, 9); let s = textureSampleLevel(sh, ss, u, 0.0); let f = textureSampleLevel(part, ss, u, 0.0).rgb; var o = vec3f(0.0); let ao = mix(1.0, s.w, 0.9);
  if (w.x > 0.0) { let v = textureSampleLevel(a, ss, u, 0.0).rgb; let z = free(s, who.x); o += unlog(v) * (k.x * w.x * (f.x * z + (1.0 - f.x) * ao)); }
  if (w.y > 0.0) { let v = textureSampleLevel(b, ss, u, 0.0).rgb; let z = free(s, who.y); o += unlog(v) * (k.y * w.y * (f.y * z + (1.0 - f.y) * ao)); }
  if (w.z > 0.0) { let v = textureSampleLevel(c, ss, u, 0.0).rgb; let z = free(s, who.z); o += unlog(v) * (k.z * w.z * (f.z * z + (1.0 - f.z) * ao)); }
  return vec4f(o, 1.0); }`, [lib])

export class Room {
  // light: the table (light.js); cams: what the exposures share (splats.js): where the camera is next, how big a picture is, the lens
  static async open(renderer, scene, bin, meta, light, cams, small) {
    const r = new Room(), f = pak(bin, meta), J = meta
    Object.assign(r, { renderer, meta, light })
    const [still, loose, layers, env, ...lights] = await Promise.all([solid(f('still'), J.still), solid(f('loose'), J.loose), stack(J.layers.map(f), J.layerSize, J.layerSize, true), stack(J.env.map(f), J.envSize[0], J.envSize[1], false), ...J.lights.map((n) => single(f('light-' + n))), single(f('part'))])
    env.wrapS = THREE.RepeatWrapping
    const part = lights.pop()
    while (lights.length < 3) lights.push(black())
    const T = texture(light.tex), L = texture(layers), E = texture(env), lo = J.lo, sz = J.size
    r.things = new Float32Array(J.names.length * 4 * 4 * 2)
    r.thingT = new THREE.DataTexture(r.things, 4, J.names.length * 2, THREE.RGBAFormat, THREE.FloatType)
    r.thingT.magFilter = r.thingT.minFilter = THREE.NearestFilter
    // where every spot of the light map is in the room: asked once
    const S = small ? 512 : 1024
    r.pos = target(S, S, { count: 1 }); r.nor = target(S, S)
    r.pos.texture.minFilter = r.pos.texture.magFilter = r.nor.texture.minFilter = r.nor.texture.magFilter = THREE.NearestFilter
    r.shade = target(S, S, { type: THREE.UnsignedByteType })
    const LS = small ? 1024 : J.lightSize
    r.live = target(LS, LS)
    const p = screenCoordinate.xy, sh = texture(r.shade.texture), la = texture(lights[0]), k = uniform(new THREE.Vector4(...J.scale, 0, 0, 0)), who = uniform(new THREE.Vector4(...J.blocks, -1, -1, -1))
    r.qShade = quad(fnShade({ p, pos: texture(r.pos.texture), nor: texture(r.nor.texture), T }))
    r.qLive = quad(fnLive({ p, a: la, b: texture(lights[1]), c: texture(lights[2]), part: texture(part), sh, ss: sampler(sh), size: uniform(new THREE.Vector2(LS, LS)), T, k, who }))
    const at = attribute('position', 'vec4'), a1 = attribute('a1', 'vec4'), a2 = attribute('a2', 'vec4'), a3 = attribute('a3', 'vec4'),
      vP = varyingProperty('vec3', 'vP'), vN = varyingProperty('vec3', 'vN'), vU = varyingProperty('vec4', 'vU'), vC = varyingProperty('vec4', 'vC'), vM = varyingProperty('vec4', 'vM'),
      live = texture(r.live.texture), locate = wgslFn(/* wgsl */ `fn locate(a: vec4f, lo: vec3f, sz: vec3f) -> vec3f { return lo + a.xyz * sz; }`), widen = wgslFn(/* wgsl */ `fn widen(u: vec4f, k: f32) -> vec4f { return vec4f(u.xy * k * 2.0 - k, u.zw); }`),
      held = wgslFn(/* wgsl */ `fn held(p: vec3f, w: f32, id: f32, t: f32, T: texture_2d<f32>) -> vec4f { let y = i32(round(id * 255.0)) * 2; var o = vec3f(0.0); for (var k = 0; k < 2; k++) { let q = o; o = textureLoad(T, vec2i(0, y + k), 0).xyz * p.x + textureLoad(T, vec2i(1, y + k), 0).xyz * p.y + textureLoad(T, vec2i(2, y + k), 0).xyz * p.z + textureLoad(T, vec2i(3, y + k), 0).xyz * w; if (k == 1) { o = mix(q, o, t); } } return vec4f(o, 1.0); }`)
    const build = (g, moving) => {
      const m = new THREE.NodeMaterial(), u = cams, id = a3.w, tex = texture(r.thingT), here = locate({ a: at, lo: uniform(new THREE.Vector3(...(moving ? J.loose.lo : lo))), sz: uniform(new THREE.Vector3(...(moving ? J.loose.size : sz))) }), n0 = octo({ e0: a1.xy }), t = u.time.element(cameraIndex)
      const P = moving ? held({ p: here, w: 1, id: at.w.mul(65535 / 255), t, T: tex }).xyz : here, P2 = moving ? held({ p: here, w: 1, id: at.w.mul(65535 / 255), t: t.add(u.dT), T: tex }).xyz : here, N = moving ? held({ p: n0, w: 0, id: at.w.mul(65535 / 255), t, T: tex }).xyz : n0
      m.vertexNode = Fn(() => {
        const o = vert({ P, P2, V: cameraViewMatrix, U: u.next.element(cameraIndex), Pm: cameraProjectionMatrix, size: u.size }).toVar()
        vP.assign(P); vN.assign(N); vU.assign(widen({ u: a2, k: J.wide })); vC.assign(a3); vM.assign(vec4(a1.zw, o.element(1).xy))
        return o.element(0)
      })()
      m.fragmentNode = surface(moving)({ P: vP, N0: vN, uv: vU.xy, lm: vU.zw, col: vC, m: vM.xy, mv: vM.zw, lens: u.blur, T, layers: L, ls: sampler(L), live, vs: sampler(live), env: E, es: sampler(E) })
      m.side = THREE.DoubleSide
      m.fog = m.lights = false
      const mesh = new THREE.Mesh(g, m)
      mesh.frustumCulled = mesh.matrixAutoUpdate = false
      scene.add(mesh)
      return mesh
    }
    r.still = build(still, false)
    r.loose = build(loose, true)
    // the light map's own picture of the room
    const flatScene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), lay = (node) => {
      const m = new THREE.NodeMaterial()
      m.vertexNode = wgslFn(/* wgsl */ `fn unfold(u: vec4f) -> vec4f { return vec4f(u.z * 2.0 - 1.0, 1.0 - u.w * 2.0, 0.5, 1.0); }`)({ u: a2 })
      m.fragmentNode = Fn(() => vec4(node, 1))()
      m.side = THREE.DoubleSide
      m.depthTest = m.depthWrite = m.fog = m.lights = false
      return m
    }, here = locate({ a: at, lo: uniform(new THREE.Vector3(...lo)), sz: uniform(new THREE.Vector3(...sz)) })
    for (const [node, t] of [[here.toVarying('uP'), r.pos], [octo({ e0: a1.xy }).toVarying('uN'), r.nor]]) {
      const mesh = new THREE.Mesh(still, lay(node))
      mesh.frustumCulled = false
      flatScene.clear()
      flatScene.add(mesh)
      renderer.setRenderTarget(t)
      renderer.clear()
      renderer.render(flatScene, cam)
    }
    renderer.setRenderTarget(null)
    return r
  }
  // where a thing is: a matrix, and what it was a picture ago
  put(name, M) {
    const i = this.meta.names.indexOf(name)
    if (i < 0) return
    const e = M.elements, D = this.things, o = i * 32
    D.copyWithin(o, o + 16, o + 32)
    for (let c = 0; c < 4; c++) for (let k = 0; k < 3; k++) D[o + 16 + c * 4 + k] = e[c * 4 + k]
  }
  cut() {
    for (let i = 0; i < this.meta.names.length; i++) this.things.copyWithin(i * 32, i * 32 + 16, i * 32 + 32)
  }
  step() {
    this.thingT.needsUpdate = true
  }
  // before the picture is taken: who stands in whose light, and all the light together
  relight() {
    if (this.slow && (this.skip = !this.skip)) return // a shadow that comes a sixtieth of a second late is not seen
    const R = this.renderer
    R.setRenderTarget(this.shade)
    this.qShade.render(R)
    R.setRenderTarget(this.live)
    this.qLive.render(R)
  }
}
