import * as THREE from 'three/webgpu'

// What one can do something with. Whatever is nearest to the middle of the picture and within reach gets the finder's brackets, and one button
// does the one thing that makes sense there: open, shut, take, put down, hand over, switch, ask.
const FAR = 1.5, // how far away something can be
  WHO = 2.7 // and somebody
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), V = (a) => new THREE.Vector3(...a)

export class Uses {
  constructor(sim) {
    Object.assign(this, { sim, over: null, held: 0, spots: sim.tape.spots || [] })
  }
  // all there is, as [what kind, which, where it is, how big, what it's called when one does it]
  *all() {
    const { sim } = this, { things, you, who, tape } = sim, full = !!you.mine
    for (const n in things.doors) { const d = things.doors[n]; yield ['door', d, d.handle.toArray(), 0.075, d.verb || (d.to > 0.5 ? 'close' : 'open')] }
    if (!full) for (const n in things.list) { const o = things.list[n]; if (o.can && (!o.held || (who.got === o && !who.doing('act'))) && !o.gone && !o.spare) yield ['thing', o, o.middle().toArray(), Math.max(0.035, o.r * 0.75), 'take'] }
    for (const s of this.spots) if (!s.when || s.when(sim)) yield ['spot', s, typeof s.at === 'function' ? s.at(sim) : s.at, s.size || 0.06, typeof s.verb === 'function' ? s.verb(sim) : s.verb]
    const c = who.joint(9)
    yield ['who', who, [c[0], c[1] + 0.12, c[2]], 0.30, full && tape.acts?.takes && Math.hypot(c[0] - sim.eye[0], c[2] - sim.eye[2]) < 1.75 && !who.doing('act') ? 'give' : 'ask']
  }
  step(dt) {
    this.over = this.sim.auto || this.sim.you.busy ? null : this.find(this.sim.ahead, this.over)
  }
  // a finger somewhere on the picture: that way, and not too exactly
  tap(d) {
    if (this.sim.you.busy) return true
    this.over = this.find(d, null, 1.6)
    return !!this.over && this.press()
  }
  // d: which way; was: what it was a moment ago, which it stays if there is little between them
  find(d, was, easy = 1) {
    const { sim } = this, { eye, room, you } = sim, wide = (sim.fov / 45) * easy
    // out of doors one bends down for what lies on the ground
    const far = sim.tape.reach || FAR
    room.solid.racks = !!you.mine // a wire shelf is a place to put something, and otherwise one looks through it
    const hit = room.solid.ray(eye, d, far + 0.4), found = [], under = hit?.who
    room.solid.racks = false
    for (const [kind, ref, at, size, verb] of this.all()) {
      const v = [at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]], r = Math.hypot(...v)
      if (r > (kind === 'who' ? WHO : far) || r < 0.05) continue
      const cos = (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / r, off = Math.acos(clamp(cos, -1, 1)), tol = Math.atan(size / r) + (kind === 'who' ? 0.05 : 0.10) * wide
      // whatever the middle of the picture lies on counts, wherever its handle is
      const on = kind === 'door' ? under?.door === ref : under === ref
      if (off > tol && !(on && off < 0.62)) continue
      found.push({ kind, ref, at, size, verb, v, r, score: (on ? Math.min(0.35, off / tol) : off / tol) + (kind === 'who' ? 0.35 : 0) + r * 0.12 - (was?.ref === ref ? 0.2 : 0) })
    }
    found.sort((a, b) => a.score - b.score)
    for (const f of found.slice(0, 4)) {
      // and it can be seen from here
      const h = f.kind === 'who' ? null : room.solid.ray(eye, f.v.map((x) => x / f.r), f.r, f.kind === 'thing' ? f.ref : null)
      if (h && h.t < f.r - f.size - 0.05 && !(f.kind === 'door' && h.who?.door === f.ref)) continue
      return f
    }
    // with something in the hand: is there a place to put it?
    const at = hit && hit.t < far && [0, 1, 2].map((k) => eye[k] + d[k] * hit.t), own = at && sim.tape.touch?.(sim, hit, at)
    if (own) return { kind: 'spot', ref: own, at, size: own.size || 0.06, verb: own.verb }
    if (you.mine && hit && hit.n[1] > 0.7 && hit.t < far) return { kind: 'flat', at: [0, 1, 2].map((k) => eye[k] + d[k] * hit.t), size: Math.max(0.05, you.mine.r * 0.7), verb: 'put' }
    return null
  }
  // the one button. Says whether there was anything to do
  press() {
    const { sim } = this, { you, things } = sim, o = this.over
    if (you.busy) return true
    if (!o || o.kind === 'who') {
      if (o && you.mine && o.verb === 'give' && !sim.who.doing('act')) return void sim.give(), true
      return false
    }
    if (o.kind === 'door') { you.do(you.use(o.ref)); sim.tell((o.ref.to > 0.5 ? 'close:' : 'open:') + o.ref.name) }
    else if (o.kind === 'thing') {
      // back from whoever has it
      if (o.ref.held) { sim.who.got = null; sim.who.run(sim.who.lets(things), 'arm') }
      you.do(you.take(o.ref)); sim.tell('take:' + o.ref.name)
    }
    else if (o.kind === 'flat') you.do(you.put(o.at))
    else if (o.kind === 'spot' && o.ref.bare) o.ref.use(sim, o.at)
    else if (o.kind === 'spot') { const at = V(o.at), dir = o.ref.dir || at.clone().sub(V(sim.eye)).normalize().toArray(); you.do(you.press(o.at, dir, () => o.ref.use(sim))) }
    return true
  }
  // the other one: down and up again drops what is in the hand, held for a moment it is thrown
  wind(down, dt) {
    const { you } = this.sim
    if (!you.mine || you.busy) { this.held = 0; return }
    if (down) this.held += dt
    else if (this.held > 0) { you.do(you.throw(this.held < 0.18 ? 0 : clamp((this.held - 0.1) / 0.8, 0.15, 1))); this.held = 0 }
  }
}
