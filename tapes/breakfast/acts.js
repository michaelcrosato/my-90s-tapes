import * as THREE from 'three/webgpu'
import { L, R, sm } from '../../src/cook.js'

// Sunday morning: Dot makes pancakes. Everything her hands do, one story each.
const V = (x, y, z) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), UP = V(0, 1, 0), one = V(1, 1, 1), M4 = () => new THREE.Matrix4()
export const TOP = 0.985, HOB = [-0.36, TOP + 0.044, 0.76], BOWL = [0.03, TOP, 0.65], CEILING = 3.24
const G = 9.81
// the pan's handle points at her, a little to the right
const PAN = Math.PI + 0.16
export const panAt = (x = 0, y = 0, z = 0, tilt = 0, roll = 0, turn = 0) => M4().compose(V(HOB[0] + x, HOB[1] + y, HOB[2] + z), Q().setFromEuler(new THREE.Euler(tilt, turn, roll, 'YXZ')).multiply(Q().setFromAxisAngle(UP, PAN)), one)
const handle = (M, along = 0.27) => ({ at: V(0, 0.061, along).applyMatrix4(M), a: V(0, 0.02, -1).transformDirection(M), up: V(0, 1, 0).transformDirection(M) })

export function setup(c) {
  c.thing('pan', V(...HOB), Q().setFromAxisAngle(UP, PAN))
  c.thing('cake', V(HOB[0], HOB[1] + 0.0125, HOB[2]), Q())
  c.thing('whisk', V(BOWL[0] + 0.05, TOP + 0.24, BOWL[2] - 0.05), Q().setFromEuler(new THREE.Euler(-0.3, 0, -0.35)))
  c.cake = { on: true, slide: 0, side: 0, spin: 0 }
  c.flips = 0
}
const whiskM = (c, t, k = 1) => {
  // the wires go round in the batter, the hand goes round less
  const w = t * 9.2 + Math.sin(t * 0.9) * 0.8, r = 0.034 * k, foot = V(BOWL[0] + r * Math.cos(w), TOP + 0.064, BOWL[2] + r * Math.sin(w)), top = V(BOWL[0] - 0.035 + 0.35 * r * Math.cos(w), TOP + 0.27 + 0.004 * Math.sin(w * 2), BOWL[2] - 0.075 + 0.35 * r * Math.sin(w)), d = top.sub(foot).normalize()
  return M4().compose(foot.addScaledVector(d, 0.205), Q().setFromUnitVectors(UP, d), one)
}
const whiskGrip = (c, M) => { const d = V(0, 1, 0).transformDirection(M), at = V(0, 0.005, 0).applyMatrix4(M); return c.grasp(R, at, d, V(0.95, -0.05, 0.28), 0.25, 0.026) }
const rimGrip = (c, t = 0) => c.grasp(L, V(BOWL[0] + 0.138, TOP + 0.082 + 0.0015 * Math.sin(t * 9.2), BOWL[2] - 0.04), V(-0.30, 0.15, 0.94), V(-0.95, 0.25, -0.3), -0.25, 0.026)

// what she does all day
export function* beat(c) {
  const h = { t: 0 }
  c.lean = [0.07, 0.03, 0]
  c.run((function* () { yield* c.reach(L, () => rimGrip(c, h.t), 'rim', 0.8, 0.06) })(), 'left')
  yield* c.reach(R, () => whiskGrip(c, c.things.whisk.M), 'rod', 0.8, 0.07)
  c.hold(R, 'whisk')
  yield* c.carry('whisk', (t) => blend(c.things.whisk.M.clone(), whiskM(c, 0, 0.3), sm(t / 0.35)), 0.35)
  c.beating = 1
  for (;;) {
    // she beats, stops, looks up, goes on
    const s = 3.2 + 2.6 * Math.random()
    yield* c.carry('whisk', (t) => whiskM(c, (h.t = c.beatT = (c.beatT || 0) + c.dt), Math.min(1, t * 2, (s - t) * 3 + 0.25)), s)
    c.beating = 0
    const M = c.things.whisk.M.clone()
    yield* c.carry('whisk', (t) => M4().makeTranslation(0, 0.012 * Math.sin(Math.min(1, t / 0.9) * Math.PI), 0).multiply(M), 0.9)
    c.beating = 1
  }
}
const blend = (A, B, k) => { const p = V(0, 0, 0), q = Q(), s = V(1, 1, 1), p1 = p.clone(), q1 = Q(); A.decompose(p, q, s); B.decompose(p1, q1, s); return M4().compose(p.lerp(p1, k), q.slerp(q1, k), one) }
export function* letGo(c) {
  c.beating = 0
  if (c.things.whisk.held) {
    const M = c.things.whisk.M.clone(), end = M4().compose(V(BOWL[0] + 0.045, TOP + 0.215, BOWL[2] - 0.055), Q().setFromEuler(new THREE.Euler(-0.42, 0, -0.42)), one)
    yield* c.carry('whisk', (t, k) => blend(M, end, sm(k)), 0.35)
    c.drop('whisk', end)
  }
}
const panGrip = (c, M) => { const h = handle(M); return c.grasp(R, h.at, h.a, V(0.86, 0.35, 0).normalize().addScaledVector(h.up, -0.35), 0.62, 0.024) }
// The cake lies in the pan, slides about in it, or flies. rest: where it lies, as the pan stands
export function cakeStep(c, dt) {
  const k = c.cake, T = c.things
  if (!T.cake) return
  if (k.on) {
    const lies = M4().compose(V(0, 0.0125, k.slide), Q().setFromEuler(new THREE.Euler(k.side ? Math.PI : 0, k.spin, 0, 'YXZ')), one)
    T.cake.M.multiplyMatrices(T.pan.M, lies)
  } else if (k.fly) {
    k.t += dt
    const f = k.fly, y = f.y0 + f.v * k.t - (G / 2) * k.t * k.t, u = Math.min(1, k.t / f.T)
    k.y = y
    T.cake.M.compose(V(f.x0 + (f.x1 - f.x0) * u, y, f.z0 + (f.z1 - f.z0) * u), Q().setFromEuler(new THREE.Euler(f.r0 + f.turn * u, k.spin, 0, 'YXZ')), one)
  }
}
const toss = (c, v, turns, T) => {
  const k = c.cake, p = V(0, 0, 0).setFromMatrixPosition(c.things.cake.M)
  Object.assign(k, { on: false, t: 0, fly: { x0: p.x, y0: p.y, z0: p.z, x1: HOB[0], z1: HOB[2] + 0.02, v, T, r0: k.side ? Math.PI : 0, turn: Math.PI * turns } })
  k.side = (k.side + turns) & 1
}
export function* flip(c, high = false) {
  c.stop('beat'); c.stop('left')
  yield* letGo(c)
  c.lean = [0.10, -0.12, 0]
  c.sees = 'pan'
  yield* c.reach(R, () => panGrip(c, c.things.pan.M), 'fist', 0.62, 0.05)
  c.hold(R, 'pan')
  c.sound('lift')
  // up, and twice back and forth so that it comes loose
  const swirl = (t) => { const k = sm(t / 0.4), s = Math.sin(t * 7.4) * k; return panAt(0.01 * k, 0.085 * k + 0.006 * Math.cos(t * 7.4) * k, 0.035 * s, -0.06 * k + 0.05 * s, 0, 0) }
  c.sizzle = 0.4
  yield* c.carry('pan', (t) => { c.cake.slide = -0.016 * Math.sin(t * 7.4 - 0.7) * sm(t / 0.4); return swirl(t) }, 1.28)
  c.cake.slide = 0
  // down, forward, and up
  const a = c.things.pan.M.clone(), low = panAt(0.01, 0.05, -0.02, 0.10), top = panAt(0.01, high ? 0.25 : 0.17, 0.05, -0.38)
  yield* c.carry('pan', (t, k) => blend(a, low, sm(k)), 0.26)
  const v = high ? 6.55 : 3.05, S = high ? 0.16 : 0.13
  c.sees = 'cake'
  yield* c.carry('pan', (t, k) => blend(low, top, k * k), S)
  c.sound('toss', high ? 1 : 0.4)
  const y0 = V(0, 0, 0).setFromMatrixPosition(c.things.cake.M).y, back = HOB[1] + 0.115, T = (v + Math.sqrt(v * v + 2 * G * (y0 - back))) / G
  toss(c, v, high ? 3 : 1, T)
  c.flips++
  const up = c.things.pan.M.clone(), ready = panAt(0, 0.10, 0.0, 0.04)
  if (high) {
    // it stays up there
    const tUp = (() => { const y = CEILING - 0.012 - y0; return (v - Math.sqrt(Math.max(0, v * v - 2 * G * y))) / G })()
    c.run((function* () {
      yield* c.wait(tUp)
      Object.assign(c.cake, { fly: null, stuck: true })
      c.things.cake.M.compose(V(HOB[0] + 0.02, CEILING - 0.007, HOB[2] + 0.01), Q().setFromEuler(new THREE.Euler(Math.PI * 0.02, c.cake.spin, 0)), one)
      c.sound('splat')
    })(), 'up')
    yield* c.carry('pan', (t, k) => blend(up, ready, sm(k * 1.4)), 1.0)
    // and she stands there with the pan, until it comes down (the tape's `falls`)
    c.stay = true
    c.run(c.carry('pan', (t) => blend(ready, panAt(0.012 * Math.sin(t * 1.7), 0.10 + 0.006 * Math.sin(t * 2.1), 0.006 * Math.sin(t * 1.3), 0.03), sm(t)), 90), 'idle')
    return
  }
  yield* c.carry('pan', (t, k) => blend(up, ready, sm(k)), T - 0.05)
  yield* catches(c, T, 0.05)
  yield* putDown(c)
}
function* catches(c, T, left) {
  const ready = c.things.pan.M.clone()
  yield* c.wait(left)
  Object.assign(c.cake, { on: true, fly: null, slide: 0.006, spin: c.cake.spin + 0.4 })
  c.sound('land')
  const low = panAt(0, 0.062, 0, 0.0)
  yield* c.carry('pan', (t, k) => blend(ready, low, Math.sin(Math.min(1, k * 1.2) * Math.PI / 2)), 0.16)
  yield* c.carry('pan', (t, k) => blend(low, panAt(0, 0.075, 0, 0), sm(k)), 0.22)
}
export function* putDown(c) {
  c.sees = 'pan'
  const a = c.things.pan.M.clone()
  yield* c.carry('pan', (t, k) => blend(a, panAt(), sm(k)), 0.42)
  c.drop('pan', panAt())
  c.sizzle = 1
  c.sound('pan')
}
// it comes down again by itself, when nobody expects it any more
export function* falls(c) {
  const y0 = CEILING - 0.02, back = c.things.pan.held ? HOB[1] + 0.115 : HOB[1] + 0.0125, T = Math.sqrt((2 * (y0 - back)) / G)
  Object.assign(c.cake, { stuck: false, t: 0, fly: { x0: HOB[0] + 0.02, y0, z0: HOB[2] + 0.01, x1: HOB[0], z1: HOB[2], v: 0, T, r0: 0, turn: 0.0 } })
  c.sound('peel')
  yield* c.wait(T)
  Object.assign(c.cake, { on: true, fly: null, slide: 0.01, side: 0, fell: true })
  c.sound('land', 1)
}
// closer, for the camera
export function* show(c) {
  c.stop('beat'); c.stop('left')
  yield* letGo(c)
  c.lean = [0.05, -0.05, 0]
  c.sees = 'pan'
  yield* c.reach(R, () => panGrip(c, c.things.pan.M), 'fist', 0.62, 0.05)
  c.hold(R, 'pan')
  c.sound('lift')
  c.sizzle = 0.15
  c.lean = [0.24, 0.06, 0]
  const there = panAt(0.10, 0.27, 0.16, 0.74, 0.05, 0.10)
  c.run((function* () { yield* c.wait(0.9); c.sees = null })(), 'eyes')
  yield* c.carry('pan', (t, k) => blend(panAt(), there, sm(k)), 1.1)
  yield* c.carry('pan', (t) => M4().compose(V(0.006 * Math.sin(t * 1.9), 0.007 * Math.sin(t * 2.7), 0.004 * Math.sin(t * 1.4)), Q().setFromEuler(new THREE.Euler(0.02 * Math.sin(t * 1.5), 0, 0.03 * Math.sin(t * 1.1))), one).premultiply(M4().makeTranslation(HOB[0], HOB[1], HOB[2])).multiply(M4().makeTranslation(-HOB[0], -HOB[1], -HOB[2])).multiply(there), 3.6)
  c.lean = [0.10, -0.08, 0]
  c.sees = 'pan'
  const a = c.things.pan.M.clone()
  yield* c.carry('pan', (t, k) => blend(a, panAt(), sm(k)), 0.95)
  c.drop('pan', panAt())
  c.sizzle = 1
  c.sound('pan')
}
// the radio stands to her left
export const RADIO = [0.292, TOP, 0.835]
export function* radio(c) {
  c.stop('left')
  c.lean = [0.12, 0.22, -0.05]
  c.sees = 'radio'
  const at = V(RADIO[0] - 0.02, TOP + 0.235, RADIO[2] - 0.02)
  yield* c.reach(L, () => c.grasp(L, at, V(-0.55, 0.1, 0.83), V(0.1, -1, 0.05), 0.1, 0.02), 'pinch', 0.75, 0.07)
  yield* c.wait(0.12)
  c.sound('switch')
  c.onRadio()
  yield* c.wait(0.3)
  c.lean = [0.13, 0.03, 0]
}
export const LOOK = { work: () => [BOWL[0], TOP + 0.08, BOWL[2]], pan: () => [HOB[0], HOB[1], HOB[2]], cake: (c) => V(0, 0, 0).setFromMatrixPosition(c.things.cake.M).toArray(), up: () => [HOB[0], CEILING, HOB[2]], radio: () => [RADIO[0], TOP + 0.15, RADIO[2]], window: () => [0.2, 1.6, -2.4] }

// the whisk stays in the bowl, and the hand that held the rim takes what somebody hands her
export function* takes(c, sim, o) {
  c.stop('left')
  yield* letGo(c)
  c.lean = [0.05, 0.12, 0]
  yield* c.accept(sim, o, L, [0.24, TOP, 0.88])
}
