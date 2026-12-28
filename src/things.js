import * as THREE from 'three/webgpu'

// Everything in the place that is not nailed down: doors and drawers that open, and what lies about and can be carried, dropped and thrown.
// How loose things fall comes from my-gecam's engine/src/world/tumble.ts: a box that is tried at its corners, cheap enough for a dozen at a time.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ONE = V(1, 1, 1), UP = V(0, 1, 0)
const G = 9.81

// the light in the air of a place, worked out beforehand (place/kitchen/grid.py): at points all over it, and inside of whatever can be shut
export class Glow {
  constructor(bytes, J) {
    const A = (this.J = J.air), n = (this.n = A.n[0] * A.n[1] * A.n[2]), L = (this.L = J.lights.length), S = (this.S = J.slots.length)
    const read = (o, count, scale) => {
      const f = new Float32Array(L * count * 12)
      for (let l = 0; l < L; l++)
        for (let i = 0; i < count; i++) {
          const a = o + (l * count + i) * 12, b = (l * count + i) * 12
          for (let k = 0; k < 3; k++) f[b + k] = (Math.exp((bytes[a + k] / 255) * 7.6014) - 1) * 0.0005 * scale[l]
          for (let k = 3; k < 12; k++) f[b + k] = ((bytes[a + k] - 128) / 127) * 2 * f[b + (k % 3)]
        }
      return f
    }
    this.open = read(0, n, A.scale)
    this.shut = read(L * n * 12, S, A.inside)
  }
  add(from, count, i, w, k, out) {
    for (let l = 0; l < this.L; l++) {
      const v = w[l]
      if (!v || !(v[0] + v[1] + v[2])) continue
      const o = (l * count + i) * 12
      for (let c = 0; c < 12; c++) out[c] += from[o + c] * v[c % 3] * k
    }
  }
  // w: how much of each light, in its colour. Adds k times the light at p to out
  at(p, w, k, out) {
    const { lo, n, step } = this.J, a = [0, 1, 2].map((j) => clamp((p[j] - lo[j]) / step, 0, n[j] - 1.001)), i = a.map(Math.floor), f = a.map((v, j) => v - i[j])
    for (let c = 0; c < 8; c++) {
      const x = c & 1, y = (c >> 1) & 1, z = c >> 2, q = (x ? f[0] : 1 - f[0]) * (y ? f[1] : 1 - f[1]) * (z ? f[2] : 1 - f[2])
      if (q > 0.001) this.add(this.open, this.n, i[0] + x + n[0] * (i[1] + y + n[1] * (i[2] + z)), w, q * k, out)
    }
  }
  inside(slot, w, k, out) {
    this.add(this.shut, this.S, slot, w, k, out)
  }
}

// a door, a lid or a drawer
class Door {
  constructor(name, h, i) {
    Object.assign(this, h, { name, i, open: 0, to: 0, M: new THREE.Matrix4(), g: V(...h.grip) })
    this.box = h.boxes.map(([lo, hi]) => ({ M: this.M, lo, hi, on: true }))
  }
  // where it is when it is open by k
  pose(k, M = this.M) {
    const a = V(...this.axis)
    if (this.kind === 'slide') return M.makeTranslation(a.multiplyScalar(this.far * k))
    const p = V(...this.at), q = new THREE.Quaternion().setFromAxisAngle(a, this.far * k)
    return M.compose(p.clone().sub(p.clone().applyQuaternion(q)), q, ONE)
  }
  get handle() {
    return this.g.clone().applyMatrix4(this.M)
  }
}

// something loose
class Thing {
  constructor(name, m, i) {
    Object.assign(this, { name, i, snd: 'soft', kg: 0.2, ...m })
    const lo = V(...m.lo), hi = V(...m.hi), s = (this.size = hi.clone().sub(lo))
    this.c = lo.add(hi).multiplyScalar(0.5)
    this.r = s.length() / 2
    this.thin = clamp(Math.min(s.x, s.y, s.z) / 2, 1e-3, 0.05)
    this.inertia = (this.kg * s.lengthSq()) / 18
    this.home = new THREE.Matrix4()
    if (m.at) this.home.compose(V(...m.at), new THREE.Quaternion().setFromAxisAngle(UP, m.turn || 0).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), m.tilt || 0)), ONE)
    this.M = this.home.clone()
    this.v = V()
    this.w = V()
    this.sh = new Float32Array(27)
    this.see = [1, 1, 1]
    // where it touches: the corners of its box; something round is rounder than that
    const round = /soft|egg/.test(this.snd) && s.y > 0.03, q = []
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) q.push(V(x, y, z).multiplyScalar(round ? 0.577 : 1))
    if (round) for (const k of [0, 1, 2]) for (const e of [-1, 1]) q.push(V().setComponent(k, e))
    this.touch = q.map((p) => p.multiply(s).multiplyScalar(0.5))
    this.rods = rods(s)
    this.solid = { M: this.M, lo: m.lo, hi: m.hi, on: false }
    this.reset()
  }
  reset() {
    this.M.copy(this.home)
    Object.assign(this, { held: null, on: this.on0 || null, awake: false, still: 0, loose: 0, gone: !!this.spare, was: null, nest: null, base: null })
    this.v.set(0, 0, 0)
    this.w.set(0, 0, 0)
  }
  middle(out = V()) {
    return out.copy(this.c).applyMatrix4(this.M)
  }
}
// what throws its shadow, as a few rods with round ends, in its own space from the middle: [from, to, how thick]
function rods(s) {
  const d = ['x', 'y', 'z'].sort((a, b) => s[b] - s[a]), [a, b, c] = d.map((k) => s[k]), out = [], n = Math.min(3, Math.max(1, Math.round(b / Math.max(c, 0.02)))), r = Math.min(b, c, 0.12) / 2, l = Math.max(0.001, a / 2 - r)
  for (let i = 0; i < n; i++) { const off = n > 1 ? ((i / (n - 1)) * 2 - 1) * (b / 2 - r) : 0, p = V().setComponent('xyz'.indexOf(d[1]), off), e = V().setComponent('xyz'.indexOf(d[0]), l * (n > 1 && Math.abs(off) > 0.01 ? 0.86 : 1)); out.push([p.clone().sub(e), p.clone().add(e), r]) }
  return out
}

const m = V(), r = V(), c = V(), vel = V(), t = V(), j = V(), q = new THREE.Quaternion(), p0 = V(), q0 = new THREE.Quaternion(), s0 = V()
export class Things {
  // event: told what can be heard: (what, how loud, where)
  constructor(room, event) {
    const J = room.meta
    Object.assign(this, { place: room, J, event, solid: room.solid, floor: room.floor, glow: new Glow(room.air, J), t: 0 })
    this.doors = Object.fromEntries(Object.entries(J.hinges).map(([n, h]) => [n, new Door(n, h, J.names.indexOf(n))]))
    this.list = Object.fromEntries(Object.entries(J.loose).map(([n, h]) => [n, new Thing(n, h, J.names.indexOf(n))]))
    for (const n in this.list) {
      const o = this.list[n], d = this.doors[o.cell]
      o.can = !!o.kind // somebody could pick it up
      // what stands in a drawer or in the refrigerator's door moves with it
      if (d && (d.kind === 'slide' || (o.cell === 'fridge' && o.at[0] > -1.96))) o.on0 = { d, off: o.home.clone() }
      this.solid.boxes.set(o, o.solid)
      o.reset()
    }
    for (const d of Object.values(this.doors)) for (const b of d.box) { this.solid.boxes.set(b, b); b.door = d; if (b.lo[1] < 1.5 && b.hi[1] > 0.1) this.floor.moving.push(b) }
    this.cells = Object.entries(J.cells).map(([n, [lo, hi]]) => ({ n, i: J.slots.indexOf(n), lo, hi }))
  }
  reset() {
    for (const n in this.doors) { const d = this.doors[n]; d.open = d.to = 0; d.pose(0); for (const b of d.box) b.moved = true }
    for (const n in this.list) { this.list[n].reset(); this.list[n].solid.moved = true }
    this.fresh = true
    this.lay()
  }
  // how far the space behind something is open: the dresser's four doors have one room behind them
  gap(slot) {
    return slot === 'g' ? Math.max(...['g0', 'g1', 'g2', 'g3'].map((n) => this.doors[n].open)) : this.doors[slot]?.open || 0
  }
  toggle(name, to) {
    const d = this.doors[name], was = d.to
    d.to = to ?? (d.to > 0.5 ? 0 : 1)
    if (d.to !== was) this.event(d.to ? 'open:' + d.snd : 'shuts:' + d.snd, 1, d.handle)
    return d.to
  }
  // out of whatever it lies in, and whatever lies on top of it comes loose as well
  lift(o) {
    o.on = null
    o.awake = false
    const a = o.middle(V()), up = o.size.y
    for (const n in this.list) {
      const b = this.list[n]
      if (b === o || b.held || b.gone || !b.can || b.awake) continue
      b.middle(m)
      if (m.y > a.y - 0.01 && m.y < a.y + up + b.r + 0.05 && Math.hypot(m.x - a.x, m.z - a.z) < o.r + b.r * 0.5) this.wake(b)
    }
    this.dirty = true
  }
  // where o could be put down, as near as possible to p and about as high: [x, y, z]. from, arm: and how far whoever does it can reach.
  // hot: [x, z, how wide], where a pan stands or will stand again
  room(o, p, from, arm) {
    const r = Math.max(o.size.x, o.size.z) / 2 + 0.015
    let best = null, far = null
    for (let k = 0; k < 220; k++) {
      const a = k * 2.4, l = 0.045 * Math.sqrt(k), x = p[0] + l * Math.sin(a), z = p[2] + l * Math.cos(a), h = this.solid.ray([x, p[1] + 0.35, z], [0, -1, 0], 0.6, o)
      if (!h || h.who || Math.abs(p[1] + 0.35 - h.t - p[1]) > 0.02) continue
      const y = p[1] + 0.35 - h.t, off = from ? Math.hypot(x - from.x, y + o.size.y / 2 - from.y, z - from.z) - arm : 0
      if (off > 0.12 || (off > 0 && far)) continue
      if (this.hot && Math.hypot(x - this.hot[0], z - this.hot[1]) < this.hot[2] + r) continue
      let free = true
      for (let j = 0; j < 10 && free; j++) { const b = (j / 10) * 2 * Math.PI, u = [Math.sin(b), 0, Math.cos(b)]; free = !this.solid.ray([x, y + 0.03, z], u, r, o) && !this.solid.ray([x, y + 0.012, z], u, r, o) && !!this.solid.ray([x + u[0] * r, y + 0.03, z + u[2] * r], [0, -1, 0], 0.05, o) }
      if (free && off <= 0) return [x, y, z]
      if (free) far = [x, y, z] // he has to stretch a little
      if (off <= 0) best ||= [x, y, z]
    }
    return far || best || p
  }
  wake(o) {
    o.awake = true
    o.still = 0
    o.was = o.nest = null
    o.loose = 0.2
    o.on = null
    this.dirty = true
  }
  // let go of, with whatever speed it has
  free(o, v, w) {
    o.held = null
    this.wake(o)
    o.loose = 1
    o.v.copy(v || V())
    o.w.copy(w || V())
    o.thrown = this.t
  }
  step(dt, w, people) {
    this.t += dt
    let moved = false
    for (const n in this.doors) {
      const d = this.doors[n]
      if (d.open === d.to) continue
      const v = (d.kind === 'slide' ? 2.3 : 1.75) * dt * (0.35 + Math.sin(Math.PI * clamp(d.open, 0.04, 0.96))), was = d.open
      d.open = d.to > d.open ? Math.min(d.to, d.open + v) : Math.max(d.to, d.open - v)
      d.pose(d.kind === 'slide' ? d.open : d.open * (2 - d.open) * 0.35 + d.open * 0.65)
      moved = true
      for (const b of d.box) b.moved = true
      if (d.open === 0 && was > 0) this.event('shut:' + d.snd, 1, d.handle)
    }
    for (const k in this.list) {
      const o = this.list[k]
      if (o.on) { o.M.multiplyMatrices(o.on.d.M, o.on.off); if (moved) this.dirty = true }
      else if (o.nest) {
        const n = o.nest, k = (n.k = Math.min(1, n.k + dt / 0.12)), u = k * k * (3 - 2 * k)
        n.from.decompose(p0, q0, s0); n.to.decompose(m, q, s0)
        o.M.compose(p0.lerp(m, u), q0.slerp(q, u), ONE)
        if (k === 1) o.nest = null
        o.solid.moved = true
      }
      const on = !o.gone && !o.held && !o.awake && !!o.can
      if (!on || !o.solid.on || (o.on && moved)) o.solid.moved = true
      o.solid.on = on
    }
    this.solid.racks = true
    for (const k in this.list) { const o = this.list[k]; if (o.awake && !o.held && !o.gone) for (let i = 0; i < 2 && o.awake; i++) this.fall(o, dt / 2, people) }
    this.solid.racks = false
    if (this.dirty) this.lay()
    this.light(dt, w)
  }
  // one small piece of a fall
  fall(o, h, people) {
    const { solid } = this
    o.M.decompose(p0, q0, s0)
    o.v.y -= G * h
    o.v.multiplyScalar(1 - 0.05 * h)
    o.w.multiplyScalar(1 - 0.4 * h)
    m.copy(o.c).applyQuaternion(q0).add(p0)
    const x0 = m.x, y0 = m.y, z0 = m.z
    const far = o.v.length() * h, A = (v) => [v.x, v.y, v.z]
    if (far > o.thin * 0.5) {
      const u = t.copy(o.v).normalize(), k = solid.ray(A(m), A(u), far + o.thin, o)
      if (k) { const n = V(...k.n), into = o.v.dot(n); if (into < 0) { this.knock(o, -into, k, m); if (o.gone) return; o.v.addScaledVector(n, -into * 1.3).multiplyScalar(0.8) } }
    }
    // somebody in the way
    if (people && this.t - (o.thrown ?? -9) < 3 && this.t - (o.thrown ?? -9) > 0.05)
      for (const [a, b, wide] of people) {
        const e = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]), s = clamp(((m.x - a[0]) * e.x + (m.y - a[1]) * e.y + (m.z - a[2]) * e.z) / Math.max(1e-6, e.lengthSq()), 0, 1), n = V(m.x - a[0] - e.x * s, m.y - a[1] - e.y * s, m.z - a[2] - e.z * s), l = n.length(), room = wide + o.thin * 1.4
        if (l > room || l < 1e-5) continue
        n.multiplyScalar(1 / l)
        const into = o.v.dot(n)
        m.addScaledVector(n, room - l)
        if (into >= 0) continue
        o.v.addScaledVector(n, -into * 1.25).multiplyScalar(0.55)
        if (into < -0.8) { this.event('hits:' + o.name, -into, m); this.event('knock:' + o.snd + ':cloth', clamp(-into / 5, 0.1, 1), m) }
      }
    m.addScaledVector(o.v, h)
    const spin = o.w.length() * h
    if (spin > 1e-6) q0.premultiply(q.setFromAxisAngle(t.copy(o.w).normalize(), spin)).normalize()
    // all the corners that touch something, then what each of them has to push so that none goes any further in
    const on = []
    for (const k of o.touch) {
      r.copy(k).applyQuaternion(q0)
      const l = r.length()
      if (l < 1e-4) continue
      const hit = solid.ray(A(m), [r.x / l, r.y / l, r.z / l], l, o)
      if (!hit) continue
      const n = V(...hit.n), depth = Math.max(0, -(r.dot(n) * (1 - hit.t / l)))
      m.addScaledVector(n, depth * 0.6)
      const into = vel.copy(o.w).cross(r).add(o.v).dot(n)
      if (into < -0.5) { this.knock(o, -into, hit, c.copy(m).add(r)); if (o.gone) return }
      if (hit.who) o.base = hit.who
      on.push({ r: r.clone(), n, out: into < -0.6 ? -into * (BOUNCE[o.snd] ?? 0.25) : 0, J: 0, T: V(), K: 1 / (1 / o.kg + t.copy(r).cross(n).lengthSq() / o.inertia) })
    }
    const touching = on.length, push = (r, j) => { o.v.addScaledVector(j, 1 / o.kg); o.w.addScaledVector(t.copy(r).cross(j), 1 / o.inertia) }
    for (let i = 0; i < 6; i++)
      for (const k of on) {
        const was = k.J, into = vel.copy(o.w).cross(k.r).add(o.v).dot(k.n)
        k.J = Math.max(0, was + (k.out - into) * k.K)
        push(k.r, j.copy(k.n).multiplyScalar(k.J - was))
        // and it does not slide more easily than such things do
        vel.copy(o.w).cross(k.r).add(o.v)
        vel.addScaledVector(k.n, -vel.dot(k.n))
        const sl = vel.length()
        if (sl < 1e-5) continue
        const T0 = k.T.clone(), Kt = 1 / (1 / o.kg + t.copy(k.r).cross(c.copy(vel).multiplyScalar(1 / sl)).lengthSq() / o.inertia)
        k.T.addScaledVector(vel, -Kt)
        const most = 0.5 * k.J, l = k.T.length()
        if (l > most) k.T.multiplyScalar(most / Math.max(l, 1e-9))
        push(k.r, j.copy(k.T).sub(T0))
      }
    // whatever has pushed it about: its middle never goes through anything
    t.set(m.x - x0, m.y - y0, m.z - z0)
    const way = t.length()
    if (way > 1e-6) { const k = solid.ray([x0, y0, z0], [t.x / way, t.y / way, t.z / way], way + 0.004, o); if (k) {
      m.set(x0, y0, z0).addScaledVector(t, Math.max(0, k.t - 0.004) / way)
      // and it gathers no speed while it is held up
      const into = o.v.x * k.n[0] + o.v.y * k.n[1] + o.v.z * k.n[2]
      if (into < 0) o.v.addScaledVector(t.set(...k.n), -into)
    } }
    const spun = o.w.length()
    if (spun > 45) o.w.multiplyScalar(45 / spun)
    o.loose = touching ? 0 : o.loose + h
    if (touching && o.v.lengthSq() < 0.12) { o.w.multiplyScalar(1 - 9 * h); o.v.multiplyScalar(1 - 3 * h) }
    p0.copy(m).sub(t.copy(o.c).applyQuaternion(q0))
    o.M.compose(p0, q0, ONE)
    // it has come to rest once it is where it was a moment ago; it never stops trembling a little
    if ((o.still += h) > 0.3) {
      if (o.loose < 0.1 && o.was && m.distanceTo(o.was[0]) < 0.008 && q0.angleTo(o.was[1]) < 0.12) this.settle(o, p0, q0)
      else o.was = [m.clone(), q0.clone()]
      o.still = 0
    }
    if (p0.y < -9) { o.gone = true; o.awake = false }
  }
  // lies down flat on whatever it has come to rest on, neither in it nor over it
  settle(o, p, q) {
    o.awake = false
    o.was = null
    o.v.set(0, 0, 0)
    o.w.set(0, 0, 0)
    const from = o.M.clone(), mid = m.clone(), to = q.clone()
    if (!/soft|egg/.test(o.snd) || o.size.y < 0.03) {
      const e = o.M.elements, k = [0, 1, 2].sort((a, b) => Math.abs(e[b * 4 + 1]) - Math.abs(e[a * 4 + 1]))[0], axis = V(e[k * 4], e[k * 4 + 1], e[k * 4 + 2]).multiplyScalar(Math.sign(e[k * 4 + 1]))
      if (axis.y > 0.95) to.premultiply(new THREE.Quaternion().setFromUnitVectors(axis, UP))
    }
    let gap = 9
    for (const k of o.touch) { r.copy(k).applyQuaternion(to).add(mid); const h = this.solid.ray([r.x, r.y + 0.05, r.z], [0, -1, 0], 0.12, o); if (h && h.t > 0.025 && h.n[1] > 0.5) gap = Math.min(gap, h.t - 0.05) } // (not the rim of a bowl it leans on)
    if (gap < 9) mid.y -= gap
    o.M.compose(mid.sub(t.copy(o.c).applyQuaternion(to)), to, ONE)
    o.nest = { from, to: o.M.clone(), k: 0 }
    // in a drawer that is open, or on a chair: then it goes along
    const d = o.base?.door
    if (d && (d.kind === 'slide' || d.open > 0)) o.on = { d, off: d.M.clone().invert().multiply(o.M) }
    o.base = null
    this.dirty = true
  }
  knock(o, speed, hit, at) {
    if (this.t - (o.last ?? -9) < 0.07) return
    o.last = this.t
    const on = hit.who instanceof Thing ? hit.who.snd : this.place.sounds?.(at) || 'wood'
    this.event('knock:' + o.snd + ':' + on, clamp(speed / 5, 0.04, 1), at)
    if ((o.snd === 'egg' && speed > 1.3) || (o.snd === 'china' && speed > 3.4)) this.break(o, hit, at)
  }
  // an egg leaves a mess, a plate six pieces
  break(o, hit, at) {
    const egg = o.snd === 'egg', S = Object.values(this.list).filter((s) => s.spare === (egg ? 'egg' : 'china'))
    if (!S.length) return
    o.gone = true
    o.awake = false
    o.M.makeTranslation(0, -9, 0)
    this.dirty = true
    this.event(egg ? 'splat' : 'smash', 1, at)
    this.event('broken:' + o.name, 1, at)
    if (egg) {
      const s = S.sort((a, b) => (a.used || 0) - (b.used || 0))[0], n = V(...hit.n)
      s.used = this.t + 1
      s.gone = false
      s.M.compose(at.clone().addScaledVector(n, 0.003), new THREE.Quaternion().setFromUnitVectors(UP, n).multiply(new THREE.Quaternion().setFromAxisAngle(UP, this.t * 7)), ONE)
      return
    }
    o.M.decompose(p0, q0, s0)
    q0.setFromAxisAngle(UP, this.t * 5)
    for (const s of S) {
      const a = V(...s.at.map((v, k) => (k === 1 ? 0 : v))).multiplyScalar(clamp(o.r / 0.13, 0.45, 1)).applyQuaternion(q0)
      s.gone = false
      s.M.compose(at.clone().add(a).add(V(0, 0.03, 0)), q0.clone(), ONE)
      this.free(s, V(a.x * 9, 0.7 + 0.5 * Math.sin(s.i), a.z * 9).addScaledVector(o.v, 0.25), V(4 * Math.sin(s.i * 3), 2, 5 * Math.cos(s.i * 2)))
    }
  }
  // what lies about throws its shadow where it lies
  lay() {
    this.dirty = false
    const out = []
    for (const n in this.list) {
      const o = this.list[n]
      if (o.gone || o.held || o.awake || !o.can || this.boxed(o)) continue
      out.push(...this.shadow(o))
    }
    this.place.lie(out)
  }
  shadow(o) {
    o.M.decompose(p0, q0, s0)
    const mid = m.copy(o.c).applyMatrix4(o.M).clone()
    return o.rods.map(([a, b, w]) => [a.clone().applyQuaternion(q0).add(mid).toArray(), b.clone().applyQuaternion(q0).add(mid).toArray(), w])
  }
  // the cupboard it is in, if it is in one
  boxed(o) {
    if (o.on && o.on.d.kind !== 'slide') return null
    return this.cellOf(o)
  }
  cellOf(o) {
    o.middle(m)
    return this.cells.find((b) => m.x > b.lo[0] && m.x < b.hi[0] && m.y > b.lo[1] && m.y < b.hi[1] && m.z > b.lo[2] && m.z < b.hi[2]) || null
  }
  light(dt, w) {
    const { place: room, glow, solid } = this, K = this.lamps || []
    this.turn = ((this.turn || 0) + 1) % 997
    let q = 0
    for (const n in this.list) {
      const o = this.list[n], b = this.boxed(o), at = o.middle(m).toArray(), sh = o.sh.fill(0)
      // who sees it: a ray to every lamp now and then, more often if it is on its way
      if ((q++ + this.turn) % (o.held || o.awake ? 3 : 24) === 0 || this.fresh) o.aim = K.map((L) => (!L ? 0 : b && b.n !== 'fridge' && this.gap(b.n) < 0.3 ? 0 : seen(solid, at, L, o, null, this.J.sun)))
      if (o.aim) for (let i = 0; i < 3; i++) o.see[i] += ((o.aim[i] ?? 0) - o.see[i]) * (this.fresh ? 1 : 1 - Math.exp(-14 * dt))
      if (b) {
        const g = this.gap(b.n)
        glow.inside(b.i, w.map((v, l) => (this.J.lights[l] === 'fridge' ? v : v.map((x) => x * g))), 1, sh)
      } else {
        // by the hob the light is known better
        const near = this.hob ? clamp(1.7 - Math.hypot(at[0] - this.hob[0], at[1] - this.hob[1] - 0.1, at[2] - this.hob[2]) / 0.3, 0, 1) : 0
        if (near < 1) glow.at(at, w, 1 - near, sh)
        if (near > 0) { const u = clamp((at[1] - 1.06) / 0.4, 0, 1); w.forEach((v, l) => { const H = this.J.hob[l]; for (let c = 0; c < 27; c++) sh[c] += near * v[c % 3] * (H[0][c] * (1 - u) + H[1][c] * u) }) }
      }
      const up = o.held || o.awake ? -9 : at[1] - Math.abs(o.M.elements[1]) * o.size.x / 2 - Math.abs(o.M.elements[5]) * o.size.y / 2 - Math.abs(o.M.elements[9]) * o.size.z / 2
      room.lit(o.i, sh, 1, up, o.size.y, 0.85, o.see)
      room.put(o.i, o.M)
    }
    for (const n in this.doors) {
      const d = this.doors[n], g = d.g.clone().applyMatrix4(d.M), at = d.box[0], mid = V((at.lo[0] + at.hi[0]) / 2, (at.lo[1] + at.hi[1]) / 2, (at.lo[2] + at.hi[2]) / 2).applyMatrix4(d.M), sh = (d.sh ||= new Float32Array(27)).fill(0)
      if (d.open > 0) { glow.at(mid.toArray(), w, 1, sh); if (this.turn % 6 === 0 || !d.see) d.see = K.map((L) => (L ? seen(solid, g.addScaledVector(V(...d.out), 0.05).toArray(), L, null, d, this.J.sun) : 0)) }
      room.lit(d.i, sh, d.kind === 'slide' ? clamp(d.open * 0.5, 0, 0.5) : clamp(d.open * 2.2, 0, 1), -9, 1, 0, d.see || [0, 0, 0])
      room.put(d.i, d.M)
    }
    this.fresh = false
  }
}
const BOUNCE = { tin: 0.35, china: 0.2, glass: 0.25, plastic: 0.4, wood: 0.35, steel: 0.45, soft: 0.22, carton: 0.18, bag: 0.05, paper: 0.05, egg: 0 }
// is the way from there to a lamp free of furniture? L: [x, y, z], or a direction far away if it has a fourth number: the sun, through a window unless one is outside
export function seen(solid, at, L, o, door, outside) {
  const d = L.length > 3 ? [L[0], L[1], L[2]] : [L[0] - at[0], L[1] - at[1], L[2] - at[2]], l = Math.hypot(...d), u = d.map((v) => v / l), h = solid.ray(at, u, L.length > 3 ? 12 : l - 0.12, o)
  return !h || (door && h.who?.door === door) || (L.length > 3 && !outside && h.t > 2.2 && at[2] - h.t * -u[2] < -2.4) ? 1 : 0
}
