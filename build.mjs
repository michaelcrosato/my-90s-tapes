// npm run build -> interview-tape.html, supper-tape.html and breakfast-tape.html, each with everything in one file;  node build.mjs supper  for one of them
import { build } from 'esbuild'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8')),
  safe = (o) => JSON.stringify(o).replace(/</g, '\\u003c'),
  text = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'),
  meta = (name, content) => `<meta name="${name}" content="${text(content)}">`,
  folder = (d) => Object.fromEntries((fs.existsSync(d) ? fs.readdirSync(d) : []).filter((f) => f.endsWith('.json')).sort().map((f) => [f.slice(0, -5), read(`${d}/${f}`)]))
// a place, whoever is in it, a hand, and what hangs in the air
export const PARTS = ['room', 'yard', 'cook', 'man', 'woman', 'hand', 'air']
// the words all tapes share, and a tape's own
export const words = (tape) => {
  const base = read('tapes/base.json'), own = read(`tapes/${tape}/lines.json`), shared = folder('tapes/base-translations'), its = folder(`tapes/${tape}/translations`), order = (l) => Object.fromEntries(Object.keys(base.lines).concat(Object.keys(own.lines)).filter((k) => l[k] !== undefined).map((k) => [k, l[k]]))
  return {
    lines: { version: 1, language: 'en', lines: { ...base.lines, ...own.lines }, notes: { ...base.notes, ...own.notes }, max: { ...base.max, ...own.max }, names: own.names, brief: own.brief },
    translations: Object.fromEntries(Object.keys(its).map((k) => [k, { ...its[k], lines: order({ ...shared[k]?.lines, ...its[k].lines }) }])),
  }
}
async function page(tape) {
  const { outputFiles } = await build({ stdin: { contents: `import tape from './tapes/${tape}/tape.js'; import { run } from './src/app.js'; run(tape)`, resolveDir: process.cwd() }, bundle: true, minify: true, format: 'iife', write: false, target: 'chrome121', logLevel: 'error', legalComments: 'eof' }),
    card = read(`tapes/${tape}/hub.json`),
    icon = 'data:image/svg+xml;base64,' + Buffer.from(fs.readFileSync(`tapes/${tape}/icon.svg`, 'utf8').replace(/\s*\n\s*/g, '')).toString('base64'),
    head = [`<title>${text(card.name)} — ${text(card.tagline)}</title>`, meta('description', card.description), meta('theme-color', card.theme), `<link rel="icon" href="${icon}">`, ...Object.entries(card.tags).map(([k, v]) => meta(k, v))].join('\n'),
    { lines, translations } = words(tape),
    said = `<script type="application/json" id="game-lines">${safe(lines)}</script>` + (Object.keys(translations).length ? `\n<script type="application/json" id="game-translations">${safe(translations)}</script>` : ''),
    metas = {},
    // what only one tape has is in its folder, what they share (a hand) is not
    find = (f) => [`data/${tape}/${f}`, `data/${f}`].find((p) => fs.existsSync(p)),
    b64 = (f) => fs.readFileSync(find(f)).toString('base64')
  let data = ''
  for (const k of PARTS) {
    if (!find(k + '.bin')) continue
    metas[k] = read(find(k + '.json'))
    data += `<script type="application/octet-stream" id="data-${k}">${b64(k + '.bin')}</script>\n`
  }
  data += `<script type="application/octet-stream" id="data-voice">${b64('voice.mp3')}</script>\n<script type="application/octet-stream" id="data-sounds">${fs.readFileSync(`data/${card.place}/sounds.mp3`).toString('base64')}</script>`
  let html = fs.readFileSync('src/page.html', 'utf8')
  for (const [a, b] of [
    ['<!--HEAD-->', head],
    ['<!--WORDS-->', said],
    ['<!--DATA-->', data],
    ['/*META*/', safe(metas)],
    ['/*BOOK*/', safe(read(`data/${tape}/voice.json`))],
    ['/*SOUNDS*/', safe(read(`data/${card.place}/sounds.json`))],
    ['/*APP*/', outputFiles[0].text.replace(/<\/script/g, '<\\/script')],
  ])
    html = html.replace(a, () => b)
  fs.writeFileSync(`${tape}-tape.html`, html)
  console.log(`${tape}-tape.html`, (fs.statSync(`${tape}-tape.html`).size / 1e6).toFixed(1), 'MB')
}
if (process.argv[1] === fileURLToPath(import.meta.url)) for (const t of process.argv[2] ? [process.argv[2]] : ['interview', 'supper', 'breakfast']) await page(t)
