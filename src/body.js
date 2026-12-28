import * as THREE from 'three/webgpu'
import { twist } from './limb.js'
import { TWIST, HAIR, BONES } from './splats.js'
import { Face } from './face.js'
import { Gait } from './gait.js'

// Somebody you can tell what to do. The shape and the clothes came from one picture; the movements are recorded ones and need no
// changes, because both skeletons rest in the same pose. Where they look is worked out here, what the face does in face.js, what the hands do in cook.js.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  ease = (c, t, r, dt) => t + (c - t) * Math.exp(-r * dt),
  wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  sm = (t) => t * t * (3 - 2 * t),
  step01 = (a, b, x) => sm(clamp((x - a) / (b - a), 0, 1))
// the limbs as rods, for shadows, a little thinner than they are so that no dark rim shows round them: from joint, to joint, radius (the head's second end is above the first)
const SPRING = 110 // how fast hair swings: 1.7 times a second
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
    this.gait = manner.walk && new Gait(d.J, d.sole)
    this.face = d.face && new Face(d.face, d.J, manner.temper, manner.lively)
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
    this.voice = 0
    this.face?.reset()
    this.mix = [{ name: this.m.listen[0][0], t: this.m.listen[0][1], w: 1 }]
    this.turn = 0
    this.speed = this.veer = this.steps = 0
    this.plan = []
    this.facing = null // says which way, if it is not that of his work
    this.spot = [...at] // where that is done
    this.away = false
    this.course = this.beside = null
    this.flow = [0, 0]
    this.gait?.reset()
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
  // go somewhere on foot: round whatever stands there, if there is a map of it. near: how close is there
  walk(x, z, near = 0.12) {
    this.plan = [[x, z, near]]
    this.course = null
    this.stuck = 0
  }
  get walking() {
    return this.plan.length > 0
  }
  // Whoever is free to turns to whom he talks to once that is too far round; whoever has work to do faces that. Both walk where they are told to. Says how fast he wants to go, 0 to 1
  tread(dt, eye) {
    const { m } = this, was = [...this.at], to = this.mind || [eye[0] * 0.75, 0, eye[2]]
    let want = m.post ? this.facing?.() ?? this.home : Math.atan2(to[0] - this.at[0], to[2] - this.at[1]), go = 0
    if (this.mind && !m.post) want = this.head + clamp(wrap(want - this.head), -2.2, 2.2) * 0.72 // over the shoulder will do
    if (this.plan.length) {
      const [x, z, near] = this.plan[0], r = Math.hypot(x - this.at[0], z - this.at[1]), map = m.post && this.room?.floor
      if (r < near) { this.plan.shift(); this.turn++ }
      else {
        // the way there is worked out once; he keeps his eyes a step ahead of himself on it
        const { at } = this, way = (this.course ||= map ? map.path(at, [x, z]) : [[...at], [x, z]])
        let least = 1e9, on = [x, z]
        for (let i = 0; i < way.length - 1; i++) {
          const [a, b] = [way[i], way[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6, u = clamp(((at[0] - a[0]) * (b[0] - a[0]) + (at[1] - a[1]) * (b[1] - a[1])) / (l * l), 0, 1), q = Math.hypot(a[0] + (b[0] - a[0]) * u - at[0], a[1] + (b[1] - a[1]) * u - at[1])
          if (q > least - 1e-3) continue
          least = q
          let more = 0.38 + u * l, j = i
          for (; j < way.length - 2; j++) { const k = Math.hypot(way[j + 1][0] - way[j][0], way[j + 1][1] - way[j][1]); if (more < k) break; more -= k }
          const [c, e] = [way[j], way[j + 1]], k = Math.hypot(e[0] - c[0], e[1] - c[1]) || 1e-6, f = Math.min(1, more / k)
          on = [c[0] + (e[0] - c[0]) * f, c[1] + (e[1] - c[1]) * f]
        }
        want = Math.atan2(on[0] - at[0], on[1] - at[1])
        go = clamp(r * 1.6, 0.35, 1) * clamp(1.25 - Math.abs(wrap(want - this.head)), 0, 1)
        // whoever stands in the way is given a moment to step aside
        if (m.post) { const dx = eye[0] - this.at[0], dz = eye[2] - this.at[1], l = Math.hypot(dx, dz); if (l < 0.72 && (dx * Math.sin(this.head) + dz * Math.cos(this.head)) / l > 0.5 && (this.stuck += dt) < 2.5) go = 0 }
      }
    }
    const err = wrap(want - this.head), c = this.moves[m.walk], pace = (c.speed * this.hipY) / c.hip
    this.veer = ease(this.veer, go || Math.abs(err) > (m.post ? 0.03 : 0.5) || this.turning ? clamp(err * (m.post ? 3.2 : 2.6), -2, 2) : 0, 7, dt)
    this.turning = Math.abs(err) > (this.turning ? 0.08 : 0.5)
    this.head += this.veer * dt
    this.speed = ease(this.speed, go * pace, 4.5, dt)
    if (!go && this.speed < 0.01) this.speed = 0
    this.at[0] += Math.sin(this.head) * this.speed * dt
    this.at[1] += Math.cos(this.head) * this.speed * dt
    if (m.post && this.speed) this.room?.floor?.fit(this.at, 0.17)
    // a step or two to the side or back is taken without turning
    if (this.beside) {
      const [x, z] = this.beside, l = Math.hypot(x - this.at[0], z - this.at[1]), k = Math.min(1, (Math.min(0.55, 0.12 + l * 2.4) * dt) / (l || 1))
      this.at[0] += (x - this.at[0]) * k
      this.at[1] += (z - this.at[1]) * k
      if (l < 0.01) this.beside = null
    }
    // back at work he stands where he always stands, to the centimetre
    if (m.post && !this.away && !this.plan.length) for (const k of [0, 1]) this.at[k] = ease(this.at[k], this.spot[k], 4, dt)
    this.pace = clamp(this.speed / pace, 0.35, 1.15)
    if (this.room?.high) this.floor = this.room.high(...this.at)
    this.flow = [(this.at[0] - was[0]) / dt, (this.at[1] - was[1]) / dt]
    // (somebody who has gone round in circles does not have to unwind)
    if (m.post && Math.abs(this.head - this.home) > 4) this.head -= 2 * Math.PI * Math.round((this.head - this.home) / (2 * Math.PI))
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
  // voice: how loud the sound being made is, 0 to 1, or -1 while nothing is being said; lips: what it does to a mouth, and how far on it is
  step(dt, eye, voice = -1, lips = null) {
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
    this.voice = ease(this.voice, Math.max(0, voice), voice > this.voice ? 34 : 20, dt)
    this.face?.step(dt, lips?.[0], lips?.[1], this.eyes[1], this.voice, this.glare)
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
      if (j === 23) {
        // whatever the head does, the eyes stay on it
        const e = G[15].elements,
          [px, py, pz] = this.skull(0, 0.045, 0.06),
          d = [to[0] - px, to[1] - py, to[2] - pz],
          [a, b, f] = [0, 4, 8].map((k) => e[k] * d[0] + e[k + 1] * d[1] + e[k + 2] * d[2])
        this.eyes[0] = ease(this.eyes[0], clamp(Math.atan2(a, Math.max(0.1, f)) * heed, -0.34, 0.34), 20, dt)
        this.eyes[1] = ease(this.eyes[1], clamp(-Math.atan2(b, Math.max(0.1, f)) * heed, -0.16, 0.2), 20, dt)
      }
      if (j === 23 || j === 24) Q.setFromEuler(E.set(this.eyes[1], this.eyes[0], 0, 'YXZ'))
      this.local[j].copy(Q)
      if (j === 0) {
        Q.premultiply(R.setFromAxisAngle(T.set(0, 1, 0), this.head))
        T.set(this.at[0] + hx * c + hz * s, y0 + hips[1] * this.hipY - (this.gait?.sink || 0), this.at[1] - hx * s + hz * c)
        G[0].compose(T, Q, one)
      } else {
        const p = parents[j]
        L.compose(T.set(J[j * 3] - J[p * 3], J[j * 3 + 1] - J[p * 3 + 1], J[j * 3 + 2] - J[p * 3 + 2]), Q, one)
        G[j].multiplyMatrices(G[p], L)
      }
    }
    this.eyeline = G[15].elements[13] + 0.06
    // the feet stay where they are put down, and one that comes down is something to hear
    if (this.gait) {
      const w = this.mix.reduce((a, k) => a + (k.name === this.m.walk ? 1 : 0) * (k === this.mix[0] ? sm(k.w) : 1 - sm(this.mix[0].w)), 0)
      this.steps += this.gait.step(G, this.local, y0, w, [...this.flow, this.veer, ...this.at], dt)
    }
    this.arms?.(G, J, dt)
    this.sways(dt)
    this.bones()
  }
  // Long hair follows the head a little late, and swings before it hangs still again. Where there is none this costs next to nothing
  sways(dt) {
    const h = (this.hair ||= { q: new THREE.Quaternion(), w: new THREE.Vector3(), p: new THREE.Vector3(), v: new THREE.Vector3(), M: new THREE.Matrix4() }), G = this.G, at = new THREE.Vector3().setFromMatrixPosition(G[15])
    // it would like to be between where the head looks and where the chest does
    const to = new THREE.Quaternion().setFromRotationMatrix(G[9]).slerp(new THREE.Quaternion().setFromRotationMatrix(G[15]), 0.6)
    if (this.fresh || at.distanceTo(h.p) > 0.3) { h.q.copy(to); h.w.set(0, 0, 0); h.v.set(0, 0, 0) } else {
      const v = at.clone().sub(h.p).divideScalar(dt), a = v.clone().sub(h.v).divideScalar(dt).clampLength(0, 12), e = to.multiply(h.q.clone().invert())
      h.v.copy(v)
      if (e.w < 0) e.set(-e.x, -e.y, -e.z, -e.w)
      // the way back as a turn, some push against it, and what is left behind when the head starts or stops (0.3 m: how long it is)
      h.w.x += (e.x * 2 * SPRING + (a.z / 0.3) * 0.5) * dt
      h.w.y += e.y * 2 * SPRING * dt
      h.w.z += (e.z * 2 * SPRING - (a.x / 0.3) * 0.5) * dt
      h.w.multiplyScalar(Math.exp(-7 * dt))
      h.q.premultiply(new THREE.Quaternion(h.w.x * dt * 0.5, h.w.y * dt * 0.5, h.w.z * dt * 0.5, 1)).normalize()
    }
    h.p.copy(at)
    h.M.compose(at, h.q, new THREE.Vector3(1, 1, 1))
  }
  // what the shader wants to know: where every bone has gone from how it rests
  bones() {
    const G = this.G
    for (let j = 0; j < 55; j++) this.write(j, j, G[j].elements)
    if (this.hair) this.write(HAIR, 15, this.hair.M.elements)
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
    D.set([0, step01(0.55, 0.95, this.face?.lid || 0), ...this.bits], row + 48)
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
