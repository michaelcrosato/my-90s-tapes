import * as THREE from 'three/webgpu'
import { Cook, L, sm, isFlat, hold } from './cook.js'

// Whoever holds the camera has a hand free: the left one, the right one is in the strap. It hangs on an arm like the cooks' and does what
// they do, reach, take, carry, only that the shoulder goes where the camera goes.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), ONE = V(1, 1, 1), UP = V(0, 1, 0), M4 = () => new THREE.Matrix4(), clamp = (x, a, b) => Math.min(b, Math.max(a, x))
// what has something written on its front
const FRONT = /soup|beans|sardines|tea|jam|cleaner|vhs|album|photo|wine|ketchup|mustard|juice|pickles|butter|peas|icecream|milk|beer|cola|news|syrup|flour/
const ease = (c, t, r, dt) => t + (c - t) * Math.exp(-r * dt)
const blend = (A, B, k) => { const p = V(), q = Q(), s = V(), p1 = V(), q1 = Q(); A.decompose(p, q, s); B.decompose(p1, q1, s); return M4().compose(p.lerp(p1, k), q.slerp(q1, k), ONE) }

export class You extends Cook {
  constructor(d, room, things) {
    super(d, { listen: [['none', 0]], talk: [], wide: 0, gaze: [0, 0], jaw: 0, elbows: 0.75 }, room, things)
    this.what = things // all of it, doors too
    this.mine = null // what is in it
    this.spin = [0, 0] // how it has been turned to look at
    this.round0 = 0 // and which way round it was taken
    this.near = 0 // held up before the lens, 0 to 1
    this.pull = 1 // how far out it is held, of an arm's length
    this.dt = 1 / 60
    this.quick = 3 // how fast its elbow finds its place: nobody films that
    this.eye = V()
    this.yaw = this.pitch = 0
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
  // from where it comes, seen from the thing: from the left, from below, and from here
  get from() {
    return this.ahead.multiplyScalar(-0.5).addScaledVector(this.right, -0.62).addScaledVector(UP, -0.35).normalize()
  }
  // a handle: which way it runs and how thick it is
  door(d) {
    const p = d.handle, on = V(...d.out).applyMatrix4(M4().extractRotation(d.M)), side = V().crossVectors(UP, d.snd === 'chair' ? V(...d.axis) : on).normalize(), bar = (r, a, wide = 2.6) => [a, a.clone().negate()].flatMap((a) => this.round(L, hold('carry', r), p, a, on.clone().negate(), wide, 13))
    if (/fridge|micro/.test(d.snd)) return this.best(L, bar(0.011, UP.clone(), 3.2))
    if (d.snd === 'chair') return this.best(L, bar(0.014, side))
    if (d.snd === 'door') return this.best(L, this.knob(p, on, side, hold('ball', 0.036)))
    if (d.kind === 'turn') return this.best(L, this.knob(p, on, side, hold('tips', 0.012)))
    return this.best(L, bar(0.008, side))
  }
  // something without a direction of its own, on a wall that looks to `on`: from all round, and more or less straight at it
  knob(p, on, side, g) {
    return Array.from({ length: 12 }, (_, k) => side.clone().applyAxisAngle(on, (k * Math.PI) / 6)).flatMap((a) => [0, 0.4, 0.8].map((t) => this.grasp(L, g, p, a, on.clone().negate().applyAxisAngle(a, -t))))
  }
  // where whatever is in the hand is kept: low on the left, or, to look at it, before the lens
  keep(o) {
    const s = o.size, flat = isFlat(o), t = this.t, k = sm(this.near), big = Math.max(s.x, s.y, s.z), sway = V(0.004 * Math.sin(t * 1.3), 0.005 * Math.sin(t * 1.9 + 1), 0.003 * Math.sin(t * 1.1))
    const at = this.before(flat ? -0.09 : -0.135, -0.105 - (flat ? 0.03 : s.y * 0.12), 0.56 + big * 0.12).lerp(this.before(0, -0.005, 0.24 + big * 1.05), k).add(sway)
    // where a wall or a worktop is in the way it is held closer
    const free = this.space(at, o), far = at.distanceTo(this.eye), k1 = clamp(free / far, 0.5, 1)
    this.pull = ease(this.pull, k1, k1 < this.pull ? 14 : 5, this.dt)
    at.sub(this.eye).multiplyScalar(this.pull).add(this.eye)
    const q = Q().setFromEuler(new THREE.Euler((flat ? 0.85 : 0.10) + this.pitch * (0.25 + 0.75 * k) + this.spin[1], -this.yaw + 0.22 * (1 - k) + this.spin[0] + this.round0, 0, 'YXZ'))
    // a torch points where one looks, and is only turned round to be looked at itself
    if (o.lens) q.multiply(Q().setFromAxisAngle(UP, 1.75)).slerp(Q().setFromEuler(new THREE.Euler(-0.95 * this.pitch - 0.03, Math.PI - this.yaw - 0.06, 0, 'YXZ')), 1 - k)
    return M4().compose(at.sub(o.c.clone().applyQuaternion(q)), q, ONE)
  }
  // how far from the camera, on the way to a place, o has room
  space(at, o) {
    const d = at.clone().sub(this.eye), far = d.length(), r = 0.42 * o.size.length(), h = this.what.solid.ray(this.eye.toArray(), d.divideScalar(far).toArray(), far + r, o)
    return h ? Math.max(0.05, h.t - r) : 9
  }
  // The thing goes where it is wanted, and the hand along with it: this.rel, how it sits in the hand
  bring() {}
  *have(o, M, s, to) {
    const h = this.hands[L], G = M4(), p = V(), q = Q(), p1 = V(), q1 = Q(), from = this.rel, k = V()
    h.to = null
    for (let c = 0; c < s; ) {
      c += yield
      const u = Math.min(1, c / s)
      o.M.copy(M(Math.min(c, s), u))
      // on the way it may be turned in the hand until that sits well
      if (to) { from.decompose(p, q, k); to.decompose(p1, q1, k); this.rel = M4().compose(p.lerp(p1, sm(u)), q.slerp(q1, sm(u)), ONE) }
      G.multiplyMatrices(o.M, this.rel).decompose(h.p, h.q, k)
    }
  }
  // Holds it there; and takes hold of it another way when that has become uncomfortable: close to a wall, or looking far up or down
  *holds(o) {
    const h = this.hands[L], at = () => this.keep(o)
    for (;;) {
      yield* this.have(o, at, 0.5)
      if (this.strain(L, h) < 1.6) continue
      const now = h.limb.least, w = this.sits(o, at(), true)
      if (w.least > now - 0.9) continue
      this.run(this.shape(L, w.g.shape, 0.3), 'fingers')
      h.from = w.g.from
      yield* this.have(o, at, 0.35, w.rel)
    }
  }
  // the best way to hold o once it is where M has it; free: up in the air
  sits(o, M, free) {
    const was = o.M.clone()
    o.M.copy(M)
    const w = this.best(L, this.ways(o, L, this.from, free))
    o.M.copy(was)
    w.rel = M.clone().invert().multiply(M4().compose(w.p, w.q, ONE))
    return w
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
    if (!this.mine) {
      const way = this.door(d), off = way.p.clone().sub(d.handle), back = Q().setFromRotationMatrix(d.M).invert(), q = Q(), g = { p: V(), q: Q() }
      yield* this.reach(L, this.along(way, d.M), 0.34, 0.02)
      // it swings, and the hand turns on its handle: by a third as much
      this.hands[L].to = () => { q.setFromRotationMatrix(d.M).multiply(back).slerp(Q(), 0.66); g.p.copy(off).applyQuaternion(q).add(d.handle); g.q.copy(q).multiply(way.q); return g }
    }
    this.what.toggle(d.name, to)
    if (this.mine) return
    yield* this.wait(d.kind === 'slide' ? 0.42 : 0.34)
    this.run(this.rest(L, 0.5), 'arm')
  }
  // a switch, a knob, a button. at: where, dir: which way it is pushed
  *press(at, dir, done) {
    const back = V(...dir).normalize(), p = V(...at)
    if (!this.mine) {
      // the tip of the first finger goes there, and the hand stands however that is easiest
      const tip = this.tip(L, 0, 'point'), ways = [-0.45, -0.25, -0.05, 0.15].flatMap((t) => [-0.4, 0, 0.5, 1.0].map((r) => {
        const f = back.clone().addScaledVector(UP, t).normalize(), z = f.clone().cross(UP).normalize(), q = Q().setFromRotationMatrix(M4().makeBasis(f, z.clone().cross(f), z)).multiply(Q().setFromAxisAngle(V(1, 0, 0), r))
        return { q, p: p.clone().sub(tip.clone().applyQuaternion(q)) }
      })), way = this.best(L, ways), to = (k) => () => ({ q: way.q, p: way.p.clone().addScaledVector(back, -k), from: V(0.04, 0.01, 0) })
      yield* this.reach(L, to(0.045), 0.3, 0.02, 'point')
      yield* this.reach(L, to(0), 0.09, 0, 'point')
    }
    done()
    if (this.mine) return
    yield* this.wait(0.12)
    this.run(this.rest(L, 0.45), 'arm')
  }
  *take(o) {
    const way = this.sits(o, o.M)
    yield* this.reach(L, this.along(way, o.M), 0.36, 0.035)
    this.what.lift(o)
    this.rel = way.rel
    o.held = { by: this }
    this.mine = o
    this.what.event('take:' + o.snd, 1, o.middle(V()))
    // what has no front is held the way round that suits the hand
    let then = null
    for (const t of FRONT.test(o.kind) || o.lens ? [0] : [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, 3.1]) {
      this.round0 = t
      const w = this.sits(o, this.keep(o), true)
      w.least += 0.06 * Math.abs(t)
      if (!then || w.least < then.least) { then = w; then.round = t }
    }
    this.round0 = then.round
    const M0 = o.M.clone(), h = this.hands[L]
    this.run(this.shape(L, then.g.shape, 0.3), 'fingers')
    h.from = then.g.from
    yield* this.have(o, (t, k) => blend(M0, this.keep(o), sm(k)), 0.45, then.rel)
    this.run(this.holds(o), 'hold')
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
    // (and the hand not under it)
    const down = this.sits(o, M1)
    this.stop('hold')
    this.run(this.shape(L, down.g.shape, 0.3), 'fingers')
    yield* this.have(o, (t, k) => { const M = blend(M0, M1, sm(k)); M.elements[13] += 0.05 * Math.sin(Math.PI * k) * (1 - k); return M }, 0.38, down.rel)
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
