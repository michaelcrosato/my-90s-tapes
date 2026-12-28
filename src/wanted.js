// What somebody has written on the cassette's label: the shots he would like to have. A shot counts once it has been in the picture for long
// enough while the tape was running. tape.wanted: { name: [seconds, (look) => is it there?] }
export class Wanted {
  constructor(sim, rec, keep) {
    Object.assign(this, { sim, rec, list: Object.entries(sim.tape.wanted || {}).map(([id, [s, there]]) => ({ id, s, there, t: 0, got: false }))})
    this.keep = keep
    // those one has been told about, because they would have counted if the tape had been running; and for how much longer that is on the screen
    this.told = new Set()
    this.word = 0
    for (const w of this.list) w.got = !!keep.was?.includes(w.id)
  }
  get got() {
    return this.list.filter((w) => w.got).length
  }
  // How big something is in the picture, half its height being 1; 0 if it is not in it, or something stands before it. at: where, r: how big it is in metres
  sees(at, r = 0.1, wall = true) {
    const { sim, rec } = this, p = rec.spot(sim, at, r)
    if (!p || p[0] < 0.03 || p[0] > 0.97 || p[1] < 0.03 || p[1] > 0.97) return 0
    if (wall) {
      const e = sim.eye, d = [0, 1, 2].map((k) => at[k] - e[k]), l = Math.hypot(...d), hit = sim.room.solid?.ray(e, d.map((v) => v / l), l)
      if (hit && hit.t < l - r * 1.4 - 0.05) return 0
    }
    return p[2] * 2
  }
  // whoever is being filmed: how big the face is, if one sees it and not the back of the head
  get face() {
    const { sim } = this, w = sim.who, f = w.skull(0, 0.02, 0.09), b = w.skull(0, 0.02, 0), n = [f[0] - b[0], f[1] - b[1], f[2] - b[2]], e = sim.eye, d = [e[0] - f[0], e[1] - f[1], e[2] - f[2]]
    return n[0] * d[0] + n[1] * d[1] + n[2] * d[2] > 0.35 * Math.hypot(...n) * Math.hypot(...d) ? this.sees(f, 0.11, false) : 0
  }
  thing(name, r) {
    const o = this.sim.things.list[name]
    return o && !o.gone ? this.sees(o.middle().toArray(), r ?? o.r) : 0
  }
  // something that whoever is being filmed holds, or has put down beside his work, and he in the picture with it
  has(name) {
    const { sim } = this, o = sim.things.list[name], w = sim.who
    return !!o && (o.held?.by === w || (!o.held && sim.things.cellOf(o)?.n !== 'fridge' && Math.hypot(o.M.elements[12] - w.at[0], o.M.elements[14] - w.at[1]) < 1.3)) && this.thing(name) > 0.02 && this.face > 0
  }
  // how far away the face is
  get away() {
    const f = this.sim.who.skull(0, 0.02, 0.09), e = this.sim.eye
    return Math.hypot(f[0] - e[0], f[1] - e[1], f[2] - e[2])
  }
  // on: the tape is running. Says which one has just been got
  step(dt, on) {
    const { sim } = this
    this.word = on ? 0 : Math.max(0, this.word - dt)
    if (sim.auto || sim.bits > 0.02) return null
    for (const w of this.list) {
      if (w.got) continue
      w.t = Math.max(0, w.t + (w.there(this, sim) ? dt : -1.5 * dt))
      if (w.t < w.s) continue
      w.t = w.s
      if (!on) {
        if (!this.told.has(w.id) && this.told.size < 3) { this.told.add(w.id); this.word = 3 }
        continue
      }
      w.got = true
      this.keep.put(this.list.filter((q) => q.got).map((q) => q.id))
      return w.id
    }
    return null
  }
}
