import * as THREE from 'three/webgpu'
import { Fn, wgsl, wgslFn, texture, uniform, uniformArray, attribute, varyingProperty, cameraIndex, cameraViewMatrix, cameraProjectionMatrix, screenCoordinate, int } from 'three/tsl'
import { lib } from './light.js'
import { none } from './face.js'

// Somebody made of 39,000 soft coloured blobs ("Gaussian splats") that hang on a skeleton, and a place made of half a million more of them (yard.js).
// Every blob is placed for every exposure on its own, so hands and the camera itself blur the way they should. What light each one gets is worked out
// once for every picture (light.js).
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
// Ten more bones than the skeleton has joints, five for each arm: half of what the upper arm turns, and all of it; a third, two thirds and all of what the
// forearm turns (body.js, bones). Every blob on an arm hangs on the two it lies between, so skin and sleeves wind along the arm instead of tearing at its joints
// (and one for long hair, which hangs between head and chest and swings)
export const TWIST = 55, HAIR = 65, BONES = 66
function twisted(c, pos, n, J) {
  const at = (k) => [J[k * 3], J[k * 3 + 1], J[k * 3 + 2]], arms = [0, 1].map((k) => [[16 + k, 18 + k, [16 + k, TWIST + 5 * k, TWIST + 5 * k + 1]], [18 + k, 20 + k, [18 + k, TWIST + 5 * k + 2, TWIST + 5 * k + 3, TWIST + 5 * k + 4]]]).flat().map(([a, b, line]) => { const p = at(a), d = at(b).map((v, i) => v - p[i]), l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2; return { a, p, d: d.map((v) => v / l), line } })
  for (let i = 0; i < n; i++) {
    let on = null
    for (let k = 0; k < 4; k++) for (const s of arms) if (c.bw[i * 4 + k] && c.bi[i * 4 + k] === s.a) (on ||= []).push([k, s])
    if (!on) continue
    const list = []
    for (let k = 0; k < 4; k++) { const w = c.bw[i * 4 + k]; if (w && !on.some(([q]) => q === k)) list.push([c.bi[i * 4 + k], w]) }
    for (const [k, { p, d, line }] of on) {
      const w = c.bw[i * 4 + k], last = line.length - 1, u = Math.min(1, Math.max(0, (pos[i * 3] - p[0]) * d[0] + (pos[i * 3 + 1] - p[1]) * d[1] + (pos[i * 3 + 2] - p[2]) * d[2])) * last, m = Math.min(last - 1, Math.floor(u)), f = u - m
      if (f < 0.999) list.push([line[m], w * (1 - f)])
      if (f > 0.001) list.push([line[m + 1], w * f])
    }
    list.sort((a, b) => b[1] - a[1])
    list.length = Math.min(4, list.length)
    const all = list.reduce((s, v) => s + v[1], 0)
    let left = 255
    for (let k = 3; k >= 0; k--) { const v = list[k], w = v ? (k ? Math.round((v[1] / all) * 255) : left) : 0; c.bi[i * 4 + k] = v ? v[0] : 0; c.bw[i * 4 + k] = w; left -= w }
  }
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
  for (let i = 0; i < n * 3; i++) pos[i] = (c.pos[i] / 65535 - 0.5) * 2 * meta.box
  twisted(c, pos, n, meta.J)
  for (let i = 0; i < n; i++) {
    const g = i * 16
    for (let j = 0; j < 3; j++) F[g + j] = pos[i * 3 + j]
    T[g + 3] = c.bi[i * 4] | (c.bi[i * 4 + 1] << 8) | (c.bi[i * 4 + 2] << 16) | (c.bi[i * 4 + 3] << 24)
    rad[i] = dress(T, g + 4, c, i)
    T[g + 7] = c.a[i] | (rgb(c.c0, i) << 8)
    T[g + 8] = c.bw[i * 4] | (c.bw[i * 4 + 1] << 8) | (c.bw[i * 4 + 2] << 16) | (c.bw[i * 4 + 3] << 24)
    let hand = 0
    for (let j = 0; j < 4; j++) if ((c.bi[i * 4 + j] > 24 && c.bi[i * 4 + j] < TWIST) || c.bi[i * 4 + j] === 20 || c.bi[i * 4 + j] === 21) hand += c.bw[i * 4 + j]
    T[g + 9] = rgb(c.nor, i) | (Math.min(127, hand >> 1) << 24)
    T[g + 10] = (c.part ? c.part[i] : 0) | ((c.ao ? c.ao[i] : 255) << 8) // 2 inside the mouth, 3 in the eyes, 4 skin on an arm; how open it lies to the light
    for (let j = 0; j < 4; j++) bw[i * 4 + j] = c.bw[i * 4 + j] / 255
  }
  // the movements of the face: which blobs, and how far each goes in every one of them (face.js)
  let face = null
  if (meta.face) {
    const { n: m, at, names, step, ball } = meta.face, r = rest.subarray(at), val = new Int8Array(names.length * m * 3), P = new Float32Array(m * 3), stiff = new Uint8Array(m), K = names.length
    for (let i = 0, k = 0; i < m; i++) { k += r[i] | (r[m + i] << 8); T[k * 16 + 11] = i + 1; for (let j = 0; j < 3; j++) P[i * 3 + j] = pos[k * 3 + j]; stiff[i] = c.part[k] === 2 ? 1 : 0 }
    for (let k = 0, o = 2 * m; k < K; k++) for (let j = 0; j < 3; j++) for (let i = 0, v = 0; i < m; i++, o++) { v = (v + r[o]) & 255; val[(k * m + i) * 3 + j] = v }
    face = { n: m, names, step, ball, val, pos: P, stiff }
    // what is behind lids and lips is sorted as if it lay a little deeper, so that nothing of it is ever drawn over them
    for (let i = 0; i < n; i++) if (c.part[i] === 2 || c.part[i] === 3) pos[i * 3 + 2] -= c.part[i] === 2 ? 0.004 : 0.007
  }
  const moves = {}
  for (const k in meta.clips) {
    const m = meta.clips[k], N = m.n * 220, q = new Float32Array(N), b = rest.subarray(m.at, m.at + 2 * N)
    for (let ch = 0, o = 0; ch < 220; ch++) for (let f = 0, p = 0; f < m.n; f++, o++) { p = (p + (b[o] | (b[o + N] << 8))) & 65535; q[f * 220 + ch] = (p > 32767 ? p - 65536 : p) / 32767 }
    moves[k] = { n: m.n, q, h: m.h, speed: m.speed, hip: m.hip }
  }
  return { n, T, W, H, moves, face, J: meta.J, parents: meta.parents, sole: meta.sole, lid: meta.lid || [0.6, 0.45, 0.4], up: meta.up || [0, 0, 0], sort: { n, pos, rad, bi: c.bi, bw } }
}

// farthest first. It runs in a worker, so it can't use anything from outside itself.
// d.place: { n, pos, rad, ends }: blobs that stay where they are up to ends[0]; from there on to ends[1], and from there on, they move with M: two matrices
export function makeSorter(d) {
  const { n, pos: P, rad, bi, bw, place } = d, first = place ? place.n : 0, all = first + n, F = place ? 65536 : 16384, U = new Uint32Array(all), Z = new Float32Array(U.buffer), id = new Uint32Array(all), cnt = new Uint32Array(F + 1)
  // few: only what matters most of a place
  return (v, out, B, M, few) => {
    const [ex, ey, ez, rx, ry, rz, ux, uy, uz, fx, fy, fz, kx, ky] = v, sx = Math.hypot(1, kx), sy = Math.hypot(1, ky)
    let m = 0
    // by how far away they are, not how deep in the picture: then nothing changes places when the camera only turns
    if (place) {
      const { pos, rad, ends, main } = place, E = [0, ends[0], ends[1], first]
      for (let part = 0; part < 3; part++) {
        const o = (part - 1) * 12
        for (let i = E[part], j = i * 3; i < E[part + 1]; i++, j += 3) {
          if (few && !main[i]) continue
          let x = pos[j], y = pos[j + 1], z = pos[j + 2]
          if (part) { const a = x, b = y, c = z; x = M[o] * a + M[o + 1] * b + M[o + 2] * c + M[o + 3]; y = M[o + 4] * a + M[o + 5] * b + M[o + 6] * c + M[o + 7]; z = M[o + 8] * a + M[o + 9] * b + M[o + 10] * c + M[o + 11] }
          x -= ex; y -= ey; z -= ez
          const w = x * fx + y * fy + z * fz, R = rad[i]
          if (w < 0.05) continue
          const X = x * rx + y * ry + z * rz
          if ((X < 0 ? -X : X) - kx * w > R * sx) continue
          const Y = x * ux + y * uy + z * uz
          if ((Y < 0 ? -Y : Y) - ky * w > R * sy) continue
          Z[m] = x * x + y * y + z * z; id[m++] = i
        }
      }
    }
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
      Z[m] = x * x + y * y + z * z; id[m++] = first + i
    }
    // the bits of a number are nearly its logarithm: read as a whole number they sort what is near as finely as what is far
    let lo = 0xffffffff, hi = 0
    for (let i = 0; i < m; i++) { const u = U[i]; if (u < lo) lo = u; if (u > hi) hi = u }
    cnt.fill(0)
    const k = (F - 1) / Math.max(1, hi - lo)
    for (let i = 0; i < m; i++) cnt[(((hi - U[i]) * k) | 0) + 1]++
    for (let i = 1; i <= F; i++) cnt[i] += cnt[i - 1]
    for (let i = 0; i < m; i++) out[cnt[((hi - U[i]) * k) | 0]++] = id[i]
    return m
  }
}

const COLUMNS = `let l0 = unpack2x16float(b.x); let l1 = unpack2x16float(b.y); let l2 = unpack2x16float(b.z); M0 = vec3f(l0.x, l0.y, l1.y); M1 = vec3f(0.0, l1.x, l2.x); M2 = vec3f(0.0, 0.0, l2.y);`
// where blob k is: p with last picture's bones, q with this one's
const WHERE = `let bt = vec2i(i32(k & 1023u) * 4, i32(k >> 10u)); let a = textureLoad(bodyT, bt, 0); let b = textureLoad(bodyT, bt + vec2i(1, 0), 0); let e = textureLoad(bodyT, bt + vec2i(2, 0), 0); let face = textureLoad(bones, vec2i(12, 2), 0); let part = e.z & 255u;
  var A0 = vec4f(0.0); var A1 = vec4f(0.0); var A2 = vec4f(0.0); var B0 = vec4f(0.0); var B1 = vec4f(0.0); var B2 = vec4f(0.0); let w = unpack4x8unorm(e.x);
  for (var i = 0; i < 4; i++) { if (w[i] <= 0.0) { continue; } let j = i32((a.w >> (8u * u32(i))) & 255u) * 3; A0 += w[i] * textureLoad(bones, vec2i(j, 0), 0); A1 += w[i] * textureLoad(bones, vec2i(j + 1, 0), 0); A2 += w[i] * textureLoad(bones, vec2i(j + 2, 0), 0); B0 += w[i] * textureLoad(bones, vec2i(j, 1), 0); B1 += w[i] * textureLoad(bones, vec2i(j + 1, 1), 0); B2 += w[i] * textureLoad(bones, vec2i(j + 2, 1), 0); }
  let x = vec4f(bitcast<vec3f>(a.xyz), 1.0); var p = vec3f(dot(A0, x), dot(A1, x), dot(A2, x)); var q = vec3f(dot(B0, x), dot(B1, x), dot(B2, x));
  if (e.w > 0u) { let fi = e.w - 1u; let fd = textureLoad(faceT, vec2i(i32(fi & 1023u), i32(fi >> 10u)), 0).xy; let f0 = (vec3f(vec3u(fd.x & 1023u, (fd.x >> 10u) & 1023u, (fd.x >> 20u) & 1023u)) - 512.0) / 16000.0; let f1 = (vec3f(vec3u(fd.y & 1023u, (fd.y >> 10u) & 1023u, (fd.y >> 20u) & 1023u)) - 512.0) / 16000.0; p += vec3f(dot(A0.xyz, f0), dot(A1.xyz, f0), dot(A2.xyz, f0)); q += vec3f(dot(B0.xyz, f1), dot(B1.xyz, f1), dot(B2.xyz, f1)); } let R = transpose(mat3x3f(B0.xyz, B1.xyz, B2.xyz));`
const SOMEBODY = `
  ${WHERE} al = f32(b.w & 255u) / 255.0; bits = face.z; P = mix(p, q, t); P2 = mix(p, q, t + dT); ${COLUMNS}
  M0 = R * M0; M1 = R * M1; M2 = R * M2; col = textureLoad(lit, vec2i(i32(k & 1023u), i32(k >> 10u)), 0).rgb;`
// the light on every blob, one dot of a small picture each
// own: it is not the cook, but somebody with a line in the table of things (room.js)
const fnLit = (own) => wgslFn(/* wgsl */ `
fn lit(at: vec2f, n: u32, bodyT: texture_2d<u32>, bones: texture_2d<f32>, faceT: texture_2d<u32>, T: texture_2d<f32>, ${own ? 'H: texture_2d<f32>, row: i32, ' : ''}tint: vec3f) -> vec4f { let k = u32(at.x) + u32(at.y) * 1024u; if (k >= n) { return vec4f(0.0); } ${WHERE}
  var col = vec3f(vec3u((b.w >> 8u) & 255u, (b.w >> 16u) & 255u, b.w >> 24u)) / 255.0; if (part == 3u) { col = mix(col, textureLoad(bones, vec2i(13, 2), 0).rgb, face.y); } let n0 = unpack4x8snorm(e.y); let N = normalize(R * n0.xyz); let ao = f32((e.z >> 8u) & 255u) / 255.0;
  let E = ${own ? 'carried(T, H, row, q, N, n0.w) * ao' : 'reach(T, q, N, ao, select(0.03, mix(0.008, 0.03, n0.w), part == 4u), n0.w)'}; return vec4f(enc(dec(col) * tint * E), 1.0); }`, [lib])
// a blob of a place, two dots of its picture each: where it is and how it is turned; how long it is three ways, how dense it is, and its colour (yard.js)
export const SCENERY = 2048
export const axes = wgsl(/* wgsl */ `
fn axes(q: u32) -> mat3x3f { let k = (vec3f(vec3u(q & 1023u, (q >> 10u) & 1023u, (q >> 20u) & 1023u)) / 511.5 - 1.0) * 0.70711; let r = sqrt(max(0.0, 1.0 - dot(k, k))); let l = q >> 30u; var w = vec4f(k, r); if (l == 0u) { w = vec4f(r, k); } else if (l == 1u) { w = vec4f(k.x, r, k.yz); } else if (l == 2u) { w = vec4f(k.xy, r, k.z); }
  let s = w.x; let x = w.y; let y = w.z; let z = w.w; return mat3x3f(1.0 - 2.0 * (y * y + z * z), 2.0 * (x * y + z * s), 2.0 * (x * z - y * s), 2.0 * (x * y - z * s), 1.0 - 2.0 * (x * x + z * z), 2.0 * (y * z + x * s), 2.0 * (x * z + y * s), 2.0 * (y * z - x * s), 1.0 - 2.0 * (x * x + y * y)); }
fn bytes(b: u32) -> vec3f { return vec3f(vec3u(b & 255u, (b >> 8u) & 255u, (b >> 16u) & 255u)); }
// where whatever moves in it has got to: t between a picture ago and now
fn moved(H: texture_2d<f32>, row: i32, c: i32, t: f32) -> vec3f { return mix(textureLoad(H, vec2i(c, row), 0).xyz, textureLoad(H, vec2i(c + 4, row), 0).xyz, t); }
`)
const PLACE = `
  let g = vec2i(i32(id & ${SCENERY - 1}u) * 2, i32(id / ${SCENERY}u)); let a = textureLoad(geo, g, 0); let b = textureLoad(geo, g + vec2i(1, 0), 0); let s3 = exp(bytes(b.x) * 0.0478669 - 9.210340); var R = axes(a.w); P = bitcast<vec3f>(a.xyz); P2 = P; al = f32(b.x >> 24u) / 255.0; bits = textureLoad(bones, vec2i(12, 2), 0).w;
  if (id >= ends.x) { let row = select(parts.x, parts.y, id >= ends.y); let x = P; let t2 = t + dT; P = moved(H, row, 0, t) * x.x + moved(H, row, 1, t) * x.y + moved(H, row, 2, t) * x.z + moved(H, row, 3, t); P2 = moved(H, row, 0, t2) * x.x + moved(H, row, 1, t2) * x.y + moved(H, row, 2, t2) * x.z + moved(H, row, 3, t2); R = mat3x3f(moved(H, row, 0, 1.0), moved(H, row, 1, 1.0), moved(H, row, 2, 1.0)) * R; }
  M0 = R[0] * s3.x; M1 = R[1] * s3.y; M2 = R[2] * s3.z; col = textureLoad(shine, vec2i(i32(id & 1023u), i32(id >> 10u)), 0).rgb;`
// place: the first of them are a place's
const projection = (place) => wgslFn(/* wgsl */ `
fn splat${place ? 'P' : ''}(id: u32, corner: vec2f, V: mat4x4f, U: mat4x4f, Pm: mat4x4f, t: f32, dT: f32, size: vec2f, lens: vec2f, bodyT: texture_2d<u32>, bones: texture_2d<f32>, faceT: texture_2d<u32>, lit: texture_2d<f32>${place ? ', first: u32, ends: vec2u, parts: vec2i, geo: texture_2d<u32>, shine: texture_2d<f32>, H: texture_2d<f32>' : ''}) -> mat4x4f {
  var o = mat4x4f(vec4f(0.0, 0.0, 2.0, 1.0), vec4f(0.0), vec4f(0.0), vec4f(0.0));
  var P: vec3f; var P2: vec3f; var M0: vec3f; var M1: vec3f; var M2: vec3f; var al: f32; var col: vec3f; var bits = 0.0;
  ${place ? `if (id < first) {${PLACE}
  } else { let k = id - first;${SOMEBODY} }` : `let k = id;${SOMEBODY}`}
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
}`, place ? [axes] : [])
const dotFn = wgslFn(/* wgsl */ `
fn dotOf(c: vec4f, o: vec3f) -> vec4f { let r2 = dot(o.xy, o.xy); let a = min(0.99, c.a * mix(exp(-0.5 * r2), smoothstep(3.4, 1.9, r2), o.z)); return vec4f(c.rgb * a, a); }`)

export class Splats {
  // u: what the exposures share, if somebody else is drawn already
  constructor(scene, renderer, light, u) {
    this.scene = scene
    this.renderer = renderer
    this.light = light
    this.wait = false
    this.u = u || {
      time: uniformArray(new Array(MAXN).fill(0), 'float'),
      next: uniformArray(Array.from({ length: MAXN }, () => new THREE.Matrix4()), 'mat4'),
      dT: uniform(0),
      size: uniform(new THREE.Vector2(720, 240)),
      lens: uniform(new THREE.Vector2(0, 1)),
      blur: uniform(new THREE.Vector4(0, 1, 1, 0)),
      tint: uniform(new THREE.Vector3(1, 1, 1)),
    }
  }
  // is it there at all?
  get on() {
    return this.mesh.visible
  }
  show(on) {
    this.mesh.visible = on
  }
  // who: somebody on a skeleton (body.js); own: { H, row } for whoever has a line of his own in the table of things; place: what is drawn, and sorted, together with him
  add(who, own, place) {
    const d = who.d, n = d.n, all = n + (place?.n || 0), g = new THREE.InstancedBufferGeometry(), order = new THREE.InstancedBufferAttribute(new Uint32Array(all), 1), u = this.u, m = new THREE.NodeMaterial()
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
    const bodyT = texture(t), bones = texture(who.tex), faceT = texture(who.face?.tex || none), q = new THREE.NodeMaterial()
    q.fragmentNode = fnLit(!!own)({ at: screenCoordinate.xy, n: uniform(n, 'uint'), bodyT, bones, faceT, T: texture(this.light.tex), ...(own ? { H: texture(own.H), row: uniform(own.row, 'int') } : {}), tint: u.tint })
    q.depthTest = q.depthWrite = q.fog = q.lights = false
    this.qLit = new THREE.QuadMesh(q)
    const col = varyingProperty('vec4', 'vCol'), off = varyingProperty('vec3', 'vOff')
    const more = place ? { first: uniform(place.n, 'uint'), ends: uniform(new THREE.Vector2(...place.ends), 'uvec2'), parts: uniform(new THREE.Vector2(...place.parts), 'ivec2'), geo: texture(place.tex), shine: texture(place.lit.texture), H: texture(own.H) } : {}
    m.vertexNode = Fn(() => {
      const r = projection(!!place)({ ...more, id: attribute('order', 'uint'), corner: attribute('position', 'vec3').xy, V: cameraViewMatrix, U: u.next.element(cameraIndex), Pm: cameraProjectionMatrix, t: u.time.element(cameraIndex), dT: u.dT, size: u.size, lens: u.lens, bodyT, bones, faceT, lit: texture(lit.texture) }).toVar()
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
    Object.assign(this, { mesh, order, n: all, who, place, data: { n, pos: d.sort.pos, rad: d.sort.rad, bi: d.sort.bi, bw: d.sort.bw, place: place && { n: place.n, pos: place.pos, rad: place.rad, ends: place.ends, main: place.main } } })
    try {
      const code = `const make=${makeSorter.toString()};let S;onmessage=e=>{const d=e.data;if(d.data){S=make(d.data);return}const o=new Uint32Array(d.buf);const m=S(d.v,o,d.bones,d.M,d.few);postMessage({m,buf:d.buf},[d.buf])}`
      this.worker = typeof Worker === 'undefined' || all < 5000 ? null : new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })))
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
    const bones = this.who.cur, M = this.place?.moves?.(), few = this.place?.few
    if (this.worker && !now) {
      if (this.wait) return
      this.wait = true
      const buf = this.buf || new ArrayBuffer(this.n * 4)
      this.buf = null
      this.worker.postMessage({ v, buf, bones, M, few }, [buf])
    } else this.set((this.sort ||= makeSorter(this.data))(v, this.order.array, bones, M, few))
  }
}
