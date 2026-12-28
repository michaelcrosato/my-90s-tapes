import * as THREE from 'three/webgpu'
import { twist } from './limb.js'
import { TWIST, BONES } from './splats.js'

// Somebody you can tell what to do. The shape and the clothes came from one picture; the movements are recorded ones and need no
// changes, because both skeletons rest in the same pose. Mouth, eyes and where they look are worked out here, what the hands do in cook.js.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  ease = (c, t, r, dt) => t + (c - t) * Math.exp(-r * dt),
  wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  sm = (t) => t * t * (3 - 2 * t),
  step01 = (a, b, x) => sm(clamp((x - a) / (b - a), 0, 1))
// the limbs as rods, for shadows, a little thinner than they are so that no dark rim shows round them: from joint, to joint, radius (the head's second end is above the first)
export const LIMBS = [[15, -1, 0.088], [12, 15, 0.052], [9, 12, 0.10], [6, 9, 0.15], [3, 6, 0.155], [0, 3, 0.155], [16, 18, 0.048], [17, 19, 0.048], [18, 20, 0.036], [19, 21, 0.036], [20, 28, 0.03], [21, 43, 0.03], [1, 4, 0.085], [2, 5, 0.085]]
// of somebody who does not stand behind anything one sees those, too: shins and boots
const LEGS = [[4, 7, 0.058], [5, 8, 0.058], [7, 10, 0.045], [8, 11, 0.045]]
const Z = new THREE.Vector3(0, 0, 1), rest = (J, a, b) => new THREE.Vector3(J[b * 3] - J[a * 3], J[b * 3 + 1] - J[a * 3 + 1], J[b * 3 + 2] - J[a * 3 + 2]).normalize()

export class Body {
  // manner: what this one does while talking and while listening, and the second at which each movement gets going
  constructor(d, manner) {
    Object.assign(this, { d, moves: d.moves, m: manner })
    this.table = new Float32Array(BONES * 3 * 3 * 4)
    this.tex = new THREE.DataTexture(this.table, BONES * 3, 3, THREE.RGBAFormat, THREE.FloatType)
    this.tex.magFilter = this.tex.minFilter = THREE.NearestFilter
    this.tex.generateMipmaps = false
    this.cur = new Float32Array(BONES * 12)
    this.prev = new Float32Array(BONES * 12)
    // both arms, and which way their bones run at rest
    this.sleeves = [0, 1].map((k) => ({ up: 16 + k, el: 18 + k, wr: 20 + k, to: TWIST + 5 * k, a: rest(d.J, 16 + k, 18 + k), b: rest(d.J, 18 + k, 20 + k) }))
    this.G = Array.from({ length: 55 }, () => new THREE.Matrix4())
    this.local = Array.from({ length: 55 }, () => new THREE.Quaternion())
    this.q = new Float32Array(220)
    this.hipY = d.J[1] - d.sole
    this.bits = [0, 0] // how far this body, and the place it is in, have come apart into beads
    this.lean = [0, 0, 0] // forward, round, sideways: on top of whatever the movement does
    this.leans = [0, 0, 0]
    this.follow = 0 // how far the chest goes round with the hands
    this.flinch = 0 // something has hit them
    this.floor = -0.02
    this.limbs = manner.walk ? [...LIMBS, ...LEGS] : LIMBS
    this.start()
  }
  start(at = this.at || [0, 0], head = this.home || 0) {
    this.at = [...at]
    this.head = this.home = head
    this.t = 0
    this.look = [0, 0]
    this.eyeline = 1.55
    this.eyes = [0, 0]
    this.mind = null // a point that has all the attention; otherwise it is whoever holds the camera
    this.says = 0 // seconds of talking, or 0
    this.quiet = 9
    this.voice = this.jaw = 0
    this.lid = 0
    this.wink = 1.7
    this.mix = [{ name: this.m.listen[0][0], t: this.m.listen[0][1], w: 1 }]
    this.turn = 0
    this.smile = 0
    this.speed = this.veer = this.steps = 0
    this.plan = []
    this.feet = [0, 0]
    this.fresh = true
  }
  play(name, t = 0) {
    if (this.mix[0].name === name) return
    this.mix.unshift({ name, t, w: 0 })
    if (this.mix.length > 3) this.mix.length = 3
  }
  shrug() {
    this.once = this.m.shrug
  }
  // go somewhere on foot, then turn to the camera and carry on
  walk(x, z) {
    this.plan = [[x, z]]
  }
  get walking() {
    return this.plan.length > 0
  }
  // Whoever is free to turns to whom he talks to once that is too far round, and walks where he is told to. Says how fast he wants to go, 0 to 1
  tread(dt, eye) {
    const to = this.mind || [eye[0] * 0.75, 0, eye[2]]
    let want = Math.atan2(to[0] - this.at[0], to[2] - this.at[1]), go = 0
    if (this.mind) want = this.head + clamp(wrap(want - this.head), -2.2, 2.2) * 0.72 // over the shoulder will do
    if (this.plan.length) {
      const [x, z] = this.plan[0], dx = x - this.at[0], dz = z - this.at[1], r = Math.hypot(dx, dz)
      if (r < 0.12) { this.plan.shift(); this.turn++ }
      else { want = Math.atan2(dx, dz); go = clamp(r * 1.6, 0.35, 1) * clamp(1.25 - Math.abs(wrap(want - this.head)), 0.1, 1) }
    }
    const err = wrap(want - this.head), c = this.moves[this.m.walk], pace = (c.speed * this.hipY) / c.hip
    this.veer = ease(this.veer, go || Math.abs(err) > 0.5 || this.turning ? clamp(err * 2.6, -1.9, 1.9) : 0, 6, dt)
    this.turning = Math.abs(err) > (this.turning ? 0.08 : 0.5)
    this.head += this.veer * dt
    this.speed = ease(this.speed, go * pace, 4.5, dt)
    this.at[0] += Math.sin(this.head) * this.speed * dt
    this.at[1] += Math.cos(this.head) * this.speed * dt
    this.pace = clamp(this.speed / pace, 0.35, 1.15)
    this.floor = this.room?.high(...this.at) ?? 0
    return go
  }
  sample(m, w, out, hips) {
    const c = this.moves[m.name],
      f = (((m.t * 30) % (c.n - 1)) + (c.n - 1)) % (c.n - 1),
      i = Math.floor(f),
      a = f - i,
      A = i * 220,
      B = (i + 1) * 220
    for (let j = 0; j < 220; j += 4) {
      const x = c.q[A + j] * (1 - a) + c.q[B + j] * a,
        y = c.q[A + j + 1] * (1 - a) + c.q[B + j + 1] * a,
        z = c.q[A + j + 2] * (1 - a) + c.q[B + j + 2] * a,
        s = c.q[A + j + 3] * (1 - a) + c.q[B + j + 3] * a,
        l = (out[j] * x + out[j + 1] * y + out[j + 2] * z + out[j + 3] * s < 0 ? -w : w) / (Math.hypot(x, y, z, s) || 1)
      out[j] += x * l
      out[j + 1] += y * l
      out[j + 2] += z * l
      out[j + 3] += s * l
    }
    for (let k = 0; k < 3; k++) hips[k] += w * (c.h[i * 3 + k] * (1 - a) + c.h[(i + 1) * 3 + k] * a)
  }
  // voice: how far the mouth is open for the sound being made, 0 to 1, or -1 while nothing is being said
  step(dt, eye, voice = -1) {
    this.t += dt
    if (voice >= 0) {
      this.says += dt
      this.quiet = 0
    } else {
      this.quiet += dt
      if (this.quiet > 0.7) this.says = 0
    }
    const { m } = this,
      talking = this.says > 0,
      set = talking ? m.talk : m.listen
    const go = m.walk ? this.tread(dt, eye) : 0
    if (!m.walk) this.head = ease(this.head, this.home + (this.turnTo || 0), 3.2, dt)
    for (let i = 0; i < 3; i++) this.leans[i] = ease(this.leans[i], this.lean[i], 5, dt)
    this.flinch = Math.max(0, this.flinch - dt * 2.6)
    this.bend = this.leans[0] + (this.stoop || 0) - 0.30 * Math.sin(Math.PI * Math.min(1, this.flinch) ** 0.6)
    const top = this.mix[0],
      over = this.moves[top.name].n / 30
    if (go) this.play(m.walk)
    else if (this.speed > 0.25) { /* comes to a stand first */ }
    else if (this.once) {
      this.play(this.once)
      this.once = null
    } else if (top.name === m.shrug ? top.t > over - 0.35 : !set.some(([n]) => n === top.name) || (top.t > over - 0.7 && top.w === 1 && set.length > 1)) this.play(...set[++this.turn % set.length])
    // cross-fade
    const now = this.mix[0]
    now.w = Math.min(1, now.w + dt / 0.55)
    if (now.w === 1) this.mix.length = 1
    for (const k of this.mix) k.t += dt * (k.name === m.walk ? this.pace : 1)
    const q = this.q.fill(0),
      hips = [0, 0, 0]
    let left = 1
    for (const k of this.mix) {
      const w = k === this.mix[this.mix.length - 1] ? left : left * sm(k.w)
      this.sample(k, w, q, hips)
      left -= w
    }
    // the mouth follows the sound at once and closes a little later; the eyes shut for a sixth of a second every now and then
    this.voice = ease(this.voice, Math.max(0, voice), voice > this.voice ? 34 : 20, dt)
    this.jaw = 0.005 + m.jaw * this.voice ** 1.15
    if ((this.wink -= dt) < -0.17) this.wink = 1.2 + 4.2 * Math.abs(Math.sin(this.t * 12.9898) * 43758.5453 % 1) * (talking ? 1 : 0.8)
    this.lid = this.wink < 0 ? sm(clamp(Math.min(-this.wink / 0.05, (0.17 + this.wink) / 0.08), 0, 1)) : 0
    this.pose(q, hips, eye, dt)
  }
  pose(q, hips, eye, dt) {
    const { J, parents } = this.d,
      G = this.G,
      Q = new THREE.Quaternion(),
      R = new THREE.Quaternion(),
      E = new THREE.Euler(),
      T = new THREE.Vector3(),
      one = new THREE.Vector3(1, 1, 1),
      L = new THREE.Matrix4(),
      y0 = this.floor
    this.prev.set(this.cur)
    const s = Math.sin(this.head),
      c = Math.cos(this.head),
      hx = hips[0] * this.hipY,
      hz = hips[2] * this.hipY
    // looks at whoever holds the camera, or rather at the person beside it, and away while thinking. A question gets all the attention.
    const to = this.mind || [eye[0] + 0.12, eye[1], eye[2]],
      tx = to[0] - this.at[0],
      ty = to[1] - this.eyeline,
      tz = to[2] - this.at[1],
      away = 0.5 + 0.5 * Math.sin(this.t * 0.83 + Math.sin(this.t * 0.31) * 2.1),
      heed = this.mind ? 1 : this.walking ? 0.25 : this.says ? 0.35 + 0.65 * sm(clamp(away * 1.7, 0, 1)) : 0.92,
      yaw = wrap(Math.atan2(tx, tz) - this.head),
      up = -Math.atan2(ty, Math.hypot(tx, tz)) - (this.bend || 0) * 0.9
    this.look[0] = ease(this.look[0], clamp(yaw, -1.15, 1.15) * 0.8 * heed, 4.2, dt)
    this.look[1] = ease(this.look[1], clamp(up, -0.75, 0.62) * heed, 4.2, dt)
    for (let j = 0; j < 55; j++) {
      const o = j * 4
      Q.set(q[o], q[o + 1], q[o + 2], q[o + 3]).normalize()
      if (j === 16 || j === 17) Q.premultiply(R.setFromAxisAngle(Z, j === 16 ? this.m.wide : -this.m.wide))
      if (j === 3 || j === 6 || j === 9) Q.premultiply(R.setFromEuler(E.set(this.bend / 3, (this.leans[1] + this.follow) / 3, this.leans[2] / 3, 'YXZ')))
      if (j === 12 || j === 15) Q.premultiply(R.setFromEuler(E.set(this.look[1] * 0.5, this.look[0] * 0.5, 0, 'YXZ')))
      if (j === 22) Q.setFromAxisAngle(T.set(1, 0, 0), this.jaw)
      if (j === 23) {
        // whatever the head does, the eyes stay on it
        const e = G[15].elements,
          [px, py, pz] = this.skull(0, 0.045, 0.06),
          d = [to[0] - px, to[1] - py, to[2] - pz],
          [a, b, f] = [0, 4, 8].map((k) => e[k] * d[0] + e[k + 1] * d[1] + e[k + 2] * d[2])
        this.eyes[0] = ease(this.eyes[0], clamp(Math.atan2(a, Math.max(0.1, f)) * heed, -0.34, 0.34), 20, dt)
        this.eyes[1] = ease(this.eyes[1], clamp(-Math.atan2(b, Math.max(0.1, f)) * heed, -0.16, 0.2), 20, dt)
      }
      if (j === 23 || j === 24) Q.setFromEuler(E.set(this.eyes[1] + this.m.gaze[1], this.eyes[0] + this.m.gaze[0], 0, 'YXZ'))
      this.local[j].copy(Q)
      if (j === 0) {
        Q.premultiply(R.setFromAxisAngle(T.set(0, 1, 0), this.head))
        T.set(this.at[0] + hx * c + hz * s, y0 + hips[1] * this.hipY, this.at[1] - hx * s + hz * c)
        G[0].compose(T, Q, one)
      } else {
        const p = parents[j]
        L.compose(T.set(J[j * 3] - J[p * 3], J[j * 3 + 1] - J[p * 3 + 1], J[j * 3 + 2] - J[p * 3 + 2]), Q, one)
        G[j].multiplyMatrices(G[p], L)
      }
    }
    this.eyeline = G[15].elements[13] + 0.06
    // a boot coming down is something to hear
    if (this.m.walk) for (const [i, j] of [[0, 7], [1, 8]]) {
      const h = G[j].elements[13] - y0, down = h < 0.125
      if (down && !this.feet[i] && this.speed > 0.15) this.steps++
      this.feet[i] = h < 0.14 ? (down ? 1 : this.feet[i]) : 0
    }
    this.arms?.(G, J, dt)
    this.bones()
  }
  // what the shader wants to know: where every bone has gone from how it rests
  bones() {
    const G = this.G
    for (let j = 0; j < 55; j++) this.write(j, j, G[j].elements)
    // An arm turns along its whole length and not at its joints: none of it at the shoulder and all of it at the elbow, and so again down to the wrist (splats.js, twisted)
    const q = [0, 0, 0, 0].map(() => new THREE.Quaternion()), M = new THREE.Matrix4()
    for (const { up, el, wr, to, a, b } of this.sleeves) {
      ;[this.d.parents[up], up, el, wr].forEach((j, i) => q[i].setFromRotationMatrix(G[j]))
      const roll = twist(q[0], q[1], a), t0 = twist(q[1], q[2], b), t1 = twist(q[2], q[3], b)
      const turned = (n, j, axis, by) => this.write(n, j, M.makeRotationAxis(axis, by).premultiply(G[j]).elements)
      turned(up, up, a, -roll)
      turned(to, up, a, -roll / 2)
      this.write(to + 1, up, G[up].elements)
      turned(el, el, b, -t0)
      turned(to + 2, el, b, (t0 + t1) / 3 - t0)
      turned(to + 3, el, b, ((t0 + t1) * 2) / 3 - t0)
      turned(to + 4, el, b, t1)
    }
    if (this.fresh) {
      this.prev.set(this.cur)
      this.fresh = false
    }
    const D = this.table,
      row = BONES * 3 * 4 * 2 // the third row: what the shader wants to know besides the bones
    D.set(this.prev, 0)
    D.set(this.cur, row / 2)
    D.set([step01(0.008, 0.03, this.jaw), this.lid, ...this.bits], row + 48)
    D.set(this.d.lid, row + 52)
    this.tex.needsUpdate = true
  }
  // line n: from how joint j rests to where e has it
  write(n, j, e) {
    const { J } = this.d, B = this.cur, x = J[j * 3], y = J[j * 3 + 1], z = J[j * 3 + 2], o = n * 12
    for (let r = 0; r < 3; r++) {
      B[o + r * 4] = e[r]
      B[o + r * 4 + 1] = e[4 + r]
      B[o + r * 4 + 2] = e[8 + r]
      B[o + r * 4 + 3] = e[12 + r] - e[r] * x - e[4 + r] * y - e[8 + r] * z
    }
  }
  // his limbs, for the shadows (light.js)
  rods(put) {
    const G = this.G
    this.limbs.forEach(([a, b, r], i) => put(i, ...(b < 0 ? [this.skull(0, 0.02, 0.02), this.skull(0, 0.12, 0.02)] : [G[a].elements.slice(12, 15), G[b].elements.slice(12, 15)]), r))
    return this.limbs.length
  }
  // the same for the head, measured from the middle of the skull's base, wherever the skeleton has its joint
  skull(x, y, z) {
    const u = this.d.up
    return this.joint(15, x + u[0], y + u[1], z + u[2])
  }
  joint(j, x = 0, y = 0, z = 0) {
    return new THREE.Vector3(x, y, z).applyMatrix4(this.G[j]).toArray()
  }
}
