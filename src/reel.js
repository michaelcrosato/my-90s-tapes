import { CanvasTarget } from 'three/webgpu'

// What somebody films is kept: the picture without anything written over it, and the sound as the camcorder hears it, as a film like any other.
// It stays in this browser until it is saved or shared, and the next one takes its place.
const KINDS = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,opus', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
export const LONGEST = 180 // seconds
const STRIP = 48 // as many small pictures are kept of a film, to wind it back
export class Reel {
  static get kind() {
    return typeof MediaRecorder === 'undefined' ? null : KINDS.find((k) => MediaRecorder.isTypeSupported(k)) || null
  }
  // D: the tape; sound(): what makes its sound, if it is on; ended: called when a film is ready, or null if nothing came of it
  constructor(D, sound, ended) {
    Object.assign(this, { D, sound, ended, film: null, t: 0, rec: null })
  }
  get on() {
    return !!this.rec
  }
  start() {
    const kind = Reel.kind
    if (this.on || !kind) return false
    // as big as a good tape needs, in the shape of the window
    const a = innerWidth / innerHeight, k = Math.sqrt(864000 / a), even = (v) => Math.max(16, Math.round(v / 8) * 8)
    this.w = even(k * a)
    this.h = even(k)
    const from = Object.assign(document.createElement('canvas'), { width: this.w, height: this.h })
    this.target = new CanvasTarget(from)
    this.target.setSize(this.w, this.h, false)
    // (through an ordinary canvas: not every browser makes a film of the other kind)
    this.sheet = Object.assign(document.createElement('canvas'), { width: this.w, height: this.h })
    this.pen = this.sheet.getContext('2d', { alpha: false })
    this.from = from
    this.stream = this.sheet.captureStream(30)
    const snd = this.sound()
    if (snd) {
      this.ear = snd.c.createGain()
      this.ear.gain.value = 0.85
      const to = snd.c.createMediaStreamDestination()
      snd.whole.connect(this.ear).connect(to)
      for (const track of to.stream.getAudioTracks()) this.stream.addTrack(track)
      this.snd = snd
    }
    const parts = []
    try {
      this.rec = new MediaRecorder(this.stream, { mimeType: kind, videoBitsPerSecond: 9e6, audioBitsPerSecond: 128000 })
    } catch {
      this.clean()
      return false
    }
    this.t = 0
    this.n = 0
    this.strip = []
    this.gap = 0.2
    this.rec.ondataavailable = (e) => e.data.size && parts.push(e.data)
    this.rec.onerror = () => this.stop()
    this.rec.onstop = () => {
      const type = kind.split(';')[0], blob = new Blob(parts, { type })
      const { t, w, h, strip } = this
      this.clean()
      if (this.film) URL.revokeObjectURL(this.film.url)
      this.film = blob.size > 2000 ? { blob, type, url: URL.createObjectURL(blob), t, w, h, strip, name: `${this.D.tape.id}-tape-${new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-')}.${type.endsWith('mp4') ? 'mp4' : 'webm'}` } : null
      this.ended(this.film)
    }
    this.frame(0)
    this.rec.start(1000)
    return true
  }
  // once for every picture, after it has been shown; thirty a second are enough
  frame(el) {
    if (!this.on && el) return
    this.t += el
    if (el && this.n++ % 2 && el < 0.026) return
    this.D.rec.copy(this.target, this.w, this.h)
    this.pen.drawImage(this.from, 0, 0)
    if (this.t >= this.strip.length * this.gap) {
      const s = Object.assign(document.createElement('canvas'), { width: 240, height: Math.round((240 * this.h) / this.w) })
      s.getContext('2d', { alpha: false }).drawImage(this.sheet, 0, 0, s.width, s.height)
      this.strip.push(s)
      // half as many, twice as far apart
      if (this.strip.length >= STRIP) { this.strip = this.strip.filter((_, i) => i % 2 === 0); this.gap *= 2 }
    }
    if (this.t > LONGEST) this.stop()
  }
  stop() {
    if (this.rec?.state === 'recording') this.rec.stop()
    this.rec = null
  }
  clean() {
    this.rec = null
    if (this.ear) {
      try { this.snd.whole.disconnect(this.ear) } catch { /* it is gone */ }
      this.ear = this.snd = null
    }
    for (const track of this.stream?.getTracks() || []) track.stop()
    this.target?.dispose?.()
    this.target = this.from = this.sheet = this.pen = this.stream = null
  }
  file() {
    return this.film && new File([this.film.blob], this.film.name, { type: this.film.type })
  }
  // may it be passed on from here?
  get shares() {
    try {
      return !!this.film && !!navigator.canShare?.({ files: [this.file()] }) && (document.permissionsPolicy || document.featurePolicy)?.allowsFeature?.('web-share') !== false
    } catch {
      return false
    }
  }
  save() {
    if (!this.film) return
    const a = Object.assign(document.createElement('a'), { href: this.film.url, download: this.film.name })
    document.body.append(a)
    a.click()
    a.remove()
  }
}
// Winds it back on that canvas, as fast as a good machine can: the pictures run backwards under bars of noise. until(): it is to stop
export const rewind = (c, strip, until) => new Promise((done) => {
  const g = c.getContext('2d', { alpha: false }), T = 500 + strip.length * 18, t0 = performance.now(), w = (c.width = strip[0].width), h = (c.height = strip[0].height)
  const f = (now) => {
    const k = Math.max(0, (now - t0) / T)
    if (k >= 1 || until()) return done()
    const p = strip[Math.min(strip.length - 1, Math.floor((1 - k * k * (3 - 2 * k)) * strip.length))]
    // every line of the picture leans over where a bar is
    const bar = (y) => { let b = 0; for (const [at, wide] of [[0.2, 0.05], [0.55, 0.07], [0.88, 0.04]]) { const d = ((((y / h - at - k * 2.6) % 1) + 1.5) % 1) - 0.5; b = Math.max(b, 1 - Math.abs(d) / wide) } return b }
    for (let y = 0; y < h; y += 2) {
      const b = bar(y)
      g.drawImage(p, 0, y, w, 2, b > 0 ? (Math.random() - 0.3) * 26 * b : Math.random() * 1.5, y, w, 2)
      if (b <= 0) continue
      for (let i = 0; i < 9; i++) if (Math.random() < b * 1.2) { g.fillStyle = `rgba(255,255,255,${0.25 + Math.random() * 0.6})`; g.fillRect(Math.random() * w, y, 4 + Math.random() * 40, 1 + (Math.random() < 0.4)) }
    }
    // two arrows
    g.fillStyle = '#fff'
    for (const x of [12, 23]) { g.beginPath(); g.moveTo(x + 10, 10); g.lineTo(x + 10, 24); g.lineTo(x, 17); g.fill() }
    requestAnimationFrame(f)
  }
  f(t0)
})
export const clock = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0')
