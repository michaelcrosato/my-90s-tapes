import * as THREE from 'three/webgpu'
import { Body } from './body.js'
import { Limb } from './limb.js'
import { SHAPE, PALM, hold, between, wider, grasp } from './hold.js'

// Hands that do things. A movement gives the hand a place, a direction and a grip; the arm follows by itself, and whatever is held goes along.
// What somebody can do is written as little stories (generators), one step after the other: tapes/*/acts.js
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), ONE = V(1, 1, 1), UP = V(0, 1, 0)
export const sm = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t) }
// how a hand gets from one place to another: quickly off, longer on the way in
const goes = (t) => { t = clamp(t, 0, 1) ** 0.88; return t * t * t * (10 - 15 * t + 6 * t * t) }
export const [L, R] = [0, 1]
// joints: collar, shoulder, elbow, wrist, the first of the fingers (index, middle, little, ring, thumb, three each); which way the arm points at rest
const SIDE = [{ c: 13, s: 16, e: 18, w: 20, f: 25, x: 1 }, { c: 14, s: 17, e: 19, w: 21, f: 40, x: -1 }], NEAR = V(0.01, 0.04, 0)
const mix = (A, B, k) => { const p = V(), q = Q(), s = V(), p1 = V(), q1 = Q(); A.decompose(p, q, s); B.decompose(p1, q1, s); return new THREE.Matrix4().compose(p.lerp(p1, k), q.slerp(q1, k), ONE) }
const shapeOf = (g) => (typeof g === 'string' ? SHAPE[g] : g)
export const isFlat = (o) => o.size.y < (o.snd === 'paper' ? 0.06 : 0.05) && Math.max(o.size.x, o.size.z) > 0.12
export { hold }
// Things one holds by their handles: where that is, which way it runs, how thick it is, and which way the palm has to look if that matters; or by an edge:
// where, which way out, on which side the thumb goes, how thick; under: only when it is in the air. else: any other way will do as well
const HANDLE = {
  lantern: [{ at: [0.003, 0.335, 0.002], a: [1, 0, 0], r: 0.006 }],
  toolbox: [{ at: [0, 0.225, -0.127], a: [1, 0, 0], r: 0.009 }],
  jerrycan: [{ at: [0.04, 0.443, 0], a: [1, 0, 0], r: 0.011 }],
  cone: [{ at: [0.54, 1.29, -6.24], a: [0, 1, 0], r: 0.03 }],
  thermos: [{ at: [-0.01, 0.155, 0.072], a: [0, 1, 0], r: 0.008, palm: [0, 0, -1] }, { else: 0.5 }],
  jug: [{ at: [-0.132, 0.113, 0], a: [0, 1, 0], r: 0.008, palm: [1, 0, 0] }],
  mug: [{ at: [0.051, 0.052, 0], a: [0, 1, 0], r: 0.006, palm: [-1, 0, 0] }, { else: 0.4 }],
  cap: [{ edge: 0.004, at: [0, -0.008, 0.164], d: [0, 0, 1], n: [0, 1, 0] }, ...[[0, -1], [1, 0], [-1, 0]].map(([x, z]) => ({ edge: 0.03, at: [x * 0.104, 0.004, z * 0.104], d: [x, 0, z], n: [0, 1, 0] }))],
  photo: [[0.108, 0.11, 0.032], [-0.108, 0.11, 0.032], [0, 0.262, 0.004], [0.04, 0.004, 0.044], [-0.04, 0.004, 0.044]].map((at, k) => ({ edge: 0.022, at, d: [k ? (k > 1 ? 0 : -1) : 1, k > 1 ? (k > 2 ? -1 : 1) : 0, 0], n: [0, 0.2, 1], under: k > 2 })),
}
HANDLE.bluemug = HANDLE.redmug = HANDLE.mug
const NECK = /wine|syrup|ketchup|mustard/

export class Cook extends Body {
  // things: everything loose there is in the place (things.js), or a list of one's own
  constructor(d, manner, room, things) {
    super(d, manner)
    this.room = room
    this.store = things
    this.hands = SIDE.map((s, i) => {
      const j = (k) => V(d.J[k * 3], d.J[k * 3 + 1], d.J[k * 3 + 2])
      return { i, s, x: s.x, limb: new Limb(d.J, s, s.x, manner.elbows), big: j(s.f + 3).sub(j(s.w)).length() / PALM, w: 0, want: 0, p: V(), q: Q(), to: null, curl: SHAPE.loose.slice(), grip: SHAPE.loose.slice(), at: new THREE.Matrix4(), push: V(), from: NEAR }
    })
    this.girth = manner.walk || manner.talk?.length ? girth(d) : null
    this.trunk = (P) => inTrunk(this.girth, this.G[6], d.J, P)
    this.things = things?.list || {}
    this.acts = []
    this.stoop = 0 // how far somebody bends to get at what is too far away
  }
  start(...a) {
    super.start(...a)
    this.acts = []
    this.got = null
    for (const h of this.hands || []) { Object.assign(h, { w: 0, want: 0, to: null, from: NEAR }); h.curl.set(SHAPE.loose); h.grip.set(SHAPE.loose); h.push.set(0, 0, 0) }
  }
  // ---------------------------------------------------------------- things
  thing(name, at, q = Q()) {
    const M = new THREE.Matrix4().compose(at.isVector3 ? at : V(...at), q, ONE)
    const t = (this.things[name] ||= {})
    if (t.home) { t.home.copy(M); t.M.copy(M) } else Object.assign(t, { M, home: M.clone() })
    t.held = null
  }
  // ---------------------------------------------------------------- how to take hold of them
  // hand i on something held like g (hold.js): at, the point of it that lies in the hand; a: its axis, towards the thumb; palm: where the palm looks
  grasp(i, g, at, a, palm) {
    const h = this.hands[i]
    return grasp(h.x, h.big, g, at, a, palm)
  }
  // a hand with its wrist at p whose fingers point along f, and where its palm looks
  points(i, p, f, palm) {
    const x = f.clone().normalize().multiplyScalar(this.hands[i].x), y = palm.clone().negate().addScaledVector(x, palm.dot(x)).normalize()
    return { p, q: Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y))) }
  }
  // where the tip of finger f is in the hand, when that has this shape
  tip(i, f, shape) {
    const { s, x } = this.hands[i], { J } = this.d, c = shapeOf(shape), j3 = (k) => V(J[k * 3], J[k * 3 + 1], J[k * 3 + 2]), M = new THREE.Matrix4(), j = s.f + f * 3
    for (let n = 0; n < 3; n++) M.multiply(new THREE.Matrix4().compose(j3(j + n).sub(j3(n ? j + n - 1 : s.w)), Q().setFromAxisAngle(V(0, 0, 1), -x * c[f * 3 + n]), ONE))
    return V(x * 0.023, -0.006, 0).applyMatrix4(M)
  }
  // what it costs this arm to have its hand there: hardly anything, unless wrist, forearm or elbow get into a place where people don't have theirs
  strain(i, { p, q }) {
    const h = this.hands[i], S = V().setFromMatrixPosition(this.G[h.s.s])
    h.limb.aim(S, p, this.head)
    h.limb.best(q, this.girth && this.trunk)
    return h.limb.least + 60 * Math.max(0, h.limb.far - h.limb.long - 0.05) + 4 * Math.max(0, 0.2 - h.limb.far)
  }
  // of several ways to hold something the one that is easiest on the arm, there and wherever it will be taken: more, a list of matrices that say how it moves
  best(i, ways, more = []) {
    let least = 1e9, b = ways[0]
    for (const w of ways) {
      let c = this.strain(i, w) + (w.cost || 0)
      for (const M of more) c += 0.6 * this.strain(i, { p: w.p.clone().applyMatrix4(M), q: Q().setFromRotationMatrix(M).multiply(w.q) })
      if (c < least) { least = c; b = w }
    }
    b.least = least
    return b
  }
  // Something round may be turned about its own axis on the way to where it is wanted, however the wrist likes it best there. way: how hand i holds it where it is now, M0
  spun(i, way, M0, M, axis = UP) {
    const rel = M0.clone().invert().multiply(new THREE.Matrix4().compose(way.p, way.q, ONE)), T = new THREE.Matrix4(), G = new THREE.Matrix4(), g = { p: V(), q: Q() }, s = V()
    let least = 1e9, b = M
    for (let k = 0; k < 24; k++) {
      T.makeRotationAxis(axis, (k / 24) * Math.PI * 2).premultiply(M)
      G.multiplyMatrices(T, rel).decompose(g.p, g.q, s)
      const c = this.strain(i, g)
      if (c < least) { least = c; b = T.clone() }
    }
    return b
  }
  // that way, for as long as the thing moves about. M: where that is, a matrix that somebody keeps up to date
  along(way, M) {
    const rel = M.clone().invert().multiply(new THREE.Matrix4().compose(way.p, way.q, ONE)), g = { p: V(), q: Q(), g: way.g }, G = new THREE.Matrix4(), s = V()
    return () => { G.multiplyMatrices(M, rel).decompose(g.p, g.q, s); return g }
  }
  // goes for it and has it. more: where it is going to be taken
  *take(i, name, ways, s = 0.65, arc = 0.05, more = []) {
    const { M, held } = this.things[name], back = M.clone().invert()
    if (held?.by === this && held.i === i) return
    yield* this.reach(i, this.along(this.best(i, ways, more.map((m) => m.clone().multiply(back))), M), s, arc)
    this.hold(i, name)
  }
  // the same grip from all round a thing: turned about its axis as far as wide, half to either side
  round(i, g, at, a, palm, wide = Math.PI * 2, n = 13) {
    return Array.from({ length: n }, (_, k) => ({ ...this.grasp(i, g, at, a, palm.clone().applyAxisAngle(V().copy(a).normalize(), n > 1 ? (k / (n - 1) - 0.5) * wide : 0)) }))
  }
  // The ways to pick up whatever lies about. from: where the hand would rather come from, a direction; free: it is in the air, so that a hand gets under it too
  ways(o, i, from, free = false) {
    const s = o.size, c = o.middle(V()), e = o.M.elements, X = V(e[0], e[1], e[2]), Y = V(e[4], e[5], e[6]), Z = V(e[8], e[9], e[10]), h = this.hands[i], out = []
    const add = (w, cost = 0) => { w.cost = cost + 0.7 * (1 - w.p.clone().sub(c).normalize().dot(from)); out.push(w) }
    // at an edge: d leads out of the thing there, and the thumb goes on the side of n
    const edge = (at, d, n, thick, cost) => { const inward = d.clone().negate(); add(this.grasp(i, hold('edge', clamp(thick, 0.002, 0.044)), at.addScaledVector(d, -0.012 - 0.13 * h.big), h.x > 0 ? V().crossVectors(n, inward) : V().crossVectors(inward, n), n), cost) }
    let more = 0
    for (const g of HANDLE[o.kind] || [{ else: 0 }]) {
      const v = (a) => V(...a).transformDirection(o.M)
      if (g.else !== undefined) more = g.else
      else if (g.edge) { if (free || !g.under) edge(V(...g.at).applyMatrix4(o.M), v(g.d), v(g.n), g.edge) }
      else {
        const at = V(...g.at).applyMatrix4(o.M), a = v(g.a), flat = Math.abs(a.y) < 0.5
        for (const f of [1, -1]) for (const w of this.round(i, hold(flat ? 'carry' : 'bar', g.r), at, a.clone().multiplyScalar(f), g.palm ? v(g.palm) : flat ? V(0, -1, 0) : from.clone().negate().setY(0), g.palm ? 1.2 : flat ? 4 : 2.2, 9)) add(w, a.y * f < -0.5 ? 0.8 : 0)
      }
    }
    if (out.length && !more) return out
    const up = Math.abs(Y.y) > 0.5 ? Y.clone().multiplyScalar(Math.sign(Y.y)) : UP.clone(), round = /soft|egg|stone/.test(o.snd), long = s.x > s.z ? X : Z, l = Math.max(s.x, s.z), thin = Math.min(s.x, s.z), thick = Math.max(thin, s.y), tilts = free ? [0, 0.35, 0.7, 1.2, 1.8, -0.35, -0.7, -1.2, -1.8] : [0, 0.35, 0.7, -0.35, -0.7]
    if (l > 2.6 * thick && thick < 0.066) {
      // long and thin: across the palm, a little behind its middle
      const r = Math.min(thin, s.y) / 2
      for (const g of [hold('bar', clamp(r, 0.006, 0.033)), r < 0.01 ? hold('tips', 0.006) : hold('slant', clamp(r, 0.008, 0.029))]) for (const f of [1, -1]) for (const t of tilts) add(this.grasp(i, g, c.clone().addScaledVector(long, -0.12 * l), long.clone().multiplyScalar(f), V(0, -1, 0).applyAxisAngle(long, t)), Math.abs(t) * 0.15)
      // or along the hand, the thumb on top
      if (free && r > 0.01) for (const f of [1, -1]) for (const t of [0, 0.45, 0.9, -0.45, -0.9]) edge(c.clone().addScaledVector(long, (f * l) / 2), long.clone().multiplyScalar(f), UP.clone().addScaledVector(long, -long.y).normalize().applyAxisAngle(long, t), 2 * r, Math.abs(t) * 0.1)
      return out
    }
    if (isFlat(o)) {
      // at its edge, from below, the thumb on top
      const disc = Math.abs(s.x - s.z) < 0.02 && !/paper/.test(o.snd)
      for (let k = 0; k < (disc ? 12 : 4); k++) {
        const a = (k / (disc ? 12 : 4)) * Math.PI * 2, d = X.clone().multiplyScalar(Math.cos(a)).addScaledVector(Z, Math.sin(a)), half = disc ? s.x / 2 : Math.abs(Math.cos(a)) * s.x / 2 + Math.abs(Math.sin(a)) * s.z / 2
        edge(c.clone().addScaledVector(d, half), d, up, s.y)
        if (free) edge(c.clone().addScaledVector(d, half), d, up.clone().negate(), s.y, 0.3)
      }
      return out
    }
    if (s.y >= 0.075 && !round) {
      // something that stands: from the side, thumb up, somewhat above its middle
      const box = /carton|paper|wood/.test(o.snd) && Math.abs(s.x - s.z) > 0.004, at = c.clone().addScaledVector(up, clamp(s.y * 0.08, 0, 0.03)), r = clamp(thin / 2, 0.006, 0.048), g = hold('bar', r), side = out.length
      // (what has corners is held across its narrow way: the palm on one of the broad sides' edges)
      if (box) for (const [d, deep] of s.x > s.z ? [[X, s.x]] : [[Z, s.z]]) for (const f of [1, -1]) add(this.grasp(i, g, at.clone().addScaledVector(d, f * Math.max(0, deep / 2 - r)), up, d.clone().multiplyScalar(-f)), more)
      if (out.length === side) for (const w of this.round(i, g, at, up, from.clone().negate().setY(0), Math.PI * 1.6, 13)) add(w, more)
      // or, where it stands low, by its top
      const neck = NECK.test(o.kind), top = neck ? hold('tips', 0.016) : hold('ball', clamp(thin / 2, 0.036, 0.062)), on = c.clone().addScaledVector(up, s.y / 2 - (neck ? 0.02 : 0.03))
      if (!free) for (let k = 0; k < 8; k++) add(this.grasp(i, top, on, X.clone().applyAxisAngle(up, (k * Math.PI) / 4), up.clone().negate()), more + 0.9)
      return out
    }
    // something small, from above or from the side, across its narrow way
    const r = Math.min(thin, round ? 9 : 0.09) / 2, g = r < 0.036 ? hold('tips', r) : hold('ball', clamp(r, 0.036, 0.062)), oval = Math.abs(s.x - s.z) < 0.02
    for (let k = 0; k < (oval ? 8 : 2); k++) {
      const a = oval ? X.clone().applyAxisAngle(Y, (k / 8) * Math.PI * 2) : long.clone().multiplyScalar(k ? -1 : 1), axis = a.setY(a.y * 0.3).normalize()
      for (const t of tilts) add(this.grasp(i, g, c, axis, V(0, -1, 0).applyAxisAngle(axis, t)), Math.abs(t) * 0.15)
    }
    return out
  }
  // a handle: which way it runs and how thick it is
  door(d, i = L) {
    const p = d.handle, on = V(...d.out).applyMatrix4(new THREE.Matrix4().extractRotation(d.M)), side = V().crossVectors(UP, d.snd === 'chair' ? V(...d.axis) : on).normalize(), bar = (r, a, wide = 2.6) => [a, a.clone().negate()].flatMap((a) => this.round(i, hold('carry', r), p, a, on.clone().negate(), wide, 13))
    if (/fridge|micro/.test(d.snd)) return this.best(i, bar(0.011, UP.clone(), 3.2))
    if (d.snd === 'chair') return this.best(i, bar(0.014, side))
    if (d.snd === 'door') return this.best(i, this.knob(i, p, on, side, hold('ball', 0.036)))
    if (d.kind === 'turn') return this.best(i, this.knob(i, p, on, side, hold('tips', 0.012)))
    return this.best(i, bar(0.008, side))
  }
  // something without a direction of its own, on a wall that looks to `on`: from all round, and more or less straight at it
  knob(i, p, on, side, g) {
    return Array.from({ length: 12 }, (_, k) => side.clone().applyAxisAngle(on, (k * Math.PI) / 6)).flatMap((a) => [0, 0.4, 0.8].map((t) => this.grasp(i, g, p, a, on.clone().negate().applyAxisAngle(a, -t))))
  }
  // opens or shuts it with hand i
  *pulls(d, to, i, things, s = 0.34) {
    const way = this.door(d, i), off = way.p.clone().sub(d.handle), back = Q().setFromRotationMatrix(d.M).invert(), q = Q(), g = { p: V(), q: Q() }
    yield* this.reach(i, this.along(way, d.M), s, 0.02)
    // it swings, and the hand turns on its handle: by a third as much
    this.hands[i].to = () => { q.setFromRotationMatrix(d.M).multiply(back).slerp(Q(), 0.66); g.p.copy(off).applyQuaternion(q).add(d.handle); g.q.copy(q).multiply(way.q); return g }
    things.toggle(d.name, to)
    yield* this.wait(d.kind === 'slide' ? 0.42 : s)
    this.run(this.rest(i, 0.5), 'arm')
  }
  // Somebody holds something out: hand i takes it, holds it up a moment to see what it is, and puts it where there is room. near: [x, y, z], about there;
  // without that he hangs on to it
  *accept(sim, o, i, near) {
    const { you, things } = sim, h = this.hands[i], S = V().setFromMatrixPosition(this.G[h.s.s]), d = V(...sim.eye).sub(S).setY(0).normalize(), meet = S.clone().addScaledVector(d, 0.53)
    meet.y = clamp(S.y - 0.24, 1.1, 1.28)
    you.do(you.offer(meet))
    // not where the other hand has it already; and it is picked so that he can look at it and put it down like that
    yield* this.wait(0.3)
    const turn = Q().setFromAxisAngle(UP, Math.atan2(d.x, d.z)), stand = (p, q = turn) => new THREE.Matrix4().compose(V(...p).sub(o.c.clone().applyQuaternion(q)), q, ONE), look = S.clone().addScaledVector(d, 0.36)
    // (and out of the way of the other hand, when that is busy)
    const both = this.hands[1 - i].want > 0, tall = 0.9 * Math.max(0, o.size.y - 0.15)
    look.y = S.y - (both ? 0.10 : 0.16) - tall
    look.addScaledVector(V(Math.cos(this.head), 0, -Math.sin(this.head)), h.x * (both ? 0.07 : -0.04))
    const other = V().setFromMatrixPosition(you.hands[L].at).sub(o.middle()).normalize(), at = near && things.room(o, near, S, 0.60), M2 = at && stand([at[0], at[1] + o.size.y / 2 + 0.004, at[2]])
    const ways = this.ways(o, i, d.clone().negate().add(V(0, 0.25, 0)).normalize(), !near || isFlat(o)), G = new THREE.Matrix4()
    for (const w of ways) w.cost += 2.5 * Math.max(0, w.p.clone().sub(o.middle()).normalize().dot(other) + 0.1)
    yield* this.take(i, o.name, ways, 0.62, 0.02, [stand(look.toArray()), ...(M2 ? [M2.clone()] : [])])
    you.do(you.gone())
    things.event('take:' + o.snd, 1, o.middle())
    const M0 = o.M.clone(), up = stand(look.toArray())
    // up, and turned about a little: what is it?
    this.face?.be('wonders', 1.9)
    yield* this.carry(o.name, (t, k) => mix(M0, up, goes(k)), 0.75)
    const see = Q()
    yield* this.carry(o.name, (t) => stand(look.toArray(), see.setFromEuler(new THREE.Euler(0.10 * Math.sin(t * 2.1) * sm(t * 2), 0.26 * Math.sin(t * 2.6) * sm(t * 2), 0)).premultiply(turn)), 1.15)
    if (!near) {
      // before him, at the height of his belt, and it turns when he turns
      const back = o.held.off.clone().invert(), side = h.x
      const keep = () => { const a = V(side * 0.02, -0.36 - tall, 0.30).applyAxisAngle(UP, this.head).add(V().setFromMatrixPosition(this.G[h.s.s])), g = { p: V(), q: Q() }; G.multiplyMatrices(stand(a.toArray(), Q().setFromAxisAngle(UP, this.head)), back).decompose(g.p, g.q, V()); return g }
      this.got = o
      const p0 = h.p.clone(), q0 = h.q.clone()
      for (let t = 0; t < 0.9; ) { t += yield; const g = keep(), k = goes(t / 0.9); h.p.lerpVectors(p0, g.p, k); h.q.slerpQuaternions(q0, g.q, k) }
      h.to = keep
      return
    }
    const M1 = o.M.clone()
    yield* this.carry(o.name, (t, k) => { const M = mix(M1, M2, goes(k)); M.elements[13] += 0.06 * Math.sin(Math.PI * k); return M }, 0.9)
    this.drop(o.name, M2)
    things.wake(o)
    things.event('put:' + o.snd, 1, o.middle())
    yield* this.rest(i, 0.65)
  }
  // and gives it up again, to somebody or to the ground
  *lets(things) {
    const o = this.got
    this.got = null
    if (o?.held?.by === this) things.free(o)
    for (const i of [L, R]) if (this.hands[i].want) yield* this.rest(i, 0.6)
  }
  // the hand holds this from now on, the way it meant to when it reached for it
  hold(i, name) {
    const t = this.things[name], h = this.hands[i]
    t.held = { by: this, i, off: new THREE.Matrix4().compose(h.p, h.q, ONE).invert().multiply(t.M) }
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
  // From wherever the hand is to where it is wanted: to() gives { p, q, g } and may move; arc: how high it goes on the way, or which way round something
  // (a vector). It opens on the way, comes to a thing from the side of its palm, and closes when it is there. grip: a shape for a hand that takes nothing
  *reach(i, to, s, arc = 0.04, grip) {
    const h = this.hands[i]
    if (h.w < 0.02) { h.p.setFromMatrixPosition(h.at); h.q.setFromRotationMatrix(h.at); h.grip.set(h.curl) }
    const p0 = h.p.clone(), q0 = h.q.clone(), g0 = h.grip.slice(), off = V(), first = to(), round = arc.isVector3 ? arc : V(0, arc, 0), shape = shapeOf(grip) || first.g.shape, wide = grip ? shape : wider(shape)
    h.from = first.from || first.g?.from || NEAR
    h.to = null
    h.want = 1
    for (let t = 0; t < s; ) {
      t += yield
      const u = Math.min(1, t / s), k = goes(u), g = to()
      off.set(-h.x * h.from.x, h.from.y, h.from.z).applyQuaternion(g.q)
      h.p.lerpVectors(p0, g.p, k).addScaledVector(off, sm(u / 0.4) * (1 - sm((u - 0.5) / 0.46)))
      h.p.addScaledVector(round, Math.sin(Math.PI * k))
      h.q.slerpQuaternions(q0, g.q, sm(u * 1.3))
      u < 0.64 ? between(g0, wide, sm(u / 0.5), h.grip) : between(wide, shape, sm((u - 0.64) / 0.34), h.grip)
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
    const h = this.hands[i], g0 = h.grip.slice(), g1 = shapeOf(grip)
    for (let t = 0; t < s; ) { t += yield; between(g0, g1, sm(t / s), h.grip) }
  }
  // lets go: the fingers open, the hand goes back the way it came, and the arm to whatever the body does anyway
  *rest(i, s = 0.7) {
    const h = this.hands[i], g0 = h.grip.slice(), open = wider(g0, 0.6), w0 = h.w, p0 = h.p.clone(), back = V(-h.x * h.from.x, h.from.y, h.from.z).applyQuaternion(h.q)
    h.to = null
    for (let t = 0; t < s; ) {
      t += yield
      const u = Math.min(1, t / s)
      h.p.copy(p0).addScaledVector(back, sm(u / 0.55))
      h.want = h.w = w0 * (1 - sm((u - 0.12) / 0.88))
      u < 0.28 ? between(g0, open, sm(u / 0.24), h.grip) : between(open, SHAPE.loose, sm((u - 0.28) / 0.6), h.grip)
    }
    h.want = h.w = 0
  }
  step(dt, eye, voice, lips) {
    this.dt = dt
    for (const a of [...this.acts]) {
      const r = a.gen.next(dt)
      if (r.done) this.acts = this.acts.filter((b) => b !== a)
    }
    const far = Math.max(0, ...this.hands.map((h) => (h.w > 0.4 ? h.short || 0 : 0)))
    this.stoop = clamp(this.stoop + (far > 0.002 ? Math.min(far, 0.12) * 14 : -0.5 * this.stoop - 0.05) * dt, 0, 0.42)
    // the chest turns a little towards what the hands do
    let round = 0
    for (const h of this.hands) if (h.w > 0.01) round += h.w * 0.17 * clamp(wrap(Math.atan2(h.p.x - this.at[0], h.p.z - this.at[1]) - this.head), -1, 1)
    this.follow += (clamp(round, -0.2, 0.2) - this.follow) * (1 - Math.exp(-3.5 * dt))
    super.step(dt, eye, voice, lips)
    this.bring()
  }
  // what is held goes where the hand goes
  bring() {
    for (const k in this.things) {
      const t = this.things[k]
      if (t.held?.by === this) t.M.multiplyMatrices(this.hands[t.held.i].at, t.held.off)
    }
  }
  // after the rest of the body is where it is: both arms, from the collar to the last finger
  arms(G, J, dt) {
    const T = V(), q = Q(), M = new THREE.Matrix4(), j3 = (k) => V(J[k * 3], J[k * 3 + 1], J[k * 3 + 2]), own = (n) => Q().setFromRotationMatrix(G[n])
    for (const h of this.hands) {
      const { s, x, limb } = h
      if (h.to) { const g = h.to(); h.p.copy(g.p); h.q.copy(g.q) }
      h.w += clamp(h.want - h.w, -4 * dt, 4 * dt)
      between(h.curl, h.grip, 1 - Math.exp(-22 * dt), h.curl)
      if (h.w > 0.001) {
        const k = sm(h.w), S = V().setFromMatrixPosition(G[s.s]), C = V().setFromMatrixPosition(G[s.c]), d = V().subVectors(h.p, S), far = d.length()
        // a shoulder comes along: forward with an arm that is stretched, and up with one that is raised
        d.multiplyScalar((0.55 * clamp(far - 0.80 * limb.long, 0, 0.09)) / (far || 1))
        d.y += clamp((h.p.y - S.y + 0.14) * 0.16, 0, 0.035)
        h.push.lerp(d, 1 - Math.exp(-9 * dt))
        const a0 = V().subVectors(S, C), a1 = a0.clone().addScaledVector(h.push, k)
        q.setFromUnitVectors(a0.clone().normalize(), a1.normalize())
        S.copy(C).add(a0.applyQuaternion(q))
        G[s.c].compose(C, own(s.c).premultiply(q), ONE)
        limb.aim(S, h.p, this.head)
        h.short = limb.far - limb.long * 0.985
        // where the elbow was, and from there to where it is held best
        if (h.w < 0.05 || this.fresh) { T.setFromMatrixPosition(G[s.e]).sub(S); limb.phi = clamp(Math.atan2(T.dot(limb.side), T.dot(limb.base)), -0.7, 2.1) }
        const b = limb.best(h.q, this.girth && this.trunk), r = this.quick || 1
        limb.phi += clamp((b - limb.phi) * (1 - Math.exp(-10 * r * dt)), -3.2 * r * dt, 3.2 * r * dt)
        limb.bend(limb.phi)
        // mixed with what the arm would have done by itself
        const a = own(s.s).slerp(limb.bone(limb.U, limb.ru, Q()), k), f = own(s.e).slerp(limb.bone(limb.F, limb.rf, Q()), k), w = own(s.w).slerp(h.q, k)
        G[s.s].compose(S, a, ONE)
        G[s.e].compose(j3(s.e).sub(j3(s.s)).applyQuaternion(a).add(S), f, ONE)
        G[s.w].compose(j3(s.w).sub(j3(s.e)).applyQuaternion(f).add(T.setFromMatrixPosition(G[s.e])), w, ONE)
      }
      h.at.copy(G[s.w])
      if (h.w > 0.001) {
        const k = sm(h.w), c = h.curl, t = this.t
        for (let f = 0; f < 5; f++)
          for (let n = 0; n < 3; n++) {
            const j = s.f + f * 3 + n, p = n ? j - 1 : s.w, own = this.local[j].clone()
            // (no finger ever keeps quite still)
            if (f < 4) q.setFromAxisAngle(T.set(0, 0, 1), -x * (c[f * 3 + n] + 0.012 * Math.sin(t * 0.9 + f * 1.9 + h.i) + 0.008 * Math.sin(t * 2.3 + f * 0.8)))
            else { const o = 12 + n * 4; q.set(c[o], -x * c[o + 1], -x * c[o + 2], c[o + 3]) }
            M.compose(j3(j).sub(j3(p)), own.slerp(q, k), ONE)
            G[j].multiplyMatrices(G[p], M)
          }
      }
    }
  }
}
// How thick somebody's trunk is, every five centimetres from the hips up: half as wide, where its middle is and half as deep; as his blobs are, arms aside
function girth(d) {
  const { pos, bi, bw } = d.sort, y0 = d.J[1] - 0.1, n = 14, X = Array.from({ length: n }, () => []), Z = Array.from({ length: n }, () => [])
  for (let i = 0; i < d.n; i++) {
    let on = 0
    for (let k = 0; k < 4; k++) if ([0, 3, 6, 9].includes(bi[i * 4 + k])) on += bw[i * 4 + k]
    const r = Math.floor((pos[i * 3 + 1] - y0) / 0.05)
    if (on > 0.6 && r >= 0 && r < n) { X[r].push(Math.abs(pos[i * 3] - d.J[0])); Z[r].push(pos[i * 3 + 2]) }
  }
  const at = (a, k) => a.sort((p, q) => p - q)[Math.floor(k * (a.length - 1))] ?? 0
  return { y0, rows: X.map((x, r) => { const lo = at(Z[r], 0.04), hi = at(Z[r], 0.96); return [at(x, 0.93), (lo + hi) / 2, (hi - lo) / 2] }) }
}
const inv = new THREE.Matrix4(), pt = V()
// how much an elbow or a forearm at P is in the way of the trunk
function inTrunk(g, G, J, P) {
  pt.copy(P).applyMatrix4(inv.copy(G).invert())
  const y = (pt.y + J[19] - g.y0) / 0.05, r = Math.floor(y)
  if (r < 0 || r >= g.rows.length) return 0
  const [w, m, d] = g.rows[r]
  if (!w || !d) return 0
  const a = Math.hypot((pt.x + J[18] - J[0]) / (w + 0.045), (pt.z + J[20] - m) / (d + 0.045))
  return a < 1 ? 60 * (1 - a) ** 2 + 6 * (1 - a) : 0
}
