import * as THREE from 'three/webgpu'
import * as A from './acts.js'
import * as K from '../kitchen.js'
import { noise } from '../../src/sim.js'

// Sunday morning, 17 October 1993. Dot makes pancakes, her grandson has the camera, and the sun comes in behind her.
const ease = (c, t, r, dt) => t + (c - t) * Math.exp(-r * dt), clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const DAY = 0.035 // what a lamp counts for by day
const SUN = new THREE.Vector3(0.17, 0.42, -0.89).normalize()
export default {
  id: 'breakfast',
  day: true,
  trick: { act: 'flip' },
  // scenes for a trailer (src/attract.js)
  clips: {
    pancakes: { ask: 'what', shot: 0 },
    flip: { ask: 'flip', shot: 0 },
    higher: { ask: 'higher', shot: 4 },
    show: { ask: 'show', shot: 5 },
    ceiling: { ask: 'ceiling', shot: 1 },
    radio: { ask: 'radio', shot: 3 },
    film: { ask: 'grandpa', shot: 1, cam: 'film' },
    round: { tour: 'round', shot: 0 },
    butter: { tour: 'butter', shot: 0 },
    television: { tour: 'film', shot: 0 },
    made: { ask: 'recipe', shot: 0, cam: 'none', made: [1.2, 3.6, 7.2] },
  },
  at: [-0.13, 0.29],
  heading: 0,
  eye: [0.35, 1.5, 2.3], // where she takes the camera to be before there is one
  manner: { talk: [['f_gestic_talk_neutral_01', 0.6], ['f_gestic_talk_neutral_02', 1.2]], listen: [['f_gestic_listen_neutral_01', 0.4], ['f_idle_neutral_01', 0]], shrug: 'f_gestic_shrug_01', walk: 'f_walk_slow_01', post: true, wide: 0.05, temper: 'kind', lively: 0.9 },
  // where one can stand: this side of the island. Yaw is measured from straight ahead
  area: { x: [-1.2, 1.55], y: [0.95, 2.1], z: [1.66, 3.3], ahead: 0, yaw: 1.2, pitch: [-0.75, 1.0] },
  shots: [
    { eye: [0.55, 1.52, 2.55], at: [0.06, -0.14, 0], fov: 45, move: [-0.02, 0, -0.03] },
    { eye: [0.2, 1.52, 2.05], on: 'face', at: [0, -0.06, 0], fov: 24 },
    { eye: [0.5, 1.72, 1.75], on: 'hands', fov: 33, move: [-0.03, 0, 0] },
    { eye: [-0.95, 1.5, 2.05], at: [0.05, -0.02, 0], fov: 38, move: [0.04, 0, 0] },
    { eye: [1.35, 1.45, 1.95], at: [-0.05, 0, 0], fov: 36, move: [-0.03, 0, 0.01] },
    { eye: [0.05, 1.56, 1.75], on: 'face', at: [0, -0.02, 0], fov: 30 },
  ],
  rest: 'work',
  hob: A.HOB,
  gas: 1.1,
  // steam rises from the pan, and the sun shines through it
  steam: (sim) => { const k = sim.state.sun; return { much: 0.16 + 0.30 * (sim.state.sizzle ?? 1), fast: 1.0, lit: [0.42 + 1.9 * k, 0.44 + 1.55 * k, 0.42 + 1.1 * k] } },
  tours: { butter: K.raid('butter1'), round: K.round, film: K.film },
  wish: 'butter1',
  acts: { idle: A.beat, takes: A.takes, flip: (c) => A.flip(c), high: (c) => A.flip(c, true), show: A.show, radio: A.radio, come: K.comes(A.lets), fetch: K.fetches(A.lets, 'butter1', [0.24, A.TOP, 0.88]) },
  places: { ...A.LOOK, face: null },
  // sun, or a cloud before it
  lights: [1, 0],
  sources: [[...SUN.toArray(), 1], K.LAMP, null],
  spots: K.spots([0.32, 1.11, 0.9], [0, 0, -1]),
  bulb: (s) => { s.state.bulb ^= 1; s.events.push('lamps') },
  light: K.light,
  radio: [0.32, 1.11, 0.9],
  notes: K.notes({ 'broken:egg': ['n_egg'], 'take:apple': ['n_apple'], radio: ['a_radio'] }),
  // what is written on the cassette's label (src/wanted.js)
  wanted: {
    face: [1.6, (v) => v.face > 0.36],
    flip: [0.22, (v, s) => !!s.who.cake.fly && v.sees(s.who.things.cake.M.elements.slice(12, 15), 0.09, false) > 0],
    stuck: [0.6, (v, s) => !!s.who.cake.stuck && v.sees(s.who.things.cake.M.elements.slice(12, 15), 0.09, false) > 0],
    near: [1.0, (v) => v.away < 1.2 && v.face > 0.2],
    butter: [0.7, (v) => v.has('butter1')],
    // the window is behind her, and the sun in it
    sun: [1.6, (v, s) => { const f = s.who.skull(0, 0, 0), d = [f[0] - s.eye[0], f[2] - s.eye[2]]; return s.state.sun > 0.6 && (d[0] * SUN.x + d[1] * SUN.z) / (Math.hypot(...d) * Math.hypot(SUN.x, SUN.z)) > 0.9 && v.face > 0.1 }],
    photo: [1.3, (v) => v.thing('photo1', 0.12) > 0.3],
    tv: [1.4, (v, s) => s.state.screen > 0.7 && v.sees([2.25, 0.72, 3.19], 0.22, false) > 0.22],
  },
  // how she looks when she says it (src/face.js)
  feels: {
    glad: 'a_what a_recipe a_show2 a_radio a_higher4 a_tape n_butter n_wish n_milk n_any2 n_photo n_cat', sly: 'a_flip1 a_ceiling2 a_higher2 a_higher3 a_come2 n_self2 n_news n_dial n_drawer', laughs: 'a_flip2 a_higher1 n_tv', wonders: 'a_show1 a_come1 n_cupboard n_any n_lamp',
    wary: 'a_ceiling1 n_fridge n_junk n_throw n_wine n_call2 n_apple', thinks: 'a_grandpa1 n_freezer', startled: 'n_hits n_box', grave: 'a_grandpa2 n_plate n_plate2 n_egg n_door n_self1',
  },
  given: { any: ['n_any', 'n_any2'], butter: ['n_butter', 'n_any2'], milk: ['n_milk', 'n_any2'], wine: ['n_wine', 'n_any'], news: ['n_news', 'n_any'], photo: ['n_photo', 'n_any2'], apple: ['n_apple', 'n_any'] },
  look: { white: 420, spark: 0, from: 1, meter: [0.44, 0.03, 0.12], maxGain: 1 / 40, glare: 0.04, smear: 0.0002, wb: [1.03, 1.0, 0.95], stop: 3.4, at: new Date(1993, 9, 17, 9, 14, 8), date: 'OCT.17.1993' },
  // somebody who stands before a window keeps some of the sun off what is in front of her, and gets less of it back
  shaded: [1, 0.55],
  torch: { at: [0.13, 0.12, 0.05], aim: [-0.04, -0.03, -1], power: 0.5, cone: 0.8, color: [1.0, 0.8, 0.56] },
  setup(c) {
    A.setup(c)
  },
  fresh: () => ({ ...K.fresh(), sun: 1, bulb: 0, lamp: 0, beat: 0, soot: 1 }),
  now: {
    falls: ({ who }) => who.run((function* () { yield* A.falls(who); yield* who.wait(0.35); who.stop('idle'); if (who.things.pan.held) yield* A.putDown(who); who.stay = false; who.run(A.beat(who), 'idle') })(), 'fall'),
    radioOff: (s) => (s.state.radio = 0),
  },
  hands: ({ who }) => (who.sees === 'pan' ? [A.HOB[0] + 0.06, 1.1, A.HOB[2]] : [-0.08, 1.12, 0.73]),
  // what the cameraman can't help following
  watch(sim) {
    const { who, eye } = sim
    if (who.away) return K.follow(sim)
    const k = who.cake
    if (!k || !eye) return null
    // up with it; then down to her and the pan, while it is still up there: it will not stay
    if ((k.stuck && sim.t - k.stuck < 2.3) || (k.fly && k.fly.v > 5)) { const p = who.things.cake.M.elements; return { eye: [clamp(eye[0], 0.1, 0.9), 1.4, clamp(eye[2], 2.5, 3.0)], at: [p[12], Math.max(1.5, p[13] - (k.stuck ? 0.25 : 0)), p[14]], fov: 45, rate: 1.3 } }
    if (sim.talk.last === 'q_ceiling' && sim.talk.busy) return { eye: [clamp(eye[0], 0.2, 0.8), 1.42, clamp(eye[2], 2.3, 2.9)], at: [-0.3, 3.05, 0.76], fov: 42, rate: 1.1 }
    if (k.stuck || (k.fly && k.fly.v === 0) || sim.t - k.fell < 1.8) return { eye: [0.42, 1.5, 2.45], at: [-0.2, 1.29, 0.5], fov: 34, rate: 0.9 }
    // what she holds out, and how she looks at it
    if (who.sees === null && who.things.pan.held && who.doing('act') && who.lean[0] > 0.2) { const p = who.things.pan.M.elements, f = who.skull(0, 0.06, 0); return { eye: [0.4, 1.52, 2.05], at: [0, 1, 2].map((i) => p[12 + i] * 0.52 + f[i] * 0.48), fov: 34, rate: 0.7 } }
    return null
  },
  step(sim, dt) {
    const { who, state: s } = sim
    who.onRadio = () => { s.radio = s.radio ? 0 : 1; sim.events.push('radio:' + s.radio) }
    A.cakeStep(who, dt)
    for (const k of ['stuck', 'fell']) if (who.cake[k] === true) who.cake[k] = sim.t // since when
    s.sun = ease(s.sun, this.lights[sim.lamps] ? 1 : 0.02, 1.1, dt)
    s.lamp = ease(s.lamp, s.bulb, 16, dt)
    s.sizzle = ease(s.sizzle ?? 1, who.sizzle ?? 1, 5, dt)
    K.step(sim, dt)
  },
  shine(sim, T, J) {
    const s = sim.state, k = s.sun * (0.93 + 0.07 * noise(sim.t * 0.21, 70)), sky = 0.78 + 0.22 * s.sun, l = s.lamp * DAY
    T.set(0, SUN.x, SUN.y, SUN.z, (30 / Math.PI) * k)
    T.set(1, 1.0, 0.85, 0.66, 0)
    T.set(2, ...K.LAMP, 0.9216 * l)
    T.set(3, 1.0, 0.6, 0.27, 0.39)
    for (const i of [4, 5]) T.set(i, 0, 0, 0, 0)
    T.set(16, ...K.LAMP, l)
    T.set(15, -0.62, 0.74, 0.86, 3.08)
    T.set(17, 0, 0, 0, 55 * l)
    T.set(18, 0, 0, 0, 0)
    T.set(19, 0, 0, 0, 5.5 * sky)
    T.set(21, J.envScale, 1.2, 0, 0)
    sim.beam = K.torch(sim, 2.4 * DAY)
    return [[sky, sky, sky], [k, k, k], [l, l, l], ...K.shine(sim, T, DAY)]
  },
  rods(who) {
    const T = who.things, e = T.pan.M.elements, c = [e[12], e[13] + 0.024, e[14]], out = [0, 1, 2].map((i) => { const a = (i * Math.PI) / 3, x = Math.cos(a) * 0.098, z = Math.sin(a) * 0.098, d = [e[0] * x + e[8] * z, e[1] * x + e[9] * z, e[2] * x + e[10] * z]; return [c.map((v, j) => v - d[j]), c.map((v, j) => v + d[j]), 0.036] })
    if (!who.cake.on) { const k = T.cake.M.elements, p = [k[12], k[13], k[14]]; out.push([p.map((v, j) => v - k[j] * 0.07), p.map((v, j) => v + k[j] * 0.07), 0.028]) }
    return out
  },
  sharp: ({ who }) => { const p = who.things.pan.M.elements; return who.things.pan.held && p[13] > 1.2 ? [[[p[12], p[13], p[14]], 0.16]] : [] },
  script: {
    what: ['a_what'],
    flip: ['a_flip1', { act: 'flip' }, 'a_flip2'],
    recipe: ['a_recipe'],
    come: [{ act: 'come' }],
    ceiling: [{ look: 'up' }, { hold: 0.5 }, 'a_ceiling1', { look: null }, 'a_ceiling2'],
    show: [{ act: 'show' }, { over: { hold: 0.9 } }, { over: 'a_show1' }, 'a_show2'],
    radio: [{ act: 'radio' }, { hold: 0.6 }, 'a_radio'],
    grandpa: ['a_grandpa1', { hold: 0.5 }, 'a_grandpa2'],
    higher: ['a_higher1', { act: 'high' }, { over: { hold: 4.0 } }, { over: 'a_higher2' }, { look: null }, { hold: 0.3 }, 'a_higher3', { now: 'falls' }, { hold: 1.2 }, { look: 'pan' }, 'a_higher4', { look: null }],
    tape: ['a_tape'],
  },
}
