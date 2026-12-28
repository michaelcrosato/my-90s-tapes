import * as THREE from 'three/webgpu'
import { noise } from '../../src/sim.js'
import { L } from '../../src/cook.js'

// A rail yard, September 1991. A watchman who does not want to be recognised says that an old engine starts up by itself; Ellen's grandfather was the
// last one who drove it. One can walk all round it and climb up on it, and at night there is a lantern.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ease = (c, t, r, dt) => t + (c - t) * Math.exp(-r * dt), V = (a) => new THREE.Vector3(...a)
// along the engine, and across it towards the man's side
const [C, A, N] = [[-0.71, -3.21], [0.8732, -0.4874], [0.4874, 0.8732]], DECK = 1.3
const by = (u, v, y) => [C[0] + A[0] * u + N[0] * v, y, C[1] + A[1] * u + N[1] * v]
export const CAB = by(5.45, 2.0, 3.45) // the lamp over the cab's window
const SUN = V([-0.45, 0.804, -0.389]).normalize()

// what the light is like. white: how bright white paper is there, in candela per square metre
const DAY = { white: 900, spark: 0.6, from: 0.9, boost: [0.4, 0.375, 0.335], meter: [0.2, 0.03, 0.12], between: [0.8, 1.4], maxGain: 1 / 60, glare: 0.07, smear: 0.0003, wb: [1.0, 1.0, 1.0], stop: 4.5, at: new Date(1991, 8, 4, 16, 38, 12), date: 'SEP. 4.1991', tint: [1.13, 1.0, 0.86] }
// the same place just before midnight, with nothing but the lamp on top of the camera, and a lantern
const NIGHT = { white: 58, spark: 0.4, from: 0.95, boost: [0, 0, 0], meter: [0.17, 0.035, 0.12], maxGain: 1 / 24, glare: 0.085, smear: 0.0008, wb: [0.8, 1.0, 1.5], stop: 1.6, at: new Date(1991, 8, 4, 23, 43, 51), date: 'SEP. 4.1991', tint: [1.1, 1.0, 0.88], lamp: { at: [0.13, 0.12, 0.05], aim: [-0.04, -0.03, -1], power: 6.2, cone: 0.8, color: [1.0, 0.8, 0.56] } }
const FILM = { man: { day: DAY, night: NIGHT }, woman: { day: { ...DAY, at: new Date(1991, 8, 5, 16, 6, 20), date: 'SEP. 5.1991' }, night: { ...NIGHT, at: new Date(1991, 8, 5, 21, 12, 40), date: 'SEP. 5.1991' } } }
const HORN = new Date(1991, 8, 5, 16, 15, 0)

// How the camera stands to whoever is talking when nobody else holds it: how far away, how far round, how high, what is in the middle (measured
// from the chest), the angle of view, and how it drifts while it looks
const SHOTS = [
  { r: 2.85, a: 0.1, y: 1.52, x: 0, up: -0.18, fov: 45, dr: -0.03, da: 0 },
  { r: 2.25, a: 0.12, y: 1.53, x: 0.02, up: 0.13, fov: 27, dr: 0, da: 0.004 },
  { r: 2.1, a: 0.66, y: 1.5, x: 0, up: 0.04, fov: 41, dr: 0, da: -0.03 },
  { r: 2.4, a: -0.14, y: 1.52, x: 0, up: -0.3, fov: 24, dr: 0, da: 0 },
  { r: 3.1, a: -0.32, y: 1.56, x: 0, up: -0.2, fov: 45, dr: -0.04, da: 0.02 },
  { r: 2.0, a: -0.5, y: 1.5, x: 0, up: 0.13, fov: 30, dr: 0, da: 0.02 },
]
const night = (s) => s.scene.time === 'night', man = (s) => s.scene.who === 'man'

// ---------------------------------------------------------------- up on the engine: at its far end there are steps on both sides
const STEPS = [1, -1].map((side) => ({ side, foot: by(-6.9, side * 2.25, 0), step: by(-6.9, side * 1.62, 0), top: by(-6.88, side * 1.12, 0) }))
const climb = (sim, w) => {
  const g = sim.room.high(w.foot[0], w.foot[2]), up = !sim.room.level, at = (p, y) => [p[0], y, p[2]]
  up ? sim.climb([at(w.foot, g + 1.5), at(w.step, g + 1.95), at(w.top, DECK + 1.5)], 1, 3.0) : sim.climb([at(w.top, DECK + 1.5), at(w.step, g + 2.1), at(w.foot, g + 1.5)], 0, 2.8)
  for (let i = 0; i < 5; i++) sim.happens('plate', 0.16 + 0.05 * (i % 2), at(w.step, 1))
}
const ladder = (w) => ({ id: 'steps', bare: true, size: 0.2, at: (s) => (s.room.level ? [w.step[0], DECK + 0.25, w.step[2]] : [w.step[0], 1.25, w.step[2]]), when: (s) => !s.path, verb: (s) => (s.room.level ? 'down' : 'climb'), use: (s) => { const up = !s.room.level; climb(s, w); if (up) s.state.climbed = s.t } })

// ---------------------------------------------------------------- stones: there are more than anybody could count, and eight of them are real
const stone = {
  id: 'stone', bare: true, size: 0.05, verb: 'stone',
  use(sim, at) {
    const all = Object.values(sim.things.list).filter((o) => o.kind === 'stone' && !o.held && !o.awake), far = (o) => o.middle().distanceTo(V(sim.eye)), o = all.sort((a, b) => far(b) - far(a))[0]
    if (!o) return
    o.gone = false
    o.nest = null
    o.M.makeRotationY(sim.t * 3).setPosition(at[0], at[1] - o.lo[1] - 0.01, at[2])
    o.solid.moved = true
    sim.you.do(sim.you.take(o))
  },
}
// ---------------------------------------------------------------- knocking: at night somebody knocks back
const hull = {
  id: 'hull', size: 0.08, verb: 'knock',
  use(sim) {
    const at = sim.uses.last, s = sim.state
    sim.happens('knuckles', 0.5, at)
    if (night(sim) && man(sim) && !s.engineTo && !s.answered) s.answered = sim.t
    else sim.tell('knock')
  },
}
// the cap's place, on the rail by the steps
const RAIL = by(-6.4, 1.54, 1.86)
const rail = {
  id: 'rail', bare: true, at: RAIL, size: 0.1, verb: 'hang', when: (s) => s.you.mine?.kind === 'cap' && !s.state.hung,
  use(sim) {
    const { you, things } = sim, o = you.mine, turn = Math.atan2(N[0], N[1]), M1 = new THREE.Matrix4().compose(V(RAIL), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.25, turn, 0, 'YXZ')), V([1, 1, 1])), M0 = o.M.clone()
    you.do((function* () {
      you.stop('hold')
      const a = [V([0, 0, 0]), new THREE.Quaternion(), V([1, 1, 1])], b = [V([0, 0, 0]), new THREE.Quaternion(), V([1, 1, 1])]
      M0.decompose(...a); M1.decompose(...b)
      yield* you.have(o, (t, k) => { const q = k * k * (3 - 2 * k); return new THREE.Matrix4().compose(a[0].clone().lerp(b[0], q), a[1].clone().slerp(b[1], q), b[2]) }, 0.6)
      you.mine = null
      Object.assign(o, { held: null, awake: false, can: false })
      things.dirty = true
      sim.happens('cloth', 0.5, RAIL)
      sim.state.hung = sim.t
      yield* you.shape(L, 'open', 0.08)
      you.run(you.rest(L, 0.4), 'arm')
    })())
  },
}

export default {
  id: 'interview',
  open: true,
  day: true,
  wide: 0.15, // a lantern is not a point: what holds it is lit no brighter than what stands a foot away
  cast: ['man', 'woman'],
  times: ['day', 'night'],
  hides: true,
  masks: { man: true, woman: false }, // he asked not to be recognised, she did not mind
  lit: 1,
  names: { trick: 'face', lamps: 'time' },
  trick: { do: (s) => (s.masks[s.scene.who] = !s.masks[s.scene.who]) },
  turn: (s) => s.cut(0, { time: night(s) ? 'day' : 'night' }),
  hints: (s) => (night(s) ? ['light', 'time'] : ['face', 'time']),
  thumb: (s) => (night(s) ? ['light'] : []),
  menu: (s, on, t, yes) => [
    { id: 'who', label: t('menu.who'), value: t('who.' + s.scene.who), turns: true, turn: () => on.scene({ who: man(s) ? 'woman' : 'man' }) },
    { id: 'time', label: t('menu.time'), value: t('time.' + s.scene.time), turns: true, turn: () => on.lamps() },
    { id: 'light', label: t('menu.light'), value: yes(night(s) && s.torch), turns: night(s), dim: !night(s), turn: () => on.light() },
    { id: 'face', label: t('menu.face'), value: t(s.masks[s.scene.who] ? 'face.hidden' : 'face.shown'), turns: true, turn: () => on.trick() },
  ],
  // scenes for a trailer (src/attract.js)
  clips: {
    interview: { scene: { time: 'day', who: 'man' }, ask: 'what', shot: 0 },
    engine: { scene: { time: 'day', who: 'man' }, ask: 'who', shot: 1 },
    walk: { scene: { time: 'day', who: 'man' }, ask: 'where', shot: 4 },
    up: { scene: { time: 'day', who: 'man' }, tour: 'up', shot: 4 },
    stones: { scene: { time: 'day', who: 'man' }, tour: 'stones', shot: 4 },
    ellen: { scene: { time: 'day', who: 'woman' }, ask: 'you', shot: 1 },
    hat: { scene: { time: 'day', who: 'woman' }, ask: 'believe', shot: 5 },
    lantern: { scene: { time: 'night', who: 'man' }, tour: 'lantern', shot: 0, light: 0 },
    night: { scene: { time: 'night', who: 'man' }, ask: 'time', shot: 1 },
    start: { scene: { time: 'night', who: 'man' }, ask: 'wait', shot: 2 },
    film: { scene: { time: 'day', who: 'man' }, ask: 'strange', shot: 5, cam: 'film' },
    made: { scene: { time: 'day', who: 'man' }, ask: 'tell', shot: 0, cam: 'none', made: [1.2, 3.4, 6.6] },
  },
  at: [0, 0],
  heading: 0.12,
  eye: [0.35, 1.52, 2.9],
  // what each does while talking and while listening, and the second at which it gets going
  manners: {
    man: {
      talk: [['m_gestic_talk_nervous_01', 0.4], ['m_gestic_talk_neutral_01', 4.6], ['m_gestic_talk_neutral_02', 3.2], ['m_gestic_talk_relaxed_01', 3]],
      listen: [['m_idle_neutral_01', 0], ['m_idle_look_around_01', 0.2]],
      shrug: 'm_gestic_shrug_01', walk: 'm_walk_slow_01', temper: 'wary', lively: 0.9,
      wide: 0.1, // a wide man carries his arms further out
    },
    woman: { talk: [['f_gestic_talk_neutral_01', 0.6], ['f_gestic_talk_neutral_02', 1.2]], listen: [['f_gestic_listen_neutral_01', 0.4], ['f_idle_neutral_01', 0]], shrug: 'f_gestic_shrug_01', walk: 'f_walk_slow_01', wide: 0.03, temper: 'calm', lively: 1 },
  },
  area: { x: [-2.3, 2.3], y: [0.75, 2.0], z: [0.75, 4.0] },
  shots: SHOTS,
  rest: null,
  acts: {
    *idle() { for (;;) yield },
    *takes(c, sim, o) { if (c.got) yield* c.lets(sim.things); yield* c.accept(sim, o, L, null) },
  },
  places: { cab: () => CAB },
  lights: [1],
  sources: [[...SUN.toArray(), 1], CAB, null],
  reach: 2.1,
  motor: by(-1, 0, 2).filter((_, i) => i !== 1),
  spots: [...STEPS.map(ladder), rail],
  // what one points at that is not a thing: the ground is stones, and the engine is hollow
  touch(sim, hit, at) {
    if (sim.you.mine || sim.path) return null
    sim.uses.last = at
    const on = sim.room.sounds({ x: at[0], y: at[1], z: at[2] })
    if (hit.who) return null
    if (on === 'gravel' && !sim.room.level && hit.n[1] > 0.7) return stone
    return on === 'iron' && Math.abs(hit.n[1]) < 0.5 && at[1] > 1.3 && hit.t < 1.1 ? hull : null
  },
  // the light button belongs to the lantern while one holds that, and by day there is nothing to switch on
  light(s) {
    const o = s.things.list.lantern
    if (s.you.mine === o) { s.state.lit ^= 1; s.happens(s.state.lit ? 'match' : 'click', 0.8); return true }
    return !night(s)
  },
  notes: (s) => man(s)
    ? { climb: ['a_n_climb'], rock: ['a_n_rock'], hits: ['a_n_hit'], behind: ['a_n_behind'], knock: ['a_n_knock'], knocks: ['a_n_knocks'], 'open:disc': ['a_n_switch'], dark: ['a_n_dark'], deck: ['a_n_deck'] }
    : { climb: ['w_n_climb'], rock: ['w_n_rock'], hits: ['w_n_hit'], behind: ['w_n_behind'], knock: ['w_n_knock'], 'open:disc': ['w_n_switch'], cap: ['w_n_cap'] },
  // what is written on the cassette's label (src/wanted.js)
  wanted: {
    hidden: [1.6, (v, s) => man(s) && s.masks.man && v.face > 0.16],
    ellen: [1.6, (v, s) => !man(s) && v.face > 0.34],
    cab: [1.4, (v) => v.sees(CAB, 0.5, false) > 0.3],
    hat: [1.0, (v, s) => !!s.state.hung && v.sees(RAIL, 0.14, false) > 0.04],
    deck: [1.4, (v, s) => !!s.room.level && v.sees(s.who.joint(9), 0.4, false) > 0.08],
    lamp: [1.6, (v, s) => night(s) && man(s) && s.lit > 0.5 && v.face > 0.16],
    lantern: [1.2, (v, s) => night(s) && s.state.lit > 0 && v.thing('lantern', 0.2) > 0.05],
    start: [0.7, (v, s) => night(s) && s.state.engine > 0.15 && s.state.engine < 0.98 && v.sees(by(0, 0.6, 2), 0.8, false) > 0.1],
  },
  // how they look when they say it (src/face.js)
  feels: {
    glad: 'w_you w_drove a_n_thermos w_n_hung w_n_give w_n_climb', sly: 'a_how a_still a_n_knocks a_n_news a_n_tools w_n_knock w_n_switch', laughs: 'a_afraid w_like w_n_horn', wonders: 'a_what2 a_n_any w_n_any w_n_behind w_n_cap a_n_behind', wary: 'a_strange a_n_climb a_n_cone a_n_deck a_n_knock w_n_cone',
    thinks: 'a_what1 a_where1 w_quarter a_n_stone w_n_thermos', startled: 'a_wait2 a_n_hit w_n_hit', grave: 'a_who a_tell1 a_tell2 a_time a_where2 w_believe a_n_rock w_n_rock', strains: 'a_wait1',
  },
  given: (s) => man(s)
    ? { any: 'a_n_any', thermos: 'a_n_thermos', news: 'a_n_news', cone: 'a_n_cone', stone: 'a_n_stone', lantern: 'a_n_lantern', toolbox: 'a_n_tools', jerrycan: 'a_n_tools' }
    : { any: 'w_n_any', thermos: 'w_n_thermos', cone: 'w_n_cone', cap: 'w_n_give' },
  film: (scene) => FILM[scene.who][scene.time],
  setup() {},
  fresh: () => ({ engine: 0, engineTo: 0, engineT: 0, crank: 0, lantern: 0, lit: 0 }),
  now: {
    start: (s) => { s.state.engineTo = 1; s.state.engineT = 0; s.happens('engine', 1) },
    stop: (s) => { s.state.engineTo = 0; s.state.engineT = 0 },
  },
  // whoever hid the face followed it by hand, not quite steadily
  face: (s) => ({ at: s.who.skull(0, 0.075, 0.07).map((v, j) => v + 0.006 * noise(s.t * 1.3, 60 + j)), r: s.masks[s.scene.who] && s.bits < 0.5 ? 0.122 + 0.004 * noise(s.t * 0.8, 66) : 0 }),
  frame(sim) {
    const { who, shotT: T } = sim, c = who.joint(9), e = sim.state.engineT, Y = this.area
    if (sim.auto && sim.state.engineTo && e > 1.2 && e < 5.6) return { eye: [c[0] - 1.1, 1.55, c[2] + 2.5], at: [CAB[0] - 0.4, CAB[1] - 0.8, CAB[2]], fov: 40, rate: 0.35 }
    const s = who.walking ? { ...SHOTS[4], r: 3.3 } : SHOTS[sim.shot % SHOTS.length], r = Math.max(1.7, s.r + s.dr * T), a = s.a + s.da * T, hair = who.skull(0, 0.19, 0)[1],
      // however wide and low the picture is, there is some air above the head; and in a tall one it is the engine that fills the room, more than the ground
      tall = clamp(1 - sim.tan(45)[0] / sim.tan(45)[1], 0, 1), fov = s.fov * (1 - 0.2 * tall)
    return { eye: [clamp(c[0] + r * Math.sin(a), ...Y.x), s.y, clamp(c[2] + r * Math.cos(a), ...Y.z)], at: [c[0] + s.x, Math.max(c[1] + s.up + 0.34 * tall, hair - 0.78 * r * sim.tan(fov)[1]), c[2]], fov }
  },
  // the engine shakes everything a little, and most of all whoever stands on it
  shake: (s) => s.state.engine * (s.room.level ? 0.004 : 0.0016) * Math.min(1, 0.35 + s.calm),
  step(sim, dt) {
    const s = sim.state, { who, things, talk } = sim, dark = night(sim), o = things.list.lantern
    // it turns over a few times, catches, and runs up
    s.engineT += dt
    const e = s.engineT, caught = s.engineTo ? clamp((e - 2.5) / 2.2, 0, 1) : 0
    s.engine = ease(s.engine, caught, s.engineTo ? 3 : 0.7, dt)
    if (s.engine < 0.002) s.engine = 0
    s.crank = s.engineTo && e < 2.5 ? Math.max(0, Math.sin(e * 9.5)) : 0
    const on = s.engine + s.crank * 0.12, flick = e < 3.4 && noise(sim.t * 14, 81) > 0.35 ? 0.35 : 1
    s.cab = (dark ? on * (0.82 + 0.18 * noise(sim.t * 9, 80)) * flick : 0) + (s.flash > sim.t ? (noise(sim.t * 17, 82) > 0.1 ? 1 : 0.2) * 0.5 : 0)
    who.sees = (s.engineTo && e > 0.35 && e < 4.4) || s.flash > sim.t ? 'cab' : who.sees === 'cab' ? null : who.sees
    // whoever picks the lantern up at night lights it, and it goes on burning where it is put
    if (!!o.held !== s.has) { s.has = !!o.held; if (o.held?.by === sim.you && dark && !s.lit && !s.lamped) { s.lit = s.lamped = 1; sim.happens('match', 1, o.middle().toArray()) } }
    s.lantern = ease(s.lantern, s.lit && !o.gone ? 1 : 0, s.lit ? 5 : 12, dt)
    const g = V([0, 0.137, 0]).applyMatrix4(o.M)
    this.sources[1] = s.cab > 0.02 ? CAB : null
    this.sources[2] = s.lantern > 0.02 ? g.toArray() : null
    s.lanternFar = g.distanceTo(V(sim.eye))
    // who sees whom: the sun, the lamp over the cab, the lantern
    if ((s.turn = ((s.turn || 0) + 1) % 5) === 0 || !who.see) { const at = [who.at[0], who.floor + 1.2, who.at[1]]; s.see = this.sources.map((K) => (K ? sim.sight(at, K) : 0)) }
    who.see = (who.see || [0, 0, 0]).map((v, i) => ease(v, s.see?.[i] ?? 0, 9, dt))
    if (sim.auto) return
    s.own = (s.own || 0) + dt
    const quiet = !talk.busy && !who.doing('act') && talk.rest > 2
    if (s.climbed && sim.t - s.climbed > 3.4) { s.climbed = 0; sim.tell('climb') }
    // round on the other side one hears him call
    const v = (sim.eye[0] - C[0]) * N[0] + (sim.eye[2] - C[1]) * N[1]
    if (v < -1.7 && !sim.room.level && quiet) sim.tell('behind')
    if (dark && man(sim) && s.own > 9 && quiet && !s.has && !s.lit) sim.tell('dark')
    if (!dark && !man(sim) && s.own > 16 && quiet && !s.hung) sim.tell('cap')
    if (dark && s.engine > 0.8 && sim.room.level && quiet) sim.tell('deck')
    // it knocks back
    if (s.answered && s.answered !== -1 && sim.t - s.answered > 1.7) { s.answered = -1; sim.happens('answer', 1, by(-1.5, 1, 2.4)); s.told = sim.t + 1.6 }
    if (s.told && sim.t > s.told) { s.told = 0; sim.told = -99; sim.tell('knocks') }
    // a cap on the rail: a quarter past four
    if (s.hung) {
      const h = sim.t - s.hung, once = (k, t, f) => { if (h > t && !(s.did ||= {})[k]) { s.did[k] = true; f() } }
      once('there', 0.7, () => talk.note('w_n_hung'))
      once('horn', 4.2, () => { s.stuck = HORN; s.flash = sim.t + 2.6; sim.jolt = 0.7; sim.happens('horn', 1, by(5.4, 0, 4.4)) })
      once('said', 7.4, () => talk.note('w_n_horn'))
      once('goes', 11.5, () => { s.stuck = null })
    }
  },
  // a stone that hits the engine
  happens(sim, what, k) {
    if (what === 'throw') sim.state.threw = sim.t
    if (/^knock:.*:iron$/.test(what) && k > 0.12 && sim.t - (sim.state.threw ?? -99) < 3) { sim.state.threw = -99; sim.tell('rock') }
  },
  shine(sim, T, J) {
    const s = sim.state, dark = night(sim), sky = dark ? [0.62 * 0.0075, 0.78 * 0.0075, 0.0075] : [1, 1, 1], tint = sim.look.tint.map((v) => v ** 2.2)
    T.set(0, ...SUN.toArray(), dark ? 0 : 4.6)
    T.set(1, 1.0, 0.94, 0.82, 0)
    T.set(15, 0, 0, 0, 1e6)
    T.set(9, ...sky, 0)
    T.set(2, ...CAB, 15 * s.cab)
    T.set(3, 1.0, 0.66, 0.34, -2)
    const g = this.sources[2] || CAB, burn = s.lantern * (0.93 + 0.07 * noise(sim.t * 7, 85)) * (dark ? 1 : 0.05)
    T.set(4, ...g, 34 * burn)
    T.set(5, 1.0, 0.5, 0.16, 0.03)
    T.set(16, 0, 0, 0, 0)
    for (const i of [17, 18, 19, 22, 23]) T.set(i, 0, 0, 0, 0)
    T.set(21, J.envScale, 1.2, 0, 0)
    sim.beam = null
    sim.glows = 4 * burn
    return [sky.map((v, i) => v * tint[i])]
  },
  rods: () => [],
  sharp: () => [],
  // what there is to ask, and whom
  list: (s) => ({ man: { day: ['what', 'strange', 'who', 'tell', 'where', 'still', 'dark'], night: ['time', 'afraid', 'wait', 'how', 'other'] }, woman: { day: ['you', 'drove', 'like', 'quarter', 'believe', 'back'], night: ['you', 'drove', 'like', 'quarter', 'believe', 'back'] } })[s?.scene.who || 'man'][s?.scene.time || 'day'],
  script: {
    what: ['a_what1', 'a_what2'],
    strange: ['a_strange'],
    who: ['a_who'],
    tell: ['a_tell1', 'a_tell2'],
    where: ['a_where1', { walk: [-1.75, 0.2] }, 'a_where2'],
    still: ['a_still'],
    dark: [{ cut: { time: 'night', who: 'man' } }],
    time: ['a_time'],
    afraid: ['a_afraid'],
    wait: ['a_wait1', { hold: 1.1 }, { now: 'start' }, { hold: 3.6 }, 'a_wait2', { hold: 4.5 }],
    how: ['a_how', { shrug: 1 }, { hold: 1.4 }, { now: 'stop' }],
    other: [{ cut: { time: 'day', who: 'woman' } }],
    you: ['w_you'],
    drove: ['w_drove'],
    like: ['w_like'],
    quarter: ['w_quarter'],
    believe: ['w_believe', { shrug: 1 }],
    back: [{ cut: { time: 'day', who: 'man' } }],
  },
  // ---------------------------------------------------------------- walks, for when nobody has the camera
  rounds: (s) => (night(s) ? ['lantern', 'up'] : ['up', 'stones']),
  tours: {
    // up the steps at the far end and along the walkway to where one can look down on him
    *up(sim) {
      const w = STEPS[0], P = (u, v, y) => by(u, v, y)
      yield* sim.to([-3.6, 1.5, 2.3], P(-6.5, 1.3, 1.9), 3.4)
      yield* sim.to([w.foot[0], 1.5, w.foot[2]], P(-6.7, 1.2, 2.0), 3.6)
      climb(sim, w)
      sim.lead.at = P(-6.6, 0, 2.9)
      yield* sim.rides()
      yield* sim.to(P(-6.85, 1.05, 1.62), P(0, 1.7, 2.3), 2.0)
      yield* sim.to(P(-2.4, 1.27, 1.6), () => sim.who.skull(0, 0, 0), 6.4, 42)
      yield* sim.to(P(-0.4, 1.27, 1.55), () => sim.who.skull(0, 0, 0), 3.2, 32)
      sim.cut(1)
    },
    *stones(sim) {
      const p = by(-3.2, 2.2, 0)
      yield* sim.to([-1.6, 1.35, 1.35], [-1.5, 0, 0.5], 2.4)
      stone.use(sim, [-1.5, sim.room.high(-1.5, 0.55), 0.55])
      yield* sim.to([-1.6, 1.5, 1.3], [p[0], 2.3, p[2] - 1.2], 1.6)
      sim.you.do(sim.you.throw(0.95))
      yield* sim.to([-1.55, 1.5, 1.45], [p[0], 2.1, p[2] - 1.2], 1.6)
      yield* sim.to([-0.9, 1.5, 2.3], () => sim.who.skull(0, 0, 0), 2.4, 36)
    },
    *lantern(sim) {
      const o = sim.things.list.lantern, at = o.middle().toArray()
      yield* sim.to([1.35, 1.35, 0.55], at, 3.2)
      sim.you.do(sim.you.take(o))
      sim.state.lit = sim.state.lamped = 1
      sim.happens('match', 1, at)
      yield* sim.to([1.0, 1.5, 1.2], [0.2, 1.4, 0], 2.6)
      yield* sim.to([0.45, 1.52, 1.75], () => sim.who.skull(0, 0, 0), 4.2, 40)
    },
  },
}
