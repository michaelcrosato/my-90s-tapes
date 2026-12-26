import * as THREE from 'three/webgpu'
import { Talk } from './talk.js'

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
export const WAIT = 10 // seconds without a touch, and it films by itself again

export class Sim {
  // tape: the scene; who: a Cook; words: the lines (talk.js); light, room: what it is lit by and what it stands in
  constructor(tape, who, words, light, room) {
    Object.assign(this, { tape, who, light: light, room })
    this.t = 0
    this.dt = 1 / 60
    this.input = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, zoom: 0, frame: false }
    this.turn = [0, 0]
    this.auto = true
    this.asks = true // nobody there to ask: then it does
    this.idle = 99
    this.calm = 1 // how much the hands shake, 1 is a person's
    this.follow = false // keep whoever it is in the picture while one walks
    this.fov = this.zoom = 45
    this.focus = 1.1
    this.lens = 0.001
    this.torch = 0 // the camera's own lamp
    this.lit = 0
    this.lamps = 0 // which of the tape's lights are on
    this.mix = null
    this.bits = 0 // what it is made of: 1 the cook in beads, 2 the room as nothing but its light
    this.shown = 0
    this.events = []
    this.tan = (fov) => [Math.tan((fov * Math.PI) / 360), Math.tan((fov * Math.PI) / 360) * 0.75]
    who.sound = (what, k = 1) => this.events.push('do:' + what + ':' + k)
    this.talk = new Talk(tape, words, {
      busy: () => who.doing('act'),
      said: (line) => this.events.push('said:' + line),
      does: (o) => this.does(o),
    })
    this.cut()
  }
  does(o) {
    const { who, tape } = this
    if (o.act) this.act(o.act)
    if ('look' in o) who.sees = o.look
    if (o.shrug) who.shrug()
    if ('lamps' in o) this.switch(o.lamps)
    if (o.now) tape.now[o.now](this)
  }
  // one of the things the cook can do; afterwards everyday work goes on by itself
  act(name) {
    const { who, tape } = this
    if (who.doing('act')) return false
    who.run((function* () { yield* tape.acts[name](who); if (!who.stay) { who.sees = null; who.run(tape.acts.idle(who), 'idle') } })(), 'act')
    who.stop('idle')
    this.lastAct = this.t
    return true
  }
  switch(to = (this.lamps + 1) % this.tape.lights.length) {
    if (to === this.lamps) return
    this.lamps = to
    this.events.push('lamps')
  }
  // from the top
  cut(shot = 0) {
    const { who, tape } = this
    who.start(tape.at, tape.heading)
    who.sees = null
    Object.assign(who, { sizzle: 1, smoke: 0, pour: 0, fire: 0, beating: 0, waving: 0, stay: false })
    tape.setup(who)
    who.run(tape.acts.idle(who), 'idle')
    this.lamps = 0
    this.look = tape.look
    this.state = tape.fresh()
    for (let i = 0; i < 150; i++) { this.t += 1 / 60; who.step(1 / 60, [tape.eye[0], tape.eye[1], tape.eye[2]]); tape.step(this, 1 / 60) }
    this.room?.cut()
    this.talk.reset()
    this.c = 0
    this.take = (this.take || 0) + 1
    this.jolt = 1
    this.fresh = true
    this.shot = shot
    this.shotT = 0
    const k = this.frame()
    this.eye = k.eye
    this.v = [0, 0, 0]
    this.zoom = k.fov
    this.aim(k.at, 1e9, 1)
    this.vy = this.vp = this.ty = this.tp = 0
    this.mix = null
    this.events.push('cut')
  }
  // where the camera would be for the shot it is in
  frame() {
    const { who, tape } = this, A = tape.area, own = tape.watch?.(this)
    if (own) return own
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
    return !!(I.x || I.y || I.z || I.yaw || I.pitch || I.zoom || I.frame || this.turn[0] || this.turn[1])
  }
  // the camera is taken out of its own hands, or given back
  hand(yours) {
    if (this.auto !== yours) return
    this.auto = !yours
    this.idle = 0
    if (yours) this.vy = this.vp = this.ty = this.tp = 0
    else this.shotT = 99
  }
  step(dt) {
    const { talk, who, tape } = this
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
    if (this.asks && this.auto && !talk.busy && !who.doing('act') && talk.rest > (talk.asked.size && this.c > 6 ? 2.6 : 2.2)) talk.ask()
    this.bits += clamp(this.shown - this.bits, -2.4 * dt, 1.5 * dt)
    who.bits[0] = Math.min(1, this.bits)
    // where the cook looks: at the work, at whoever films while talking or being talked to, and now and then up from it anyway
    const work = who.sees ?? (talk.line && talk.line[0] !== 'q' ? null : who.doing('act') ? null : !talk.busy && noise(this.t * 0.23, 90) < 0.32 ? tape.rest : null)
    who.mind = typeof work === 'string' ? tape.places[work](who) : null
    who.step(dt, this.eye || tape.eye, talk.voice)
    tape.step(this, dt)
    this.lit = ease(this.lit, this.torch, this.torch ? 9 : 26, dt)
    if (this.auto) {
      this.shotT += dt
      const s = tape.shots[this.shot % tape.shots.length]
      // another angle now and then, and never in the middle of being asked something
      if (this.shotT > (s.long || 6.6) + 2.2 * h(this.shot + this.take * 7) && (!was || talk.line?.[0] !== 'q') && !tape.watch?.(this)) {
        this.shot++
        this.shotT = 0
      }
      const k = this.frame()
      for (let i = 0; i < 3; i++) {
        this.v[i] += ((k.eye[i] - this.eye[i]) * 2.4 - this.v[i] * 3.0) * dt
        this.v[i] = clamp(this.v[i], -0.85, 0.85)
        this.eye[i] += this.v[i] * dt
      }
      this.aim(k.at, k.rate || 0.55, dt)
      this.vz = ease(this.vz || 0, clamp(Math.log(this.zoom / k.fov) * 2.2, -0.8, 0.8), 4, dt)
      this.zoom *= Math.exp(-this.vz * dt)
      this.mx = this.mz = this.my = 0
    } else this.drive(dt)
    const A = tape.area
    this.yaw = A.ahead + clamp(wrap(this.yaw - A.ahead), -A.yaw, A.yaw)
    this.pitch = clamp(this.pitch, ...A.pitch)
    this.turn[0] = this.turn[1] = 0
    this.jolt *= Math.exp(-dt * 4.2)
    this.fov = this.zoom
    // the iris, and a longer lens means a bigger hole
    this.lens = Math.min(0.009, 0.0032 / Math.tan((this.fov * Math.PI) / 360) / 2 / this.look.stop)
    this.autofocus(dt)
    this.shine()
    const walk = Math.hypot(this.mx || 0, this.mz || 0),
      a = this.calm * (0.62 + (0.38 * this.fov) / 45),
      t = this.t,
      S = this.calm * walk, // every step goes through the arms into the picture
      f = t * 11.4
    this.strides = (this.strides || 0) + walk * dt * 1.81
    this.cur = {
      a: [
        this.yaw + a * (0.012 * noise(t * 0.45, 1) + 0.0075 * noise(t * 1.5, 2) + 0.0028 * noise(t * 5.5, 3) + 0.0008 * noise(t * 13, 4)) + S * 0.005 * Math.sin(f * 0.5),
        this.pitch + a * (0.01 * noise(t * 0.5, 6) + 0.0055 * noise(t * 1.8, 7) + 0.0024 * noise(t * 6.5, 8) + 0.0009 * noise(t * 15, 9)) + S * 0.007 * Math.sin(f),
        a * (0.014 * noise(t * 0.33, 11) + 0.004 * noise(t * 1.9, 12)) + S * 0.004 * Math.sin(f * 0.5 + 0.8),
        this.eye[0] + this.calm * (0.007 * noise(t * 0.5, 14) + 0.002 * noise(t * 2.1, 24)),
        this.eye[1] + this.calm * (0.005 * noise(t * 0.6, 16) + 0.0018 * noise(t * 2.4, 26)) + S * 0.012 * Math.sin(f + 0.5),
        this.eye[2] + this.calm * 0.007 * noise(t * 0.4, 18),
      ],
    }
    if (this.fresh || !this.prev) this.prev = this.cur
    this.fresh = false
  }
  // all the light of this moment, for the shaders
  shine() {
    const { light: T, room, tape, who } = this, J = room.meta, E = this.eye
    const w = tape.shine(this, T, J) // the baked lights, and those that move
    T.set(9, w[0] || 0, w[1] || 0, w[2] || 0, 0)
    T.around(J.round, tape.shaded ? w.map((v, i) => v * tape.shaded[i]) : w)
    T.set(10, ...E, 0)
    T.set(11, ...J.envAt, 8)
    T.set(12, -2.49, -0.02, -2.47, 0)
    T.set(13, 2.75, 3.24, 4.6, 0)
    T.set(14, clamp(this.bits - 1, 0, 1), this.state.soot || 0, 0, 0)
    const l = tape.torch
    if (l && this.lit > 0.01) {
      const M = this.cur ? this.pose(0) : new THREE.Matrix4(), p = new THREE.Vector3(...l.at).applyMatrix4(M), d = new THREE.Vector3(...l.aim).normalize().transformDirection(M)
      T.set(6, p.x, p.y, p.z, l.power * this.lit)
      T.set(7, d.x, d.y, d.z, l.cone)
      T.set(8, ...l.color, 0)
    } else T.set(6, 0, 0, 0, 0)
    // and what stands in its way: arms and legs, the pan, whatever is held
    const lo = [9, 9, 9], hi = [-9, -9, -9], rod = (i, a, b, r) => {
      T.rod(i, a, b, r)
      for (const p of [a, b]) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k] - r); hi[k] = Math.max(hi[k], p[k] + r) }
    }
    let n = who.rods(rod)
    for (const [a, b, r] of tape.rods(who)) rod(n++, a, b, r)
    T.set(20, (lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2)
    while (n < 30) T.rod(n++, [0, 0, 0], [0, 0, 0], 0)
    T.done()
  }
  // yours
  drive(dt) {
    const I = this.input, A = this.tape.area,
      c = Math.cos(this.yaw),
      s = Math.sin(this.yaw),
      v = 1.1 * dt
    this.mx = ease(this.mx || 0, I.x, 9, dt)
    this.mz = ease(this.mz || 0, I.z, 9, dt)
    this.my = ease(this.my || 0, I.y, 9, dt)
    const was = [this.eye[0], this.eye[2]]
    this.eye[0] = clamp(this.eye[0] + (this.mx * c + this.mz * s) * v, ...A.x)
    this.eye[2] = clamp(this.eye[2] + (this.mx * s - this.mz * c) * v, ...A.z)
    this.eye[1] = clamp(this.eye[1] + this.my * v * 0.6, ...A.y)
    this.moved = Math.hypot(this.eye[0] - was[0], this.eye[2] - was[1]) / dt
    const g = this.zoom / 45,
      hands = I.yaw || I.pitch || this.turn[0] || this.turn[1] || Math.abs(this.ty) > 0.002 || Math.abs(this.tp) > 0.002
    this.still = hands ? 0 : (this.still || 0) + dt
    // held on them: while the button is down, or while one walks and the other hand has nothing to say about it
    if (I.frame || (this.follow && this.still > 0.25 && Math.hypot(I.x, I.z) > 0.05)) {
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
    this.focus = clamp(ease(this.focus, this.want * (1 + 0.42 * Math.sin(k * 9.5) * k), 7, dt), 0.25, 9)
  }
  // how far away the nearest thing in the middle of the picture is
  range() {
    const d = [Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch)], half = this.fov * 0.0058
    let r = this.tape.beyond(this.eye, d)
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
      [x, y] = this.tan(this.fov)
    return [e[12], e[13], e[14], e[0], e[1], e[2], e[4], e[5], e[6], -e[8], -e[9], -e[10], x * 1.12, y * 1.12]
  }
}
