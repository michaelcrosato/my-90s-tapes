// npm run build -> interview-tape.html, supper-tape.html and breakfast-tape.html, each with everything in one file;  node build.mjs supper  for one of them
// and out/my-90s-tapes/, all three behind one menu (menu/): a folder that any web server can show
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
export const TAPES = ['supper', 'breakfast', 'interview']
const script = async (contents) => (await build({ stdin: { contents, resolveDir: process.cwd() }, bundle: true, minify: true, format: 'iife', write: false, target: 'chrome121', logLevel: 'error', legalComments: 'eof' })).outputFiles[0].text.replace(/<\/script/g, '<\\/script'),
  said = ({ lines, translations }) => `<script type="application/json" id="game-lines">${safe(lines)}</script>` + (Object.keys(translations).length ? `\n<script type="application/json" id="game-translations">${safe(translations)}</script>` : ''),
  fill = (html, parts) => parts.reduce((h, [a, b]) => h.replace(a, () => b), html),
  icon = (f) => 'data:image/svg+xml;base64,' + Buffer.from(fs.readFileSync(f, 'utf8').replace(/\s*\n\s*/g, '')).toString('base64'),
  head = (card, svg) => [`<title>${text(card.name)} — ${text(card.tagline)}</title>`, meta('description', card.description), meta('theme-color', card.theme), `<link rel="icon" href="${icon(svg)}">`, ...Object.entries(card.tags).map(([k, v]) => meta(k, v))].join('\n')
// the words all tapes share, and a tape's own. The menu needs only a few of the shared ones
const SHARED = ['load', 'deck.play', 'msg.webgpu', 'msg.browser', 'msg.secure', 'msg.card']
export const words = (tape) => {
  if (tape === 'menu') {
    const base = read('tapes/base.json'), own = read('menu/lines.json'), shared = folder('tapes/base-translations'), its = folder('menu/translations'), some = (o) => Object.fromEntries(SHARED.filter((k) => o?.[k] !== undefined).map((k) => [k, o[k]]))
    return {
      lines: { version: 1, language: 'en', lines: { ...some(base.lines), ...own.lines }, notes: { ...some(base.notes), ...own.notes }, max: { ...some(base.max), ...own.max }, names: own.names, brief: own.brief },
      translations: Object.fromEntries(Object.keys(its).map((k) => [k, { ...its[k], lines: { ...some(shared[k]?.lines), ...its[k].lines } }])),
    }
  }
  const base = read('tapes/base.json'), own = read(`tapes/${tape}/lines.json`), shared = folder('tapes/base-translations'), its = folder(`tapes/${tape}/translations`), order = (l) => Object.fromEntries(Object.keys(base.lines).concat(Object.keys(own.lines)).filter((k) => l[k] !== undefined).map((k) => [k, l[k]]))
  return {
    lines: { version: 1, language: 'en', lines: { ...base.lines, ...own.lines }, notes: { ...base.notes, ...own.notes }, max: { ...base.max, ...own.max }, names: own.names, brief: own.brief },
    translations: Object.fromEntries(Object.keys(its).map((k) => [k, { ...its[k], lines: order({ ...shared[k]?.lines, ...its[k].lines }) }])),
  }
}
// home: where the way back to the menu leads, in the set
async function page(tape, out = `${tape}-tape.html`, home) {
  const card = read(`tapes/${tape}/hub.json`),
    metas = {},
    // what only one tape has is in its folder, what they share is not
    find = (f) => [`data/${tape}/${f}`, `data/${f}`].find((p) => fs.existsSync(p)),
    b64 = (f) => fs.readFileSync(find(f)).toString('base64')
  let data = ''
  for (const k of PARTS) {
    if (!find(k + '.bin')) continue
    metas[k] = read(find(k + '.json'))
    data += `<script type="application/octet-stream" id="data-${k}">${b64(k + '.bin')}</script>\n`
  }
  data += `<script type="application/octet-stream" id="data-voice">${b64('voice.mp3')}</script>\n<script type="application/octet-stream" id="data-sounds">${fs.readFileSync(`data/${card.place}/sounds.mp3`).toString('base64')}</script>`
  save(out, fill(fs.readFileSync('src/page.html', 'utf8'), [
    ['<!--HEAD-->', (home ? meta('tapes:home', home) + '\n' : '') + head(card, `tapes/${tape}/icon.svg`)],
    ['<!--WORDS-->', said(words(tape))],
    ['<!--LABEL-->', text(card.label.slice(0, 2).join(' · '))],
    ['<!--DATA-->', data],
    ['/*META*/', safe(metas)],
    ['/*BOOK*/', safe(read(`data/${tape}/voice.json`))],
    ['/*SOUNDS*/', safe(read(`data/${card.place}/sounds.json`))],
    ['/*APP*/', await script(`import tape from './tapes/${tape}/tape.js'; import { run } from './src/app.js'; run(tape)`)],
  ]))
}
const save = (f, html) => (fs.writeFileSync(f, html), console.log(f, (html.length / 1e6).toFixed(1), 'MB'))
// All three and their menu. label: what somebody wrote on the cassette
async function set(dir = 'out/my-90s-tapes') {
  for (const d of ['play', 'film', 'pics', 'fonts']) fs.mkdirSync(`${dir}/${d}`, { recursive: true })
  for (const t of TAPES) await page(t, `${dir}/play/${t}.html`, `../index.html#/${t}`)
  for (const d of ['film', 'pics', 'fonts']) for (const f of fs.readdirSync('menu/' + d)) fs.copyFileSync(`menu/${d}/${f}`, `${dir}/${d}/${f}`)
  const row = (t) => { const { label: [name, date, brand] } = read(`tapes/${t}/hub.json`); return `<li><a class="tape" id="${t}" href="play/${t}.html"><span class="label"><i>${brand}</i><b lang="en">${name}</b><span lang="en">${date}</span></span></a></li>` }
  save(dir + '/index.html', fill(fs.readFileSync('menu/page.html', 'utf8'), [
    ['<!--HEAD-->', head(read('menu/hub.json'), 'menu/icon.svg')],
    ['<!--WORDS-->', said(words('menu'))],
    ['/*CSS*/', fs.readFileSync('menu/page.css', 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/\n+/g, '\n').trim()],
    ['<!--TAPES-->', TAPES.map(row).join('')],
    ['/*APP*/', await script(`import './menu/page.js'`)],
  ]))
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const only = process.argv[2]
  for (const t of only === 'set' ? [] : only ? [only] : TAPES) await page(t)
  if (!only || only === 'set') await set()
}
