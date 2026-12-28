// The talk. Every question is something you can ask, and what follows is a list: a line that is said (its name), or something that
// happens. What there is to ask is the tape's business (tapes/*/tape.js).
const PAUSE = { q: 0.45, a: 0.4, n: 0.4, p: 0.35 }

export class Talk {
  // words: every line's place in the sound file, how long it lasts, how loud it is thirty times a second, and what it does to a mouth
  constructor(tape, words, on) {
    Object.assign(this, { script: tape.script, list: tape.list?.(null) || Object.keys(tape.script), words, on })
    this.asked = new Set()
    this.reset()
  }
  // list: what there is to ask, if that depends on whom and when
  reset(list) {
    if (list) this.list = list
    Object.assign(this, { plan: [], line: null, last: null, t: 0, wait: 1.2, rest: 0 })
    this.at = Math.max(0, this.list.findIndex((q) => !this.asked.has(q)))
  }
  get busy() {
    return this.plan.length > 0 || !!this.line
  }
  get offer() {
    return this.list[this.at]
  }
  another(by = 1) {
    this.at = (this.at + by + this.list.length) % this.list.length
  }
  ask(id = this.offer) {
    if (this.busy || this.on.busy()) return false
    this.asked.add(id)
    // (a question that is no question takes one somewhere else on the tape)
    this.plan = [...(this.script[id][0].cut ? [] : ['q_' + id]), ...this.script[id]]
    this.wait = 0
    this.now = id
    // the next one that has not been asked yet; when all have, simply the next one
    const n = this.list.length,
      i = this.list.indexOf(id),
      later = Array.from({ length: n }, (_, k) => this.list[(i + 1 + k) % n])
    this.at = this.list.indexOf(later.find((q) => !this.asked.has(q)) ?? later[0])
    return true
  }
  // something the cook has to say without being asked, or several things. later: seconds from now
  note(id, later = 0.35) {
    if (this.busy) return false
    this.plan = [id].flat().filter((l) => typeof l !== 'string' || this.words[l])
    if (!this.plan.length) return false
    this.wait = later
    this.free = true // it is said whatever the hands are doing
    return true
  }
  hush() {
    this.plan = []
    this.line = null
    this.wait = 0
  }
  step(dt) {
    this.rest = this.busy ? 0 : this.rest + dt
    if (this.line) {
      this.t += dt
      if (this.t < this.words[this.line][1]) return
      this.wait = PAUSE[this.line[0]] ?? PAUSE.a
      this.line = null
    }
    if (!this.plan.length) return
    if ((this.wait -= dt) > 0) return
    // whatever is being done is finished first, unless the line is meant to be said meanwhile
    if (this.on.busy() && !this.plan[0].over && !this.free) return
    this.free = false
    let next = this.plan.shift()
    while (next.over) next = next.over
    if (typeof next === 'string') {
      this.line = this.last = next
      this.t = 0
      this.on.said(next)
    } else if (next.hold) this.wait = next.hold
    else this.on.does(next)
  }
  // what the line does to the mouth of whoever is being filmed, and how many seconds of it are over (tools/voices/lips.py)
  get lips() {
    const l = this.line && this.words[this.line][3]
    return l ? [l, this.t] : null
  }
  // how loud whoever is being filmed talks: -1 when it isn't theirs that is talking
  get voice() {
    if (!this.line || /^[qp]/.test(this.line)) return -1
    const e = this.words[this.line][2],
      f = this.t * 30,
      i = Math.floor(f),
      v = (k) => (e.charCodeAt(Math.min(e.length - 1, Math.max(0, k))) - 48) / 9
    return v(i) + (v(i + 1) - v(i)) * (f - i)
  }
}
