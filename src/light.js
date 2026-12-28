import * as THREE from 'three/webgpu'
import { wgsl } from 'three/tsl'

// All the light there is, in one small table the shaders read. What the lamps do to the room was worked out beforehand, one lamp at a time
// (place/kitchen/bake.py); here it is only added up. Whoever and whatever moves gets the same light, and throws shadows, sum by sum.
//
// row 0: 0 sun, towards it, strength · 1 its colour · 2 lamp, where, strength · 3 colour, how far its shade lets it out · 4 fire, where, strength
//        5 colour, half its height · 6 the camera's lamp, where, strength · 7 which way, cone · 8 colour · 9 how much of its own light a scan has (yard.js) · 10 eye
//        11 middle of the room, 12 13 its corners · 14 what it's made of, soot, how wide a lantern's light is (z) · 15 the window the sun comes through · 16 a third lamp that people stand in the way of, where, strength
// 17 18 19 how bright a bulb, a hood lamp and the garden are to look at (w) · 20 a ball round everybody who throws a shadow
// 21 the scale of the reflections, and of where they reach · 22 how bright the television is to look at, 23 the refrigerator's lamp (w)
// 24 to 28 how much of each baked light, in its colour; the fifth is the television's and takes its colour from the picture
// row 1, 2: whoever and whatever moves, as rods with round ends: from, how thick · to · row 3 to 7: light from all sides at the cook, five heights
// row 10, 11: how far each door is open · 12: doors that stand open, as panels: middle, half of one side, half of the other
export const RODS = 30, W = 32, H = 13, PANELS = 8, LIGHTS = 5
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
  var lit = doors(T, P, L, soft); let A = dot(L, L); let len = sqrt(A); let ball = lt(T, 20); let to = ball.xyz - P; let near = clamp(dot(to, L) / A, 0.0, 1.0); if (lit < 0.004 || length(to - L * near) > ball.w + soft * near * len) { return lit; }
  for (var i = 0; i < ${RODS}; i++) { let a = textureLoad(T, vec2i(i, 1), 0); if (a.w <= 0.0) { continue; } let e = textureLoad(T, vec2i(i, 2), 0).xyz - a.xyz; let w0 = P - a.xyz; let B = dot(L, e); let C = max(dot(e, e), 1e-6); let D = dot(L, w0); let E = dot(e, w0);
    var s = clamp((B * E - C * D) / max(A * C - B * B, 1e-6), 0.0, 1.0); let u = clamp((B * s + E) / C, 0.0, 1.0); s = clamp((B * u - D) / A, 0.0, 1.0); let gap = length(w0 + L * s - e * u) - a.w; let q = 0.004 + soft * s * len;
    let one = smoothstep(-q, q, gap); lit *= mix(1.0, one, smoothstep(own, own * 2.0 + 0.001, s * len)); if (lit < 0.004) { break; } }
  return lit; }
// and past whatever stands open?
fn doors(T: texture_2d<f32>, P: vec3f, L: vec3f, soft: f32) -> f32 { var lit = 1.0;
  for (var i = 0; i < ${PANELS}; i++) { let u = textureLoad(T, vec2i(i * 3 + 1, 12), 0); if (u.w <= 0.0) { break; } let v = textureLoad(T, vec2i(i * 3 + 2, 12), 0).xyz; let c = textureLoad(T, vec2i(i * 3, 12), 0).xyz - P; let n = cross(u.xyz, v); let d = dot(L, n); if (abs(d) < 1e-7) { continue; } let t = dot(c, n) / d; if (t < 0.012 || t > 1.0) { continue; }
    let q = L * t - c; let uu = dot(u.xyz, u.xyz); let vv = dot(v, v); let s = 0.003 + soft * t * length(L); let a = (sqrt(uu) - abs(dot(q, u.xyz)) / sqrt(uu)) / s; let b = (sqrt(vv) - abs(dot(q, v)) / sqrt(vv)) / s; lit *= 1.0 - smoothstep(-1.0, 1.0, a) * smoothstep(-1.0, 1.0, b); }
  return lit; }
// past one rod that lies about. w0: from its end to the spot, e: along it, C: e squared, r: how thick
fn past(w0: vec3f, L: vec3f, e: vec3f, C: f32, r: f32, soft: f32) -> f32 { let A = dot(L, L); let B = dot(L, e); let D = dot(L, w0); let E = dot(e, w0); var s = clamp((B * E - C * D) / max(A * C - B * B, 1e-6), 0.0, 1.0); let u = clamp((B * s + E) / C, 0.0, 1.0); s = clamp((B * u - D) / A, 0.0, 1.0); let gap = length(w0 + L * s - e * u) - r; let q = 0.003 + soft * s * sqrt(A); return smoothstep(-q, q, gap); }
// how much of everything around a spot is hidden by somebody standing close
fn close(T: texture_2d<f32>, P: vec3f, N: vec3f) -> f32 { var o = 0.0; let ball = lt(T, 20); if (distance(P, ball.xyz) > ball.w + 0.7) { return 1.0; }
  for (var i = 0; i < ${RODS}; i++) { let a = textureLoad(T, vec2i(i, 1), 0); if (a.w <= 0.0) { continue; } let e = textureLoad(T, vec2i(i, 2), 0).xyz - a.xyz; let u = clamp(dot(P - a.xyz, e) / max(dot(e, e), 1e-6), 0.0, 1.0); let d = a.xyz + e * u - P; let r2 = a.w * a.w; let l2 = max(dot(d, d), r2); o += r2 / l2 * clamp(dot(N, d) / sqrt(l2) + 0.15, 0.0, 1.0); }
  return clamp(1.0 - 0.85 * o, 0.12, 1.0); }
// the sun comes through one window, past its bars; or there is no wall
fn sunny(T: texture_2d<f32>, P: vec3f) -> f32 { let S = lt(T, 0); let w = lt(T, 15); if (S.w <= 0.0) { return 0.0; } if (w.w > 100.0) { return 1.0; } let t = (-2.62 - P.z) / min(S.z, -0.01); if (t < 0.0) { return 0.0; } let x = P.x + S.x * t; let y = P.y + S.y * t; let q = 0.008 + 0.008 * t;
  var k = smoothstep(w.x - q, w.x + q, x) * (1.0 - smoothstep(w.y - q, w.y + q, x)) * smoothstep(w.z - q, w.z + q, y) * (1.0 - smoothstep(w.w - q, w.w + q, y));
  let gx = abs(fract((x - w.x) / (w.y - w.x) * 4.0 + 0.5) - 0.5) * (w.y - w.x) / 4.0; let gy = abs(fract((y - w.z) / (w.w - w.z) * 6.0 + 0.5) - 0.5) * (w.w - w.z) / 6.0; k *= (0.25 + 0.75 * smoothstep(0.011 - q, 0.011 + q, gx)) * (0.25 + 0.75 * smoothstep(0.011 - q, 0.011 + q, gy)); return k; }
fn opened(T: texture_2d<f32>, k: i32) -> f32 { return textureLoad(T, vec2i(k & 31, 10 + (k >> 5)), 0).x; }
fn round9(T: texture_2d<f32>, j: i32, n: vec3f) -> vec3f {
  return textureLoad(T, vec2i(0, j), 0).rgb + textureLoad(T, vec2i(1, j), 0).rgb * n.y + textureLoad(T, vec2i(2, j), 0).rgb * n.z + textureLoad(T, vec2i(3, j), 0).rgb * n.x
    + textureLoad(T, vec2i(4, j), 0).rgb * n.x * n.y + textureLoad(T, vec2i(5, j), 0).rgb * n.y * n.z + textureLoad(T, vec2i(6, j), 0).rgb * (3.0 * n.z * n.z - 1.0) + textureLoad(T, vec2i(7, j), 0).rgb * n.x * n.z + textureLoad(T, vec2i(8, j), 0).rgb * (n.x * n.x - n.y * n.y); }
// what reaches a spot of somebody straight from the sun, the lamp and the fire. see: how much of each is not hidden by the furniture
fn direct(T: texture_2d<f32>, P: vec3f, N: vec3f, own: f32, see: vec3f) -> vec3f {
  var E = vec3f(0.0); let S = lt(T, 0); if (S.w * see.x > 0.0) { let c = dot(N, S.xyz); if (c > 0.0) { E += lt(T, 1).rgb * (S.w * see.x * c * smoothstep(0.0, 0.25, c) * sunny(T, P) * rods(T, P, S.xyz * 3.0, 0.012, own)); } }
  let K = lt(T, 2); if (K.w * see.y > 0.0) { let L = K.xyz - P; let d2 = dot(L, L); let l = L / sqrt(d2); let c = dot(N, l); let col = lt(T, 3); if (c > -0.2) { E += col.rgb * (K.w * see.y * max(c * 0.88 + 0.12, 0.0) / d2 * smoothstep(col.w - 0.06, col.w + 0.06, l.y) * rods(T, P, L, 0.03, own)); } }
  let F = lt(T, 4); if (F.w * see.z > 0.0) { let L = F.xyz - P; let d2 = dot(L, L) + 0.02 + lt(T, 14).z; let c = dot(N, L) / sqrt(d2); let col = lt(T, 5); if (c > -0.3) { E += col.rgb * (F.w * see.z * max(c * 0.8 + 0.2, 0.0) / d2 * rods(T, P, L, 0.10, own)); } }
  return E; }
// all of it for the cook. own: how near a limb may be and still not throw its shadow here. For bare arms that is next to nothing (make-person/arms.mjs), and in a sleeve no sun gets at them
fn reach(T: texture_2d<f32>, P: vec3f, N: vec3f, ao: f32, own: f32, hand: f32) -> vec3f {
  let h = clamp((P.y - 0.3) / 0.4, 0.0, 3.999); let j = i32(h); let E = max(mix(round9(T, 3 + j, N), round9(T, 4 + j, N), h - f32(j)), vec3f(0.0)) * ao; let sun = select(smoothstep(0.5, 0.95, ao), 1.0, own > 0.02); return E + sun * direct(T, P, N, own, vec3f(1.0)) + torch(T, P, N, 1.2 * hand); }
// and for whatever is carried about (its line in the table of things: room.js)
fn round9a(H: texture_2d<f32>, y: i32, n: vec3f) -> vec3f { var c: array<vec3f, 9>; for (var i = 0; i < 9; i++) { c[i] = textureLoad(H, vec2i(8 + i, y), 0).rgb; }
  return max(c[0] + c[1] * n.y + c[2] * n.z + c[3] * n.x + c[4] * n.x * n.y + c[5] * n.y * n.z + c[6] * (3.0 * n.z * n.z - 1.0) + c[7] * n.x * n.z + c[8] * (n.x * n.x - n.y * n.y), vec3f(0.0)); }
fn carried(T: texture_2d<f32>, H: texture_2d<f32>, y: i32, P: vec3f, N: vec3f, hand: f32) -> vec3f { let a = textureLoad(H, vec2i(17, y), 0); let s = textureLoad(H, vec2i(18, y), 0);
  // darker towards what it stands on
  let ao = 1.0 - a.w * exp(-max(P.y - a.y, 0.0) / max(a.z * 0.45, 0.004)) * clamp(0.62 - 0.5 * N.y, 0.0, 1.0); return round9a(H, y, N) * ao + direct(T, P, N, 0.03, s.xyz) + torch(T, P, N, 1.2 * hand); }
// the lamp on the camera. bent: a finger is a few blobs that hardly know which way they look, so they take it from further round
fn mine(T: texture_2d<f32>, P: vec3f, N: vec3f) -> vec3f { return torch(T, P, N, 0.0); }
fn torch(T: texture_2d<f32>, P: vec3f, N: vec3f, bent: f32) -> vec3f { let A = lt(T, 6); if (A.w <= 0.0) { return vec3f(0.0); } let B = lt(T, 7); let L = A.xyz - P; let d2 = dot(L, L); let l = L / sqrt(d2); return lt(T, 8).rgb * (A.w * smoothstep(B.w, B.w + 0.12, dot(-l, B.xyz)) * max((dot(N, l) + bent) / (1.0 + bent) * 0.92 + 0.08, 0.0) / d2); }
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
  // how far door k is open
  open(k, v) {
    this.set(k & 31, v, 0, 0, 0, 10 + (k >> 5))
  }
  // round: for every baked light sets of nine colours at five heights; w: how much of each, in its colour
  around(round, w) {
    for (let j = 0; j < 5; j++)
      for (let k = 0; k < 9; k++) {
        const c = [0, 0, 0]
        w.forEach((v, l) => { for (let q = 0; q < 3; q++) c[q] += v[q] * round[l][j][k * 3 + q] })
        this.set(k, c[0], c[1], c[2], 0, 3 + j)
      }
  }
  done() {
    this.tex.needsUpdate = true
  }
}
