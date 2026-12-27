// The scenes the tape plays by itself when somebody films it for a trailer: window.attract.clips are their names, and play(name) starts one
// from its beginning and says when it is over. Each is one take. (Left alone, the page simply films and asks by itself: sim.js.)
export class Attract {
  // quiet: puts away whatever is open
  constructor(D, quiet) {
    Object.assign(this, { D, quiet, clips: D.tape.clips, clip: null, done: null, after: 0 })
  }
  get on() {
    return !!this.clip
  }
  play(name) {
    const c = this.clips[name],
      { sim, rec } = this.D
    if (!c) return Promise.reject(new Error(`no scene called ${name}; there are ${Object.keys(this.clips).join(', ')}`))
    this.finish()
    this.was = { device: rec.device, shown: sim.shown, light: sim.torch, scene: { ...sim.scene } }
    this.quiet()
    this.clip = c
    this.t = 0
    rec.use(c.cam || 'tape')
    sim.torch = c.light ?? (this.D.tape.lamp?.(c.scene) || 0)
    sim.shown = 0
    sim.cut(c.shot, c.scene)
    if (c.lamps) sim.switch(c.lamps)
    sim.hand(false)
    sim.shotT = 0
    this.asked = false
    return new Promise((ok) => (this.done = ok))
  }
  step(dt) {
    const c = this.clip,
      { sim } = this.D
    if (!c) return
    this.t += dt
    sim.talk.rest = 0 // no other question comes up by itself
    if (!this.asked && this.t > 0.5) {
      this.asked = true
      if (c.tour) sim.walk(c.tour)
      else sim.talk.ask(c.ask)
    }
    if (c.made) sim.shown = this.t > c.made[2] ? 0 : this.t > c.made[1] ? 2 : this.t > c.made[0] ? 1 : 0
    if (this.asked && !sim.tour && !sim.talk.busy && !sim.who.doing('act') && this.t > 2 && (this.after += dt) > 0.8) this.finish()
  }
  // it is over. Says whether there was anything to end
  finish() {
    if (!this.clip) return false
    const { sim, rec } = this.D
    this.clip = null
    this.after = 0
    rec.use(this.was.device)
    sim.shown = this.was.shown
    sim.torch = this.was.light
    this.done?.()
    this.done = null
    return true
  }
  stop() {
    return this.finish()
  }
}
