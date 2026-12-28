import * as THREE from 'three/webgpu'

// An arm. The hand goes where it is wanted, turned the way it is wanted; how high the elbow is held is up to whoever has the arm, and he holds it so that
// wrist and forearm have the least to bear. (How far recorded people bend theirs: hardly more than 20 degrees, and rarely a forearm past 60.)
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), D = Math.PI / 180
const over = (v, lo, hi) => { const e = v < lo ? lo - v : v > hi ? v - hi : 0; return (e / (30 * D)) ** 2 }
const m4 = new THREE.Matrix4(), vx = V(), vy = V(), vz = V(), t0 = V(), t1 = V(), t2 = V(), q0 = Q(), q1 = Q()
const basis = (x, y, out) => out.setFromRotationMatrix(m4.makeBasis(x, y, vz.crossVectors(x, y)))
// how far b is turned against a about an axis of its own
export const twist = (a, b, axis) => { q0.copy(a).invert().multiply(b); const t = 2 * Math.atan2(q0.x * axis.x + q0.y * axis.y + q0.z * axis.z, q0.w); return Math.atan2(Math.sin(t), Math.cos(t)) }

export class Limb {
  // J: where the joints are at rest; s: which of them are shoulder, elbow and wrist, x: 1 on the left and -1 on the right; out: how far the elbow is held off, in radians
  constructor(J, s, x, out = 0.42) {
    const j = (k) => V(J[k * 3], J[k * 3 + 1], J[k * 3 + 2]), a = j(s.e).sub(j(s.s)), b = j(s.w).sub(j(s.e))
    Object.assign(this, { x, a: a.length(), b: b.length(), up: a.clone().normalize(), fore: b.clone().normalize(), out, phi: out })
    // at rest both bones bend about an upright axis
    const rest = (d) => { const h = V(0, -x, 0).addScaledVector(d, x * d.y).normalize(); return basis(d, h, Q()).invert() }
    this.ru = rest(this.up)
    this.rf = rest(this.fore)
    Object.assign(this, { E: V(), W: V(), U: V(), F: V(), H: V(), u: V(), base: V(), side: V(), qU: Q(), qF: Q() })
  }
  get long() {
    return this.a + this.b
  }
  // shoulder at S, wrist as near to W as the arm is long; head: which way its owner faces
  aim(S, W, head) {
    const u = this.u.subVectors(W, S), far = u.length(), r = clamp(far, Math.abs(this.a - this.b) + 0.03, this.long * 0.996), up = clamp((u.y / (far || 1) - 0.35) / 0.6, 0, 1), sh = Math.sin(head), ch = Math.cos(head), x = this.x
    u.divideScalar(far || 1)
    this.far = far
    this.r = r
    this.S = S
    this.c = clamp((this.a * this.a + r * r - this.b * this.b) / (2 * this.a * r), -1, 1)
    this.d = Math.sqrt(1 - this.c * this.c)
    // an elbow hangs down; with the arm hanging it points back, and out to the front with the arm held up
    const f = -0.28 + 0.75 * up, o = 0.02 + 0.9 * up
    this.base.set(f * sh + o * x * ch, -1 + 1.1 * up, f * ch - o * x * sh)
    this.base.addScaledVector(u, -this.base.dot(u))
    this.free = Math.min(1, this.base.length() * 1.6)
    this.base.normalize()
    this.side.crossVectors(u, this.base).multiplyScalar(x)
  }
  // with the elbow turned out by phi
  bend(phi) {
    const { u, E, U, F, H, S, a, c, d } = this, p = t0.copy(this.base).multiplyScalar(Math.cos(phi)).addScaledVector(this.side, Math.sin(phi))
    E.copy(S).addScaledVector(u, a * c).addScaledVector(p, a * d)
    this.W.copy(S).addScaledVector(u, this.r)
    U.subVectors(E, S).normalize()
    F.subVectors(this.W, E).normalize()
    H.crossVectors(p, u).normalize()
  }
  // the bones that belong to it
  bone(to, inv, out) {
    const h = t1.copy(this.H).addScaledVector(to, -this.H.dot(to)).normalize()
    return basis(to, h, out).multiply(inv)
  }
  // how a hand turned like q sits on the forearm: turned with it (palm up is more), bent towards the palm, and towards the little finger
  wrist(q) {
    const f = this.fore, r = q1.copy(this.bone(this.F, this.rf, this.qF)).invert().multiply(q), t = 2 * Math.atan2(r.x * f.x + r.y * f.y + r.z * f.z, r.w), w = Math.atan2(Math.sin(t), Math.cos(t)), d = t2.copy(f).applyQuaternion(r).applyAxisAngle(f, -w)
    const along = d.x * this.x, l = Math.max(Math.abs(along), 0.05) * (along < 0 ? -1 : 1)
    return { turn: -this.x * w, bend: Math.atan2(-d.y, l), lean: Math.atan2(-d.z, l), folded: along < 0 ? 1 : 0 }
  }
  // what that costs: nobody minds a little
  cost(q, phi, body) {
    this.bend(phi)
    const { turn, bend, lean, folded } = this.wrist(q), E = this.E
    let c = 0.75 * this.free * (1 - Math.cos(phi - this.out)) + 0.35 * ((turn + 12 * D) / (80 * D)) ** 2 + 8 * over(turn, -74 * D, 78 * D) + 0.9 * ((bend + 10 * D) / (60 * D)) ** 2 + 10 * over(bend, -58 * D, 58 * D) + 0.7 * ((lean - 4 * D) / (30 * D)) ** 2 + 10 * over(lean, -17 * D, 33 * D) + 30 * folded
    if (body) c += body(E) + 0.6 * body(t2.copy(E).lerp(this.W, 0.4))
    return c
  }
  // the best the elbow can do, and what the whole arm costs then
  best(q, body, from = -0.7, to = 2.1) {
    let b = 0, least = 1e9
    for (let p = from; p <= to + 1e-6; p += 0.2) { const c = this.cost(q, p, body) + 0.05 * (p - this.phi) ** 2; if (c < least) { least = c; b = p } }
    for (let step = 0.1; step > 0.02; step *= 0.5) for (const p of [b - step, b + step]) { const c = this.cost(q, p, body) + 0.05 * (p - this.phi) ** 2; if (c < least) { least = c; b = p } }
    this.least = least
    return b
  }
}
