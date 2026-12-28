// The game without its pictures: for trying out what one can do in it, thousands of steps a second.
//   TAPE=supper node tools/play.mjs "js"      D: { sim, things, room, who, you, tape }, go(seconds), at(x, y, z, yaw, pitch): puts the camera there
import { build } from 'esbuild'
import fs from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
const root = fileURLToPath(new URL('..', import.meta.url))
export async function world(TAPE = process.env.TAPE || 'breakfast') {
  globalThis.document ??= { createElement: () => ({ getContext: () => ({}) }) }
  const r = await build({ stdin: { contents: `export { unpack } from './src/splats.js'; export { Light } from './src/light.js'; export { Room } from './src/room.js'; export { Yard } from './src/yard.js'; export { Things } from './src/things.js'; export { Sim } from './src/sim.js'; export { Cook } from './src/cook.js'; export { You } from './src/you.js'; export { hold } from './src/hold.js'; export { Recorder } from './src/camera.js'; export { Wanted } from './src/wanted.js'; export { default as tape } from './tapes/${TAPE}/tape.js'`, resolveDir: root }, bundle: true, format: 'esm', platform: 'browser', write: false, logLevel: 'error' })
  fs.mkdirSync(root + '.build', { recursive: true })
  const f = root + '.build/play.mjs'
  fs.writeFileSync(f, r.outputFiles[0].text)
  const M = await import(pathToFileURL(f).href + '?' + TAPE + Date.now()), dir = root + `data/${TAPE}/`, at = (f) => (fs.existsSync(dir + f) ? dir + f : root + 'data/' + f), get = (k) => [new Uint8Array(fs.readFileSync(at(k + '.bin'))), JSON.parse(fs.readFileSync(at(k + '.json')))]
  const tape = M.tape, book = JSON.parse(fs.readFileSync(dir + 'voice.json')), light = new M.Light(), out = fs.existsSync(dir + 'yard.bin'), room = await (out ? M.Yard : M.Room).blind(...get(out ? 'yard' : 'room'), [tape.eye[0], tape.eye[2]]), things = new M.Things(room), people = {}
  let moves = null
  for (const n of tape.cast || ['cook']) {
    const b = await M.unpack(...get(n))
    moves ||= b.moves
    if (!Object.keys(b.moves).length) b.moves = moves
    people[n] = new M.Cook(b, tape.manners?.[n] || tape.manner, room, things)
  }
  const you = new M.You(await M.unpack(...get('hand')), room, things), sim = new M.Sim(tape, people, book, light, room, things, you)
  // as much of a camera as it takes to know what is in the picture
  const { view, spot } = M.Recorder.prototype, rec = { view, spot, aspect: 16 / 9 }, wanted = new M.Wanted(sim, rec, { was: [], put() {} })
  sim.tan = (fov) => rec.view(fov)
  const D = { sim, things, room, people, you, tape, light, book, hold: M.hold, rec, wanted, get who() { return sim.who } }
  D.go = (s) => { for (let i = 0; i < s * 60; i++) { sim.idle = 0; sim.step(1 / 60) } }
  D.at = (x, y, z, yaw, pitch) => { sim.hand(true); sim.eye = [x, y, z]; sim.yaw = (yaw * Math.PI) / 180; sim.pitch = (pitch * Math.PI) / 180; sim.vy = sim.vp = sim.ty = sim.tp = 0; sim.mx = sim.mz = sim.my = 0 }
  // looks at a point
  D.see = (p) => { const e = sim.eye, d = [0, 1, 2].map((i) => p[i] - e[i]); sim.yaw = Math.atan2(d[0], -d[2]); sim.pitch = Math.atan2(d[1], Math.hypot(d[0], d[2])); sim.vy = sim.vp = 0 }
  // what has happened since one last asked
  D.heard = () => sim.events.splice(0)
  return D
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const t0 = Date.now(), D = await world()
  console.log('ready after', Date.now() - t0, 'ms')
  await new (Object.getPrototypeOf(async function () {}).constructor)('D', process.argv[2] || '')(D)
}
