import * as A from './acts.js'
import { noise } from '../../src/sim.js'
import * as K from '../kitchen.js'

// The evening before, 16 October 1993. Ray makes steak, his wife has the camera, and there is a bottle of brandy.
const GAS = 0.12, ease = (c, t, r, dt) => t + (c - t) * Math.exp(-r * dt), clamp = (x, a, b) => Math.min(b, Math.max(a, x))
export default {
  id: 'supper',
  day: false,
  trick: { act: 'flambe' },
  // scenes for a trailer (src/attract.js)
  clips: {
    round: { tour: 'round', shot: 0 },
    beer: { tour: 'beer', shot: 0 },
    torch: { tour: 'torch', shot: 0 },
    television: { tour: 'film', shot: 0 },
    supper: { ask: 'what', shot: 0 },
    turn: { ask: 'turn', shot: 5 },
    fire: { ask: 'fire', shot: 0 },
    dark: { ask: 'dark', shot: 3 },
    show: { ask: 'show', shot: 4 },
    ceiling: { ask: 'ceiling', shot: 1 },
    film: { ask: 'who', shot: 1, cam: 'film' },
    made: { ask: 'turn', shot: 0, cam: 'none', made: [1.2, 3.6, 7.2] },
  },
  at: [-1.0, 0.78],
  heading: Math.PI / 2,
  eye: [1.4, 1.5, 0.9],
  manner: { talk: [['m_gestic_talk_neutral_01', 4.6], ['m_gestic_talk_neutral_02', 3.2], ['m_gestic_talk_relaxed_01', 3]], listen: [['m_idle_neutral_01', 0], ['m_idle_look_around_01', 0.2]], shrug: 'm_gestic_shrug_01', walk: 'm_walk_slow_01', post: true, wide: 0.06, temper: 'calm', lively: 1.1 },
  area: { x: [0.82, 2.35], y: [0.95, 2.1], z: [-0.75, 2.35], ahead: -Math.PI / 2, yaw: 1.2, pitch: [-0.75, 1.0] },
  shots: [
    { eye: [1.55, 1.5, 1.1], at: [0, -0.12, -0.05], fov: 45, move: [-0.03, 0, 0] },
    { eye: [1.05, 1.52, 0.75], on: 'face', at: [0, -0.05, 0], fov: 25 },
    { eye: [0.85, 1.66, 1.05], on: 'hands', fov: 33, move: [0, 0, -0.03] },
    { eye: [1.35, 1.45, -0.45], at: [0, -0.02, 0.05], fov: 38, move: [0, 0, 0.04] },
    { eye: [1.5, 1.5, 1.95], at: [0, -0.02, -0.1], fov: 38, move: [0, 0, -0.03] },
    { eye: [0.9, 1.56, 0.6], on: 'face', at: [0, -0.02, 0], fov: 30 },
  ],
  rest: 'pan',
  hob: A.HOB,
  gas: 1.1,
  pours: true,
  steam: (sim) => { const { lamp, hood, smoke, fire } = sim.state, k = (a, b, c) => 0.02 + a * lamp + b * hood + c * fire; return { much: 0.42 * smoke, fast: 1.15 + 0.5 * fire, lit: [k(0.42, 0.05, 0.9), k(0.25, 0.034, 0.38), k(0.115, 0.018, 0.10)] } },
  tours: { beer: K.raid('beer1'), torch: K.torchlight, round: K.round, film: K.film },
  wish: 'beer1',
  acts: { idle: A.tend, takes: A.takes, turn: A.turn, flambe: A.flambe, show: A.show, alarm: A.alarm, come: K.comes(A.lets), fetch: K.fetches(A.lets, 'beer1', [0.12, A.TOP, 0.95]) },
  places: { ...A.LOOK, face: null },
  // every lamp; only the two under the hood; nothing but the fire; and, by its own switch, only the one over the island
  lights: [[1, 1], [0, 1], [0, 0], [1, 0]],
  round: 3, // how many of them the button goes through
  sources: [null, K.LAMP, [A.HOB[0], A.HOB[1] + 0.25, A.HOB[2]]],
  spots: [...K.spots([-2.13, 1.1, 1.75], [-1, 0, 0]), { id: 'hood', at: [-1.99, 1.88, -0.1], dir: [-1, 0, 0], size: 0.08, verb: 'switch', use: (s) => s.switch([3, 2, 1, 0][s.lamps]) }],
  bulb: (s) => s.switch([1, 0, 3, 2][s.lamps]),
  light: K.light,
  radio: [-2.13, 1.1, 1.75],
  notes: K.notes({ torch: ['n_torch'], radio: ['n_radio'] }),
  // what is written on the cassette's label (src/wanted.js)
  wanted: {
    face: [1.6, (v) => v.face > 0.36],
    turn: [0.3, (v, s) => !s.who.steak.on && v.sees(s.who.things.steak.M.elements.slice(12, 15), 0.1, false) > 0],
    fire: [0.8, (v, s) => s.state.fire > 0.5 && v.sees([A.HOB[0], A.HOB[1] + 0.3, A.HOB[2]], 0.25, false) > 0.1],
    ceiling: [1.2, (v) => v.sees([A.HOB[0], 3.2, A.HOB[2]], 0.35, false) > 0.16],
    near: [1.0, (v) => v.away < 1.2 && v.face > 0.2],
    beer: [0.7, (v) => v.has('beer1')],
    dark: [1.0, (v, s) => s.state.lamp < 0.1 && s.state.hood < 0.1 && s.state.fire > 0.35 && v.face > 0.05],
    tv: [1.4, (v, s) => s.state.screen > 0.7 && v.sees([2.25, 0.72, 3.19], 0.22, false) > 0.22],
  },
  // how he looks when he says it (src/face.js)
  feels: {
    glad: 'a_what a_who a_show a_dark2 a_dark4 n_wish n_radio n_pepper n_self2 n_cupboard', sly: 'a_turn1 a_fire1 a_dark a_dark3 a_come2 n_plate n_lamp n_wine n_cupboard2 n_oven n_door', laughs: 'a_turn2 a_fire2 n_beer n_tv n_box', wonders: 'a_come1 n_lemon n_drawer',
    wary: 'a_ceiling1 n_fridge n_throw n_cat n_photo n_any n_dial n_junk', thinks: 'a_ceiling2 n_any2', startled: 'n_hits n_phone n_call2', grave: 'n_plate2 n_self1', strains: 'n_torch',
  },
  given: { any: ['n_any', 'n_any2'], beer: ['n_beer', 'n_any2'], cola: ['n_beer', 'n_any2'], lemon: ['n_lemon', 'n_any2'], pepper: ['n_pepper', 'n_any2'], mill: ['n_pepper', 'n_any2'], wine: ['n_wine', 'n_any2'], photo: ['n_photo', 'n_any2'] },
  look: { white: 95, spark: 0, from: 1, meter: [0.24, 0.035, 0.10], maxGain: 1 / 18, glare: 0.07, smear: 0.0007, wb: [0.88, 1.0, 1.22], stop: 1.7, at: new Date(1993, 9, 16, 19, 52, 4), date: 'OCT.16.1993' },
  torch: { at: [0.13, 0.12, 0.05], aim: [-0.04, -0.03, -1], power: 0.85, cone: 0.8, color: [1.0, 0.76, 0.5] },
  setup(c) {
    A.setup(c)
  },
  fresh: () => ({ ...K.fresh(), lamp: 1, hood: 1, fire: 0, high: 0, alarm: 0, smoke: 0, soot: 0.6 }),
  now: { alarm: (s) => { s.state.alarm = 1; s.events.push('alarm:1') }, quiet: (s) => { s.state.alarm = 0; s.events.push('alarm:0') } },
  hands: () => [A.HOB[0] + 0.02, 1.08, A.HOB[2] + 0.02],
  watch({ who, eye, state, talk }) {
    if (!eye) return null
    if (who.away) return K.follow(arguments[0])
    // past the lamp, or the camera sees nothing but that
    if (talk.last === 'q_ceiling' && talk.busy) return { eye: [1.45, 1.42, 0.1], at: [-0.5, 3.2, 0.55], fov: 40, rate: 1.1 }
    if (state.fire > 0.25) return { eye: [1.6, 1.45, clamp(eye[2], 0.4, 1.2)], at: [-0.72, 1.4, 0.78], fov: 43, rate: 0.9 }
    if (who.sees === 'alarm' && who.doing('act')) return { eye: [1.7, 1.4, 0.9], at: [-0.95, 1.75, 0.95], fov: 45, rate: 0.7 }
    // what he holds out, and how he looks at it
    if (who.sees === null && who.things.pan.held && who.doing('act') && who.lean[0] > 0.15) { const p = who.things.pan.M.elements, f = who.skull(0, 0.06, 0); return { eye: [1.2, 1.55, 0.72], at: [0, 1, 2].map((i) => p[12 + i] * 0.52 + f[i] * 0.48), fov: 34, rate: 0.7 } }
    return null
  },
  step(sim, dt) {
    const { who, state: s } = sim, [lamp, hood] = this.lights[sim.lamps]
    A.steakStep(who)
    A.tongsStep(who)
    s.lamp = ease(s.lamp, lamp, 16, dt)
    s.hood = ease(s.hood, hood, 16, dt)
    s.fire = ease(s.fire, who.fire, who.fire ? 5.5 : 1.5, dt)
    if (s.fire < 0.004) s.fire = 0
    s.high = ease(s.high, who.fire, who.fire ? 2.4 : 1.1, dt)
    s.sizzle = ease(s.sizzle ?? 1, who.sizzle ?? 1, 5, dt)
    s.smoke = ease(s.smoke, clamp(0.35 * s.sizzle + who.smoke + 1.2 * s.fire, 0, 2), 0.8, dt)
    who.smoke *= Math.exp(-dt * 0.7)
    s.soot = Math.min(1, s.soot + s.fire * 0.16 * dt) // it was like that
    K.step(sim, dt)
  },
  shine(sim, T, J) {
    const s = sim.state, t = sim.t, f = s.fire * (0.78 + 0.22 * noise(t * 7.3, 81) + 0.16 * noise(t * 17, 82)), [x, y, z] = A.HOB
    T.set(0, 0, 0, 0, 0)
    T.set(2, 0.02, 2.31, 1.0, 0.9216 * s.lamp)
    T.set(3, 1.0, 0.6, 0.27, 0.39)
    // with every lamp off there is still the gas under the pan: not much, but one sees whose hands those are
    const gas = GAS * (1 + 0.12 * noise(t * 9, 86))
    T.set(4, x + 0.05 * noise(t * 5.1, 83) * s.fire, y - 0.022 + (0.112 + 0.17 * s.high * (1 + 0.25 * noise(t * 6.3, 84))) * Math.min(1, s.fire * 3), z + 0.05 * noise(t * 4.7, 85) * s.fire, 0.261 * (3.4 * f + 0.1 * gas))
    const c = f / (f + gas)
    T.set(5, 0.75 + 0.25 * c, 0.52 - 0.10 * c, 0.62 - 0.52 * c, 0.05 + 0.13 * s.high)
    T.set(16, -2.15, 1.862, -0.1, s.hood)
    T.set(17, 0, 0, 0, 55 * s.lamp)
    T.set(18, 0, 0, 0, 70 * s.hood)
    T.set(19, 0, 0, 0, 0)
    T.set(21, J.envScale, 2.4, 0, 0)
    sim.glow = f
    sim.beam = K.torch(sim, 2.4)
    // a gas flame is blue, and what burns above it is not
    return [[s.lamp, s.lamp, s.lamp], [s.hood, s.hood, s.hood], [3.4 * f + 0.75 * gas, 3.4 * f + 1.24 * gas, 3.4 * f + 6.2 * gas], ...K.shine(sim, T, 1)]
  },
  rods(who) {
    const T = who.things, e = T.pan.M.elements, c = [e[12], e[13] + 0.024, e[14]], out = [0, 1, 2].map((i) => { const a = (i * Math.PI) / 3, x = Math.cos(a) * 0.098, z = Math.sin(a) * 0.098, d = [e[0] * x + e[8] * z, e[1] * x + e[9] * z, e[2] * x + e[10] * z]; return [c.map((v, j) => v - d[j]), c.map((v, j) => v + d[j]), 0.036] }), at = (M, x, y, z) => [M[12] + M[0] * x + M[4] * y + M[8] * z, M[13] + M[1] * x + M[5] * y + M[9] * z, M[14] + M[2] * x + M[6] * y + M[10] * z]
    const b = T.bottle.M.elements, f = T.fan.M.elements
    out.push([at(b, 0, 0.04, 0), at(b, 0, 0.14, 0), 0.034], [at(b, 0, 0.14, 0), at(b, 0, 0.26, 0), 0.013], [at(f, -0.07, 0, 0.12), at(f, -0.07, 0, 0.34), 0.05], [at(f, 0.07, 0, 0.12), at(f, 0.07, 0, 0.34), 0.05])
    return out
  },
  sharp: ({ who }) => { const p = who.things.pan.M.elements; return who.things.pan.held && p[13] > 1.2 ? [[[p[12], p[13], p[14]], 0.16]] : [] },
  script: {
    what: ['a_what'],
    turn: ['a_turn1', { act: 'turn' }, 'a_turn2'],
    who: ['a_who'],
    fire: ['a_fire1', { act: 'flambe' }, { over: { hold: 3.4 } }, { over: 'a_fire2' }],
    show: [{ act: 'show' }, { over: { hold: 1.0 } }, { over: 'a_show' }],
    come: [{ act: 'come' }],
    ceiling: [{ look: 'up' }, { hold: 1.1 }, 'a_ceiling1', { look: null }, { hold: 0.5 }, 'a_ceiling2'],
    dark: ['a_dark', { lamps: 2 }, { hold: 0.8 }, { act: 'flambe' }, { over: { hold: 3.6 } }, { over: 'a_dark2' }, { hold: 1.2 }, { now: 'alarm' }, { hold: 1.6 }, { lamps: 0 }, 'a_dark3', { act: 'alarm' }, { over: { hold: 4.6 } }, { over: { now: 'quiet' } }, 'a_dark4'],
  },
}
