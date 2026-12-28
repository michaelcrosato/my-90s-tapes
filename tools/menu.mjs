// Tries the menu of the set (out/my-90s-tapes/, npm run build) with keys, a mouse, fingers and a controller, there and back, in every language and at the
// sizes that matter:  node tools/menu.mjs [FOLDER for pictures]
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { TAPES, words } from '../build.mjs'
const root = fileURLToPath(new URL('../out/my-90s-tapes', import.meta.url)), shots = process.argv[2], TYPES = { '.html': 'text/html; charset=utf-8', '.mp4': 'video/mp4', '.webp': 'image/webp', '.woff2': 'font/woff2' }
// (it sends no parts of a file, like the place this is meant for)
const server = http.createServer((q, r) => fs.readFile(path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html')), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[path.extname(new URL(q.url, 'http://x').pathname)] || TYPES['.html'] }); r.end(b) })).listen(0, '127.0.0.1')
await new Promise((r) => server.once('listening', r))
const base = `http://127.0.0.1:${server.address().port}/`,
  browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, headless: true, args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-webgpu-adapter=swiftshader', '--use-vulkan=swiftshader', '--use-angle=swiftshader', '--disable-gpu-watchdog'] })
let bad = 0, good = 0
const ok = (what, right, more = '') => (right ? good++ : (bad++, console.log('✗ menu:', what, more)))
async function open({ width = 1280, height = 720, touch = false, query = '', before } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 }), p = await ctx.newPage(), wrong = []
  p.on('pageerror', (e) => wrong.push(String(e.stack || e).slice(0, 400)))
  p.on('response', (r) => r.status() >= 400 && wrong.push(r.status() + ' ' + r.url()))
  await p.addInitScript(() => {
    window.BLIND = true
    window.pad = null
    navigator.getGamepads = () => [window.pad]
    window.newPad = (id) => (window.pad = { connected: true, mapping: 'standard', id, index: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 18 }, () => ({ value: 0, pressed: false })) })
  })
  if (before) await p.addInitScript(before)
  await p.goto(base + query)
  await p.waitForFunction(() => window.menu?.on)
  await p.waitForTimeout(800)
  const S = (f, a) => p.evaluate(f, a)
  return { p, ctx, wrong, S, on: () => S(() => menu.on), by: () => S(() => document.documentElement.dataset.by), at: () => p.url().slice(base.length), arrives: (re) => p.waitForURL(re, { timeout: 60000, waitUntil: 'commit' }).then(() => true, () => false), press: async (i, ms = 90) => { await S((i) => (pad.buttons[i] = { value: 1, pressed: true }), i); await p.waitForTimeout(ms); await S((i) => (pad.buttons[i] = { value: 0, pressed: false }), i); await p.waitForTimeout(90) } }
}

// ---------------------------------------------------------------- keys, into a tape and back
{
  const { p, ctx, wrong, S, on, by, at, arrives } = await open()
  ok('Supper lies on top, and it goes on by itself', (await on()) === 'supper' && (await S(() => menu.reel)))
  await p.keyboard.press('ArrowDown')
  ok('Down: the next one, and nothing goes on by itself any more', (await on()) === 'breakfast' && !(await S(() => menu.reel)) && (await by()) === 'keys')
  ok('and it is what the keyboard is on', await S(() => document.activeElement.id === 'breakfast'))
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown')
  ok('after the last comes the first', (await on()) === 'supper')
  await p.keyboard.press('KeyW')
  ok('W: up, round to the last', (await on()) === 'interview')
  await p.keyboard.press('Digit2')
  ok('2: the second', (await on()) === 'breakfast')
  ok('its words stand beside it', await S(() => /Dot/.test(document.querySelector('#card p').textContent) && /1993/.test(document.querySelector('#card h2').getAttribute('aria-label'))))
  await p.keyboard.press('Enter')
  ok('Enter: it goes in', await S(() => menu.leaving))
  ok('and its page opens', await arrives(/play\/breakfast\.html/), at())
  ok('it runs', await p.waitForFunction(() => document.body?.dataset.ready, null, { timeout: 180000 }).then(() => true, () => false), await p.evaluate(() => document.querySelector('#msg')?.textContent))
  await p.keyboard.press('Escape'); await p.waitForTimeout(500)
  ok('Esc: its menu has the other tapes, last', await S(() => D.menu.rows().at(-1).id === 'tapes'), await S(() => D.menu.page))
  await S(() => (D.menu.at.main = D.menu.rows().length - 1)); await p.waitForTimeout(200)
  await p.keyboard.press('Enter')
  ok('back at the pile', await arrives(/index\.html#\/breakfast/), at())
  await p.waitForFunction(() => window.menu?.on); await p.waitForTimeout(400)
  ok('where it was', (await on()) === 'breakfast' && !(await S(() => menu.reel)))
  ok('nothing went wrong', !wrong.length, wrong.join('\n'))
  await ctx.close()
}
// ---------------------------------------------------------------- a mouse
{
  const { p, ctx, wrong, S, on, by, arrives } = await open()
  const mid = async (id) => { const b = await p.locator('#' + id).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] }
  await p.mouse.move(1000, 300); await p.mouse.move(990, 300, { steps: 3 })
  await p.mouse.move(...(await mid('interview')), { steps: 8 })
  ok('a mouse over it chooses it', (await on()) === 'interview' && (await by()) === 'mouse')
  ok('no keys are shown to a mouse', await S(() => !document.querySelector('#how').offsetWidth && !!document.querySelector('#play').offsetWidth))
  await p.mouse.click(...(await mid('interview')))
  ok('a click plays it', await arrives(/play\/interview\.html/))
  ok('nothing went wrong', !wrong.length, wrong.join('\n'))
  await ctx.close()
}
// ---------------------------------------------------------------- fingers
{
  const { p, ctx, wrong, S, on, by, arrives } = await open({ width: 390, height: 844, touch: true })
  await p.locator('#breakfast').tap(); await p.waitForTimeout(300)
  ok('the first tap chooses', (await on()) === 'breakfast' && (await by()) === 'touch' && !(await S(() => menu.leaving)))
  const swipe = (dx) => S((dx) => { const tv = document.querySelector('#tv'), e = (t, x) => new PointerEvent(t, { clientX: x, clientY: 150, pointerType: 'touch', isPrimary: true, bubbles: true }); tv.dispatchEvent(e('pointerdown', 200)); tv.dispatchEvent(e('pointerup', 200 + dx)) }, dx)
  await swipe(-90)
  ok('drawn across the picture: the next one', (await on()) === 'interview')
  await swipe(90)
  ok('and back', (await on()) === 'breakfast')
  await p.locator('#play').tap()
  ok('Play plays it', await arrives(/play\/breakfast\.html/))
  await ctx.close()
  const two = await open({ width: 844, height: 390, touch: true })
  await two.p.locator('#supper').tap(); await two.p.waitForTimeout(200)
  ok('while they go past by themselves, a tap only stops them', (await two.on()) === 'supper' && !(await two.S(() => menu.leaving)))
  await two.p.locator('#supper').tap()
  ok('the second tap plays', await two.arrives(/play\/supper\.html/))
  ok('nothing went wrong', !wrong.length && !two.wrong.length, wrong.concat(two.wrong).join('\n'))
  await two.ctx.close()
}
// ---------------------------------------------------------------- a controller
{
  const { p, ctx, wrong, S, on, by, press, arrives } = await open()
  await S(() => newPad('Wireless Controller (Vendor: 054c Product: 0ce6)')); await p.waitForTimeout(200)
  await press(13)
  ok('the cross-shaped pad: down', (await on()) === 'breakfast' && (await by()) === 'pad')
  ok('its button is called by its name', (await S(() => document.querySelector('#play kbd').textContent)) === '✕')
  await S(() => (pad.axes[1] = -1)); await p.waitForTimeout(120); await S(() => (pad.axes[1] = 0)); await p.waitForTimeout(120)
  ok('the stick: up', (await on()) === 'supper')
  await S(() => { pad.id = 'Xbox Wireless Controller'; pad.buttons[12] = { value: 1, pressed: true } }); await p.waitForTimeout(1000); await S(() => (pad.buttons[12] = { value: 0, pressed: false }))
  ok('held, it goes on, and an Xbox has an A', (await S(() => document.querySelector('#play kbd').textContent)) === 'A')
  await S(() => menu.choose(document.querySelector('#supper'), 'pad'))
  await press(0)
  ok('A plays it', await arrives(/play\/supper\.html/))
  await p.waitForFunction(() => document.body?.dataset.ready, null, { timeout: 180000 })
  ok('and there the controller is still what is in the hands', (await S(() => D.hands.last)) === 'pad')
  ok('nothing went wrong', !wrong.length, wrong.join('\n'))
  await ctx.close()
}
// ---------------------------------------------------------------- no WebGPU
{
  const { p, ctx, S } = await open({ before: () => Object.defineProperty(Navigator.prototype, 'gpu', { get: () => undefined }) })
  await p.waitForTimeout(300)
  ok('without WebGPU it says so', await S(() => /WebGPU/.test(document.querySelector('#need').textContent) && document.querySelector('#need').offsetHeight > 0 && !document.querySelector('#play').offsetWidth))
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await p.waitForTimeout(600)
  ok('and plays nothing', (await S(() => menu.on === 'breakfast' && !menu.leaving)))
  await ctx.close()
}
// ---------------------------------------------------------------- every language, every size
const { translations } = words('menu'), sizes = { wide: [1280, 720], big: [1920, 1080], ultra: [2560, 1080], square: [1024, 768], phone: [390, 844, true], small: [360, 640, true], side: [844, 390, true], little: [667, 375, true], tablet: [820, 1180, true] }
for (const [name, [width, height, touch]] of Object.entries(sizes)) for (const code of ['en', 'en-XA', ...Object.keys(translations)]) {
  const { p, ctx, S, wrong } = await open({ width, height, touch, query: code === 'en' ? '' : '?lang=' + code }), out = []
  for (const id of TAPES) {
    await S((id) => menu.choose(document.getElementById(id), 'mouse'), id)
    await p.waitForTimeout(330)
    out.push(...(await S(() => [...document.querySelectorAll('h1, header p, .tape, .label b, .label span, #card h2, #card p, #play, #made, #sign')].flatMap((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1 || (e.matches('.label b, .label span') && e.scrollWidth > e.clientWidth + 1)) ? [menu.on + ' ' + (e.id || e.className || e.tagName) + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round)] : [] }))))
    // nothing lies on anything else
    out.push(...(await S(() => { const q = ['#tapes', '#card', '#do', '#made'].map((s) => document.querySelector(s)).filter((e) => e.offsetWidth), b = q.map((e) => e.getBoundingClientRect()), o = []; for (let i = 0; i < q.length; i++) for (let j = i + 1; j < q.length; j++) if (Math.min(b[i].right, b[j].right) - Math.max(b[i].left, b[j].left) > 2 && Math.min(b[i].bottom, b[j].bottom) - Math.max(b[i].top, b[j].top) > 5) o.push(menu.on + ': ' + q[i].id + ' on ' + q[j].id); return o })))
  }
  ok(`${name}, ${code}: everything has room`, !out.length, out.join(' | '))
  if (code !== 'en' && code !== 'en-XA') ok(`${name}, ${code}: in that language`, await S((l) => document.querySelector('#card p').textContent === l['interview.about'] && document.querySelector('#play span').textContent === l['deck.play'], translations[code].lines))
  if (shots && (code === 'en' || name === 'phone')) await p.screenshot({ path: path.join(shots, `${name}-${code}.png`) })
  ok(`${name}, ${code}: nothing went wrong`, !wrong.length, wrong.join('\n'))
  await ctx.close()
}
console.log(bad ? `menu: ${bad} wrong, ${good} right` : `menu: all ${good} right`)
await browser.close()
server.close()
process.exit(bad ? 1 : 0)
