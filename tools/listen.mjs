// The sound of a scene as a file, worked out as fast as it goes, with nobody listening:
//   node tools/listen.mjs supper out.wav 24 "D.sim.talk.ask('dark')" [tape|film|none]
import fs from 'node:fs'
import { open } from './browser.mjs'
const [tape, out, secs, setup = '', device = 'tape'] = process.argv.slice(2),
  { browser, S, errors } = await open({ tape, blind: true, hash: '#n=1&hold=1' })
const [b64, said] = await S(
  async ([secs, setup, device, tape]) => {
    const RATE = 24000,
      C = new OfflineAudioContext(2, RATE * secs, RATE),
      snd = new D.Sound(BOOK, D.tape, C)
    await snd.voice(D.words)
    if (D.noises) await snd.bank(D.noises, SOUNDS)
    D.rec.use(device)
    D.sim.cut()
    D.sim.hand(true)
    D.sim.asks = false
    new Function('D', setup)(D)
    let n = 0,
      was = null
    const said = []
    const Q = 128 / RATE,
      step = () => {
        D.advance(1 / 60)
        if (D.sim.talk.line !== was && (was = D.sim.talk.line)) said.push(was, (n / 60).toFixed(2), D.sim.talk.words[was][1])
        snd.update(D.sim, device, 0.8, null)
        n++
        const t = Math.ceil(n / 60 / Q) * Q
        if (t < secs - 0.01) C.suspend(t).then(() => (step(), C.resume()))
      }
    step()
    const b = await C.startRendering(),
      l = b.getChannelData(0),
      r = b.getChannelData(1),
      o = new Int16Array(l.length * 2)
    for (let i = 0; i < l.length; i++) {
      o[2 * i] = Math.max(-1, Math.min(1, l[i])) * 32767
      o[2 * i + 1] = Math.max(-1, Math.min(1, r[i])) * 32767
    }
    const u = new Uint8Array(o.buffer)
    let s = ''
    for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768))
    return [btoa(s), said.join(' ')]
  },
  [+secs, setup, device, tape],
)
const d = Buffer.from(b64, 'base64'),
  h = Buffer.alloc(44)
h.write('RIFF', 0); h.writeUInt32LE(36 + d.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(24000, 24); h.writeUInt32LE(96000, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(d.length, 40)
fs.writeFileSync(out, Buffer.concat([h, d]))
console.log(said, errors.length ? errors : '')
await browser.close()
process.exit(0)
