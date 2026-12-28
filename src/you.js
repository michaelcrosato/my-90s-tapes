import * as THREE from 'three/webgpu'
import { Cook, L, sm, isFlat } from './cook.js'

// Whoever holds the camera has a hand free: the left one, the right one is in the strap. It hangs on an arm like the cooks' and does what
// they do, reach, take, carry, only that the shoulder goes where the camera goes.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), ONE = V(1, 1, 1), UP = V(0, 1, 0), M4 = () => new THREE.Matrix4(), clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const ease = (c, t, r, dt) => t + (c - t) * Math.exp(-r * dt)
const blend = (A, B, k) => { const p = V(), q = Q(), s = V(), p1 = V(), q1 = Q(); A.decompose(p, q, s); B.decompose(p1, q1, s); return M4().compose(p.lerp(p1, k), q.slerp(q1, k), ONE) }

export class You extends Cook {
  constructor(d, room, things) {
    super(d, { listen: [['none', 0]], talk: [], wide: 0, gaze: [0, 0], jaw: 0 }, room, things)
    this.what = things // all of it, doors too
    this.mine = null // what is in it
    this.spin = [0, 0] // how it has been turned to look at
    this.near = 0 // held up before the lens, 0 to 1
    this.pull = 1 // how far out it is held, of an arm's length
    this.dt = 1 / 60
    this.eye = V()
    this.yaw = this.pitch = 0
    this.hands[L].out = 0.9
  }
  start() {
    super.start([0, 0], 0)
    this.mine = null
    this.close = 0
  }
  get busy() {
    return this.doing('act')
  }
  // from the camera: to its right, up, and ahead
  before(x, y, z, pitch = 1) {
    return V(x, y, -z).applyEuler(new THREE.Euler(this.pitch * pitch, -this.yaw, 0, 'YXZ')).add(this.eye)
  }
  get right() {
    return V(Math.cos(this.yaw), 0, Math.sin(this.yaw))
  }
  get ahead() {
    return V(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch))
  }
  // cam: where the camera is and which way it looks
  step(dt, cam) {
    this.dt = dt
    // the arm comes after the camera a little late
    const late = this.fresh ? 1 : 1 - Math.exp(-dt * 15)
    this.eye.set(...cam.eye)
    this.yaw += Math.atan2(Math.sin(cam.yaw - this.yaw), Math.cos(cam.yaw - this.yaw)) * late
    this.pitch += (cam.pitch - this.pitch) * late
    this.t += dt
    this.near = ease(this.near, this.close, 9, dt)
    if (!this.close && this.near < 0.3) this.spin = this.spin.map((v) => ease(v, 0, 6, dt))
    for (const a of [...this.acts]) if (a.gen.next(dt).done) this.acts = this.acts.filter((b) => b !== a)
    const { J } = this.d, G = this.G, h = this.hands[L], head = (this.head = Math.PI - this.yaw), q = Q().setFromAxisAngle(UP, head), S = this.before(-0.19, 0, 0.03, 0).add(V(0, -0.31, 0))
    // whoever cannot reach something leans over to it, and that happens outside of the picture
    if (h.w > 0.01) { const d = h.p.clone().sub(S), far = d.length() - (h.a + h.b) * 0.93; if (far > 0) S.addScaledVector(d.normalize(), far) }
    this.prev.set(this.cur)
    const j3 = (k) => V(J[k * 3], J[k * 3 + 1], J[k * 3 + 2]), B = M4().compose(S.sub(j3(16).applyQuaternion(q)), q, ONE)
    for (let j = 0; j < 55; j++) { this.local[j].identity(); G[j].copy(B).multiply(M4().makeTranslation(j3(j))) }
    // left to itself the arm hangs down, where nobody films it
    const hang = [[16, Q().setFromAxisAngle(V(0, 0, 1), -1.3), 13], [18, Q().setFromAxisAngle(V(0, 1, 0), -0.5), 16], [20, Q(), 18]]
    for (const [j, r, p] of hang) G[j].multiplyMatrices(G[p], M4().compose(j3(j).sub(j3(p)), r, ONE))
    for (let j = 25; j < 40; j++) { const p = (j - 25) % 3 ? j - 1 : 20; G[j].multiplyMatrices(G[p], M4().compose(j3(j).sub(j3(p)), Q().setFromAxisAngle(V(0, 0, 1), -0.35), ONE)) }
    this.arms(G, J, dt)
    this.bones()
    this.bring()
  }
  // forearm and hand, for the shadows
  rods(put, n) {
    if (this.hands[L].w < 0.05) return n
    const g = (j) => this.G[j].elements.slice(12, 15)
    put(n++, g(18), g(20), 0.034)
    put(n++, g(20), g(28), 0.03)
    return n
  }
  // ---------------------------------------------------------------- how it takes hold of things
  // It is a left hand: with the thumb up its palm looks to the right, and with the thumb to the right it looks down.
  door(d) {
    const p = d.handle, on = V(...d.out).applyMatrix4(M4().extractRotation(d.M)).negate(), side = this.right
    if (/fridge|micro|hall/.test(d.snd)) return this.grasp(L, p, UP, side.addScaledVector(on, 0.25), 0.3, 0.026)
    if (d.snd === 'chair') return this.grasp(L, p, side, V(0, -1, 0).addScaledVector(on, 0.3), 0.1, 0.02)
    if (d.kind === 'turn') return this.grasp(L, p, side.addScaledVector(UP, 0.35), on.addScaledVector(UP, -0.7), 0.1, 0.018)
    return this.grasp(L, p, side, on.addScaledVector(UP, -0.55), 0.1, 0.024)
  }
  // where whatever is in the hand is kept: low on the left, or, to look at it, before the lens
  keep(o) {
    const s = o.size, flat = isFlat(o), t = this.t, k = sm(this.near), big = Math.max(s.x, s.y, s.z), sway = V(0.004 * Math.sin(t * 1.3), 0.005 * Math.sin(t * 1.9 + 1), 0.003 * Math.sin(t * 1.1))
    const at = this.before(flat ? -0.09 : -0.135, -0.105 - (flat ? 0.03 : s.y * 0.12), 0.56 + big * 0.12).lerp(this.before(0, -0.005, 0.24 + big * 1.05), k).add(sway)
    // where a wall or a worktop is in the way it is held closer
    const free = this.space(at, o), far = at.distanceTo(this.eye), k1 = clamp(free / far, 0.5, 1)
    this.pull = ease(this.pull, k1, k1 < this.pull ? 14 : 5, this.dt)
    at.sub(this.eye).multiplyScalar(this.pull).add(this.eye)
    const q = Q().setFromEuler(new THREE.Euler((flat ? 0.85 : 0.10) + this.pitch * (0.25 + 0.75 * k) + this.spin[1], -this.yaw + 0.22 * (1 - k) + this.spin[0], 0, 'YXZ'))
    // a torch points where one looks, and is only turned round to be looked at itself
    if (o.lens) q.multiply(Q().setFromAxisAngle(UP, 1.75)).slerp(Q().setFromEuler(new THREE.Euler(-0.95 * this.pitch - 0.03, Math.PI - this.yaw - 0.06, 0, 'YXZ')), 1 - k)
    return M4().compose(at.sub(o.c.clone().applyQuaternion(q)), q, ONE)
  }
  // how far from the camera, on the way to a place, o has room
  space(at, o) {
    const d = at.clone().sub(this.eye), far = d.length(), r = 0.42 * o.size.length(), h = this.what.solid.ray(this.eye.toArray(), d.divideScalar(far).toArray(), far + r, o)
    return h ? Math.max(0.05, h.t - r) : 9
  }
  // the hand goes round whatever it holds, not the other way about: so that has its front to the lens, and the hand comes from the left
  bring() {}
  *have(o, M, s) {
    const h = this.hands[L]
    h.to = null
    for (let c = 0; c < s; ) {
      c += yield
      o.M.copy(M(Math.min(c, s), Math.min(1, c / s)))
      const g = this.around(o)
      h.p.copy(g.p)
      h.q.copy(g.q)
    }
  }
  // holds it out to somebody, until it is taken
  *offer(at) {
    const o = this.mine, M0 = o.M.clone(), to = () => { const M = this.keep(o), c = o.c.clone().transformDirection(M).multiplyScalar(o.c.length()); return M.setPosition(at.clone().sub(c)) }
    this.stop('hold')
    this.close = 0
    yield* this.have(o, (t, k) => blend(M0, to(), sm(k)), 0.45)
    this.run(this.have(o, to, 1e9), 'hold')
  }
  // ---------------------------------------------------------------- stories
  // act: 'act' keeps everything else waiting, what comes after it is only the arm finding its way home
  do(gen) {
    this.acts = []
    this.run(gen, 'act')
  }
  *use(d, to) {
    if (!this.mine) yield* this.reach(L, () => this.door(d), d.snd === 'cupboard' || d.snd === 'door' ? 'pinch' : 'rod', 0.3, 0.02)
    this.what.toggle(d.name, to)
    if (this.mine) return
    yield* this.wait(d.kind === 'slide' ? 0.42 : 0.34)
    this.run(this.rest(L, 0.42), 'arm')
  }
  // a switch, a knob, a button. at: where, dir: which way it is pushed
  *press(at, dir, done) {
    const back = V(...dir).normalize(), p = V(...at)
    if (!this.mine) {
      const to = (k) => () => this.grasp(L, p.clone().addScaledVector(back, -k), this.right, back.clone().addScaledVector(UP, -0.25), 0.05, 0.03)
      yield* this.reach(L, to(0.05), 'point', 0.28, 0.02)
      yield* this.reach(L, to(0.012), 'point', 0.09, 0)
    }
    done()
    if (this.mine) return
    yield* this.wait(0.12)
    this.run(this.rest(L, 0.4), 'arm')
  }
  *take(o) {
    const g = this.around(o).grip
    yield* this.reach(L, () => this.around(o), g, 0.32, 0.035)
    this.what.lift(o)
    o.held = { by: this }
    this.mine = o
    this.what.event('take:' + o.snd, 1, o.middle(V()))
    const M0 = o.M.clone()
    yield* this.have(o, (t, k) => blend(M0, this.keep(o), sm(k)), 0.42)
    this.run(this.have(o, () => this.keep(o), 1e9), 'hold')
  }
  let(o, v, w) {
    this.stop('hold')
    this.mine = null
    this.close = 0
    // never let go of inside of something
    const m = o.middle(V()), far = m.distanceTo(this.eye), free = v ? this.space(m, o) : 9
    if (free < far) o.M.setPosition(V().setFromMatrixPosition(o.M).addScaledVector(m.sub(this.eye).divideScalar(far), free - far))
    this.what.free(o, v, w)
  }
  // puts it down there, the way it stood
  *put(at, turn = -this.yaw) {
    const o = this.mine, M0 = o.M.clone(), M1 = M4().makeRotationY(turn).setPosition(V(...at).sub(V(o.c.x, o.lo[1] - 0.004, o.c.z).applyAxisAngle(UP, turn)))
    this.stop('hold')
    yield* this.have(o, (t, k) => { const M = blend(M0, M1, sm(k)); M.elements[13] += 0.05 * Math.sin(Math.PI * k) * (1 - k); return M }, 0.38)
    this.let(o)
    o.loose = 0
    this.what.event('put:' + o.snd, 1, V(...at))
    yield* this.shape(L, 'open', 0.08)
    this.run(this.rest(L, 0.38), 'arm')
  }
  // k: how hard, 0 drops it
  *throw(k) {
    const o = this.mine, M0 = o.M.clone()
    this.stop('hold')
    if (k > 0.05) {
      const back = blend(M0, M0, 0), away = M0.clone()
      back.setPosition(V().setFromMatrixPosition(M0).add(this.ahead.multiplyScalar(-0.10 * k)).add(V(0, 0.05 * k, 0)))
      away.setPosition(V().setFromMatrixPosition(M0).add(this.ahead.multiplyScalar(0.22)).add(V(0, 0.06, 0)))
      yield* this.have(o, (t, u) => blend(M0, back, sm(u)), 0.09)
      yield* this.have(o, (t, u) => blend(back, away, u * u), 0.10)
    }
    const v = this.ahead.multiplyScalar(k > 0.05 ? 2.2 + 5.4 * k : 0.15).add(V(0, k > 0.05 ? 0.9 : 0, 0)).addScaledVector(this.right, 0.35 * k)
    this.let(o, v, V(3 * k * Math.sin(this.t * 9), 2 * k, 4 * k * Math.cos(this.t * 7)).applyAxisAngle(UP, -this.yaw))
    this.what.event('throw', k, o.middle(V()))
    yield* this.shape(L, 'open', 0.06)
    this.run(this.rest(L, 0.34), 'arm')
  }
  // somebody has taken it out of the hand
  *gone() {
    this.stop('hold')
    this.mine = null
    this.close = 0
    yield* this.shape(L, 'open', 0.1)
    this.run(this.rest(L, 0.4), 'arm')
  }
}
