import * as THREE from 'three/webgpu'

// A face. Every blob of it knows how far it goes when the jaw opens, a corner of the mouth is drawn up, a lid falls: 28 such movements, which are
// added up here for every picture (make-person/head/). What the mouth does while something is said was worked out from the sound beforehand
// (tools/voices/lips.py); the lids, the looks and the moods are worked out here.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  ease = (c, t, r, dt) => t + (c - t) * Math.exp(-r * dt),
  sm = (t) => t * t * (3 - 2 * t)
const FINE = 16000 // a sixteenth of a millimetre is the smallest step; ten bits an axis
// what the sound decides, in the order in which lips.py writes it down
export const LIPS = ['jawOpen', 'mouthClose', 'mouthFunnel', 'mouthPucker', 'smile', 'mouthFrown', 'mouthStretch', 'mouthRollLower', 'mouthShrugLower', 'mouthShrugUpper', 'mouthPress', 'mouthLowerDown', 'mouthUpperUp', 'cheekPuff']
const SIX = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', VALUE = new Float32Array(128)
for (let i = 0; i < 64; i++) VALUE[SIX.charCodeAt(i)] = (i / 63) ** 2
// how somebody feels, as movements: what the face goes to when nothing else is asked of it
export const MOODS = {
  calm: { smile: 0.06 },
  kind: { smile: 0.17, cheekSquint: 0.10, browInnerUp: 0.05 },
  glad: { smile: 0.34, cheekSquint: 0.28, browOuterUp: 0.08 },
  laughs: { smile: 0.72, cheekSquint: 0.62, eyeSquint: 0.25, mouthUpperUp: 0.14, browInnerUp: 0.12 },
  sly: { mouthSmileL: 0.5, mouthDimple: 0.2, eyeSquint: 0.3, browOuterUpR: 0.42 },
  wonders: { browInnerUp: 0.5, browOuterUp: 0.5, eyeWide: 0.3 },
  startled: { browInnerUp: 0.75, browOuterUp: 0.8, eyeWide: 0.85, jawOpen: 0.16, mouthStretch: 0.16 },
  thinks: { browDown: 0.26, mouthPress: 0.34, eyeSquint: 0.16, mouthDimple: 0.2 },
  wary: { browDown: 0.34, browInnerUp: 0.24, eyeSquint: 0.18, mouthPress: 0.2, mouthFrown: 0.12 },
  grave: { browInnerUp: 0.34, mouthFrown: 0.24, browDown: 0.12 },
  strains: { browDown: 0.5, noseSneer: 0.3, eyeSquint: 0.45, mouthPress: 0.4 },
}
const BOTH = { smile: ['mouthSmileL', 'mouthSmileR'], browOuterUp: ['browOuterUpL', 'browOuterUpR'] }

export class Face {
  // d: what splats.js read; J: where the eyes are; temper: the mood this one falls back to
  constructor(d, J, temper = 'calm', lively = 1) {
    Object.assign(this, { d, temper, lively })
    const K = (this.K = d.names.length), n = d.n
    this.no = Object.fromEntries(d.names.map((k, i) => [k, i]))
    this.w = new Float32Array(K) // how far each movement has got
    this.last = new Float32Array(K).fill(9)
    this.go = new Float32Array(n * 3)
    this.H = Math.ceil(n / 1024)
    this.pix = new Uint32Array(1024 * this.H * 2)
    this.tex = new THREE.DataTexture(this.pix, 1024, this.H, THREE.RGIntegerFormat, THREE.UnsignedIntType)
    this.tex.magFilter = this.tex.minFilter = THREE.NearestFilter
    this.tex.generateMipmaps = false
    // only the blobs a movement has anything to do with
    this.list = d.names.map((_, k) => {
      const v = d.val, o = k * n * 3, at = []
      for (let i = 0; i < n; i++) if (v[o + i * 3] || v[o + i * 3 + 1] || v[o + i * 3 + 2]) at.push(i)
      const by = new Float32Array(at.length * 3)
      at.forEach((i, j) => { for (let a = 0; a < 3; a++) by[j * 3 + a] = v[o + i * 3 + a] * d.step[k] })
      return { at: Uint32Array.from(at), by }
    })
    // the lids slide over the eyes and not through them
    this.eyes = [23, 24].map((j) => J.slice(j * 3, j * 3 + 3))
    this.lids = this.eyes.map((c) => { const l = []; for (let i = 0; i < n; i++) { const x = d.pos[i * 3] - c[0], y = d.pos[i * 3 + 1] - c[1], z = d.pos[i * 3 + 2] - c[2]; if (!d.stiff[i] && z > 0 && x * x + y * y + z * z < 0.021 ** 2) l.push(i) } return Uint32Array.from(l) })
    this.still = 0
    this.reset()
    this.add()
    this.add()
  }
  reset() {
    this.w.fill(0)
    this.mood = {}
    this.feel = null
    this.feels = 0
    this.t = 0
    this.wink = 1.7
    this.lid = 0
    this.glare = 0
    this.raise = this.raised = 0
    this.lips = new Float32Array(LIPS.length)
  }
  // to be in a mood for a while
  be(mood, seconds = 2) {
    this.feel = MOODS[mood] ? mood : null
    this.feels = seconds
  }
  put(name, v) {
    const k = this.no[name]
    if (k !== undefined) this.w[k] += v
  }
  // line: what lips.py wrote down for the line being said, at: how far on it is in seconds; look: how far the eyes are turned up or down;
  // loud: how loud it is; glare: how much of a lamp shines into them
  step(dt, line, at, look, loud, glare = 0) {
    this.t += dt
    const { w, lips } = this, m = LIPS.length
    w.fill(0)
    // the mouth, a little ahead of the sound, as mouths are
    if (line) {
      const f = Math.max(0, (at + 0.045) * 30), n = line.length / m, i = Math.min(n - 1, Math.floor(f)), j = Math.min(n - 1, i + 1), a = f - Math.floor(f)
      for (let k = 0; k < m; k++) lips[k] = VALUE[line.charCodeAt(i * m + k)] * (1 - a) + VALUE[line.charCodeAt(j * m + k)] * a
    } else for (let k = 0; k < m; k++) lips[k] = ease(lips[k], 0, 11, dt)
    // the mood comes over a face and leaves it slowly. A mouth that talks keeps less of it
    if ((this.feels -= dt) < 0) this.feel = null
    const want = MOODS[this.feel || this.temper], talk = line ? 1 : 0
    this.talk = ease(this.talk || 0, talk, 6, dt)
    for (const k in want) this.mood[k] ??= 0
    for (const k in this.mood) this.mood[k] = ease(this.mood[k], want[k] || 0, this.feel ? 5.5 : 2.2, dt)
    for (const k in this.mood) {
      const v = this.mood[k] * (/^(mouth|jaw)/.test(k) ? 1 - 0.75 * this.talk : k === 'smile' ? 1 - 0.35 * this.talk : 1)
      for (const q of BOTH[k] || [k]) this.put(q, v)
    }
    for (let k = 0; k < m; k++) for (const q of BOTH[LIPS[k]] || [LIPS[k]]) this.put(q, lips[k])
    // brows go up with what is stressed, and now and then for no reason
    if (loud > 0.62 && !this.raise && Math.sin(this.t * 7.7) > 0.1) this.raise = 0.55 + 0.3 * Math.sin(this.t * 3.1)
    this.raise = Math.max(0, this.raise - dt)
    this.raised = ease(this.raised, this.raise ? 1 : 0, this.raise ? 12 : 4, dt)
    const stir = 0.05 * Math.sin(this.t * 0.9 + 1.3 * Math.sin(this.t * 0.37))
    this.put('browInnerUp', (0.26 * this.raised + Math.max(0, stir)) * this.lively)
    this.put('browOuterUpL', 0.32 * this.raised * this.lively)
    this.put('browOuterUpR', (0.26 * this.raised + Math.max(0, -stir)) * this.lively)
    // in the light of a lamp they shut for a moment, and then they are narrow
    if (glare > 0.4 && this.glare < 0.1 && this.wink > 0.1) this.wink = 0.06
    this.glare = ease(this.glare, glare, glare > this.glare ? 7 : 1.6, dt)
    this.put('eyeSquint', 0.6 * this.glare)
    this.put('cheekSquint', 0.35 * this.glare)
    this.put('browDown', 0.4 * this.glare)
    // lids: they go along with the eyes, and shut for a sixth of a second every now and then
    if ((this.wink -= dt) < -0.19) this.wink = 1.0 + 4.4 * Math.abs((Math.sin(this.t * 12.9898) * 43758.5453) % 1) * (line ? 1 : 0.8)
    this.lid = this.wink < 0 ? sm(clamp(Math.min(-this.wink / 0.065, (0.19 + this.wink) / 0.10), 0, 1)) : 0
    this.put('eyeLookDown', clamp(look * 2.6, 0, 0.9) * (1 - this.lid))
    this.put('eyeLookUp', clamp(-look * 2.6, 0, 0.7) * (1 - this.lid))
    if (this.lid) { this.w[this.no.eyeWide] *= 1 - this.lid; this.w[this.no.eyeSquint] *= 1 - this.lid }
    this.put('eyeBlink', 1.12 * this.lid)
    // lips that are shut stay shut however far the jaw has gone
    w[this.no.mouthClose] = Math.min(w[this.no.mouthClose], w[this.no.jawOpen] * 0.95)
    for (let k = 0; k < this.K; k++) w[k] = clamp(w[k], 0, 1.15)
    this.add()
  }
  add() {
    const { w, last, go, pix, d } = this
    let same = true
    for (let k = 0; k < this.K; k++) if (Math.abs(w[k] - last[k]) > 0.0015) { same = false; break }
    this.still = same ? this.still + 1 : 0
    if (this.still > 1) return
    if (!same) {
      last.set(w)
      go.fill(0)
      for (let k = 0; k < this.K; k++) {
        const v = w[k]
        if (v < 0.002) continue
        const { at, by } = this.list[k]
        for (let j = 0, o = 0; j < at.length; j++, o += 3) { const i = at[j] * 3; go[i] += v * by[o]; go[i + 1] += v * by[o + 1]; go[i + 2] += v * by[o + 2] }
      }
      const r = d.ball + 0.0007, P = d.pos
      this.lids.forEach((l, e) => {
        const [a, b, c] = this.eyes[e]
        for (const n of l) { const i = n * 3, x = P[i] + go[i] - a, y = P[i + 1] + go[i + 1] - b, z = P[i + 2] + go[i + 2] - c, q = x * x + y * y + z * z; if (q < r * r) { const k = r / Math.sqrt(q) - 1; go[i] += x * k; go[i + 1] += y * k; go[i + 2] += z * k } }
      })
    }
    // the last picture's place first, then this one's
    for (let i = 0, o = 0; i < d.n; i++, o += 2) {
      const a = i * 3, q = (v) => clamp(Math.round(v * FINE) + 512, 0, 1023)
      pix[o] = pix[o + 1]
      pix[o + 1] = q(go[a]) | (q(go[a + 1]) << 10) | (q(go[a + 2]) << 20)
    }
    this.tex.needsUpdate = true
  }
}
// a face that does not move, for whoever has none
export const none = new THREE.DataTexture(new Uint32Array([0x20080200, 0x20080200]), 1, 1, THREE.RGIntegerFormat, THREE.UnsignedIntType)
none.needsUpdate = true
