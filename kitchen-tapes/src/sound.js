// All sounds are made here, but for the voices. They go through a small microphone with a pumping level, little bass, little treble and
// hiss, as on the tape; with no camera in between one hears them as they are.
const clampv = (x, a, b) => Math.min(b, Math.max(a, x))
const rng = (s) => () => {
  s = (s * 1664525 + 1013904223) >>> 0
  return s / 4294967296
}

export class Sound {
  // book: every spoken line's place in the sound file and how long it lasts; day: morning or night
  constructor(book, day, C = new AudioContext()) {
    this.c = this.C = C
    this.day = day
    this.book = book
    const sr = C.sampleRate,
      g = (this.g = (v, to) => {
        const n = C.createGain()
        n.gain.value = v
        if (to) n.connect(to)
        return n
      }),
      f = (type, hz, q, to) => {
        const n = C.createBiquadFilter()
        n.type = type
        n.frequency.value = hz
        n.Q.value = q
        if (to) n.connect(to)
        return n
      },
      nb = (this.noise = C.createBuffer(1, sr * 4, sr)),
      nd = nb.getChannelData(0),
      loop = (to, rate = 1, buffer = nb) => {
        const s = C.createBufferSource()
        s.buffer = buffer
        s.loop = true
        s.playbackRate.value = rate
        s.connect(to)
        s.start(0, buffer === nb ? Math.random() * 3 : 0)
        return s
      }
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1
    this.out = g(0, C.destination)
    const lim = C.createDynamicsCompressor()
    lim.threshold.value = -5
    lim.knee.value = 3
    lim.ratio.value = 14
    lim.attack.value = 0.002
    lim.release.value = 0.12
    lim.connect(this.out)
    // what the microphone hears, on tape or straight
    const taped = (this.taped = g(1, lim)),
      direct = (this.direct = g(0, lim)),
      wow = C.createDelay(0.05),
      lfo = C.createOscillator()
    wow.delayTime.value = 0.006
    lfo.frequency.value = 0.7
    lfo.connect(g(0.00022, wow.delayTime))
    lfo.start()
    wow.connect(f('lowpass', 7400, 0.6, f('lowpass', 6800, 0.6, taped)))
    const clip = C.createWaveShaper(),
      a = new Float32Array(1025)
    for (let i = 0; i <= 1024; i++) a[i] = Math.tanh((i / 512 - 1) * 1.5)
    clip.curve = a
    clip.oversample = '2x'
    clip.connect(wow)
    const agc = C.createDynamicsCompressor()
    agc.threshold.value = -30
    agc.knee.value = 8
    agc.ratio.value = 5
    agc.attack.value = 0.005
    agc.release.value = 0.9
    agc.connect(g(2.2, clip))
    const pres = f('peaking', 2600, 0.8, agc)
    pres.gain.value = 5
    const mic = g(1)
    mic.connect(f('highpass', 170, 0.7, pres))
    mic.connect(g(0.7, direct))
    loop(g(0.008, f('highpass', 2600, 0.5, taped))) // hiss
    this.motor = g(0.006, f('bandpass', 620, 5, taped)) // the tape drum, heard through the camera's own body
    loop(this.motor)
    this.film = g(0, taped)
    {
      const am = g(0.5, f('bandpass', 1500, 1.4, this.film)),
        o = C.createOscillator()
      o.type = 'square'
      o.frequency.value = 24
      o.connect(g(0.5, am.gain))
      o.start()
      loop(am)
    }
    // hands on the camera, your own feet, and the zoom motor
    this.hands = g(0, f('lowpass', 260, 0.8, mic))
    loop(this.hands, 0.5)
    this.near = g(1, mic)
    this.servo = g(0, f('bandpass', 1150, 3, mic))
    {
      const o = C.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = 187
      o.connect(this.servo)
      o.start()
    }
    // the kitchen: hard walls all round, so everything rings a little
    const room = C.createConvolver(),
      ir = C.createBuffer(2, Math.floor(sr * 0.42), sr)
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c), r = rng(31 + c)
      for (let i = 0, lo = 0; i < d.length; i++) {
        const t = i / sr
        lo += (r() * 2 - 1 - lo) * (0.75 - 0.5 * Math.min(1, t / 0.3))
        d[i] = lo * Math.exp(-t * 15) * (t < 0.004 ? 0 : 1)
      }
    }
    room.buffer = ir
    room.connect(g(0.55, mic))
    this.wet = g(1, mic)
    this.wet.connect(g(0.5, room))
    this.pan = C.createStereoPanner()
    this.pan.connect(this.wet)
    this.say = g(0, f('peaking', 1800, 0.7, this.pan))
    // whoever asks stands beside the camera: close to the microphone, and behind it
    this.ask = g(0.85, f('highshelf', 3500, 0.7, this.wet))
    // where the work is done
    this.hobP = C.createStereoPanner()
    this.hobP.connect(this.wet)
    this.hob = g(1, this.hobP)
    // the refrigerator, always
    this.fridge = g(0.004, mic)
    for (const [hz, v] of [[60, 1], [120, 0.8], [180, 0.25], [240, 0.3], [360, 0.1]]) {
      const o = C.createOscillator()
      o.frequency.value = hz * 1.001
      o.connect(g(v, this.fridge))
      o.start()
    }
    // fat in a hot pan: a hiss with a thousand small bangs in it
    {
      const B = C.createBuffer(1, sr * 4, sr), d = B.getChannelData(0), r = rng(77)
      for (let i = 0; i < d.length; i++) d[i] = (r() * 2 - 1) * 0.16
      for (let k = 0; k < 1500; k++) {
        const i0 = Math.floor(r() * d.length), A = 0.12 + 0.9 * r() ** 5, n = Math.floor(sr * (0.0006 + 0.004 * r())), w = 1500 + 7000 * r()
        for (let i = 0; i < n * 3; i++) d[(i0 + i) % d.length] += A * Math.exp(-i / n) * Math.sin((2 * Math.PI * w * i) / sr) * (r() * 0.6 + 0.4)
      }
      this.fry = g(0, f('highpass', 1300, 0.5, f('lowpass', 9000, 0.5, this.hob)))
      loop(this.fry, 1, B)
      this.fry2 = g(0, f('bandpass', 5200, 0.5, this.hob))
      loop(this.fry2, 1.31, B)
    }
    // gas, and a fire that flutters
    this.gas = g(0.003, f('bandpass', 900, 0.6, this.hob))
    loop(this.gas)
    this.roar = g(0, f('lowpass', 520, 0.6, this.hob))
    loop(this.roar, 0.55)
    this.lick = g(0, f('bandpass', 1500, 0.6, this.hob))
    loop(this.lick, 0.9)
    // birds in the morning, crickets at night: outside, and the window is shut
    {
      const day = this.day, B = C.createBuffer(1, sr * 9, sr), d = B.getChannelData(0), r = rng(day ? 8 : 5)
      if (day)
        for (let k = 0; k < 15; k++) {
          let at = 0.2 + r() * 7.6
          const hz = 2600 + 2200 * r(), n = 2 + Math.floor(5 * r()), vol = 0.15 + 0.6 * r(), up = r() < 0.5 ? 1 : -1
          for (let j = 0; j < n; j++) {
            const L = Math.floor(sr * (0.05 + 0.09 * r())), i0 = Math.floor(at * sr)
            for (let i = 0, ph = 0; i < L && i0 + i < d.length; i++) { const u = i / L; ph += (2 * Math.PI * hz * (1 + up * 0.22 * (u - 0.5) + 0.05 * Math.sin(u * 40))) / sr; d[i0 + i] += vol * Math.sin(ph) * Math.sin(Math.PI * u) ** 1.5 }
            at += 0.1 + 0.12 * r()
          }
        }
      else
        for (const [hz, every, vol, at0] of [[4350, 0.62, 0.6, 0], [4720, 0.81, 0.35, 0.2], [4080, 0.47, 0.2, 0.1]])
          for (let at = at0; at < 8.8; at += every * (0.94 + 0.12 * r()))
            for (let k = 0; k < 3; k++) {
              const i0 = Math.floor((at + k * 0.034) * sr), n = Math.floor(0.021 * sr)
              for (let i = 0; i < n && i0 + i < d.length; i++) d[i0 + i] += vol * Math.sin((2 * Math.PI * hz * i) / sr) * Math.sin((Math.PI * i) / n) ** 2
            }
      this.outside = g(day ? 0.012 : 0.006, f('lowpass', 5200, 0.5, this.wet))
      loop(this.outside, 1, B)
    }
    // a small radio with a tired loudspeaker
    this.radio = g(0, f('highpass', 330, 0.7, f('peaking', 1300, 1.2, f('lowpass', 3300, 0.8, this.wet))))
    if (this.day) loop(this.radio, 1, this.tune())
    loop(g(0.012, this.radio))
    // the thing on the ceiling
    this.alarm = g(0, this.wet)
    for (const [hz, v] of [[3150, 0.7], [6300, 0.25], [9450, 0.1]]) { const o = C.createOscillator(); o.frequency.value = hz; o.connect(g(v, this.alarm)); o.start() }
    this.beat = this.tick = 0
    this.stride = 0
    this.on = null
  }
  // sixteen bars of nothing in particular: guitar, bass, brushes and a clarinet, for the radio
  tune() {
    const C = this.C, sr = C.sampleRate, bpm = 138, q = 60 / bpm, bars = 16, N = Math.floor(bars * 4 * q * sr), B = C.createBuffer(1, N, sr), d = B.getChannelData(0), r = rng(12), hz = (m) => 440 * 2 ** ((m - 69) / 12)
    const add = (t, L, fn) => { const i0 = Math.floor(t * sr), n = Math.floor(L * sr); for (let i = 0; i < n; i++) d[(i0 + i) % N] += fn(i / sr, i) }
    const pluck = (t, m, v, L) => { const n = Math.round(sr / hz(m)), k = Float32Array.from({ length: n }, () => r() * 2 - 1); let p = 0, y = 0; add(t, L, (s) => { const x = k[p], z = k[(p + 1) % n]; k[p] = (x + z) * 0.497; p = (p + 1) % n; y += (x - y) * 0.45; return y * v * Math.min(1, (L - s) * 30) }) }
    // F, D7, G7, C7: the oldest way round there is
    const F = [53, 57, 60, 65], D7 = [54, 57, 60, 62], G7 = [53, 55, 59, 65], C7 = [52, 58, 60, 64], Bb = [53, 58, 62, 65], prog = [F, D7, G7, C7, F, D7, G7, C7, F, F, Bb, Bb, F, D7, G7, C7], root = [41, 38, 43, 36, 41, 38, 43, 36, 41, 45, 46, 46, 41, 38, 43, 36], walk = [0, 4, 7, 9]
    prog.forEach((c, b) => {
      for (let k = 0; k < 4; k++) {
        const t = (b * 4 + k) * q
        c.forEach((m, j) => pluck(t + j * 0.006, m, k % 2 ? 0.16 : 0.1, k % 2 ? 0.16 : 0.24))
        const m = root[b] + walk[k]
        add(t, q * 0.92, (s) => Math.sin(2 * Math.PI * hz(m) * s + 0.6 * Math.sin(2 * Math.PI * hz(m) * 2 * s)) * 0.34 * Math.exp(-s * 4.2) * Math.min(1, s * 250))
        let y = 0
        add(t, 0.16, (s) => { const x = r() * 2 - 1, o = x - y; y = x; return o * 0.05 * Math.exp(-s * (k % 2 ? 20 : 34)) })
        if (k % 2) add(t + q * 0.66, 0.07, (s) => { const x = r() * 2 - 1, o = x - y; y = x; return o * 0.035 * Math.exp(-s * 46) })
      }
    })
    // the tune, in eighths: [beat, note, how many beats]
    const M = [[0, 72, 1.5], [1.66, 74, 0.34], [2, 77, 1.6], [4, 74, 0.66], [4.66, 73, 0.34], [5, 74, 1.4], [6.66, 72, 0.34], [7, 69, 0.9], [8, 71, 1.5], [9.66, 74, 0.34], [10, 77, 1.5], [12, 76, 0.66], [12.66, 74, 0.34], [13, 72, 0.66], [13.66, 70, 0.34], [14, 67, 1.7], [16, 72, 1.5], [17.66, 74, 0.34], [18, 77, 1.6], [20, 78, 0.66], [20.66, 77, 0.34], [21, 74, 1.2], [22.66, 72, 0.34], [23, 69, 0.9], [24, 67, 0.66], [24.66, 69, 0.34], [25, 71, 0.66], [25.66, 74, 0.34], [26, 77, 1.4], [28, 76, 0.66], [28.66, 72, 0.34], [29, 70, 0.66], [29.66, 67, 0.34], [30, 65, 1.6], [33, 69, 0.66], [33.66, 72, 0.34], [34, 77, 0.66], [34.66, 81, 1.3], [37, 79, 0.66], [37.66, 77, 0.34], [38, 74, 1.6], [40, 74, 0.66], [40.66, 76, 0.34], [41, 77, 0.66], [41.66, 79, 0.34], [42, 82, 1.7], [45, 81, 0.66], [45.66, 79, 0.34], [46, 77, 0.66], [46.66, 74, 1.2], [48, 72, 1.5], [49.66, 74, 0.34], [50, 77, 1.6], [52, 74, 0.66], [52.66, 73, 0.34], [53, 74, 1.4], [54.66, 72, 0.34], [55, 69, 0.9], [56, 67, 0.66], [56.66, 71, 0.34], [57, 74, 0.66], [57.66, 77, 0.34], [58, 76, 0.66], [58.66, 74, 0.34], [59, 72, 0.9], [60, 77, 2.6]]
    for (const [b, m, L] of M) { let ph = 0; const T = L * q; add(b * q + 0.012 * r(), T + 0.05, (s) => { ph += (2 * Math.PI * hz(m) * (1 + 0.005 * Math.sin(2 * Math.PI * 5.4 * s) * Math.min(1, s * 3) - 0.02 * Math.exp(-s * 40))) / sr; return (Math.sin(ph) + 0.42 * Math.sin(3 * ph) + 0.16 * Math.sin(5 * ph) + 0.05 * Math.sin(2 * ph)) * 0.24 * Math.min(1, s * 28) * Math.min(1, Math.max(0, T + 0.05 - s) * 26) * (0.9 + 0.1 * Math.sin(2 * Math.PI * 5.4 * s)) }) }
    let top = 0
    for (const x of d) top = Math.max(top, Math.abs(x))
    for (let i = 0; i < N; i++) d[i] = Math.tanh((d[i] / top) * 1.8) * 0.8
    return B
  }
  // a short piece of noise: how high, how loud, how long it takes to come and to go
  puff(hz, v, on, off, to = this.hob, q = 0.8, at = 0, type = 'bandpass') {
    const C = this.C, now = C.currentTime + at, s = C.createBufferSource(), b = C.createBiquadFilter(), e = this.g(0, to)
    b.type = type
    b.frequency.value = hz
    b.Q.value = q
    s.buffer = this.noise
    s.connect(b)
    b.connect(e)
    e.gain.setValueAtTime(0.0001, now)
    e.gain.linearRampToValueAtTime(v, now + on)
    e.gain.exponentialRampToValueAtTime(0.0001, now + on + off)
    s.start(now, Math.random() * 3)
    s.stop(now + on + off + 0.02)
    return b
  }
  // something hard that rings: [how high, how loud, how long]
  ring(parts, v, to = this.hob, at = 0) {
    const C = this.C, now = C.currentTime + at
    for (const [hz, a, L] of parts) {
      const o = C.createOscillator(), e = this.g(0, to)
      o.frequency.value = hz * (0.99 + 0.02 * Math.random())
      o.connect(e)
      e.gain.setValueAtTime(v * a, now)
      e.gain.exponentialRampToValueAtTime(1e-4, now + L)
      o.start(now)
      o.stop(now + L + 0.02)
    }
    this.puff(2400, v * 0.8, 0.001, 0.02, to, 0.7, at)
  }
  // what hands do
  make(what, k) {
    const IRON = [[310, 1, 0.22], [742, 0.7, 0.3], [1290, 0.5, 0.24], [2110, 0.35, 0.18], [3480, 0.2, 0.1]], GLASS = [[2350, 0.6, 0.22], [4120, 0.5, 0.3], [6180, 0.25, 0.16]], P = this.hob
    if (what === 'lift') this.ring(IRON, 0.05)
    else if (what === 'pan') { this.ring(IRON, 0.17); this.ring(IRON, 0.07, P, 0.07) }
    else if (what === 'scrape') for (let i = 0; i < 4; i++) { this.puff(1500 + 500 * (i & 1), 0.08 * k, 0.05, 0.09, P, 1.2, i * 0.22); this.ring(IRON, 0.025 * k, P, i * 0.22 + 0.1) }
    else if (what === 'toss') { this.puff(700, 0.10 + 0.1 * k, 0.06, 0.2, P, 0.6) }
    else if (what === 'land') { this.puff(260, 0.5, 0.002, 0.07, P, 0.7); this.puff(3600, 0.16, 0.004, 0.35); this.ring(IRON, 0.05) }
    else if (what === 'splat') { this.puff(420, 0.5, 0.002, 0.06, this.wet, 0.7); this.puff(1500, 0.2, 0.004, 0.09, this.wet) }
    else if (what === 'peel') this.puff(1900, 0.07, 0.12, 0.05, this.wet, 1.5)
    else if (what === 'switch') { this.ring([[1900, 0.5, 0.02], [3300, 0.4, 0.015]], 0.12); this.ring([[1700, 0.5, 0.02]], 0.07, P, 0.03) }
    else if (what === 'take') this.ring([[2600, 0.4, 0.05], [4300, 0.3, 0.06]], 0.025)
    else if (what === 'glass') this.ring(GLASS, 0.07)
    else if (what === 'board') { this.puff(240, 0.35, 0.002, 0.05, P, 0.8); this.ring([[420, 0.6, 0.06], [910, 0.3, 0.04]], 0.12) }
    else if (what === 'pour') for (let i = 0; i < 6; i++) { const b = this.puff(480 + 60 * i, 0.16, 0.03, 0.08, P, 4, i * 0.12); b.frequency.linearRampToValueAtTime(700 + 60 * i, this.C.currentTime + i * 0.12 + 0.1) }
    else if (what === 'sizzle') this.puff(4800, 0.22 * k, 0.02, 0.7, P, 0.5)
    else if (what === 'whoosh') { this.puff(190, 1.5, 0.12, 0.9, P, 0.5, 0, 'lowpass'); this.puff(700, 0.5, 0.09, 0.5, P, 0.4); this.puff(3000, 0.12, 0.05, 0.25) }
  }
  // a switch on the camera
  click(v = 0.3) {
    const C = this.C,
      now = C.currentTime
    for (const [at, k] of [[0, 1], [0.034, 0.6]]) {
      const s = C.createBufferSource(),
        e = this.g(0, this.near)
      s.buffer = this.noise
      s.connect(e)
      e.gain.setValueAtTime(v * k, now + at)
      e.gain.exponentialRampToValueAtTime(1e-4, now + at + 0.022)
      s.start(now + at, Math.random() * 3)
      s.stop(now + at + 0.03)
    }
  }
  // A DualSense has a loudspeaker of its own, and what you ask then comes out of the thing in your hands.
  async palm(ds) {
    if (!!(ds?.connected && ds.speaker) === !!this.held) return
    this.held = !this.held
    this.own?.disconnect()
    this.own = null
    if (!this.held) return
    try {
      const to = await ds.openSpeaker(this.C)
      if (to && this.held) this.own = this.g(0, to)
    } catch {
      /* then it comes from where everything comes from */
    }
  }
  async voice(bytes) {
    try {
      this.words = await this.C.decodeAudioData(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
    } catch (e) {
      console.warn('no voices', e)
    }
  }
  speak(line, at) {
    try {
      this.src?.stop()
    } catch {
      /* it has ended by itself */
    }
    this.src = null
    this.on = line
    if (!line || !this.words) return
    const [from, long] = this.book[line],
      s = (this.src = this.C.createBufferSource())
    s.buffer = this.words
    s.connect(line[0] === 'q' ? this.ask : this.say)
    if (line[0] === 'q' && this.own) s.connect(this.own)
    if (at < long) s.start(this.C.currentTime, from + at, long - at)
  }
  // loud: everything's volume, 0 to 1
  // ds: the DualSense in your hands, if there is one
  update(sim, device, loud, ds) {
    const C = this.C,
      now = C.currentTime,
      to = (p, v, k = 0.05) => p.setTargetAtTime(v, now, k),
      { talk, who } = sim
    to(this.out.gain, 0.8 * loud, 0.06)
    this.palm(ds)
    if (this.own) to(this.own.gain, 0.6 * loud)
    to(this.ask.gain, this.own ? 0.4 : 0.85)
    to(this.taped.gain, device === 'none' ? 0 : 1)
    to(this.direct.gain, device === 'none' ? 1 : 0)
    to(this.film.gain, device === 'film' ? 0.05 : 0)
    to(this.motor.gain, device === 'tape' ? 0.05 : 0)
    for (const e of sim.events) {
      if (e === 'click') this.click()
      if (e === 'cut') this.click(0.16)
      if (e === 'lamps') { this.click(0.22); this.ring([[1500, 0.6, 0.03], [2600, 0.4, 0.02]], 0.1, this.wet) }
      if (e.startsWith('do:')) { const [, what, k] = e.split(':'); this.make(what, +k) }
    }
    sim.events.length = 0
    if (talk.line !== this.on || (talk.line && this.words && !this.src)) this.speak(talk.line, talk.t)
    const side = (x, z) => 0.5 * Math.sin(Math.atan2(x - sim.eye[0], sim.eye[2] - z) - sim.yaw), far = (x, z) => Math.hypot(x - sim.eye[0], z - sim.eye[2]), s = sim.state
    to(this.say.gain, clampv(2.4 / Math.max(0.8, far(...who.at)), 0.3, 2.2) * 0.9)
    to(this.pan.pan, side(...who.at))
    const [hx, , hz] = sim.tape.hob
    to(this.hobP.pan, side(hx, hz))
    to(this.hob.gain, clampv(1.9 / Math.max(0.7, far(hx, hz)), 0.3, 1.8))
    // the pan
    const fry = s.sizzle ?? 1
    to(this.fry.gain, 0.045 * fry * (0.9 + 0.1 * Math.sin(sim.t * 1.7)), 0.08)
    to(this.fry2.gain, 0.03 * Math.max(0, fry - 0.9), 0.08)
    const fire = s.fire || 0
    to(this.roar.gain, 0.75 * fire * (0.75 + 0.25 * Math.sin(sim.t * 31) * Math.sin(sim.t * 19)), 0.02)
    to(this.lick.gain, 0.07 * fire * (0.6 + 0.4 * Math.sin(sim.t * 47) * Math.sin(sim.t * 23)), 0.015)
    // the whisk against the bowl, twice every time round
    if (who.beating) {
      const n = Math.floor(((who.beatT || 0) * 9.2) / Math.PI)
      if (n !== this.beat) { this.beat = n; this.puff(3300 + 700 * (n & 1), 0.075 + 0.04 * Math.random(), 0.02, 0.09, this.hob, 1.6); this.ring([[2950, 0.3, 0.05], [4700, 0.22, 0.05]], 0.035) }
    }
    if (who.waving) { const n = Math.floor((sim.t * 14.5) / Math.PI); if (n !== this.flap) { this.flap = n; this.puff(420, 0.22, 0.07, 0.1, this.pan, 0.7) } }
    // the clock on the wall
    const sec = Math.floor(sim.c)
    if (sec !== this.tick) { this.tick = sec; this.ring([[2100, 0.5, 0.012], [3900, 0.4, 0.01]], 0.012, this.wet) }
    to(this.radio.gain, s.radio ? (talk.line ? 0.10 : 0.15) : 0, 0.15)
    // three beeps and a pause
    const b = s.alarm ? (sim.t - (this.since ??= sim.t)) % 4 : 9
    if (!s.alarm) this.since = undefined
    to(this.alarm.gain, b < 3 && b % 1 < 0.5 ? 0.09 : 0, 0.004)
    const stride = Math.floor(sim.strides || 0)
    if (stride > this.stride) this.puff(210, 0.14, 0.004, 0.07, this.near, 0.7)
    this.stride = stride
    const mv = Math.abs(sim.vy || 0) + Math.abs(sim.vp || 0)
    to(this.hands.gain, Math.min(0.2, 0.008 + 0.14 * mv))
    to(this.servo.gain, Math.min(1, Math.abs(sim.vz || 0) * 2.4) * (sim.zoom > 11.2 && sim.zoom < 44.8 ? 0.004 : 0), 0.03)
  }
}
