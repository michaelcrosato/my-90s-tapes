import { t, lang, dir, fillPage } from '../src/lang.js'
import { block_letters, blocky, dots } from '../src/osd.js'

// The menu of the set: three cassettes, and whichever is chosen is the one that plays on the television behind them.
// Arrows, a mouse, fingers and controllers all do the same two things here: choose one, play it.
const root = document.documentElement,
  $ = (s) => document.querySelector(s),
  tapes = [...document.querySelectorAll('.tape')],
  tv = $('#tv'),
  play = $('#play'),
  calm = matchMedia('(prefers-reduced-motion: reduce)').matches || !!navigator.connection?.saveData,
  HAND = 'tapes:hand' // what is in the hands goes along into a tape and back (src/input.js)
let on = null,
  reel = true, // nobody has touched anything yet: one after the other
  leaving = false,
  none = false, // a browser without WebGPU shows the footage and plays nothing
  turn = 0

// ---------------------------------------------------------------- the letters a camcorder writes; what it can't write goes to the device's own font
function write(el, text) {
  if (el.dataset.is === text) return
  el.dataset.is = text
  const up = text.toLocaleUpperCase(lang)
  if (!blocky(up)) {
    const s = document.createElement('span')
    Object.assign(s, { className: 'plain', textContent: text, dir })
    return el.replaceChildren(s)
  }
  const d = []
  block_letters({ fillRect: (x, y, w, h) => d.push(`M${x} ${y}h${w}v${h}h${-w}z`) }, up, 0, 0, 10, 10.6, '#fff', null)
  el.innerHTML = `<svg class="osd" viewBox="0 0 ${dots(up) * 10} 74.2" role="img" aria-hidden="true"><path d="${d.join('')}"/></svg>`
  if (el.matches('h2')) el.setAttribute('aria-label', text)
}

// ---------------------------------------------------------------- the television
const films = new Map()
// a film comes whole, not in parts: some servers send no parts of a file, and then some browsers play nothing
const film = (id) => {
  if (films.has(id)) return films.get(id)
  const v = document.createElement('video')
  Object.assign(v, { muted: true, playsInline: true, preload: 'none', poster: `pics/${id}.webp` })
  tv.prepend(v)
  films.set(id, v)
  if (!calm)
    v.here = fetch(`film/${id}.mp4`)
      .then((r) => (r.ok ? r.blob() : Promise.reject(r.status)))
      .then((b) => (v.src = URL.createObjectURL(b)))
      .catch(() => (v.src = `film/${id}.mp4`))
  v.onended = () => {
    if (reel && !document.hidden) return next()
    v.currentTime = 0
    v.play().catch(() => {})
  }
  return v
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms)),
  next = () => choose(tapes[(tapes.indexOf(on) + 1) % tapes.length], 'reel')
async function show(id) {
  const v = film(id),
    mine = ++turn,
    was = [...films.values()].find((o) => o.classList.contains('up'))
  if (was && was !== v) tv.classList.add('blue')
  // on a slow line its first picture stands for it until it runs
  const runs = Promise.resolve(v.here).then(() => {
    if (mine !== turn || calm) return
    v.currentTime = 0
    return v.play()
  })
  await Promise.race([Promise.allSettled([runs, wait(was ? 210 : 0)]), wait(420)])
  if (mine !== turn) return
  for (const o of films.values()) {
    o.classList.toggle('up', o === v)
    if (o !== v) o.pause()
  }
  tv.classList.remove('blue')
  // the others are fetched while this one plays. Where nothing may play by itself, the first pictures go past
  runs.then(() => mine === turn && tapes.forEach((a) => film(a.id))).catch(() => calm || wait(7000).then(() => mine === turn && reel && next()))
}
// how far it has run, as a deck counts it
const two = (n) => String(n).padStart(2, '0'),
  sign = $('#sign'),
  [mark, count] = ['i', 'i'].map((n) => sign.appendChild(document.createElement(n)))
const counts = () => {
  const s = Math.floor([...films.values()].find((v) => v.classList.contains('up'))?.currentTime || 0)
  write(count, `0:${two(Math.floor(s / 60))}:${two(s % 60)}`)
}

// ---------------------------------------------------------------- what is chosen
function choose(tape, by) {
  if (leaving || !tape) return
  if (by !== 'reel') reel = false
  if (tape !== on) {
    on?.classList.remove('on')
    on?.removeAttribute('aria-current')
    on = tape
    on.classList.add('on')
    on.setAttribute('aria-current', 'true')
    // (what goes past by itself is not read out)
    $('#card').ariaLive = by === 'reel' ? 'off' : 'polite'
    write($('#card h2'), t(on.id + '.when'))
    $('#card p').textContent = t(on.id + '.about')
    $('#card').dir = $('#card p').dir = dir
    play.href = on.href
    show(on.id)
  }
  if (by === 'keys' || by === 'pad') on.focus({ preventScroll: true })
}
const step = (n) => choose(reel && !on ? tapes[0] : tapes[(tapes.indexOf(on) + n + tapes.length) % tapes.length], root.dataset.by)
// it goes into the deck, and its own page takes over
function start() {
  if (leaving || none || !on) return
  leaving = true
  turn++
  films.get(on.id)?.pause()
  root.classList.add('gone')
  history.replaceState(null, '', `${location.search}#/${on.id}`)
  setTimeout(() => ($('#load').hidden = false), calm ? 0 : 330)
  setTimeout(() => (location.href = on.href), calm ? 60 : 430)
}
// back out of a tape by the browser's own way, or thought better of it
function stays() {
  leaving = reel = false
  root.classList.remove('gone')
  $('#load').hidden = true
  if (on) show(on.id)
}

// ---------------------------------------------------------------- hands
let xbox = false
const dress = () => {
  const by = root.dataset.by
  play.querySelector('kbd').textContent = by === 'pad' ? (xbox ? 'A' : '✕') : 'Enter'
}
const holds = (by) => {
  if (root.dataset.by === by) return
  root.dataset.by = by
  try {
    sessionStorage.setItem(HAND, by)
  } catch {
    /* then the next page begins the way it always does */
  }
  dress()
}
// a mouse that only lies where the last page was left chooses nothing
let rests = null
const stirs = (e) => {
  if (e.pointerType !== 'mouse') return false
  rests ??= [e.clientX, e.clientY]
  return rests === true || (Math.hypot(e.clientX - rests[0], e.clientY - rests[1]) > 6 && (rests = true))
}
addEventListener('pointerdown', (e) => holds(e.pointerType === 'mouse' ? 'mouse' : 'touch'), true)
addEventListener('pointermove', (e) => stirs(e) && holds('mouse'), true)
for (const tape of tapes) {
  tape.addEventListener('pointermove', (e) => tape !== on && stirs(e) && choose(tape, 'mouse'))
  tape.addEventListener('focus', () => tape !== on && root.dataset.by === 'keys' && choose(tape, 'keys'))
  tape.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return
    e.preventDefault()
    // the first tap takes it off the pile, the second one puts it in
    if (tape !== on || (reel && root.dataset.by === 'touch')) return choose(tape, root.dataset.by)
    start()
  })
}
play.addEventListener('click', (e) => {
  if (e.ctrlKey || e.metaKey || e.shiftKey) return
  e.preventDefault()
  start()
})
// a finger drawn across the television changes the tape
let from = null
tv.addEventListener('pointerdown', (e) => (from = e.isPrimary ? [e.clientX, e.clientY] : null))
addEventListener('pointerup', (e) => {
  const [x, y] = from ? [e.clientX - from[0], e.clientY - from[1]] : [0, 0]
  from = null
  if (Math.abs(x) > 40 && Math.abs(x) > 1.4 * Math.abs(y)) step(x < 0 ? 1 : -1)
})
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  const k = e.code
  if (leaving) return void (k === 'Escape' && (stop(), stays()))
  if (k === 'Tab') return holds('keys')
  const way = { ArrowDown: 1, KeyS: 1, ArrowRight: 1, ArrowUp: -1, KeyW: -1, ArrowLeft: -1 }[k],
    nth = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2, Home: 0, End: tapes.length - 1 }[k]
  if (way) step(holds('keys') || way)
  else if (nth !== undefined) holds('keys'), choose(tapes[nth], 'keys')
  else if (/^(Enter|NumpadEnter|Space)$/.test(k)) {
    if (document.activeElement === $('#made')) return
    holds('keys')
    if (!e.repeat) start()
  } else return
  e.preventDefault()
})
// every controller there is counts as one; and only such as have their buttons where buttons belong
let old = null,
  again = 0
function pads(now) {
  requestAnimationFrame(pads)
  const all = [...(navigator.getGamepads?.() ?? [])].filter((p) => p?.connected && p.mapping === 'standard'),
    b = (i) => all.some((p) => p.buttons[i]?.pressed || p.buttons[i]?.value > 0.5),
    y = all.map((p) => p.axes[1] ?? 0).find((v) => Math.abs(v) > 0.6) ?? 0,
    is = { down: b(13) || b(15) || y > 0, up: b(12) || b(14) || y < 0, go: b(0) || b(9) }
  // held since the page before; or 52in1's own bar has the controller
  if (!old || now < 700 || !document.hasFocus()) return void (old = is)
  if (Object.keys(is).some((k) => is[k] && !old[k])) {
    xbox = all.some((p) => /xbox|xinput|045e/i.test(p.id))
    holds('pad')
    dress()
  }
  for (const [k, n] of [['down', 1], ['up', -1]])
    if (is[k] && (!old[k] || now > again)) {
      again = now + (old[k] ? 170 : 420)
      step(n)
    }
  if (is.go && !old.go) start()
  old = is
}

// ---------------------------------------------------------------- the beginning
fillPage()
for (const e of document.querySelectorAll('.tape')) if (location.search) e.href += location.search
write($('h1'), 'My 90s Tapes')
write(mark, t('deck.play') + ' ▶')
setInterval(counts, 250)
counts()
let was = null
try {
  was = sessionStorage.getItem(HAND)
} catch {
  /* as above */
}
root.dataset.by = was || (matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys')
dress()
// from a tape back to where it lay
const back = tapes.find((a) => `#/${a.id}` === location.hash)
choose(back || tapes[0], back ? root.dataset.by : 'reel')
requestAnimationFrame(pads)
addEventListener('pageshow', (e) => e.persisted && stays())
addEventListener('hashchange', () => choose(tapes.find((a) => `#/${a.id}` === location.hash), 'mouse'))
document.addEventListener('visibilitychange', () => {
  const v = on && films.get(on.id)
  if (document.hidden) v?.pause()
  else if (v?.src && !calm && !leaving) v.play().catch(() => {})
})
// a browser that has only just been started says no at first
;(async () => {
  for (let i = 0; navigator.gpu && i < 12; i++) {
    if (await navigator.gpu.requestAdapter().catch(() => null)) return
    await wait(150)
  }
  none = true
  root.classList.add('none')
  $('#need').hidden = false
  $('#need').dir = dir
  $('#need').textContent = `${t('msg.webgpu')}. ${t(navigator.gpu ? 'msg.card' : window.isSecureContext ? 'msg.browser' : 'msg.secure')}`
})()
window.menu = { choose, start, get on() { return on?.id }, get reel() { return reel }, get leaving() { return leaving } } // for tools/menu.mjs
