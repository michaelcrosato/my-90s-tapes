import * as THREE from 'three/webgpu'

// Feet. A foot that carries somebody stays where it was put down; the leg above it bends as it has to. When the body has turned or gone too far for it,
// it is lifted and put down where it belongs, one foot after the other. While walking the recorded movement says which foot is down.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), sm = (t) => t * t * (3 - 2 * t), UP = V(0, 1, 0), ONE = V(1, 1, 1)
const H = V(), K = V(), A = V(), T = V(), K1 = V(), A1 = V(), d = V(), pole = V(), u = V(), v = V(), q = Q(), p = V(), s = V(), r0 = Q(), r1 = Q(), r2 = Q(), M = new THREE.Matrix4(), L = new THREE.Matrix4()
const LEG = [[1, 4, 7, 10], [2, 5, 8, 11]] // hip, knee, ankle, toes

export class Gait {
  // J: where the joints are at rest, sole: how far below them the ground is
  constructor(J, sole) {
    const at = (k) => V(J[k * 3], J[k * 3 + 1], J[k * 3 + 2])
    this.J = J
    this.foot = LEG.map(([h, k, a, t], i) => ({ i, h, k, a, t, up: at(k).distanceTo(at(h)), low: at(a).distanceTo(at(k)), rest: at(a).y - sole, on: true, x: 0, z: 0, yaw: 0, step: null, hold: 1, free: 0, since: 9, lift: 0 }))
    this.sink = 0 // how far the hips go down so that both feet reach the ground
    this.landed = 0
  }
  reset() {
    this.fresh = true
    this.sink = 0
  }
  get busy() {
    return this.foot.some((f) => f.step)
  }
  // G: every joint of the skeleton as the recorded movement has it, moved along; y0: the ground; walk: how much of that movement is walking, 0 to 1;
  // go: how fast the body moves [x, z] and turns. Bends the legs, and says how many feet have come down
  step(G, local, y0, walk, go, dt) {
    let down = 0
    const F = this.foot
    for (const f of F) {
      const e = G[f.a].elements, t = G[f.t].elements
      f.ax = e[12]; f.ay = e[13]; f.az = e[14]
      f.want = Math.atan2(t[12] - e[12], t[14] - e[14])
      f.since += dt
      if (this.fresh) Object.assign(f, { on: true, x: f.ax, z: f.az, yaw: f.want, step: null, hold: 1, since: 9 })
    }
    this.fresh = false
    const stride = walk > 0.3, fast = Math.hypot(go[0], go[1])
    for (const f of F) {
      const far = Math.hypot(f.ax - f.x, f.az - f.z), low = f.ay - y0 < f.rest + 0.028
      if (f.step) {
        // on its way to where it will be needed
        const p = f.step
        p.t += dt / p.s
        const k = sm(clamp(p.t, 0, 1)), ahead = 0.16 * (1 - Math.min(1, p.t)), a = go[2] * ahead, c = Math.cos(a), n = Math.sin(a), X = f.ax - go[3], Z = f.az - go[4]
        const tx = go[3] + X * c + Z * n + go[0] * ahead, tz = go[4] - X * n + Z * c + go[1] * ahead
        f.x = p.x + (tx - p.x) * k; f.z = p.z + (tz - p.z) * k
        f.yaw = p.yaw + wrap(f.want + a - p.yaw) * k
        f.lift = p.high * Math.sin(Math.PI * clamp(p.t, 0, 1))
        if (p.t >= 1) { f.step = null; f.on = true; f.hold = 1; f.lift = 0; f.since = 0; down++ }
      } else if (stride) {
        // it leaves the ground when the movement lifts it, or when the leg can't be any longer
        const e = G[f.h].elements
        if (f.on && (!low || far > 0.4 || Math.hypot(f.x - e[12], e[13] - f.ay, f.z - e[14]) > (f.up + f.low) * 0.996)) { f.on = false; f.free = 0; f.high = false }
        if (!f.on) {
          f.free += dt
          f.high ||= !low
          f.hold = Math.max(0, f.hold - dt * 8)
          if (low && f.hold === 0 && (f.high || f.free > 0.45)) { f.on = true; f.hold = 1; f.x = f.ax; f.z = f.az; f.yaw = f.want; f.since = 0; down++ }
        }
      } else if (!f.on) f.step = { t: 0, s: 0.26, x: f.x + (f.ax - f.x) * (1 - f.hold), z: f.z + (f.az - f.z) * (1 - f.hold), yaw: f.yaw + wrap(f.want - f.yaw) * (1 - f.hold), high: Math.max(0.01, f.ay - y0 - f.rest) }
      f.off = Math.hypot(f.ax - f.x, f.az - f.z) / 0.10 + Math.abs(wrap(f.want - f.yaw)) / 0.44
    }
    // standing: whichever foot is farther from where it should be, once that is too far, and only while the other one stands
    if (!stride && !this.busy) {
      const f = F[0].off > F[1].off ? F[0] : F[1], o = F[1 - f.i], quick = Math.abs(go[2]) > 0.25 || fast > 0.12
      if ((f.off > 1 || (f.off > 0.42 && !quick && Math.min(f.since, o.since) > 0.7)) && o.since > (quick ? 0.03 : 0.12)) f.step = { t: 0, s: fast > 0.12 ? 0.22 : quick ? 0.30 : 0.36, x: f.x, z: f.z, yaw: f.yaw, high: 0.03 + 0.025 * Math.min(1, f.off) }
    }
    let sink = 0
    for (const f of F) {
      const k = f.on || f.step ? 1 : f.hold
      f.tx = f.ax + (f.x - f.ax) * k; f.tz = f.az + (f.z - f.az) * k; f.turn = wrap(f.yaw - f.want) * k
      f.ty = f.step ? y0 + f.rest + f.lift : f.on && !stride ? y0 + Math.max(f.rest * 0.97, Math.min(f.ay - y0, f.rest + 0.05)) : f.ay
      const e = G[f.h].elements, r = Math.hypot(f.tx - e[12], f.tz - e[14]), long = (f.up + f.low) * 0.997
      if (r < long) sink = Math.max(sink, e[13] + this.sink - f.ty - Math.sqrt(long * long - r * r))
    }
    this.sink += (clamp(sink, 0, 0.14) - this.sink) * (1 - Math.exp(-14 * dt))
    for (const f of F) this.bend(f, G, local)
    return down
  }
  // the leg, so that the ankle comes to where it is wanted
  bend(f, G, local) {
    H.setFromMatrixPosition(G[f.h]); K.setFromMatrixPosition(G[f.k]); A.setFromMatrixPosition(G[f.a])
    T.set(f.tx, f.ty, f.tz)
    d.subVectors(T, H)
    const l = d.length(), far = clamp(l, Math.abs(f.up - f.low) + 0.05, (f.up + f.low) * 0.999), a = (f.up * f.up - f.low * f.low + far * far) / (2 * far), h = Math.sqrt(Math.max(0, f.up * f.up - a * a))
    d.divideScalar(l || 1)
    // the knee points where it pointed, or a little more to where the foot does
    pole.subVectors(K, H).addScaledVector(d, -d.dot(u.subVectors(K, H)))
    v.set(Math.sin(f.want + f.turn * 0.6), 0, Math.cos(f.want + f.turn * 0.6))
    v.addScaledVector(d, -d.dot(v)).normalize()
    pole.addScaledVector(v, 0.05).addScaledVector(d, -d.dot(pole)).normalize()
    if (Math.abs(f.turn) > 0.001) pole.lerp(v, clamp(Math.abs(f.turn) * 0.8, 0, 0.7)).normalize()
    K1.copy(H).addScaledVector(d, a).addScaledVector(pole, h)
    A1.copy(H).addScaledVector(d, far)
    G[f.h].decompose(p, r0, s)
    q.setFromUnitVectors(u.subVectors(K, H).normalize(), v.subVectors(K1, H).normalize())
    // half of what the foot is turned comes from the hip
    r0.premultiply(q)
    G[f.h].compose(H, r0, ONE)
    G[f.k].decompose(p, r1, s)
    q.setFromUnitVectors(u.subVectors(A, K).normalize(), v.subVectors(A1, K1).normalize())
    r1.premultiply(q)
    G[f.k].compose(K1, r1, ONE)
    G[f.a].decompose(p, r2, s)
    r2.premultiply(q.setFromAxisAngle(UP, f.turn))
    // a foot that stands lies flat, whatever the recorded one did
    G[f.a].compose(A1, r2, ONE)
    const { J } = this
    L.compose(V(J[f.t * 3] - J[f.a * 3], J[f.t * 3 + 1] - J[f.a * 3 + 1], J[f.t * 3 + 2] - J[f.a * 3 + 2]), local[f.t], ONE)
    G[f.t].multiplyMatrices(G[f.a], L)
  }
}
