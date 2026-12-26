// Speaks the lines with my-gecam's own voices (Chatterbox Turbo, MIT):  ENGINE=../my-gecam node tools/voices/say.mjs breakfast FOLDER [line ...]
// FOLDER gets one id.f32 for each line of tools/voices/breakfast.json;  then  python3 tools/voices/pack.py breakfast FOLDER  puts them into data/
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
const engine = path.resolve(process.env.ENGINE || '../my-gecam'),
  [tape, folder, ...only] = process.argv.slice(2),
  { Speaker, Ear } = await import(pathToFileURL(path.join(engine, 'tools/lib/voices.mjs')).href),
  lines = JSON.parse(fs.readFileSync(fileURLToPath(new URL(tape + '.json', import.meta.url)))),
  speaker = await Speaker.open(path.join(engine, '.tools')),
  ear = await Ear.open(path.join(engine, '.tools'))
fs.mkdirSync(folder, { recursive: true })
for (const [id, l] of Object.entries(lines)) {
  const file = path.join(folder, id + '.f32')
  if (only.length ? !only.includes(id) : fs.existsSync(file)) continue
  // three tries, and the one that is understood best is kept
  let best = null
  for (let k = 0; k < (l.tries || 3); k++) {
    const x = await speaker.say(l.text, l.voice, l.mood || 'calm', (l.seed || 7) + k * 13), c = await ear.check(x, l.text)
    if (!best || c.sure > best.sure) best = { x, sure: c.sure, heard: c.heard, k }
    if (c.sure > -0.12) break
  }
  fs.writeFileSync(file, Buffer.from(best.x.buffer, best.x.byteOffset, best.x.byteLength))
  console.log(id, (best.x.length / 24000).toFixed(1), 's, clear', best.sure.toFixed(2), best.heard ? '(' + best.heard + ')' : '')
}
process.exit(0)
