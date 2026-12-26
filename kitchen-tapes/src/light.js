import * as THREE from 'three/webgpu'
import { wgsl } from 'three/tsl'

// All the light there is, in one small table the shaders read. What the lamps do to the room was worked out beforehand, one lamp at a time
// (place/bake.py); here it is only added up. Whoever and whatever moves gets the same light, and throws shadows, sum by sum.
//
// row 0: 0 sun, towards it, strength · 1 its colour · 2 lamp, where, strength · 3 colour, how far its shade lets it out · 4 fire, where, strength
//        5 colour, half its height · 6 the camera's lamp, where, strength · 7 which way, cone · 8 colour · 9 how much of each baked light · 10 eye
//        11 middle of the room, 12 13 its corners · 14 what it's made of, soot · 15 the window the sun comes through · 16 hood lamps, where, strength
// 17 18 19 how bright a bulb, a hood lamp and the garden are to look at (w) · 20 a ball round everything that throws a shadow
// 21 the scale of the reflections, and of where they reach
// row 1, 2: whatever throws a shadow, as rods with round ends: from, how thick · to · row 3 to 9: light from all sides, five heights at the cook, two at the hob
export const RODS = 30, W = 32, H = 10
export const lib = wgsl(/* wgsl */ `
fn lt(T: texture_2d<f32>, i: i32) -> vec4f { return textureLoad(T, vec2i(i, 0), 0); }
fn lumi(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
fn dec(c: vec3f) -> vec3f { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
// baked light as its pictures keep it (place/pack.py)
fn unlog(v: vec3f) -> vec3f { return (exp(v * 7.6014) - 1.0) * 0.0005; }
// light as the atlas keeps it: the way back from the sum the camera does first of all
fn enc(L0: vec3f) -> vec3f { let L = max(L0, vec3f(0.0)); var g = min(sqrt(L), pow(L * 3.2754, vec3f(0.33333)) - 0.2 * step(vec3f(1.0), L)); for (var i = 0; i < 3; i++) { g = max(g - (dec(g) - L) / (g * (g * 0.915918 + 1.364342) + 0.012523), vec3f(0.0)); } return g; }
// is the way to a light free? 0 behind somebody, 1 beside him, in between at the edge of the shadow, which gets softer with distance
fn rods(T: texture_2d<f32>, P: vec3f, L: vec3f, soft: f32, own: f32) -> f32 {
  var lit = 1.0; let A = dot(L, L); let len = sqrt(A); let ball = lt(T, 20); let to = ball.xyz - P; let near = clamp(dot(to, L) / A, 0.0, 1.0); if (length(to - L * near) > ball.w + soft * near * len) { return 1.0; }
  for (var i = 0; i < ${RODS}; i++) { let a = textureLoad(T, vec2i(i, 1), 0); if (a.w <= 0.0) { continue; } let e = textureLoad(T, vec2i(i, 2), 0).xyz - a.xyz; let w0 = P - a.xyz; let B = dot(L, e); let C = max(dot(e, e), 1e-6); let D = dot(L, w0); let E = dot(e, w0);
    var s = clamp((B * E - C * D) / max(A * C - B * B, 1e-6), 0.0, 1.0); let u = clamp((B * s + E) / C, 0.0, 1.0); s = clamp((B * u - D) / A, 0.0, 1.0); let gap = length(w0 + L * s - e * u) - a.w; let q = 0.004 + soft * s * len;
    let one = smoothstep(-q, q, gap); lit *= mix(1.0, one, smoothstep(own, own * 2.0 + 0.001, s * len)); if (lit < 0.004) { break; } }
  return lit; }
// how much of everything around a spot is hidden by somebody standing close
fn close(T: texture_2d<f32>, P: vec3f, N: vec3f) -> f32 { var o = 0.0; let ball = lt(T, 20); if (distance(P, ball.xyz) > ball.w + 0.7) { return 1.0; }
  for (var i = 0; i < ${RODS}; i++) { let a = textureLoad(T, vec2i(i, 1), 0); if (a.w <= 0.0) { continue; } let e = textureLoad(T, vec2i(i, 2), 0).xyz - a.xyz; let u = clamp(dot(P - a.xyz, e) / max(dot(e, e), 1e-6), 0.0, 1.0); let d = a.xyz + e * u - P; let r2 = a.w * a.w; let l2 = max(dot(d, d), r2); o += r2 / l2 * clamp(dot(N, d) / sqrt(l2) + 0.15, 0.0, 1.0); }
  return clamp(1.0 - 0.85 * o, 0.12, 1.0); }
// the sun comes through one window, past its bars
fn sunny(T: texture_2d<f32>, P: vec3f) -> f32 { let S = lt(T, 0); let w = lt(T, 15); if (S.w <= 0.0) { return 0.0; } let t = (-2.62 - P.z) / min(S.z, -0.01); if (t < 0.0) { return 0.0; } let x = P.x + S.x * t; let y = P.y + S.y * t; let q = 0.008 + 0.008 * t;
  var k = smoothstep(w.x - q, w.x + q, x) * (1.0 - smoothstep(w.y - q, w.y + q, x)) * smoothstep(w.z - q, w.z + q, y) * (1.0 - smoothstep(w.w - q, w.w + q, y));
  let gx = abs(fract((x - w.x) / (w.y - w.x) * 4.0 + 0.5) - 0.5) * (w.y - w.x) / 4.0; let gy = abs(fract((y - w.z) / (w.w - w.z) * 6.0 + 0.5) - 0.5) * (w.w - w.z) / 6.0; k *= (0.25 + 0.75 * smoothstep(0.011 - q, 0.011 + q, gx)) * (0.25 + 0.75 * smoothstep(0.011 - q, 0.011 + q, gy)); return k; }
fn free(s: vec4f, w: f32) -> f32 { if (w < -0.5) { return 1.0; } if (w < 0.5) { return s.x; } if (w < 1.5) { return s.y; } return s.z; }
fn round9(T: texture_2d<f32>, j: i32, n: vec3f) -> vec3f {
  return textureLoad(T, vec2i(0, j), 0).rgb + textureLoad(T, vec2i(1, j), 0).rgb * n.y + textureLoad(T, vec2i(2, j), 0).rgb * n.z + textureLoad(T, vec2i(3, j), 0).rgb * n.x
    + textureLoad(T, vec2i(4, j), 0).rgb * n.x * n.y + textureLoad(T, vec2i(5, j), 0).rgb * n.y * n.z + textureLoad(T, vec2i(6, j), 0).rgb * (3.0 * n.z * n.z - 1.0) + textureLoad(T, vec2i(7, j), 0).rgb * n.x * n.z + textureLoad(T, vec2i(8, j), 0).rgb * (n.x * n.x - n.y * n.y); }
// what reaches a spot that moves about. where: 0 on the cook, 1 on the island
fn reach(T: texture_2d<f32>, P: vec3f, N: vec3f, ao: f32, place: i32, own: f32) -> vec3f {
  var E: vec3f; if (place == 0) { let h = clamp((P.y - 0.3) / 0.4, 0.0, 3.999); let j = i32(h); E = mix(round9(T, 3 + j, N), round9(T, 4 + j, N), h - f32(j)); } else { E = mix(round9(T, 8, N), round9(T, 9, N), clamp((P.y - 1.06) / 0.4, 0.0, 1.0)); }
  E = max(E, vec3f(0.0)) * ao; let S = lt(T, 0); if (S.w > 0.0) { let c = dot(N, S.xyz); if (c > 0.0) { E += lt(T, 1).rgb * (S.w * c * smoothstep(0.0, 0.25, c) * sunny(T, P) * rods(T, P, S.xyz * 3.0, 0.012, own)); } }
  let K = lt(T, 2); if (K.w > 0.0) { let L = K.xyz - P; let d2 = dot(L, L); let l = L / sqrt(d2); let c = dot(N, l); let col = lt(T, 3); if (c > -0.2) { E += col.rgb * (K.w * max(c * 0.88 + 0.12, 0.0) / d2 * smoothstep(col.w - 0.06, col.w + 0.06, l.y) * rods(T, P, L, 0.03, own)); } }
  let F = lt(T, 4); if (F.w > 0.0) { let L = F.xyz - P; let d2 = dot(L, L) + 0.02; let c = dot(N, L) / sqrt(d2); let col = lt(T, 5); if (c > -0.3) { E += col.rgb * (F.w * max(c * 0.8 + 0.2, 0.0) / d2 * rods(T, P, L, 0.10, own)); } }
  return E + mine(T, P, N); }
// the lamp on the camera
fn mine(T: texture_2d<f32>, P: vec3f, N: vec3f) -> vec3f { let A = lt(T, 6); if (A.w <= 0.0) { return vec3f(0.0); } let B = lt(T, 7); let L = A.xyz - P; let d2 = dot(L, L); let l = L / sqrt(d2); return lt(T, 8).rgb * (A.w * smoothstep(B.w, B.w + 0.12, dot(-l, B.xyz)) * max(dot(N, l) * 0.92 + 0.08, 0.0) / d2); }
fn ggx(N: vec3f, V: vec3f, L: vec3f, r: f32) -> f32 { let h = normalize(V + L); let a = max(r * r, 0.002); let nh = max(dot(N, h), 0.0); let nl = max(dot(N, L), 0.0); let nv = max(dot(N, V), 0.02); let q = nh * nh * (a * a - 1.0) + 1.0; let k = a * 0.5; return a * a / (q * q) * 0.25 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k)) * nl; }
`)

// the table itself
export class Light {
  constructor() {
    this.a = new Float32Array(W * H * 4)
    this.tex = new THREE.DataTexture(this.a, W, H, THREE.RGBAFormat, THREE.FloatType)
    this.tex.magFilter = this.tex.minFilter = THREE.NearestFilter
    this.tex.generateMipmaps = false
  }
  set(i, x, y, z, w, row = 0) {
    const o = (row * W + i) * 4
    this.a[o] = x
    this.a[o + 1] = y
    this.a[o + 2] = z
    this.a[o + 3] = w
  }
  rod(i, a, b, r) {
    this.set(i, a[0], a[1], a[2], r, 1)
    this.set(i, b[0], b[1], b[2], 0, 2)
  }
  // round: for every baked light seven sets of nine colours; w: how much of each
  around(round, w) {
    for (let j = 0; j < 7; j++)
      for (let k = 0; k < 9; k++) {
        const c = [0, 0, 0]
        w.forEach((v, l) => { for (let q = 0; q < 3; q++) c[q] += v * round[l][j][k * 3 + q] })
        this.set(k, c[0], c[1], c[2], 0, 3 + j)
      }
  }
  done() {
    this.tex.needsUpdate = true
  }
}
