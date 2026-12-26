import * as THREE from 'three/webgpu'
import { Fn, wgslFn, texture, uniform, uniformArray, attribute, varyingProperty, cameraIndex, cameraViewMatrix, cameraProjectionMatrix, screenCoordinate, int } from 'three/tsl'
import { lib } from './light.js'

// Somebody made of 39,000 soft coloured blobs ("Gaussian splats") that hang on a skeleton. Every blob is placed for every exposure on its own,
// so hands and the camera itself blur the way they should. What light each one gets is worked out once for every picture (light.js).
export const MAXN = 16
const HALF = (() => {
  const t = new Float32Array(65536)
  for (let h = 0; h < 65536; h++) {
    const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, f = h & 1023
    t[h] = e === 0 ? s * f * 2 ** -24 : e === 31 ? 0 : s * 2 ** (e - 15) * (1 + f / 1024)
  }
  return t
})()

// the file: one column after the other, 16-bit ones as two planes of bytes
export async function unpack(gz, meta) {
  const raw = new Uint8Array(await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), n = meta.n, c = {}
  let o = 0
  for (const [name, k, bytes, diff] of meta.layout) {
    const a = (c[name] = bytes === 2 ? new Uint16Array(n * k) : new Uint8Array(n * k))
    for (let j = 0; j < k; j++) {
      if (bytes === 2) {
        for (let i = 0, p = 0; i < n; i++) {
          let v = raw[o + i] | (raw[o + n + i] << 8)
          if (diff) v = p = (p + v) & 65535
          a[i * k + j] = v
        }
        o += 2 * n
      } else {
        for (let i = 0; i < n; i++) a[i * k + j] = raw[o + i]
        o += n
      }
    }
  }
  return body(c, n, meta, raw.subarray(o))
}
const dress = (T, g, c, i) => {
  const q = c.chol, i6 = i * 6
  T[g] = q[i6] | (q[i6 + 1] << 16)                                        // L00 L10
  T[g + 1] = q[i6 + 2] | (q[i6 + 3] << 16)                                // L11 L20
  T[g + 2] = q[i6 + 4] | (q[i6 + 5] << 16)                                // L21 L22
  let s = 0
  for (let j = 0; j < 6; j++) s += HALF[q[i6 + j]] ** 2
  return 2.6 * Math.sqrt(s)
}
const rgb = (a, i) => a[i * 3] | (a[i * 3 + 1] << 8) | (a[i * 3 + 2] << 16)

// somebody made of blobs that hang on a skeleton, four bones each, standing with his arms out
function body(c, n, meta, rest) {
  const pos = new Float32Array(n * 3), rad = new Float32Array(n), bw = new Float32Array(n * 4), W = 4096, H = Math.ceil(n / 1024), T = new Uint32Array(W * H * 4), F = new Float32Array(T.buffer)
  for (let i = 0; i < n; i++) {
    const g = i * 16
    for (let j = 0; j < 3; j++) pos[i * 3 + j] = F[g + j] = (c.pos[i * 3 + j] / 65535 - 0.5) * 2 * meta.box
    T[g + 3] = c.bi[i * 4] | (c.bi[i * 4 + 1] << 8) | (c.bi[i * 4 + 2] << 16) | (c.bi[i * 4 + 3] << 24)
    rad[i] = dress(T, g + 4, c, i)
    T[g + 7] = c.a[i] | (rgb(c.c0, i) << 8)
    T[g + 8] = c.bw[i * 4] | (c.bw[i * 4 + 1] << 8) | (c.bw[i * 4 + 2] << 16) | (c.bw[i * 4 + 3] << 24)
    T[g + 9] = rgb(c.nor, i)
    T[g + 10] = (c.part ? c.part[i] : 0) | ((c.ao ? c.ao[i] : 255) << 8) // 2 inside the mouth, 3 in the eyes; how open it lies to the light
    for (let j = 0; j < 4; j++) bw[i * 4 + j] = c.bw[i * 4 + j] / 255
  }
  const moves = {}
  for (const k in meta.clips) {
    const m = meta.clips[k], N = m.n * 220, q = new Float32Array(N), b = rest.subarray(m.at, m.at + 2 * N)
    for (let ch = 0, o = 0; ch < 220; ch++) for (let f = 0, p = 0; f < m.n; f++, o++) { p = (p + (b[o] | (b[o + N] << 8))) & 65535; q[f * 220 + ch] = (p > 32767 ? p - 65536 : p) / 32767 }
    moves[k] = { n: m.n, q, h: m.h, speed: m.speed, hip: m.hip }
  }
  return { n, T, W, H, moves, J: meta.J, parents: meta.parents, sole: meta.sole, lid: meta.lid || [0.6, 0.45, 0.4], up: meta.up || [0, 0, 0], sort: { n, pos, rad, bi: c.bi, bw } }
}

// farthest first. It runs in a worker, so it can't use anything from outside itself.
export function makeSorter(d) {
  const { n, pos: P, rad, bi, bw } = d, Z = new Float32Array(n), id = new Uint32Array(n), cnt = new Uint32Array(16385)
  return (v, out, B) => {
    const [ex, ey, ez, rx, ry, rz, ux, uy, uz, fx, fy, fz, kx, ky] = v, sx = Math.hypot(1, kx), sy = Math.hypot(1, ky)
    let m = 0, lo = 1e9, hi = 0
    for (let i = 0; i < n; i++) {
      const a = P[i * 3], b = P[i * 3 + 1], c = P[i * 3 + 2]
      let x = -ex, y = -ey, z = -ez
      for (let k = 0; k < 4; k++) {
        const w = bw[i * 4 + k]
        if (!w) continue
        const o = bi[i * 4 + k] * 12
        x += w * (B[o] * a + B[o + 1] * b + B[o + 2] * c + B[o + 3]); y += w * (B[o + 4] * a + B[o + 5] * b + B[o + 6] * c + B[o + 7]); z += w * (B[o + 8] * a + B[o + 9] * b + B[o + 10] * c + B[o + 11])
      }
      const w = x * fx + y * fy + z * fz, R = rad[i]
      if (w < 0.05) continue
      const X = x * rx + y * ry + z * rz, Y = x * ux + y * uy + z * uz
      if ((X < 0 ? -X : X) - kx * w > R * sx || (Y < 0 ? -Y : Y) - ky * w > R * sy) continue
      Z[m] = w; id[m++] = i
      if (w < lo) lo = w
      if (w > hi) hi = w
    }
    cnt.fill(0)
    const k = 16383 / Math.max(1e-6, hi - lo)
    for (let i = 0; i < m; i++) cnt[(((hi - Z[i]) * k) | 0) + 1]++
    for (let i = 1; i < 16385; i++) cnt[i] += cnt[i - 1]
    for (let i = 0; i < m; i++) out[cnt[((hi - Z[i]) * k) | 0]++] = id[i]
    return m
  }
}

const COLUMNS = `let l0 = unpack2x16float(b.x); let l1 = unpack2x16float(b.y); let l2 = unpack2x16float(b.z); M0 = vec3f(l0.x, l0.y, l1.y); M1 = vec3f(0.0, l1.x, l2.x); M2 = vec3f(0.0, 0.0, l2.y);`
// where blob k is: p with last picture's bones, q with this one's
const BONES = `let bt = vec2i(i32(k & 1023u) * 4, i32(k >> 10u)); let a = textureLoad(bodyT, bt, 0); let b = textureLoad(bodyT, bt + vec2i(1, 0), 0); let e = textureLoad(bodyT, bt + vec2i(2, 0), 0); let face = textureLoad(bones, vec2i(12, 2), 0); let part = e.z & 255u;
  var A0 = vec4f(0.0); var A1 = vec4f(0.0); var A2 = vec4f(0.0); var B0 = vec4f(0.0); var B1 = vec4f(0.0); var B2 = vec4f(0.0); let w = unpack4x8unorm(e.x);
  for (var i = 0; i < 4; i++) { if (w[i] <= 0.0) { continue; } let j = i32((a.w >> (8u * u32(i))) & 255u) * 3; A0 += w[i] * textureLoad(bones, vec2i(j, 0), 0); A1 += w[i] * textureLoad(bones, vec2i(j + 1, 0), 0); A2 += w[i] * textureLoad(bones, vec2i(j + 2, 0), 0); B0 += w[i] * textureLoad(bones, vec2i(j, 1), 0); B1 += w[i] * textureLoad(bones, vec2i(j + 1, 1), 0); B2 += w[i] * textureLoad(bones, vec2i(j + 2, 1), 0); }
  let x = vec4f(bitcast<vec3f>(a.xyz), 1.0); let p = vec3f(dot(A0, x), dot(A1, x), dot(A2, x)); let q = vec3f(dot(B0, x), dot(B1, x), dot(B2, x)); let R = transpose(mat3x3f(B0.xyz, B1.xyz, B2.xyz));`
const SOMEBODY = `
  ${BONES} al = f32(b.w & 255u) / 255.0; if (part == 2u) { al *= face.x; if (al < 0.0045) { return o; } } bits = face.z; P = mix(p, q, t); P2 = mix(p, q, t + dT); ${COLUMNS}
  M0 = R * M0; M1 = R * M1; M2 = R * M2; col = textureLoad(lit, vec2i(i32(k & 1023u), i32(k >> 10u)), 0).rgb;`
// the light on every blob, one dot of a small picture each
const fnLit = wgslFn(/* wgsl */ `
fn lit(at: vec2f, n: u32, bodyT: texture_2d<u32>, bones: texture_2d<f32>, T: texture_2d<f32>, tint: vec3f) -> vec4f { let k = u32(at.x) + u32(at.y) * 1024u; if (k >= n) { return vec4f(0.0); } ${BONES}
  var col = vec3f(vec3u((b.w >> 8u) & 255u, (b.w >> 16u) & 255u, b.w >> 24u)) / 255.0; if (part == 3u) { col = mix(col, textureLoad(bones, vec2i(13, 2), 0).rgb, face.y); } let N = normalize(R * unpack4x8snorm(e.y).xyz); let ao = f32((e.z >> 8u) & 255u) / 255.0;
  let E = reach(T, q, N, ao, 0, 0.03); return vec4f(enc(dec(col) * tint * E), 1.0); }`, [lib])
const projection = wgslFn(/* wgsl */ `
fn splat(k: u32, corner: vec2f, V: mat4x4f, U: mat4x4f, Pm: mat4x4f, t: f32, dT: f32, size: vec2f, lens: vec2f, bodyT: texture_2d<u32>, bones: texture_2d<f32>, lit: texture_2d<f32>) -> mat4x4f {
  var o = mat4x4f(vec4f(0.0, 0.0, 2.0, 1.0), vec4f(0.0), vec4f(0.0), vec4f(0.0));
  var P: vec3f; var P2: vec3f; var M0: vec3f; var M1: vec3f; var M2: vec3f; var al: f32; var col: vec3f; var bits = 0.0;
  ${SOMEBODY}
  // what they are made of: every blob drawn in to a round bead, about as big as it was
  if (bits > 0.0) { let bead = sqrt(dot(M0, M0) + dot(M1, M1) + dot(M2, M2)) * 0.27; M0 = mix(M0, vec3f(bead, 0.0, 0.0), bits); M1 = mix(M1, vec3f(0.0, bead, 0.0), bits); M2 = mix(M2, vec3f(0.0, 0.0, bead), bits); al = mix(al, smoothstep(0.12, 0.3, al), bits); }
  let v = (V * vec4f(P, 1.0)).xyz; let z = -v.z; if (z < 0.05) { return o; } let near = Pm * vec4f(v.xy, v.z + 0.012, 1.0);
  let s = vec2f(Pm[0][0], Pm[1][1]) * 0.5 * size; let ndc = (Pm * vec4f(v, 1.0)).xy / z; let qv = clamp(v.xy / z, -1.3 / vec2f(Pm[0][0], Pm[1][1]) - 0.1, 1.3 / vec2f(Pm[0][0], Pm[1][1]) + 0.1);
  // how the blob's own axes land on the picture
  let rx = vec3f(V[0].x, V[1].x, V[2].x); let ry = vec3f(V[0].y, V[1].y, V[2].y); let rz = vec3f(V[0].z, V[1].z, V[2].z); let uu = s.x / z * (rx + qv.x * rz); let ww = s.y / z * (ry + qv.y * rz);
  let au = vec3f(dot(M0, uu), dot(M1, uu), dot(M2, uu)); let aw = vec3f(dot(M0, ww), dot(M1, ww), dot(M2, ww));
  var A = dot(au, au) + 0.16; var B = dot(au, aw); var C = dot(aw, aw) + 0.16; let d0 = A * C - B * B;
  // the way it moves until the next exposure, and the part of the lens this exposure stands for, are both added as blur
  let v2 = (U * vec4f(P2, 1.0)).xyz; let mv = clamp((v2.xy / max(-v2.z, 0.05) - v.xy / z) * s, vec2f(-90.0), vec2f(90.0)); let rd = lens.x * abs(1.0 / z - 1.0 / lens.y) * s;
  A += mv.x * mv.x / 12.0 + rd.x * rd.x * 0.25; B += mv.x * mv.y / 12.0; C += mv.y * mv.y / 12.0 + rd.y * rd.y * 0.25; al *= sqrt(max(d0, 1e-6) / max(A * C - B * B, 1e-6)); if (al < 0.0045) { return o; }
  let h = 0.5 * (A - C); let r = length(vec2f(h, B)); let m = 0.5 * (A + C); let sg = sqrt(vec2f(m + r, max(m - r, 0.05)));
  var ax = select(vec2f(B, r - h), vec2f(h + r, B), h >= 0.0); ax = select(vec2f(1.0, 0.0), normalize(ax), r > 1e-6);
  let ee = min(3.0, sqrt(2.0 * log(max(255.0 * al, 1.01)))) * corner; let px = ee.x * sg.x * ax + ee.y * sg.y * vec2f(-ax.y, ax.x);
  let pos = ndc + px / (0.5 * size); if (any(abs(ndc) > 1.0 + 3.0 * vec2f(sg.x) / (0.5 * size))) { return o; }
  o[0] = vec4f(pos, clamp(near.z / near.w, 0.0, 1.0), 1.0); o[1] = vec4f(col, al); o[2] = vec4f(ee, bits, 0.0); return o;
}`)
const dotFn = wgslFn(/* wgsl */ `
fn dotOf(c: vec4f, o: vec3f) -> vec4f { let r2 = dot(o.xy, o.xy); let a = min(0.99, c.a * mix(exp(-0.5 * r2), smoothstep(3.4, 1.9, r2), o.z)); return vec4f(c.rgb * a, a); }`)

export class Splats {
  constructor(scene, renderer, light) {
    this.scene = scene
    this.renderer = renderer
    this.light = light
    this.wait = false
    this.u = {
      time: uniformArray(new Array(MAXN).fill(0), 'float'),
      next: uniformArray(Array.from({ length: MAXN }, () => new THREE.Matrix4()), 'mat4'),
      dT: uniform(0),
      size: uniform(new THREE.Vector2(720, 240)),
      lens: uniform(new THREE.Vector2(0, 1)),
      blur: uniform(new THREE.Vector4(0, 1, 1, 0)),
      tint: uniform(new THREE.Vector3(1, 1, 1)),
    }
  }
  // who: somebody on a skeleton (body.js)
  add(who) {
    const d = who.d, n = d.n, g = new THREE.InstancedBufferGeometry(), order = new THREE.InstancedBufferAttribute(new Uint32Array(n), 1), u = this.u, m = new THREE.NodeMaterial()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3))
    g.setIndex([0, 1, 2, 2, 1, 3])
    order.setUsage(THREE.DynamicDrawUsage)
    order.gpuType = THREE.IntType
    g.setAttribute('order', order)
    g.instanceCount = 0
    const t = new THREE.DataTexture(d.T, d.W, d.H, THREE.RGBAIntegerFormat, THREE.UnsignedIntType)
    t.magFilter = t.minFilter = THREE.NearestFilter
    t.generateMipmaps = false
    t.needsUpdate = true
    const lit = (this.lit = new THREE.RenderTarget(1024, d.H, { type: THREE.HalfFloatType, depthBuffer: false }))
    lit.texture.generateMipmaps = false
    lit.texture.minFilter = lit.texture.magFilter = THREE.NearestFilter
    const bodyT = texture(t), bones = texture(who.tex), q = new THREE.NodeMaterial()
    q.fragmentNode = fnLit({ at: screenCoordinate.xy, n: uniform(n, 'uint'), bodyT, bones, T: texture(this.light.tex), tint: u.tint })
    q.depthTest = q.depthWrite = q.fog = q.lights = false
    this.qLit = new THREE.QuadMesh(q)
    const col = varyingProperty('vec4', 'vCol'), off = varyingProperty('vec3', 'vOff')
    m.vertexNode = Fn(() => {
      const r = projection({ k: attribute('order', 'uint'), corner: attribute('position', 'vec3').xy, V: cameraViewMatrix, U: u.next.element(cameraIndex), Pm: cameraProjectionMatrix, t: u.time.element(cameraIndex), dT: u.dT, size: u.size, lens: u.lens, bodyT, bones, lit: texture(lit.texture) }).toVar()
      col.assign(r.element(int(1)))
      off.assign(r.element(int(2)).xyz)
      return r.element(int(0))
    })()
    m.fragmentNode = dotFn({ c: col, o: off })
    m.transparent = true
    m.depthTest = true
    m.depthWrite = m.fog = m.lights = false
    m.side = THREE.DoubleSide
    m.blending = THREE.CustomBlending
    m.blendEquation = THREE.AddEquation
    m.blendSrc = m.blendSrcAlpha = THREE.OneFactor
    m.blendDst = m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor
    const mesh = new THREE.Mesh(g, m)
    mesh.frustumCulled = mesh.matrixAutoUpdate = false
    this.scene.add(mesh)
    Object.assign(this, { mesh, order, n, who, data: { n, pos: d.sort.pos, rad: d.sort.rad, bi: d.sort.bi, bw: d.sort.bw } })
    try {
      const code = `const make=${makeSorter.toString()};let S;onmessage=e=>{const d=e.data;if(d.data){S=make(d.data);return}const o=new Uint32Array(d.buf);const m=S(d.v,o,d.bones);postMessage({m,buf:d.buf},[d.buf])}`
      this.worker = typeof Worker === 'undefined' ? null : new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })))
      if (this.worker) {
        this.worker.onmessage = ({ data: { m, buf } }) => {
          this.order.array.set(new Uint32Array(buf, 0, m))
          this.set(m)
          this.buf = buf
          this.wait = false
        }
        this.worker.onerror = (e) => { console.warn('sorting on the main thread', e.message); this.worker = null; this.wait = false }
        this.worker.postMessage({ data: this.data })
      }
    } catch { this.worker = null }
  }
  set(m) {
    this.order.clearUpdateRanges?.()
    this.order.addUpdateRange(0, Math.max(1, m))
    this.order.needsUpdate = true
    this.mesh.geometry.instanceCount = m
    this.drawn = m
  }
  relight() {
    this.renderer.setRenderTarget(this.lit)
    this.qLit.render(this.renderer)
  }
  // v: eye, right, up, forward, half-angles. now = don't wait for the worker
  sortFor(v, now) {
    const bones = this.who.cur
    if (this.worker && !now) {
      if (this.wait) return
      this.wait = true
      const buf = this.buf || new ArrayBuffer(this.n * 4)
      this.buf = null
      this.worker.postMessage({ v, buf, bones }, [buf])
    } else this.set((this.sort ||= makeSorter(this.data))(v, this.order.array, bones))
  }
}
