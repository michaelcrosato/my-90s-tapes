import * as THREE from 'three/webgpu'
import { Fn, wgslFn, texture, sampler, uniform, uniformArray, attribute, varyingProperty, cameraIndex, cameraViewMatrix, cameraProjectionMatrix, float, vec4 } from 'three/tsl'
import { lib } from './light.js'

// What hangs in the air over the pan: fire (a small simulation of burning brandy, played back), steam and smoke, the gas flames, a splash from a
// bottle, and dust where the sun comes in.
const upright = wgslFn(/* wgsl */ `
fn upright(c: vec2f, at: vec3f, size: vec2f, V: mat4x4f, Pm: mat4x4f, lean: f32) -> vec4f { let r = normalize(vec3f(V[0].x, 0.0, V[2].x)); let f = vec3f(V[0].z, 0.0, V[2].z); let P = at + r * c.x * size.x + vec3f(0.0, c.y * size.y, 0.0) + f * lean * c.y; return Pm * V * vec4f(P, 1.0); }`)
const over = (m) => {
  m.transparent = m.depthTest = true
  m.depthWrite = m.fog = m.lights = false
  m.side = THREE.DoubleSide
  m.blending = THREE.CustomBlending
  m.blendEquation = THREE.AddEquation
  m.blendSrc = m.blendSrcAlpha = THREE.OneFactor
  m.blendDst = m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor
  return m
}
const plane = (n = 1) => {
  const g = n > 1 ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3))
  g.setIndex([0, 1, 2, 2, 1, 3])
  if (n > 1) {
    g.instanceCount = n
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n }, (_, i) => i), 1))
  }
  return g
}
// the fire as it was simulated: one brightness for each dot, cols x rows small pictures. The colour comes from how hot it is
const fnFire = wgslFn(/* wgsl */ `
fn fire(c: vec2f, tex: texture_2d<f32>, sm: sampler, at: vec4f, grid: vec4f) -> vec4f { let n = grid.x * grid.y; let f0 = clamp(floor(at.x), 0.0, n - 1.0); let f1 = min(f0 + 1.0, n - 1.0); let x = clamp(select(c.x, -c.x, at.z > 0.5) * 0.5 + 0.5, 0.01, 0.99); let y = clamp(1.0 - c.y, 0.006, 0.994);
  let g = vec2f(1.0 / grid.x, 1.0 / grid.y); let a = textureSampleLevel(tex, sm, (vec2f(f0 % grid.x, floor(f0 / grid.x)) + vec2f(x, y)) * g, 0.0).r; let b = textureSampleLevel(tex, sm, (vec2f(f1 % grid.x, floor(f1 / grid.x)) + vec2f(x, y)) * g, 0.0).r; var e = mix(a, b, fract(at.x)); e = e * e * at.y;
  // thin and blue at the bottom where it burns clean, yellow where there is soot to glow
  let h = c.y; let low = exp(-h * 9.0); let warm = mix(vec3f(1.0, 0.36, 0.055), vec3f(1.0, 0.62, 0.22), smoothstep(0.35, 0.95, e)); let col = warm * (e * (1.0 - 0.55 * low)) + vec3f(0.03, 0.09, 0.40) * (low * min(e * 2.0, 0.35)); return vec4f(enc(col * at.w), e * 0.35); }`, [lib])
// steam and smoke: noise that climbs, thinner the higher it gets
const fnSmoke = wgslFn(/* wgsl */ `
fn smoke(c: vec2f, t: f32, k: vec4f, lit: vec3f, seed: f32) -> vec4f { let y = c.y; let wide = 0.16 + 0.55 * y; let sway = (nz(vec2f(y * 1.6 - t * 0.33, seed)) - 0.5) * (0.25 + 0.9 * y); let x = (c.x - sway) / wide; if (abs(x) > 1.6) { return vec4f(0.0); }
  let q = vec2f(x * (1.1 + 0.8 * y) + seed * 7.0, y * 3.4 - t * k.y); let w1 = nz(q * 1.3 + vec2f(0.0, -t * 0.3)); let w2 = nz(q * 1.3 + vec2f(5.2, 1.3 - t * 0.25)); let d = nz(q + 1.5 * vec2f(w1, w2)) * 0.62 + nz(q * 2.3 + 2.2 * vec2f(w2, w1)) * 0.38;
  let a = clamp(smoothstep(0.42, 0.85, d) * exp(-x * x * 1.6) * smoothstep(0.0, 0.10, y) * pow(1.0 - y, 1.35) * k.x, 0.0, 0.8); return vec4f(enc(lit) * a, a); }
fn nh(p: vec2f) -> f32 { var q = fract(p * vec2f(0.1031, 0.1030)); q += dot(q, q.yx + 33.33); return fract((q.x + q.y) * q.x * 7.31 + q.y); }
fn nz(p: vec2f) -> f32 { let i = floor(p); let f = p - i; let u = f * f * (3.0 - 2.0 * f); return mix(mix(nh(i), nh(i + vec2f(1.0, 0.0)), u.x), mix(nh(i + vec2f(0.0, 1.0)), nh(i + vec2f(1.0, 1.0)), u.x), u.y); }`, [lib])
const fnGas = wgslFn(/* wgsl */ `fn gas(c: vec2f, k: f32) -> vec4f { let y = c.y; let w = 0.85 * sqrt(max(0.0, 1.0 - y)) * smoothstep(-0.05, 0.25, y); let e = exp(-pow(abs(c.x) / max(w, 0.02), 4.0) * 1.2) * (1.0 - y); let core = exp(-c.x * c.x * 9.0 - y * 5.0); return vec4f(enc((vec3f(0.05, 0.16, 0.95) * e + vec3f(0.25, 0.5, 1.0) * core * 0.6) * k), e * 0.15); }`, [lib])
const fnMote = wgslFn(/* wgsl */ `fn mote(c: vec2f, b: f32) -> vec4f { let q = vec2f(c.x, c.y * 2.0 - 1.0); let e = max(0.0, 1.0 - dot(q, q)); return vec4f(enc(vec3f(1.0, 0.84, 0.62) * (b * e)), 0.0); }`, [lib])
// a speck of dust: where it floats now, and whether the sun is on it
const fnDrift = wgslFn(/* wgsl */ `fn drift(i: f32, t: f32, T: texture_2d<f32>) -> vec4f { let a = fract(i * vec3f(0.754877, 0.569840, 0.351207) + vec3f(0.31, 0.17, 0.73)); let s = i * 1.7; let p = vec3f(-1.0 + 1.9 * a.x, 1.0 + 1.35 * a.y, -0.9 + 2.3 * a.z) + 0.10 * vec3f(sin(t * 0.13 + s), sin(t * 0.09 + s * 1.3) + 0.4 * sin(t * 0.31 + s), sin(t * 0.11 + s * 0.7)); return vec4f(p, sunny(T, p) * lt(T, 0).w * (0.35 + 0.65 * fract(i * 0.618))); }`, [lib])

const FPS = 24
export class Air {
  static async open(scene, data, light, cams, tape) {
    const a = new Air(), T = texture(light.tex), pos = attribute('position', 'vec3').xy, uv = varyingProperty('vec2', 'vAir'), add = (g, m) => { const o = new THREE.Mesh(g, over(m)); o.frustumCulled = o.matrixAutoUpdate = false; scene.add(o); return o }
    Object.assign(a, { light, tape, at: null, t: 0 })
    const board = (at, size, lean = uniform(0)) => Fn(() => { uv.assign(pos); return upright({ c: pos, at, size, V: cameraViewMatrix, Pm: cameraProjectionMatrix, lean }) })()
    // steam, always a little
    a.u = { smokeAt: uniform(new THREE.Vector3()), smoke: uniform(new THREE.Vector4(0, 1, 0, 0)), lit: uniform(new THREE.Vector3(1, 1, 1)), t: uniform(0), fireAt: uniform(new THREE.Vector3()), fire: uniform(new THREE.Vector4(0, 0, 0, 0)), gas: uniform(1), lean: uniform(0) }
    a.smokes = [0, 1].map((i) => {
      const m = new THREE.NodeMaterial()
      m.vertexNode = board(a.u.smokeAt, uniform(new THREE.Vector2(i ? 0.42 : 0.3, i ? 1.5 : 0.95)))
      m.fragmentNode = fnSmoke({ c: uv, t: a.u.t, k: a.u.smoke, lit: a.u.lit, seed: float(i * 0.37 + 0.2) })
      return add(plane(), m)
    })
    // the ring of gas flames under the pan
    {
      const m = new THREE.NodeMaterial(), i = attribute('seed', 'float'), H = tape.hob
      const ring = wgslFn(/* wgsl */ `fn ring(i: f32, h: vec3f) -> vec3f { let a = i * 0.3141593 + 0.1; return h + vec3f(cos(a) * 0.046, -0.016, sin(a) * 0.046); }`)({ i, h: uniform(new THREE.Vector3(...H)) })
      m.vertexNode = Fn(() => { uv.assign(pos); return upright({ c: pos, at: ring, size: wgslFn(/* wgsl */ `fn lick(i: f32, t: f32, k: f32) -> vec2f { return vec2f(0.0055, 0.019 * (0.8 + 0.2 * sin(t * 31.0 + i * 5.1) * sin(t * 23.0 + i * 2.3)) * k); }`)({ i, t: a.u.t, k: a.u.gas }), V: cameraViewMatrix, Pm: cameraProjectionMatrix, lean: uniform(0) }) })()
      m.fragmentNode = fnGas({ c: uv, k: uniform(tape.gas) })
      a.gas = add(plane(20), m)
    }
    if (data?.meta?.frames) {
      const im = await createImageBitmap(new Blob([data.bin])), t = new THREE.Texture(im), m = new THREE.NodeMaterial(), f = data.meta
      Object.assign(t, { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.NoColorSpace, needsUpdate: true })
      const tx = texture(t)
      m.vertexNode = board(a.u.fireAt, uniform(new THREE.Vector2(f.wide / 2, f.high)), a.u.lean)
      m.fragmentNode = fnFire({ c: uv, tex: tx, sm: sampler(tx), at: a.u.fire, grid: uniform(new THREE.Vector4(f.cols, f.rows, 0, 0)) })
      a.flame = add(plane(), m)
      a.frames = f.frames
    }
    if (tape.dust) {
      const m = new THREE.NodeMaterial(), i = attribute('seed', 'float'), b = varyingProperty('float', 'vMote')
      m.vertexNode = Fn(() => { const p = fnDrift({ i, t: a.u.t, T }).toVar(); uv.assign(pos); b.assign(p.w); return upright({ c: pos, at: p.xyz, size: uniform(new THREE.Vector2(0.0008, 0.0016)), V: cameraViewMatrix, Pm: cameraProjectionMatrix, lean: uniform(0) }) })()
      m.fragmentNode = fnMote({ c: uv, b: b.mul(tape.dust) })
      a.dust = add(plane(220), m)
    }
    if (tape.pours) {
      // the splash: a thin ribbon along the way a drop would fall
      a.drops = uniformArray(Array.from({ length: 12 }, () => new THREE.Vector4()), 'vec4')
      const g = new THREE.BufferGeometry(), P = [], I = [], m = new THREE.NodeMaterial(), n = attribute('position', 'vec3')
      for (let i = 0; i < 12; i++) P.push(i, -1, 0, i, 1, 0)
      for (let i = 0; i < 11; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3)
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3))
      g.setIndex(I)
      m.vertexNode = Fn(() => { uv.assign(n.xy); return wgslFn(/* wgsl */ `fn ribbon(p: vec4f, s: f32, V: mat4x4f, Pm: mat4x4f) -> vec4f { let r = vec3f(V[0].x, V[1].x, V[2].x); return Pm * V * vec4f(p.xyz + r * s * p.w, 1.0); }`)({ p: a.drops.element(n.x.toInt()), s: n.y, V: cameraViewMatrix, Pm: cameraProjectionMatrix }) })()
      m.fragmentNode = wgslFn(/* wgsl */ `fn liquor(c: vec2f, lit: vec3f) -> vec4f { let e = 1.0 - c.y * c.y; let s = exp(-(c.y + 0.35) * (c.y + 0.35) * 22.0); let a = 0.45 + 0.25 * e; return vec4f(enc(lit * (vec3f(0.42, 0.17, 0.03) * 0.7 + s * 1.6)) * a, a); }`, [lib])({ c: uv, lit: a.u.lit })
      a.pour = add(g, m)
    }
    return a
  }
  step(sim, dt) {
    const { who, tape } = sim, u = this.u, s = sim.state, e = who.things.pan.M.elements
    this.t += dt
    u.t.value = this.t % 4096
    u.smokeAt.value.set(e[12], e[13] + 0.02, e[14])
    const k = tape.steam(sim)
    u.smoke.value.set(k.much, k.fast, 0, 0)
    u.lit.value.set(...k.lit)
    u.gas.value = 0.85 + 0.15 * Math.sin(this.t * 3.1)
    if (this.flame) {
      // it starts burning the moment he lights it, and is played to the end, unless the scene begins again
      if (this.take !== sim.take) { this.take = sim.take; this.at = null }
      if (who.fire && this.at === null) { this.at = 0; this.other = !this.other }
      if (this.at !== null) { this.at += dt * FPS; if (this.at >= this.frames - 1) this.at = who.fire ? this.frames * 0.45 : null }
      this.flame.visible = this.at !== null
      u.fireAt.value.set(e[12], e[13] + 0.004, e[14])
      u.fire.value.set(this.at ?? 0, 1, this.other ? 1 : 0, 5.5)
    }
    if (this.pour) {
      this.pour.visible = who.pour > 0
      if (who.pour) {
        const b = who.things.bottle.M.elements, p = [b[12] + b[4] * 0.272, b[13] + b[5] * 0.272, b[14] + b[6] * 0.272], v = [b[4] * 0.55, b[5] * 0.55, b[6] * 0.55], floor = e[13] + 0.012, T = (v[1] + Math.sqrt(v[1] ** 2 + 19.62 * Math.max(0.01, p[1] - floor))) / 9.81
        for (let i = 0; i < 12; i++) { const t = (T * i) / 11, w = 0.0042 * (1 - 0.45 * (i / 11)) * (1 + 0.3 * Math.sin(i * 1.9 - this.t * 40)); this.drops.array[i].set(p[0] + v[0] * t + 0.003 * Math.sin(i + this.t * 31), p[1] + v[1] * t - 4.905 * t * t, p[2] + v[2] * t, w) }
      }
    }
  }
}
