import * as THREE from 'three/webgpu'

// The kitchen both tapes were made in, one evening and the morning after: its lamps, its switches, and what it shows on its clock.
export const LAMP = [0.02, 2.31, 1.0], HOOD = [-2.15, 1.862, -0.1], CEILING = 3.24
const M = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1), ease = (c, t, r, dt) => t + (c - t) * Math.exp(-r * dt)

// the clock on the wall shows the time that is on the tape
export function clock(sim) {
  const { things, room, tape } = sim, c = room.meta.clock, d = new Date(tape.look.at.getTime() + ((sim.take || 1) * 23 + (sim.c || 0)) * 1000), s = d.getSeconds() + d.getMilliseconds() / 1000, m = d.getMinutes() + s / 60, h = (d.getHours() % 12) + m / 60, tick = Math.floor(s) + Math.min(1, (s % 1) * 12)
  for (const [n, a] of [['hours', h / 12], ['minute', m / 60], ['second', tick / 60]]) things.list[n].M.compose(new THREE.Vector3(...c), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -a * 2 * Math.PI), ONE)
}
// what is on besides the lamps of the evening
export const fresh = () => ({ tv: 0, screen: 0, cold: 0, radio: 0, box: 0, torch: 0 })
export function step(sim, dt) {
  const s = sim.state, { fridge } = sim.things.doors
  s.screen = ease(s.screen, s.tv, s.tv ? 2.2 : 14, dt) // a picture tube takes a moment
  if (s.screen < 0.004) s.screen = 0
  s.cold = fridge.open > 0.03 ? 1 : 0
  clock(sim)
  wishes(sim, dt)
  // a torch is on for as long as it is held, and goes on shining where it is dropped
  const o = sim.things.list.torch1
  if (o && !!o.held !== s.has) { s.has = !!o.held; if (o.held && !s.torch) { s.torch = 1; sim.happens('torch', 1) } }
}
// the refrigerator's lamp and the television. k: how bright a lamp is next to the rest: by day not very
export function shine(sim, T, k) {
  const s = sim.state, c = s.cold * k, v = s.screen * k
  T.set(22, 0, 0, 0, v * 2.6)
  T.set(23, 0, 0, 0, c * 30)
  return [[c, c, c], [v, v, v]]
}
// a torch, held or lying somewhere, shines wherever it points
export function torch(sim, power) {
  const o = sim.things.list.torch1
  if (!sim.state.torch || !o || o.gone || !o.lens) return null
  const at = new THREE.Vector3(...o.lens.at).applyMatrix4(o.M), dir = new THREE.Vector3(...o.lens.dir).transformDirection(o.M)
  return { at: at.toArray(), dir: dir.toArray(), power, cone: 0.86, color: [1.0, 0.82, 0.56] }
}
// the button for the lamp on the camera belongs to the torch while one holds that
export const light = (sim) => { const o = sim.things.list.torch1; if (!o || sim.you.mine !== o) return false; sim.state.torch ^= 1; sim.happens('torch', 1); sim.state.torch && sim.tell('torch'); return true }
// what one can press, turn or pick up that is fixed to the place. radio: where that stands today, and which way one pushes its knob
export const spots = (radio, dir) => [
  { id: 'switch', at: [2.742, 1.2, -0.66], dir: [1, 0, 0], size: 0.06, verb: 'switch', use: (s) => s.bulb() },
  { id: 'switch', at: [1.18, 1.2, 4.592], dir: [0, 0, 1], size: 0.06, verb: 'switch', use: (s) => s.bulb() },
  { id: 'tv', at: [2.262, 0.72, 3.19], dir: [1, 0, 0], size: 0.17, verb: (s) => (s.state.tv ? 'off' : 'on'), use: (s) => { s.state.tv ^= 1; s.happens('knob:tv', 1, [2.262, 0.6, 3.05]); if (s.state.tv) s.tell('tv') } },
  { id: 'radio', at: radio, dir, size: 0.09, verb: (s) => (s.state.radio ? 'off' : 'on'), use: (s) => { s.state.radio ^= 1; s.happens('radio:' + s.state.radio, 1, radio); s.tell('radio') } },
  { id: 'box', at: [2.02, 1.34, -2.12], dir: [0, -0.4, -1], size: 0.13, verb: (s) => (s.state.box ? 'off' : 'on'), use: (s) => { s.state.box ^= 1; s.happens('box:' + s.state.box, 1, [2.02, 1.34, -2.12]); s.tell('box') } },
  phone,
  { id: 'door', at: [2.665, 1.0, -0.98], dir: [1, 0, 0], size: 0.07, verb: 'open', use: (s) => { s.happens('rattle', 1, [2.7, 1.0, -0.98]); s.tell('locked') } },
]

// ---------------------------------------------------------------- what is said about it, each line once
export const notes = (more) => {
  const N = { 'open:d3': ['n_junk'], 'open:fridge': ['n_fridge'], 'open:freezer': ['n_freezer'], 'open:hall': ['n_cat'], broken: ['n_plate', 'n_plate2'], hits: ['n_hits'], throw: ['n_throw'], tv: ['n_tv'], box: ['n_box'], lamps: ['n_lamp'], locked: ['n_door'], phone: ['n_phone'], dial: ['n_dial'] }
  for (const k of 'buicgh') N['open:' + k] = ['n_cupboard', 'n_cupboard2']
  for (const k of 'def') N['open:' + k] = ['n_drawer']
  for (const k of ['oven', 'grill', 'side']) N['open:' + k] = ['n_oven']
  return { ...N, ...more }
}
// The telephone on the painted cabinet rings once somebody has had the camera for a while. state.call: 0 not yet, 1 it rings, 2 somebody is on it, 3 that was that
export const PHONE = [1.6, 1.24, -2.13]
const RINGS = 38
export const phone = { id: 'phone', at: PHONE, dir: [0, -1, -0.3], size: 0.12, verb: (s) => (s.state.call === 2 ? 'hang' : 'lift'), when: (s) => !s.you.mine, use: (s) => {
  const c = s.state
  if (c.call === 2) { s.talk.hush(); return hangs(s) }
  s.happens('lift', 1, PHONE)
  if (c.call === 1) { c.call = 2; s.talk.hush(); s.talk.note(['q_hello', 'p_call1', 'n_call2', 'p_call3'], 0.5) } else { c.dial = s.t; s.happens('dial', 1, PHONE); s.tell('dial') }
} }
const hangs = (s) => { s.state.call = 3; s.happens('hang', 1, PHONE) }
export function wishes(sim, dt) {
  const s = sim.state, { talk, who } = sim
  if (sim.auto) { if (s.call === 1) s.call = 0; return }
  s.own = (s.own || 0) + dt
  const free = !talk.busy && !who.doing('act')
  // something from the refrigerator, please
  if (!s.wished && s.own > 24 && free && talk.rest > 2.5) { s.wished = true; sim.heard.has('n_wish') || (sim.heard.add('n_wish'), talk.note('n_wish')) }
  // and if nobody goes, he goes himself
  if (s.wished && !s.went && free && talk.rest > 4 && (s.waits = (s.waits || 0) + dt) > 38) { s.went = true; const o = sim.things.list[sim.tape.wish]; if (o && sim.things.cellOf(o)?.n === 'fridge' && !o.held && !o.gone && !o.awake && !sim.heard.has('n_self1')) { sim.heard.add('n_self1'); sim.act('fetch') } }
  if (!s.call && s.own > 80 && free && talk.rest > 3 && !sim.heard.has('q_hello')) Object.assign(s, { call: 1, rang: 0, next: 0 })
  if (s.call === 1) {
    s.rang += dt
    if (s.rang >= s.next) { s.next += 4; sim.happens('ring', 1, PHONE) }
    if (s.rang > 3.2 && free) sim.tell('phone')
    if (s.rang > RINGS) s.call = 3
  }
  if (s.call === 2 && !talk.busy) { sim.heard.add('q_hello'); hangs(sim) }
  if (s.dial && sim.t - s.dial > 2.1) { s.dial = 0; sim.happens('hang', 1, PHONE) }
}

// ---------------------------------------------------------------- whoever cooks leaves the stove for once
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
// something said while something is done, and until it has been said
export function* says(sim, line) {
  sim.talk.plan.push({ over: line })
  sim.talk.wait = 0.12
  do yield; while (sim.talk.busy)
}
export function* goes(c, [x, z], near = 0.12) {
  c.walk(x, z, near)
  do yield; while (c.walking || c.speed > 0.12)
}
// a step to the side, or back, without turning
export function* steps(c, at) {
  c.beside = at
  do yield; while (c.beside)
}
// turns there, feet and all. to: says which way
export function* turns(c, to) {
  c.facing = to
  for (let t = 0; t < 2.4 && Math.abs(wrap((to?.() ?? c.home) - c.head)) > 0.14; ) t += yield
}
// where one stands before a camera: about far away from it, where there is room, and nearer to him than the other places like that
function before(sim, c, far) {
  const { floor } = sim.room, [ex, , ez] = sim.eye
  let best = null, least = 1e9
  for (let k = 0; k < 24; k++) for (const r of [far, far * 1.25]) {
    const a = (k / 24) * 2 * Math.PI, p = [ex + Math.sin(a) * r, ez + Math.cos(a) * r], q = floor.at(...p)
    if (q < 0.24 || !floor.open(p, [ex, ez], 0.1)) continue
    const way = floor.path(c.at, p), long = way.reduce((s, v, i) => (i ? s + Math.hypot(v[0] - way[i - 1][0], v[1] - way[i - 1][1]) : 0), 0) + 1.5 * (r - far) + 0.8 * Math.max(0, 0.34 - q)
    if (long < least) { least = long; best = p }
  }
  return best
}
// over to whoever films, for a good look at the camera, and back to work. lets: puts down whatever is in his hands
export const comes = (lets) => function* (c, sim) {
  const at = before(sim, c, 0.92), to = () => Math.atan2(sim.eye[0] - c.at[0], sim.eye[2] - c.at[1])
  yield* lets(c)
  c.lean = [0, 0, 0]
  c.sees = null
  c.away = true
  if (at) yield* goes(c, at)
  yield* turns(c, to)
  c.face?.be('wonders', 2.4)
  yield* says(sim, 'a_come1')
  yield* c.wait(0.5)
  c.face?.be('glad', 3.2)
  c.lean = [0.10, 0, 0] // a little nearer still
  yield* c.wait(1.7)
  c.lean = [0, 0, 0]
  c.face?.be('sly', 3)
  yield* says(sim, 'a_come2')
  c.facing = null
  yield* goes(c, c.spot, 0.07)
  c.away = false
  yield* turns(c, null)
}
// Gets out of the refrigerator what nobody has brought him, and puts it down about where near says
export const fetches = (lets, name, near) => function* (c, sim) {
  const { things } = sim, d = things.doors.fridge, o = things.list[name], V = (...a) => new THREE.Vector3(...a), shoulder = () => V().setFromMatrixPosition(c.G[17]), left = () => -Math.PI / 2
  c.run(says(sim, 'n_self1'), 'word')
  yield* lets(c)
  c.lean = [0, 0, 0]
  c.sees = null
  c.away = true
  // beside the door, so that it can swing past him
  yield* goes(c, [-1.24, 2.3], 0.08)
  yield* turns(c, () => left() + 0.25)
  if (d.to < 0.5) yield* c.pulls(d, 1, 0, things, 0.6)
  yield* steps(c, [-1.46, 2.56])
  yield* turns(c, () => Math.atan2(o.M.elements[12] - c.at[0], o.M.elements[14] - c.at[1]))
  const got = !o.held && !o.gone && things.cellOf(o)?.n === 'fridge'
  if (got) {
    c.lean = [0.42, 0, 0]
    yield* c.wait(0.3)
    const from = shoulder().sub(o.middle()).normalize()
    yield* c.reach(1, c.along(c.best(1, c.ways(o, 1, from)), o.M), 0.75, 0.05)
    things.lift(o)
    c.hold(1, name)
    things.event('take:' + o.snd, 1, o.middle())
    // before his chest from here on, whichever way he goes
    const back = o.held.off.clone().invert(), G = new THREE.Matrix4(), one = V(1, 1, 1), h = c.hands[1], g = { p: V(), q: new THREE.Quaternion() }, M0 = o.M.clone(), turn0 = c.head, own = new THREE.Quaternion().setFromRotationMatrix(M0), T = new THREE.Quaternion(), up = V(0, 1, 0)
    const keep = () => { const p = V(0.02, -0.33, 0.33).applyAxisAngle(up, c.head).add(shoulder()); T.setFromAxisAngle(up, c.head - turn0).multiply(own); G.multiplyMatrices(new THREE.Matrix4().compose(p.sub(o.c.clone().applyQuaternion(T)), T, one), back).decompose(g.p, g.q, one); return g }
    const p0 = h.p.clone(), q0 = h.q.clone()
    h.to = null
    c.lean = [0.05, 0, 0]
    for (let t = 0; t < 0.8; ) { t += yield; const w = keep(), k = Math.min(1, t / 0.8), e = k * k * (3 - 2 * k); h.p.lerpVectors(p0, w.p, e); h.q.slerpQuaternions(q0, w.q, e) }
    h.to = keep
  }
  c.lean = [0, 0, 0]
  // and shuts it: even the cold is worth something
  yield* steps(c, [-1.18, 2.34])
  yield* turns(c, () => Math.atan2(d.handle.x - c.at[0], d.handle.z - c.at[1]) - 0.3)
  yield* c.pulls(d, 0, 0, things, 0.5)
  c.facing = null
  yield* goes(c, c.spot, 0.07)
  c.away = false
  yield* turns(c, null)
  if (got) {
    const at = things.room(o, near, shoulder(), 0.6), M0 = o.M.clone(), M1 = new THREE.Matrix4().compose(V(at[0], at[1] + 0.004 - Math.min(0, o.c.y - o.size.y / 2), at[2]), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), 0.4), V(1, 1, 1)), p = V(), q = new THREE.Quaternion(), s = V(), p1 = V(), q1 = new THREE.Quaternion()
    M0.decompose(p, q, s); M1.decompose(p1, q1, s)
    yield* c.carry(name, (t, k) => { const e = k * k * (3 - 2 * k), r = p.clone().lerp(p1, e); r.y += 0.06 * Math.sin(Math.PI * k); return new THREE.Matrix4().compose(r, q.clone().slerp(q1, e), V(1, 1, 1)) }, 0.9)
    c.drop(name, M1)
    things.wake(o)
    things.event('put:' + o.snd, 1, o.middle())
    c.run(says(sim, 'n_self2'), 'word')
    yield* c.rest(1, 0.6)
  }
}
// the camera keeps an eye on somebody who walks about
export const follow = (sim) => ({ eye: sim.eye, at: sim.who.skull(0, -0.03, 0.04), fov: sim.who.speed > 0.15 ? 46 : 34, rate: 1.5 })

// ---------------------------------------------------------------- walks through it, for when nobody has the camera
const P = (o) => o.toArray()
// as long as it takes to get there
function* near(sim, eye, at, most, fov) { for (let t = 0; t < most && Math.hypot(sim.eye[0] - eye[0], sim.eye[2] - eye[2]) > 0.22; t += 0.3) yield* sim.to(eye, at, 0.3, fov) }
// round to the window and the telephone, back past the cook, and to the drawer nobody has seen the bottom of
export function* round(sim) {
  const { things: { doors: d, list }, you, who } = sim, face = () => who.skull(0, 0, 0.05), h = P(d.d3.handle)
  yield* sim.to([1.15, 1.5, 1.5], [0.2, 1.0, 0.75], 2.6)
  yield* sim.to([0.95, 1.52, -0.2], [2.0, 1.1, -2.1], 3.4)
  yield* sim.to([0.75, 1.52, -1.2], [0.05, 1.35, -2.6], 3.0)
  yield* near(sim, [1.15, 1.5, 1.3], face, 5, 42)
  yield* near(sim, [-0.95, 1.48, 2.0], h, 5, 45)
  you.do(you.use(d.d3, 1))
  yield* sim.to([-1.0, 1.45, 2.0], [h[0] - 0.12, h[1] - 0.05, h[2]], 1.8, 40)
  if (list.torch1 && !list.torch1.gone && list.torch1.cell === 'd3') { you.do(you.take(list.torch1)); yield* sim.to([-0.9, 1.5, 1.95], [-2.3, 1.45, 1.2], 3.2, 45); you.do(you.throw(0)); yield* sim.to([-0.85, 1.5, 2.1], [-1.4, 0.2, 1.8], 1.7) }
  yield* sim.to([0.2, 1.5, 1.9], face, 2.8, 40)
}
// the torch out of the drawer, and every lamp off
export function* torchlight(sim) {
  const { things: { doors: d, list }, you, who } = sim, face = () => who.skull(0, -0.04, 0.05), h = P(d.d3.handle), o = list.torch1, was = sim.lamps
  if (o.gone || o.cell !== 'd3') return yield* round(sim)
  yield* near(sim, [-0.95, 1.48, 2.0], h, 6, 45)
  you.do(you.use(d.d3, 1))
  yield* sim.to([-1.0, 1.45, 2.0], [h[0] - 0.12, h[1] - 0.05, h[2]], 1.5, 40)
  you.do(you.take(o))
  yield* sim.to([-0.9, 1.5, 1.95], [-2.3, 1.45, 1.5], 1.7, 48)
  sim.switch(2)
  yield* sim.to([-0.7, 1.5, 2.2], [-1.0, 1.35, 4.6], 2.6, 55)
  yield* sim.to([-0.1, 1.5, 2.3], [2.3, 0.95, 3.2], 2.6, 55)
  yield* sim.to([0.3, 1.5, 1.95], face, 4.2, 40)
  sim.switch(was)
  you.do(you.throw(0))
  yield* sim.to([0.35, 1.5, 1.9], face, 1.6, 40)
}
// to the refrigerator for what the cook would like to have, and back with it
export const raid = (name) => function* (sim) {
  const { things: { doors: d, list }, you, who } = sim, face = () => who.skull(0, -0.1, 0.05), o = list[name], f = d.fridge
  yield* sim.to([-0.85, 1.5, 2.65], P(f.handle), 3.4)
  you.do(you.use(f, 1))
  yield* sim.to([-0.95, 1.4, 2.7], [-2.25, 0.95, 2.67], 2.4)
  if (!o.gone) { yield* sim.to([-1.2, 1.35, 2.7], P(o.middle()), 0.9, 42); you.do(you.take(o)); yield* sim.to([-1.0, 1.42, 2.6], [-2.25, 1.0, 2.67], 1.5); you.do(you.use(f, 0)); yield* sim.to([-0.9, 1.45, 2.5], () => P(f.handle), 0.9) }
  yield* sim.to([0.12, 1.5, 1.78], face, 3.6)
  if (you.mine === o) { sim.give(); yield* sim.to([0.16, 1.5, 1.82], face, 5.2, 42) }
}
// what is on television: this
export function* film(sim) {
  yield* sim.to([1.15, 1.25, 3.0], [2.25, 0.73, 3.19], 3.6)
  sim.you.do(sim.you.press([2.262, 0.62, 3.05], [1, 0, 0], () => { sim.state.tv = 1; sim.happens('knob:tv', 1, [2.262, 0.6, 3.05]) }))
  yield* sim.to([1.25, 1.1, 3.1], [2.25, 0.73, 3.19], 3.4, 40)
  yield* sim.to([1.35, 0.95, 3.18], [2.25, 0.73, 3.19], 3.6, 30)
}
