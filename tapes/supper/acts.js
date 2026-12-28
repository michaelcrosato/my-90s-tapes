import * as THREE from 'three/webgpu'
import { L, R, sm, hold } from '../../src/cook.js'

// Saturday night: Ray and a very hot pan.
const V = (x, y, z) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), UP = V(0, 1, 0), one = V(1, 1, 1), M4 = () => new THREE.Matrix4(), E = (x, y, z) => Q().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'))
export const TOP = 0.985, HOB = [-0.36, TOP + 0.044, 0.76], ALARM = [-0.95, 3.2, 1.55]
const PAN = -2.5, BOTTLE = [-0.615, TOP, 1.045], BOARD = [-0.69, TOP + 0.009, 1.21], TONGS = [-0.655, TOP + 0.022, 0.945]
// a positive tilt shows the pan to whoever stands across the island
export const panAt = (x = 0, y = 0, z = 0, tilt = 0, side = 0, turn = 0) => M4().compose(V(HOB[0] + x, HOB[1] + y, HOB[2] + z), E(side, turn, -tilt).multiply(Q().setFromAxisAngle(UP, PAN)), one)
const blend = (A, B, k) => { const p = V(0, 0, 0), q = Q(), s = V(1, 1, 1), p1 = p.clone(), q1 = Q(); A.decompose(p, q, s); B.decompose(p1, q1, s); return M4().compose(p.lerp(p1, k), q.slerp(q1, k), one) }
const SHOWN = panAt(0.07, 0.14, 0.01, 0.65, -0.23, 0.08)
// the handle of the pan: the thumb towards the pan, and turned about it whichever way the wrist likes, on the hob and held up
const panWays = (c) => { const { M } = c.things.pan; return c.round(L, hold('slant', 0.011), V(0, 0.061, 0.262).applyMatrix4(M), V(0, 0.02, -1).transformDirection(M), UP.clone().negate(), 5.2, 27) }

export function setup(c) {
  c.thing('pan', V(...HOB), Q().setFromAxisAngle(UP, PAN))
  c.thing('steak', V(HOB[0], HOB[1] + 0.02, HOB[2]), Q())
  c.thing('bottle', V(...BOTTLE), Q().setFromAxisAngle(UP, 1.2))
  c.thing('fan', V(...BOARD), Q().setFromAxisAngle(UP, Math.PI / 2 + 0.06))
  c.thing('tongl', V(-0.52, TOP + 0.02, 0.60), Q())
  c.thing('tongr', V(-0.52, TOP + 0.02, 0.60), Q())
  c.tongs = { open: 0.10, M: M4().compose(V(...TONGS), E(0, -1.5, 0), one) }
  c.steak = { on: true, side: 0, slide: 0, roll: 0, lift: 0, turn: 0.5 }
  c.fire = 0
}
// tongs are two legs on one hinge
export function tongsStep(c) {
  const t = c.tongs, T = c.things
  if (t.held) t.M.multiplyMatrices(c.hands[R].at, t.held)
  T.tongl.M.copy(t.M).multiply(M4().makeRotationY(-t.open))
  T.tongr.M.copy(t.M).multiply(M4().makeRotationY(t.open))
}
export function steakStep(c) {
  const k = c.steak, T = c.things
  if (k.on) T.steak.M.multiplyMatrices(T.pan.M, M4().compose(V(k.slide, 0.0205, k.slide * 0.4), Q().setFromEuler(new THREE.Euler(k.side ? Math.PI : 0, k.turn, 0, 'YXZ')), one))
}
// tip: where the ends of the tongs are; d: from there to the hand; roll: how far he turns them about themselves
const tongM = (tip, d, roll = 1.1) => { const z = d.clone().normalize(), x = V(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x); return M4().compose(tip.clone().addScaledVector(z, 0.235), Q().setFromRotationMatrix(M4().makeBasis(x, y, z)).multiply(Q().setFromAxisAngle(V(0, 0, 1), roll)), one) }
// they lie along the fingers, one leg on two of them and the other under the thumb, and the hand opens and shuts with them
const spread = (c) => hold('tongs', 0.012 + 0.17 * Math.sin(c.tongs.open))
const tongGrip = (c, M) => c.grasp(R, spread(c), V(0, 0, -0.107).applyMatrix4(M), V(0, 1, 0).transformDirection(M), V(-1, 0, 0).transformDirection(M))
const TIP = (x, y, z) => V(HOB[0] + x, HOB[1] + y, HOB[2] + z), OVER = V(-0.85, 0.35, 0.42)
function* tongsTo(c, M, s, open) {
  const a = c.tongs.M.clone(), o = c.tongs.open, h = c.hands[R], back = c.tongs.held.clone().invert(), G = M4()
  h.to = null
  for (let t = 0; t < s; ) {
    t += yield
    const k = sm(t / s)
    G.multiplyMatrices(typeof M === 'function' ? M(t, k) : blend(a, M, k), back).decompose(h.p, h.q, V(1, 1, 1))
    if (open !== undefined) c.tongs.open = o + (open - o) * k
    h.grip.set(spread(c).shape)
  }
}
function* takeTongs(c) {
  if (c.tongs.held) return
  yield* c.reach(R, () => tongGrip(c, c.tongs.M), 0.65, 0.07)
  const h = c.hands[R]
  c.tongs.held = M4().compose(h.p, h.q, one).invert().multiply(c.tongs.M)
}
function* leaveTongs(c) {
  if (!c.tongs.held) return
  yield* tongsTo(c, M4().compose(V(...TONGS), E(0, -1.5, 0), one), 0.55, 0.05)
  c.tongs.held = null
}
function* takePan(c) {
  if (c.things.pan.held) return
  yield* c.take(L, 'pan', panWays(c), 0.7, 0.05, [SHOWN])
}
// what he does all evening: shakes the pan, pushes the meat about a little, waits
export function* tend(c) {
  c.lean = [0.06, -0.04, 0]
  c.run((function* () {
    yield* takePan(c)
    for (;;) {
      yield* c.carry('pan', () => panAt(), 2.2 + 2 * Math.random())
      c.sizzle = 1.35
      c.sound('scrape', 0.6)
      yield* c.carry('pan', (t) => { const s = Math.sin(t * 13) * Math.sin(Math.min(1, t / 0.95) * Math.PI); c.steak.slide = 0.010 * Math.sin(t * 13 - 1.1); return panAt(0.020 * s, 0.002, 0.006 * s) }, 0.95)
      c.steak.slide = 0
      c.sizzle = 1
    }
  })(), 'left')
  yield* takeTongs(c)
  for (;;) {
    yield* tongsTo(c, tongM(TIP(-0.08, 0.10, 0.10), OVER), 0.8, 0.13)
    yield* tongsTo(c, (t) => tongM(TIP(-0.08 + 0.008 * Math.sin(t * 1.3), 0.10 + 0.008 * Math.sin(t * 1.9), 0.10), OVER), 1.6 + 2.2 * Math.random())
    // a poke
    yield* tongsTo(c, tongM(TIP(-0.03, 0.042, 0.03), OVER), 0.5, 0.05)
    c.sizzle = 1.5
    c.sound('sizzle', 0.5)
    yield* c.wait(0.45)
    c.sizzle = 1
  }
}
export function* turn(c) {
  c.stop('tend'); c.stop('left')
  c.sees = 'pan'
  c.lean = [0.2, -0.06, 0]
  yield* takeTongs(c)
  c.run(takePan(c), 'left')
  const k = c.steak, edge = V(-0.004, 0.030, 0.044)
  yield* tongsTo(c, tongM(TIP(edge.x, 0.11, edge.z), OVER), 0.45, 0.17)
  yield* tongsTo(c, tongM(TIP(edge.x, edge.y, edge.z), OVER), 0.3, 0.17)
  yield* tongsTo(c, tongM(TIP(edge.x, edge.y, edge.z - 0.012), OVER), 0.18, 0.055)
  // up, over, and down on the other side: the meat hangs on the tongs
  const S0 = c.things.steak.M.clone(), T0 = c.tongs.M.clone(), rel = T0.clone().invert().multiply(S0)
  k.on = false
  const lift = (t, u) => { const y = 0.085 * Math.sin(Math.min(1, u * 1.02) * Math.PI) ** 0.8, r = Math.PI * sm((u - 0.18) / 0.62), M = M4().makeTranslation(0, y, -0.012 * u); return { M, r } }
  const pivot = V(HOB[0], HOB[1] + 0.022, HOB[2])
  c.sound('sizzle', 0.3)
  c.sizzle = 0.5
  yield* (function* () {
    const s = 1.15, h = c.hands[R], back = c.tongs.held.clone().invert(), G = M4()
    h.to = null
    for (let t = 0; t < s; ) {
      t += yield
      const { M, r } = lift(t, t / s)
      // the hand turns half as far as the meat does; the rest is the meat swinging round between the tips
      G.multiplyMatrices(M.clone().multiply(T0), back).decompose(h.p, h.q, V(1, 1, 1))
      const spin = M4().makeTranslation(pivot.x, pivot.y, pivot.z).multiply(M4().makeRotationAxis(V(0.88, 0, -0.47).normalize(), r)).multiply(M4().makeTranslation(-pivot.x, -pivot.y, -pivot.z))
      c.things.steak.M.copy(M).multiply(spin).multiply(S0)
    }
  })()
  Object.assign(k, { on: true, side: k.side ^ 1 })
  c.sizzle = 2.4
  c.smoke = 1
  c.sound('sizzle', 1)
  yield* tongsTo(c, tongM(TIP(-0.08, 0.11, 0.11), OVER), 0.5, 0.15)
  yield* c.wait(0.9)
  c.sizzle = 1.2
}
// a good splash, and then keep your eyebrows out of the way
export function* flambe(c) {
  c.stop('tend'); c.stop('left')
  c.run(takePan(c), 'left')
  yield* leaveTongs(c)
  c.sees = 'pan'
  c.lean = [0.06, 0.05, 0]
  const at = (y) => V(BOTTLE[0], TOP + y, BOTTLE[2]), { M } = c.things.bottle, tips = (x, y, z, d) => M4().compose(V(HOB[0] + x, HOB[1] + y, HOB[2] + z), Q().setFromUnitVectors(UP, V(...d).normalize()), one)
  // round its belly, and on the way it turns in the hand's favour
  const M0 = M.clone(), way = c.best(R, c.round(R, hold('bar', 0.037), V(0, 0.115, 0).applyMatrix4(M), UP, V(0.55, 0, -0.84), 3.6, 19)), near = c.spun(R, way, M0, tips(-0.16, 0.23, 0.27, [0.08, 0.80, -0.55])), over = c.spun(R, way, M0, tips(-0.10, 0.23, 0.27, [0.08, -0.30, -0.95]))
  yield* c.reach(R, c.along(way, M), 0.75, V(-0.14, 0.04, 0)) // (round behind it)
  c.hold(R, 'bottle')
  c.sound('glass')
  yield* c.carry('bottle', (t, k) => blend(M0, near, sm(k)), 0.7)
  yield* c.carry('bottle', (t, k) => blend(near, over, sm(k)), 0.28)
  c.pour = 1
  c.sound('pour')
  yield* c.carry('bottle', (t) => blend(over, near, 0.05 * Math.sin(t * 9)), 0.75)
  c.pour = 0
  c.sizzle = 2.2
  const n = c.things.bottle.M.clone()
  c.lean = [-0.12, 0.03, 0.02]
  c.run((function* () { yield* c.wait(0.10); c.fire = 1; c.sound('whoosh', 1); c.face?.be('startled', 0.55); c.sees = 'fire'; yield* c.wait(1.3); c.sees = null })(), 'fire')
  yield* c.carry('bottle', (t, k) => blend(n, near, sm(k * 1.6)), 0.4)
  yield* c.carry('bottle', (t, k) => blend(near, M0, sm(k)), 0.75)
  c.drop('bottle', M4().compose(at(0), Q().setFromAxisAngle(UP, 1.2), one))
  c.sound('glass')
  c.run(c.rest(R, 0.8), 'arm')
  // he lets it burn, and moves the pan so that everything gets some
  yield* c.wait(0.5)
  c.sees = 'fire'
  c.sound('scrape', 0.6)
  yield* c.carry('pan', (t) => { const k = Math.sin(Math.min(1, t / 1.6) * Math.PI); return panAt(0.022 * Math.sin(t * 8.5) * k, 0.02 * k, 0.012 * Math.cos(t * 8.5) * k, 0.05 * k) }, 1.6)
  yield* c.wait(0.8)
  c.fire = 0
  c.sizzle = 1.2
  c.lean = [0.05, 0, 0]
  c.drop('pan', panAt())
}
export function* show(c) {
  c.stop('tend'); c.stop('left')
  yield* leaveTongs(c)
  c.run(c.rest(R, 0.7), 'arm')
  yield* takePan(c)
  c.sees = 'pan'
  c.sizzle = 0.3
  c.lean = [0.20, 0.05, 0]
  const there = SHOWN
  c.run((function* () { yield* c.wait(0.9); c.sees = null })(), 'eyes')
  yield* c.carry('pan', (t, k) => blend(panAt(), there, sm(k)), 1.1)
  yield* c.carry('pan', (t) => blend(there, panAt(0.085, 0.152, 0.02, 0.58, -0.20, 0.15), 0.5 + 0.5 * Math.sin(t * 1.7 - 1.57)), 3.6)
  c.lean = [0.10, 0, 0]
  c.sees = 'pan'
  const a = c.things.pan.M.clone()
  yield* c.carry('pan', (t, k) => blend(a, panAt(), sm(k)), 0.95)
  c.drop('pan', panAt())
  c.sizzle = 1.4
  c.sound('pan')
}
// that thing on the ceiling again
export function* alarm(c) {
  c.stop('tend'); c.stop('left')
  yield* leaveTongs(c)
  if (c.things.pan.held) { c.drop('pan', panAt()); c.run(c.rest(L, 0.6), 'left') }
  c.sees = 'alarm'
  yield* c.wait(0.7)
  c.sees = 'board'
  // the board lies a little over the edge of the worktop: there his thumb gets under it. Up in the air he swings it from the wrist, the fingers up and the palm away from him
  const { M } = c.things.fan, M0 = M.clone(), hands = (a) => c.points(R, V(-0.80 + 0.10 * a, 1.66 - 0.03 * a, 1.14), V(0.36, 1, -0.08).applyAxisAngle(V(0, 0, 1), -a), V(1, 0, 0))
  const at = (a) => { const w = hands(a); return M4().compose(w.p, w.q, one).multiply(off) }, ways = [0.07, 0, -0.07].flatMap((x) => [1, -1].map((f) => c.grasp(R, hold('edge', 0.016), V(x, 0, 0.05 + 0.13 * c.hands[R].big).applyMatrix4(M), V(-f, 0, 0).transformDirection(M), V(0, f, 0).transformDirection(M))))
  ways.forEach((w, k) => { w.cost = (k >> 1) === 1 ? 0 : 0.2 })
  const way = c.best(R, ways), off = M4().compose(way.p, way.q, one).invert().multiply(M0)
  yield* c.reach(R, c.along(way, M), 0.75, V(-0.12, 0.10, 0)) // (and round the bottle)
  c.hold(R, 'fan')
  c.sees = 'alarm'
  c.lean = [-0.06, 0.12, 0.05]
  yield* c.carry('fan', (t, k) => blend(M0, at(0), sm(k)), 0.8)
  c.waving = 1
  yield* c.carry('fan', (t) => at(0.42 * Math.sin(t * 12.4) * Math.min(1, t * 3)), 4.2)
  c.waving = 0
  c.lean = [0.1, 0, 0]
  const a = c.things.fan.M.clone(), end = M4().compose(V(...BOARD), Q().setFromAxisAngle(UP, Math.PI / 2 + 0.06), one)
  c.sees = 'board'
  yield* c.carry('fan', (t, k) => blend(a, end, sm(k)), 0.85)
  c.drop('fan', end)
  c.sound('board')
  c.sees = null
}
export const LOOK = { up: () => [HOB[0], 3.24, HOB[2]], pan: () => [HOB[0], HOB[1], HOB[2]], fire: () => [HOB[0], HOB[1] + 0.25, HOB[2]], alarm: () => ALARM, board: () => [-0.5, TOP, 1.15], lamp: () => [0.02, 2.3, 1.0] }

// his left hand lets go of the pan for it
export function* takes(c, sim, o) {
  c.stop('tend'); c.stop('left')
  if (c.things.pan.held) { c.drop('pan', panAt()); c.steak.slide = 0; c.sizzle = 1 }
  // the tongs go down first, or the arm that holds them would be in front of what he is given
  if (c.tongs.held) c.run((function* () { yield* leaveTongs(c); yield* c.rest(R, 0.6) })(), 'right')
  c.lean = [0.06, 0.1, 0]
  yield* c.accept(sim, o, L, [0.12, TOP, 0.95])
}
// both hands free
export function* lets(c) {
  c.stop('tend'); c.stop('left')
  c.steak.slide = 0
  c.sizzle = 1
  if (c.things.pan.held) { c.drop('pan', panAt()); c.run(c.rest(L, 0.6), 'arm') }
  yield* leaveTongs(c)
  yield* c.rest(R, 0.55)
}
