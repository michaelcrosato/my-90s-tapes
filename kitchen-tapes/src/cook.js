import * as THREE from 'three/webgpu'
import { Body } from './body.js'

// Hands that do things. A movement gives the hand a place, a direction and a grip; the arm follows by itself, and whatever is held goes along.
// What somebody can do is written as little stories (generators), one step after the other: tapes/*/acts.js
const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x))
export const sm = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t) }
export const [L, R] = [0, 1]
// joints: collar, shoulder, elbow, wrist, the first of the fingers (index, middle, little, ring, thumb, three each); which way the arm points at rest
const SIDE = [{ c: 13, s: 16, e: 18, w: 20, f: 25, x: 1 }, { c: 14, s: 17, e: 19, w: 21, f: 40, x: -1 }]
const D = Math.PI / 180
// how far index, middle, little and ring finger bend at each of their three joints, in degrees; then the thumb: across the palm, and bending
export const GRIP = {
  loose: { f: [[22, 26, 14], [26, 30, 16], [34, 36, 20], [30, 34, 18]], t: [12, 8, 10] },
  open: { f: [[4, 6, 4], [2, 6, 4], [6, 8, 6], [4, 8, 5]], t: [0, 0, 4] },
  rod: { f: [[62, 78, 40], [70, 84, 44], [78, 84, 44], [74, 84, 44]], t: [48, 22, 30] },
  neck: { f: [[44, 52, 30], [48, 54, 30], [56, 54, 32], [52, 54, 32]], t: [46, 16, 22] },
  rim: { f: [[34, 34, 22], [36, 36, 22], [44, 38, 24], [40, 36, 22]], t: [44, 6, 14] },
  pinch: { f: [[52, 44, 18], [56, 48, 22], [66, 66, 36], [62, 58, 30]], t: [50, 10, 16] },
  fist: { f: [[76, 88, 48], [80, 90, 48], [84, 90, 50], [82, 90, 50]], t: [56, 34, 40] },
}
const flat = (g) => [...g.f.flat(), ...g.t]
const basis = (x, y, z) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))

export class Cook extends Body {
  constructor(d, manner, room) {
    super(d, manner)
    this.room = room
    this.hands = [0, 1].map((i) => {
      const s = SIDE[i], j = (k) => V(d.J[k * 3], d.J[k * 3 + 1], d.J[k * 3 + 2]), a = j(s.e).sub(j(s.s)), b = j(s.w).sub(j(s.e)), palm = j(s.f + 3).sub(j(s.w)).length()
      return { i, s, palm, a: a.length(), b: b.length(), up: a.clone().normalize(), fore: b.clone().normalize(), w: 0, want: 0, p: V(0, 0, 0), q: new THREE.Quaternion(), to: null, curl: flat(GRIP.loose), grip: flat(GRIP.loose), at: new THREE.Matrix4(), out: 0.55 }
    })
    this.things = {}
    this.acts = []
    this.stoop = 0 // how far somebody bends to get at what is too far away
  }
  start(...a) {
    super.start(...a)
    this.acts = []
    for (const h of this.hands || []) Object.assign(h, { w: 0, want: 0, to: null, curl: flat(GRIP.loose), grip: flat(GRIP.loose) })
  }
  // ---------------------------------------------------------------- things
  thing(name, at, q = new THREE.Quaternion()) {
    const M = new THREE.Matrix4().compose(at.isVector3 ? at : V(...at), q, V(1, 1, 1))
    this.things[name] = { M, held: null, home: M.clone() }
  }
  // which way a wrist has to stand so that a rod lies in the hand. a: along the rod, towards the thumb; palm: where the palm looks; slant: rods lie across a hand at an angle
  grasp(i, at, a, palm, slant = 0.5, depth = 0.03) {
    const h = this.hands[i], x = h.s.x, z = a.clone().normalize(), y = palm.clone().multiplyScalar(-1)
    y.addScaledVector(z, -y.dot(z)).normalize()
    const q = basis(y.clone().cross(z), y, z).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -x * slant))
    return { q, p: at.clone().sub(V(x * h.palm * 0.86, -depth, 0.004).applyQuaternion(q)) }
  }
  // the hand holds this from now on, the way it meant to when it reached for it
  hold(i, name) {
    const t = this.things[name], h = this.hands[i]
    t.held = { i, off: new THREE.Matrix4().compose(h.p, h.q, V(1, 1, 1)).invert().multiply(t.M) }
    this.sound?.('take', name)
  }
  drop(name, M) {
    const t = this.things[name]
    if (M) t.M.copy(M)
    t.held = null
  }
  // ---------------------------------------------------------------- stories
  // several may run at once: what the right hand does need not wait for the left
  run(gen, name = '') {
    const a = { gen, name, dt: 0 }
    this.acts.push(a)
    return a
  }
  stop(name) {
    this.acts = this.acts.filter((a) => a.name !== name)
  }
  doing(name) {
    return this.acts.some((a) => a.name === name)
  }
  *wait(s) {
    for (let t = 0; t < s; ) t += yield
  }
  // from wherever the hand is to where it is wanted: to() gives { p, q } and may move. arc: how high it goes on the way
  *reach(i, to, grip, s, arc = 0.04) {
    const h = this.hands[i], fresh = h.w < 0.02
    if (fresh) { h.p.setFromMatrixPosition(h.at); h.q.setFromRotationMatrix(h.at) }
    const p0 = h.p.clone(), q0 = h.q.clone(), g0 = [...h.grip], g1 = flat(GRIP[grip])
    h.want = 1
    for (let t = 0; t < s; ) {
      t += yield
      const k = sm(t / s), g = to(), late = sm((t / s - 0.45) / 0.55)
      h.p.lerpVectors(p0, g.p, k)
      h.p.y += arc * Math.sin(Math.PI * k)
      h.q.slerpQuaternions(q0, g.q, sm(t / s * 1.15))
      for (let n = 0; n < g1.length; n++) h.grip[n] = g0[n] + (g1[n] - g0[n]) * late
    }
    h.to = to
  }
  // the thing goes where M(t) says, and the hand that holds it brings it there
  *carry(name, M, s) {
    const t = this.things[name], h = this.hands[t.held.i], back = t.held.off.clone().invert(), G = new THREE.Matrix4(), one = V(1, 1, 1)
    h.to = null
    for (let c = 0; c < s; ) {
      c += yield
      G.multiplyMatrices(M(Math.min(c, s), Math.min(1, c / s)), back).decompose(h.p, h.q, one)
    }
  }
  *shape(i, grip, s) {
    const h = this.hands[i], g0 = [...h.grip], g1 = flat(GRIP[grip])
    for (let t = 0; t < s; ) { t += yield; for (let n = 0; n < g1.length; n++) h.grip[n] = g0[n] + (g1[n] - g0[n]) * sm(t / s) }
  }
  // the arm goes back to whatever the body does anyway
  *rest(i, s = 0.7) {
    const h = this.hands[i], g0 = [...h.grip], g1 = flat(GRIP.loose), w0 = h.w
    h.to = null
    for (let t = 0; t < s; ) { t += yield; h.want = h.w = w0 * (1 - sm(t / s)); for (let n = 0; n < g1.length; n++) h.grip[n] = g0[n] + (g1[n] - g0[n]) * sm(t / s) }
    h.want = 0
  }
  step(dt, eye, voice) {
    this.dt = dt
    for (const a of [...this.acts]) {
      const r = a.gen.next(dt)
      if (r.done) this.acts.splice(this.acts.indexOf(a), 1)
    }
    const far = Math.max(0, ...this.hands.map((h) => (h.w > 0.4 ? h.short || 0 : 0)))
    this.stoop = clamp(this.stoop + (far > 0.002 ? Math.min(far, 0.12) * 14 : -0.5 * this.stoop - 0.05) * dt, 0, 0.42)
    super.step(dt, eye, voice)
    for (const k in this.things) {
      const t = this.things[k]
      if (t.held) t.M.multiplyMatrices(this.hands[t.held.i].at, t.held.off)
      this.room?.put(k, t.M)
    }
  }
  // after the rest of the body is where it is: both arms, from the shoulder to the last finger
  arms(G, J, dt) {
    const one = V(1, 1, 1), T = V(0, 0, 0), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), j3 = (k) => V(J[k * 3], J[k * 3 + 1], J[k * 3 + 2])
    for (const h of this.hands) {
      const { s } = h, x = s.x
      if (h.to) { const g = h.to(); h.p.copy(g.p); h.q.copy(g.q) }
      h.w += clamp(h.want - h.w, -4 * dt, 4 * dt)
      for (let n = 0; n < h.curl.length; n++) h.curl[n] += (h.grip[n] - h.curl[n]) * (1 - Math.exp(-18 * dt))
      const S = V(0, 0, 0).setFromMatrixPosition(G[s.s])
      if (h.w > 0.001) {
        const d = h.p.clone().sub(S), far = d.length(), r = clamp(far, 0.12, (h.a + h.b) * 0.996), u = d.multiplyScalar(1 / far), c = clamp((h.a * h.a + r * r - h.b * h.b) / (2 * h.a * r), -1, 1), hd = this.head
        h.short = far - (h.a + h.b) * 0.985
        // elbows hang down, a little out and back
        const pole = V(x * h.out, -1, -0.42).normalize().applyAxisAngle(V(0, 1, 0), hd)
        pole.addScaledVector(u, -pole.dot(u)).normalize()
        const E = S.clone().addScaledVector(u, h.a * c).addScaledVector(pole, h.a * Math.sqrt(1 - c * c)), W = S.clone().addScaledVector(u, r), U = E.clone().sub(S).normalize(), F = W.clone().sub(E).normalize(), H = pole.clone().cross(u).normalize()
        const turn = (from, to) => { const h0 = V(0, -x, 0).addScaledVector(from, x * from.y).normalize(), h1 = H.clone().addScaledVector(to, -H.dot(to)).normalize(); return basis(to, h1, to.clone().cross(h1)).multiply(basis(from, h0, from.clone().cross(h0)).invert()) }
        const qU = turn(h.up, U), qF = turn(h.fore, F), rel = qF.clone().invert().multiply(h.q), tw = 2 * Math.atan2(rel.x * h.fore.x + rel.y * h.fore.y + rel.z * h.fore.z, rel.w), half = Math.atan2(Math.sin(tw), Math.cos(tw)) * 0.55
        qF.multiply(Q.setFromAxisAngle(h.fore, half))
        // mixed with what the arm would have done by itself
        const k = sm(h.w), own = (n) => new THREE.Quaternion().setFromRotationMatrix(G[n]), a = own(s.s).slerp(qU, k), b = own(s.e).slerp(qF, k), w = own(s.w).slerp(h.q, k)
        G[s.s].compose(S, a, one)
        G[s.e].compose(j3(s.e).sub(j3(s.s)).applyQuaternion(a).add(S), b, one)
        G[s.w].compose(j3(s.w).sub(j3(s.e)).applyQuaternion(b).add(T.setFromMatrixPosition(G[s.e])), w, one)
      }
      h.at.copy(G[s.w])
      if (h.w > 0.001) {
        const k = sm(h.w)
        for (let f = 0; f < 5; f++)
          for (let n = 0; n < 3; n++) {
            const j = s.f + f * 3 + n, p = n ? j - 1 : s.w, own = this.local[j].clone()
            if (f < 4) Q.setFromAxisAngle(V(0, 0, 1), -x * h.curl[f * 3 + n] * D)
            else if (n === 0) Q.setFromAxisAngle(V(0, 1, 0), x * h.curl[12] * 0.35 * D).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), h.curl[12] * D)).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -x * 18 * D * (h.curl[12] / 48)))
            else Q.setFromAxisAngle(V(0, 1, 0), x * h.curl[12 + n] * D)
            own.slerp(Q, k)
            M.compose(j3(j).sub(j3(p)), own, one)
            G[j].multiplyMatrices(G[p], M)
          }
      }
    }
  }
}
