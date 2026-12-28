import * as THREE from 'three/webgpu'
import { Talk } from './talk.js'
import { Uses } from './use.js'
import { seen } from './things.js'

// Whoever holds the camera, and what is in front of it. Left alone it films by itself and asks the questions; touch anything and it's yours.
// What there is to film, and in what light, is the tape's business (tapes/*/tape.js).
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  ease = (cur, to, rate, dt) => to + (cur - to) * Math.exp(-rate * dt),
  wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  h = (n) => {
    const s = Math.sin(n * 127.1) * 43758.5453
    return s - Math.floor(s)
  }
export const noise = (t, s) => {
  const i = Math.floor(t),
    f = t - i,
    u = f * f * (3 - 2 * f)
  return (h(i + s * 31.7) * (1 - u) + h(i + 1 + s * 31.7) * u) * 2 - 1
}
export const WAIT = 20 // seconds without a touch, and it films by itself again
const PACE = 1.15, // metres a second
  UP = 1.36, // how far one can look up and down
  TALL = [0.32, 2.12], // how low and how high the camera can be held
  OVER = 0.1, // how far it can be held over the edge of what one stands at
  LENS = 0.12, // how close it gets to a wall
  WALLS = [[-2.49, -0.02, -2.47], [2.75, 3.24, 4.6]]

export class Sim {
  // tape: the scene; people: who can be in it, by name, each a Cook; words: the lines (talk.js); light, room: what it is lit by and what it stands in;
  // things: what opens and what is loose in it; you: the free hand of whoever holds the camera
  constructor(tape, people, words, light, room, things, you) {
    Object.assign(this, { tape, people, light, room, things, you })
    this.scene = { who: Object.keys(people)[0], time: tape.times?.[0] } // whom one talks to, and when
    this.who = people[this.scene.who]
    this.t = 0
    this.dt = 1 / 60
    this.input = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, zoom: 0, frame: false, run: false, drop: false }
    this.turn = [0, 0]
    this.auto = true
    this.asks = true // nobody there to ask: then it does
    this.asking = 0
    this.idle = 99
    this.calm = 1 // how much the hands shake, 1 is a person's
    this.follow = false // keep whoever it is in the picture while one walks
    this.fov = this.zoom = 45
    this.focus = 1.1
    this.lens = 0.001
    this.torch = tape.lit || 0 // the camera's own lamp
    this.moods = Object.fromEntries(Object.entries(tape.feels || {}).flatMap(([mood, l]) => l.split(' ').map((k) => [k, mood])))
    this.masks = { ...tape.masks } // whose face is hidden
    this.lit = 0
    this.lamps = 0 // which of the tape's lights are on
    this.mix = null
    this.bits = 0 // what it is made of: 1 the cook in beads, 2 the room as nothing but its light, or in beads as well
    this.shown = 0
    this.events = []
    this.tan = (fov) => [Math.tan((fov * Math.PI) / 360), Math.tan((fov * Math.PI) / 360) * 0.75]
    for (const who of Object.values(people)) who.sound = (what, k = 1) => this.events.push('do:' + what + ':' + k)
    things.event = (what, k = 1, at = null) => this.happens(what, k, at)
    things.lamps = tape.sources
    things.hot = tape.hob && [tape.hob[0], tape.hob[2], 0.15]
    things.hob = tape.hob
    this.uses = new Uses(this)
    this.talk = new Talk(tape, words, {
      busy: () => this.who.doing('act') || this.who.walking,
      said: (line) => {
        this.events.push('said:' + line)
        const mood = this.moods[line]
        if (mood) this.who.face?.be(mood, words[line][1] + 0.9)
      },
      does: (o) => this.does(o),
    })
    this.cut()
  }
  does(o) {
    const { who, tape } = this
    if (o.act) this.act(o.act)
    if ('look' in o) who.sees = o.look
    if (o.shrug) who.shrug()
    if (o.walk) who.walk(...o.walk)
    if (o.cut) this.cut(0, o.cut)
    if ('lamps' in o) this.switch(o.lamps)
    if (o.now) tape.now[o.now](this)
  }
  // which way the camera looks
  get ahead() {
    return [Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)]
  }
  // something opens, falls, breaks: it can be heard, and whoever is there may have a word to say about it
  happens(what, k, at) {
    const p = at ? [at.x ?? at[0], at.y ?? at[1], at.z ?? at[2]].map((v) => v.toFixed(2)).join(',') : ''
    this.events.push('at:' + what + '|' + (+k).toFixed(2) + '|' + p)
    if (/^(hits|broken):/.test(what)) this.tell(what)
    // whoever throws things about hears of it as soon as they have landed
    if (what === 'throw') this.flew = k > 0.35 ? this.t : -99
    if (/^knock/.test(what) && this.t - (this.flew ?? -99) < 3) { this.flew = -99; this.tell('throw') }
    if (/^hits/.test(what)) { this.who.face?.be('startled', 0.9); this.who.flinch = Math.min(1, 0.4 + k * 0.2); if (!this.who.doing('act')) this.glance = { at: null, until: this.t + 2.5 } }
    this.tape.happens?.(this, what, k, p && at)
  }
  // tape.notes: what the cook says about what one does, each once, and not all at the same time
  tell(what) {
    if (this.auto) return
    const { notes } = this.tape, N = (typeof notes === 'function' ? notes(this) : notes) || {}, kind = what.replace(/\d+$/, ''), list = N[what] || N[kind] || N[what.split(':')[0]]
    if (!list || this.t - (this.told ?? -99) < (/^(hits|broken)/.test(what) ? 2.5 : 7)) return
    const line = list.find((l) => !this.heard.has(l))
    if (!line || !this.talk.note(line)) return
    this.heard.add(line)
    this.told = this.t
    // and looks up to see what is going on
    this.glance = { at: null, until: this.t + 3.5 }
  }
  // what is in one's hand goes to whoever is being filmed
  give() {
    const o = this.you.mine, { tape, who, talk } = this, given = typeof tape.given === 'function' ? tape.given(this) : tape.given
    if (!o || !tape.acts.takes) return
    this.idle = 0
    this.act('takes', o)
    const kind = o.kind, line = given?.[kind] || given?.[o.snd] || given?.any
    const pick = Array.isArray(line) ? line.find((l) => !this.heard.has(l)) ?? line[line.length - 1] : line
    if (pick) { this.heard.add(pick); talk.note(pick, 0.5) }
  }
  // one of the things the cook can do; afterwards everyday work goes on by itself
  act(name, o) {
    const { who, tape } = this, sim = this
    if (who.doing('act')) return false
    who.run((function* () { yield* tape.acts[name](who, sim, o); if (!who.stay) { who.sees = null; who.run(tape.acts.idle(who), 'idle') } })(), 'act')
    who.stop('idle')
    this.lastAct = this.t
    return true
  }
  // the switch by the door
  bulb() {
    this.tape.bulb(this)
    this.tell('lamps')
  }
  switch(to = (this.lamps + 1) % (this.tape.round ?? this.tape.lights.length)) {
    if (to === this.lamps) return
    this.lamps = to
    this.events.push('lamps')
  }
  // from the top. to: with somebody else, or at another time
  cut(shot = 0, to = {}) {
    Object.assign(this.scene, to)
    this.who = this.people[this.scene.who]
    const { who, tape, things, you } = this
    this.path = null
    this.late = 0
    if (this.room.level) this.room.level = 0
    things.reset()
    you.start()
    this.heard ||= new Set()
    this.pack = null
    who.start(tape.at, tape.heading)
    who.sees = null
    Object.assign(who, { sizzle: 1, smoke: 0, pour: 0, fire: 0, beating: 0, waving: 0, stay: false })
    tape.setup(who)
    who.run(tape.acts.idle(who), 'idle')
    this.lamps = 0
    this.look = tape.film?.(this.scene) || tape.look
    this.state = tape.fresh(this)
    this.eye = [...tape.eye]
    this.yaw = this.pitch = 0
    for (let i = 0; i < 150; i++) { this.t += 1 / 60; who.step(1 / 60, tape.eye); tape.step(this, 1 / 60) }
    things.fresh = true
    this.shine()
    things.step(1 / 60, this.weights)
    this.room.cut()
    this.talk.reset(tape.list?.(this))
    this.c = 0
    this.take = (this.take || 0) + 1
    this.jolt = 1
    this.fresh = true
    this.shot = shot
    this.shotT = 0
    this.tour = this.lead = null
    const k = this.frame()
    this.eye = k.eye
    this.v = [0, 0, 0]
    this.zoom = k.fov
    this.aim(k.at, 1e9, 1)
    this.vy = this.vp = this.ty = this.tp = 0
    this.mix = null
    this.events.push('cut')
  }
  // one of the tape's walks: it leads the camera (lead: where to, what at, how wide), opens things, takes them
  walk(name) {
    this.tour = this.tape.tours[name](this)
  }
  *to(eye, at, s, fov = 45, rate) {
    this.lead = { eye, at: typeof at === 'function' ? at() : at, fov, rate }
    for (let c = 0; c < s; ) { c += yield; if (typeof at === 'function') this.lead.at = at() }
  }
  // Up onto something, or down again: along a few points in so many seconds. One can look about meanwhile. level: which floor that leads to
  climb(points, level, s) {
    const E = this.eye, P = [[...E], ...points], L = P.slice(1).map((p, i) => Math.hypot(p[0] - P[i][0], p[1] - P[i][1], p[2] - P[i][2])), all = L.reduce((a, b) => a + b, 0)
    this.hand(!this.auto)
    this.path = (function* (sim) {
      for (let t = 0; t < s; ) {
        t += yield
        const k = clamp(t / s, 0, 1), was = [...E]
        let r = (k * k * (3 - 2 * k) * 0.6 + k * 0.4) * all, i = 0
        while (i < L.length - 1 && r > L[i]) r -= L[i++]
        const q = clamp(r / L[i], 0, 1)
        for (let j = 0; j < 3; j++) E[j] = P[i][j] + (P[i + 1][j] - P[i][j]) * q
        // hand over hand
        E[1] += 0.012 * Math.sin(k * all * 7.5)
        sim.moved = 0.5 * Math.hypot(E[0] - was[0], E[1] - was[1], E[2] - was[2]) * 60
        if (t >= s) sim.room.level = level
      }
      sim.moved = sim.late = 0
      sim.v = [0, 0, 0]
    })(this)
  }
  *rides() {
    while (this.path) yield
  }
  // where the camera would be for the shot it is in
  frame() {
    const { who, tape } = this, A = tape.area, own = this.lead || tape.watch?.(this)
    if (own) return own
    if (tape.frame) return tape.frame(this)
    const s = tape.shots[this.shot % tape.shots.length], c = who.joint(9), T = this.shotT, tall = clamp(1 - this.tan(45)[0] / this.tan(45)[1], 0, 1), fov = s.fov * (1 - 0.16 * tall)
    const eye = [clamp(s.eye[0] + (s.move?.[0] || 0) * T, ...A.x), clamp(s.eye[1] + (s.move?.[1] || 0) * T, ...A.y), clamp(s.eye[2] + (s.move?.[2] || 0) * T, ...A.z)]
    let at = s.on === 'face' ? who.skull(0, 0.02, 0.05) : s.on === 'hands' ? tape.hands(this) : [c[0] + s.at[0], c[1] + s.at[1], c[2] + s.at[2]]
    if (s.on === 'face') at = [at[0] + s.at[0], at[1] + s.at[1], at[2] + s.at[2]]
    if (s.on !== 'hands') {
      // however wide and low the picture is, there is some air above the head
      const r = Math.hypot(at[0] - eye[0], at[2] - eye[2]), hair = who.skull(0, 0.2, 0)[1]
      at[1] = Math.max(at[1] - 0.10 * tall, hair - 0.8 * r * this.tan(fov)[1])
    }
    return { eye, at, fov }
  }
  // the face that is to be hidden, and how big it is
  face() {
    return this.tape.face?.(this)
  }
  // is the way from there to a lamp free? K: where that is, or which way the sun is
  sight(at, K) {
    return seen(this.room.solid, at, K, null, null, this.room.meta.sun)
  }
  aim(at, rate, dt) {
    const d = [at[0] - this.eye[0], at[1] - this.eye[1], at[2] - this.eye[2]],
      yaw = Math.atan2(d[0], -d[2]),
      pitch = Math.atan2(d[1], Math.hypot(d[0], d[2]))
    if (rate > 1e6) {
      this.yaw = yaw
      this.pitch = pitch
      return
    }
    // a person's arms: gets there a little late and settles
    this.vy += (wrap(yaw - this.yaw) * 34 * rate - this.vy * 9.6) * dt
    this.vp += ((pitch - this.pitch) * 34 * rate - this.vp * 9.6) * dt
    this.yaw += this.vy * dt
    this.pitch += this.vp * dt
  }
  // is somebody at the controls right now?
  get busy() {
    const I = this.input
    return !!(I.x || I.y || I.z || I.yaw || I.pitch || I.zoom || I.frame || I.drop || this.turn[0] || this.turn[1])
  }
  // the camera is taken out of its own hands, or given back
  hand(yours) {
    if (this.auto !== yours) return
    this.auto = !yours
    this.idle = 0
    if (yours) this.vy = this.vp = this.ty = this.tp = 0
    else {
      this.shotT = 99
      if (this.you.mine) this.you.do(this.you.throw(0))
      // nobody left up there with it: the tape goes on from where it began
      if (this.room.level || this.path) this.cut()
    }
  }
  step(dt) {
    const { talk, tape } = this
    let { who } = this
    this.dt = dt
    this.t += dt
    this.c += dt
    this.prev = this.cur
    if (this.busy) {
      this.idle = 0
      this.hand(true)
    } else this.idle += dt
    const was = talk.busy
    talk.step(dt)
    who = this.who // it may be somebody else by now
    if (this.asks && this.auto && !this.tour && !talk.busy && !who.doing('act') && talk.rest > (talk.asked.size && this.c > 6 ? 2.6 : 2.2)) {
      // after every third question a walk through the place, to show that there is one
      const tours = tape.rounds?.(this) || Object.keys(tape.tours || {})
      if (tours.length && ++this.asking % 4 === 0) this.walk(tours[(this.asking / 4 - 1) % tours.length])
      else talk.ask()
    }
    if (this.tour) { if (!this.auto) this.tour = this.lead = null; else if (this.tour.next(dt).done) { this.tour = this.lead = null; this.shotT = 99 } }
    this.bits += clamp(this.shown - this.bits, -2.4 * dt, 1.5 * dt)
    who.bits[0] = Math.min(1, this.bits)
    who.bits[1] = clamp(this.bits - 1, 0, 1) // and the place too, where that is made of the same
    // where the cook looks: at the work, at whoever films while talking or being talked to, and now and then up from it anyway
    const work = who.sees ?? (this.glance?.until > this.t ? null : talk.line && talk.line[0] !== 'q' ? null : who.doing('act') ? null : !talk.busy && noise(this.t * 0.23, 90) < 0.32 ? tape.rest : null)
    who.mind = typeof work === 'string' ? tape.places[work](who) : null
    who.glare = this.glare()
    who.step(dt, this.eye || tape.eye, talk.voice, talk.lips)
    tape.step(this, dt)
    this.uses.wind(!this.auto && this.input.drop, dt)
    this.lit = ease(this.lit, this.torch, this.torch ? 9 : 26, dt)
    if (this.path && this.path.next(dt).done) this.path = null
    if (this.auto && this.path) this.aim(this.lead?.at || this.frame().at, 0.55, dt)
    else if (this.auto) {
      this.shotT += dt
      const s = tape.shots[this.shot % tape.shots.length]
      // another angle now and then, and never in the middle of being asked something
      if (this.shotT > (s.long || 6.6) + 2.2 * h(this.shot + this.take * 7) && (!was || talk.line?.[0] !== 'q') && !tape.watch?.(this)) {
        this.shot++
        this.shotT = 0
      }
      const k = this.frame(), way = this.room?.floor.way([this.eye[0], this.eye[2]], [k.eye[0], k.eye[2]], 0.16), to = way ? [way[0], k.eye[1], way[1]] : k.eye
      to[1] += this.room.ground(this.eye[0], this.eye[2])
      for (let i = 0; i < 3; i++) {
        this.v[i] += ((to[i] - this.eye[i]) * 2.4 - this.v[i] * 3.0) * dt
        this.v[i] = clamp(this.v[i], -0.85, 0.85)
        this.eye[i] += this.v[i] * dt
      }
      if (way) this.fit()
      this.aim(k.at, k.rate || 0.55, dt)
      this.vz = ease(this.vz || 0, clamp(Math.log(this.zoom / k.fov) * 2.2, -0.8, 0.8), 4, dt)
      this.zoom *= Math.exp(-this.vz * dt)
      this.mx = this.mz = this.my = 0
    } else this.drive(dt)
    this.pitch = clamp(this.pitch, -UP, UP)
    this.turn[0] = this.turn[1] = 0
    this.jolt *= Math.exp(-dt * 4.2)
    this.fov = this.zoom
    // the iris, and a longer lens means a bigger hole
    this.lens = Math.min(0.009, 0.0032 / Math.tan((this.fov * Math.PI) / 360) / 2 / this.look.stop)
    this.autofocus(dt)
    if (!this.you.mine || this.you.busy) this.peek = false
    this.you.close = !this.auto && this.you.mine && (this.input.look || this.peek) ? 1 : 0
    this.you.step(dt, this)
    this.shine()
    this.things.step(dt, this.weights, this.limbs)
    this.uses.step(dt)
    const walk = Math.min(1.5, (this.moved || 0) / PACE),
      a = this.calm * (0.62 + (0.38 * this.fov) / 45),
      t = this.t,
      S = this.calm * walk, // every step goes through the arms into the picture
      f = t * 11.4,
      q = tape.shake?.(this) || 0
    this.strides = (this.strides || 0) + walk * dt * 1.81
    this.cur = {
      a: [
        this.yaw + a * (0.012 * noise(t * 0.45, 1) + 0.0075 * noise(t * 1.5, 2) + 0.0028 * noise(t * 5.5, 3) + 0.0008 * noise(t * 13, 4)) + S * 0.005 * Math.sin(f * 0.5) + q * noise(t * 23, 31),
        this.pitch + a * (0.01 * noise(t * 0.5, 6) + 0.0055 * noise(t * 1.8, 7) + 0.0024 * noise(t * 6.5, 8) + 0.0009 * noise(t * 15, 9)) + S * 0.007 * Math.sin(f) + q * noise(t * 26, 32),
        a * (0.014 * noise(t * 0.33, 11) + 0.004 * noise(t * 1.9, 12)) + S * 0.004 * Math.sin(f * 0.5 + 0.8),
        this.eye[0] + this.calm * (0.007 * noise(t * 0.5, 14) + 0.002 * noise(t * 2.1, 24)),
        this.eye[1] + this.calm * (0.005 * noise(t * 0.6, 16) + 0.0018 * noise(t * 2.4, 26)) + S * 0.012 * Math.sin(f + 0.5) + q * 0.6 * noise(t * 29, 33),
        this.eye[2] + this.calm * 0.007 * noise(t * 0.4, 18),
      ],
    }
    if (this.fresh || !this.prev) this.prev = this.cur
    this.fresh = false
  }
  // how much a lamp shines into the face of whoever is being filmed, once it is dark enough for that to matter: the one on the camera, or a torch
  glare() {
    if (!this.eye || (this.tape.day && this.scene.time !== 'night')) return 0
    const h = this.who.skull(0, 0.02, 0.09), off = (p) => h.map((v, i) => v - p[i]), near = (v) => clamp(1.9 - Math.hypot(...v) / 1.5, 0, 1), b = this.beam
    if (!b) return this.lit * near(off(this.eye))
    const v = off(b.at)
    return b.power > 0 && v[0] * b.dir[0] + v[1] * b.dir[1] + v[2] * b.dir[2] > 0.95 * Math.hypot(...v) ? near(v) : 0
  }
  // all the light of this moment, for the shaders
  shine() {
    const { light: T, room, tape, who, things } = this, J = room.meta, E = this.eye
    const w = (this.weights = tape.shine(this, T, J)) // how much of each baked light there is, in its colour; what moves is set by the tape itself
    w.forEach((v, i) => T.set(24 + i, v[0], v[1], v[2], i ? 0 : this.glows ?? (this.beam ? this.beam.power * 90 : 0)))
    // the television takes its colour from what is on; here that is a grey
    const tv = J.lights.indexOf('tv')
    if (tv >= 0) w[tv] = w[tv].map((x) => x * 0.2)
    room.around(T, w, who, tape, things.glow)
    T.set(10, ...E, 0)
    T.set(11, ...J.envAt, 8)
    // the walls that reflections reach to
    const [from, to] = J.walls || WALLS
    T.set(12, ...from, 0)
    T.set(13, ...to, 0)
    T.set(14, clamp(this.bits - 1, 0, 1), this.state.soot || 0, tape.wide || 0, 0)
    // doors: how far they are open, what is behind them, and the shadow of the big ones
    const wide = []
    J.slots.forEach((n, i) => {
      const g = things.gap(n)
      T.open(i, g)
      if (room.inside[n]) room.inside[n].visible = g > 0
      const d = things.doors[n]
      if (g > 0.1 && d && d.kind !== 'slide') { const [lo, hi] = d.boxes[0], s = hi.map((v, k) => (v - lo[k]) / 2); if (s[0] * s[1] + s[1] * s[2] + s[0] * s[2] > 0.05) wide.push([d, lo, s]) }
    })
    for (let i = 0; i < 8; i++) {
      const p = wide[i]
      if (!p) { T.set(i * 3 + 1, 0, 0, 0, 0, 12); continue }
      const [d, lo, s] = p, e = d.M.elements, mid = new THREE.Vector3(lo[0] + s[0], lo[1] + s[1], lo[2] + s[2]).applyMatrix4(d.M), [a, b] = [0, 1, 2].sort((x, y) => s[y] - s[x])
      T.set(i * 3, mid.x, mid.y, mid.z, 0, 12)
      T.set(i * 3 + 1, e[a * 4] * s[a], e[a * 4 + 1] * s[a], e[a * 4 + 2] * s[a], 1, 12)
      T.set(i * 3 + 2, e[b * 4] * s[b], e[b * 4 + 1] * s[b], e[b * 4 + 2] * s[b], 0, 12)
    }
    const l = this.look.lamp || tape.torch, beam = this.beam // the camera's lamp, or a torch in the hand
    if (beam) {
      T.set(6, ...beam.at, beam.power)
      T.set(7, ...beam.dir, beam.cone)
      T.set(8, ...beam.color, 0)
    } else if (l && this.lit > 0.01) {
      const M = this.cur ? this.pose(0) : new THREE.Matrix4(), p = new THREE.Vector3(...l.at).applyMatrix4(M), d = new THREE.Vector3(...l.aim).normalize().transformDirection(M)
      T.set(6, p.x, p.y, p.z, l.power * this.lit)
      T.set(7, d.x, d.y, d.z, l.cone)
      T.set(8, ...l.color, 0)
    } else T.set(6, 0, 0, 0, 0)
    // and what stands in its way: arms and legs, the pan, whatever is held or on its way down
    const lo = [9, 9, 9], hi = [-9, -9, -9], limbs = (this.limbs = []), rod = (i, a, b, r) => {
      if (i >= 30) return
      T.rod(i, a, b, r)
      for (const p of [a, b]) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k] - r); hi[k] = Math.max(hi[k], p[k] + r) }
    }
    let n = who.rods((i, a, b, r) => { limbs.push([a, b, r]); rod(i, a, b, r) })
    for (const [a, b, r] of tape.rods(who)) rod(n++, a, b, r)
    n = this.you.rods(rod, n)
    for (const k in things.list) { const o = things.list[k]; if (o.can && !o.gone && (o.held || o.awake)) for (const [a, b, r] of things.shadow(o)) rod(n++, a, b, r) }
    T.set(20, (lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2)
    while (n < 30) T.rod(n++, [0, 0, 0], [0, 0, 0], 0)
    // the hand is in the light of where it is
    const h = this.you.hands[0].at.elements, at = [h[12], h[13], h[14]], sh = (this.handLit ||= new Float32Array(27)).fill(0)
    if (this.you.hands[0].w > 0.01) { things.glow.at(at, w, 1, sh); room.lit(J.names.length - 1, sh, 1, -9, 1, 0, [1, 1, 1]) }
    T.done()
  }
  // there is room for whoever holds it on the floor, and for the camera wherever it is held
  fit() {
    const E = this.eye, { floor, solid } = this.room, p = [E[0], E[2]], people = [[...this.who.at, 0.2 + LENS + OVER * 2]]
    for (let i = 0; i < 3; i++) {
      p[0] = E[0]
      p[1] = E[2]
      floor.fit(p, -OVER, people)
      E[0] = p[0]
      E[2] = p[1]
      if (!solid.clear(E, LENS)) break
    }
  }
  // is whoever it is somewhere in the picture?
  get inside() {
    const f = this.who.joint(9), d = [f[0] - this.eye[0], f[2] - this.eye[2]]
    return Math.abs(wrap(Math.atan2(d[0], -d[1]) - this.yaw)) < Math.atan(this.tan(this.fov)[0]) * 1.1
  }
  // yours
  drive(dt) {
    const I = this.input,
      c = Math.cos(this.yaw),
      s = Math.sin(this.yaw),
      v = PACE * (I.run ? 1.8 : 1) * dt
    this.mx = ease(this.mx || 0, I.x, 9, dt)
    this.mz = ease(this.mz || 0, I.z, 9, dt)
    this.my = ease(this.my || 0, I.y, 9, dt)
    const was = [this.eye[0], this.eye[2]], y = this.room?.ground(...was) || 0
    if (!this.path) {
      this.eye[0] += (this.mx * c + this.mz * s) * v
      this.eye[2] += (this.mx * s - this.mz * c) * v
      this.fit()
      // over a kerb or a rail it goes up and down with whoever carries it, a little late
      const now = this.room.ground(this.eye[0], this.eye[2]), late = this.late || 0, tall = clamp(this.eye[1] - y + late + this.my * PACE * 0.6 * dt, ...TALL)
      this.late = (late + now - y) * Math.exp(-9 * dt)
      this.eye[1] = now + tall - this.late
      this.moved = Math.hypot(this.eye[0] - was[0], this.eye[2] - was[1]) / dt
    }
    const g = this.zoom / 45,
      hands = I.yaw || I.pitch || this.turn[0] || this.turn[1] || Math.abs(this.ty) > 0.002 || Math.abs(this.tp) > 0.002
    this.still = hands ? 0 : (this.still || 0) + dt
    // held on them: while the button is down, or while one walks and the other hand has nothing to say about it
    if (this.you.close) {
      const y = this.you
      y.spin[0] += I.yaw * 2.6 * dt + this.turn[0] * 1.6
      y.spin[1] = clamp(y.spin[1] - I.pitch * 2.0 * dt - this.turn[1] * 1.6, -1.5, 1.5)
      this.vy = this.vp = this.ty = this.tp = 0
    } else if (I.frame || (this.follow && this.still > 0.25 && Math.hypot(I.x, I.z) > 0.05 && this.inside && !this.you.mine)) {
      const f = this.who.joint(9),
        up = this.zoom < 32 ? 0.16 : -0.02
      this.aim([f[0], f[1] + up, f[2]], I.frame ? 1 : 0.45, dt)
      this.ty = this.tp = 0
    } else {
      this.vy = ease(this.vy, I.yaw * 1.55 * g, 11, dt)
      this.vp = ease(this.vp, I.pitch * 1.15 * g, 11, dt)
      this.ty += this.turn[0] * g
      this.tp += this.turn[1] * g
      const e = 1 - Math.exp(-22 * dt),
        a = this.ty * e,
        b = this.tp * e
      this.ty -= a
      this.tp -= b
      this.yaw += this.vy * dt + a
      this.pitch += this.vp * dt + b
    }
    this.vz = ease(this.vz || 0, I.zoom, 8, dt)
    this.zoom = clamp(this.zoom * Math.exp(-this.vz * 1.15 * dt), 11, 45)
  }
  zoomBy(k) {
    this.hand(true)
    this.idle = 0
    this.zoom = clamp(this.zoom / k, 11, 45)
  }
  // hunts for a moment whenever the picture changes a lot, and otherwise sits on what is in the middle
  autofocus(dt) {
    const want = this.range(),
      moved = Math.abs(this.vy || 0) + Math.abs(this.vp || 0) + Math.abs(want - (this.want ?? want)) * 6
    this.want = ease(this.want ?? want, want, 2.5, dt)
    this.hunt = Math.max(0, (this.hunt ?? 0.5) - dt)
    if (this.fresh) this.hunt = 0.75
    else if (moved > 0.5 && this.hunt === 0 && this.t - (this.lastHunt || -9) > 3.2) {
      this.hunt = 0.8
      this.lastHunt = this.t
    }
    const k = this.hunt
    this.focus = clamp(ease(this.focus, this.want * (1 + 0.42 * Math.sin(k * 9.5) * k), 7, dt), 0.18, 9)
  }
  // how far away the nearest thing in the middle of the picture is
  range() {
    const d = [Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)], half = this.fov * 0.0058
    if (this.you.mine && this.you.near > 0.5) return Math.max(0.2, this.you.mine.middle().distanceTo(new THREE.Vector3(...this.eye)))
    let r = this.room.solid.ray(this.eye, d, 9)?.t ?? 9
    for (const [p, size] of [[this.who.skull(0, 0.03, 0.08), 0.14], [this.who.joint(9), 0.2], [this.who.joint(3), 0.2], ...this.tape.sharp(this)]) {
      const v = [p[0] - this.eye[0], p[1] - this.eye[1], p[2] - this.eye[2]], along = v[0] * d[0] + v[1] * d[1] + v[2] * d[2], off = Math.sqrt(Math.max(0, v[0] ** 2 + v[1] ** 2 + v[2] ** 2 - along * along))
      if (along > 0.2 && along < r && off < size + along * half * 0.35) r = along
    }
    return r
  }
  // where the camera was at one instant while the shutter was open: k = -1 is a picture ago, 0 is now
  pose(k) {
    const w = 1 + k,
      a = this.prev.a,
      A = this.cur.a.map((v, i) => a[i] + (v - a[i]) * w)
    return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(A[1], -A[0], A[2], 'YXZ')).setPosition(A[3], A[4], A[5])
  }
  // what the sorter needs to know
  view() {
    const e = this.pose(0).elements,
      [x, y] = this.tan(this.fov),
      // whoever swings round quickly is shown what was sorted a moment ago: then a little more than the picture has to be there
      a = this.prev && this.cur ? this.cur.a.map((v, i) => Math.abs(i ? v - this.prev.a[i] : wrap(v - this.prev.a[0]))) : [0, 0],
      wide = (k, by) => Math.tan(Math.min(1.45, Math.atan(k) + 0.05 + Math.min(0.7, by * 3.5)))
    return [e[12], e[13], e[14], e[0], e[1], e[2], e[4], e[5], e[6], -e[8], -e[9], -e[10], wide(x, a[0]), wide(y, a[1])]
  }
}
