import { start } from './main.js'
import { Sound } from './sound.js'
import { Hands } from './input.js'
import { Menu } from './menu.js'
import { WAIT } from './sim.js'
import { Attract } from './attract.js'
import { t, lang, dir, fillPage } from './lang.js'
import { plain } from './osd.js'
import { Reel, clock, rewind } from './reel.js'
import { Wanted } from './wanted.js'

// tape: tapes/*/tape.js
export function run(tape) {
const $ = (s) => document.querySelector(s),
  q = new URLSearchParams(location.hash.slice(1)),
  bare = new URLSearchParams(location.search).has('noui'), // nothing on the picture but what the camcorder has recorded
  coarse = matchMedia('(pointer: coarse)').matches,
  home = $('meta[name="tapes:home"]')?.content, // the menu all three hang on, if this page belongs to the set
  hub = () => globalThis.AIHubSettings // the volumes of 52in1, when the page is open there
const leave = () => {
  // (what is just being filmed is looked at first)
  if (reel?.on) return reel.stop()
  document.body.append(Object.assign(document.createElement('div'), { id: 'gone' }))
  setTimeout(() => (location.href = home.replace('#', location.search + '#')), 60)
}
// What a picture may cost, from the least to the most. n: exposures; size: of the picture, 1 being 480 lines; strips the light is worked out in, one for
// every picture; map: how fine it is; few: only half of a place's blobs, those that matter most; glass: the most dots the window gets
const LEVELS = [
  { n: 1, size: 0.6, strips: 8, map: 0.5, few: true, glass: 0.7e6 },
  { n: 1, size: 0.75, strips: 6, map: 0.5, few: true, glass: 1e6 },
  { n: 1, size: 1, strips: 4, map: 0.5, few: true, glass: 1.4e6 },
  { n: 1, size: 1, strips: 3, map: 1, few: false, glass: 2.1e6 },
  ...[2, 3, 4, 6, 8, 12, 16].map((n) => ({ n, size: 1, strips: n < 3 ? 3 : n < 6 ? 2 : 1, map: 1, few: false, glass: n < 3 ? 2.1e6 : 3.7e6 })),
]
// two of the buttons do what suits the tape; what they are called there
const called = (id) => tape.names?.[id] || id
let D,
  hands,
  menu,
  demo,
  reel, // what is being recorded, or was
  wanted, // the shots on the cassette's label
  got = null, // one that has just been got: [its name, since when]
  still = 0, // how long the kitchen has been waiting
  snd = null,
  words = null, // the voices, until there is a Sound to play them
  noises = null, // and doors, dishes, a cat
  last = 0,
  acc = 0,
  shown = 0,
  since = 0,
  info = false,
  paper = null, // what is held in front of the camera to read
  gpu = 0,
  busy = false,
  late = 0,
  seen = 0,
  at = 0, // which of the LEVELS
  tried = null, // what the test at the start found
  rate = [], // pictures a second, for as long as anybody remembers
  ceiling = 99,
  retry = 0,
  took = -1e9, // when somebody last took the camera
  free = true, // nobody has the camera
  played = false
const say = (h, p) => {
  const a = document.createElement('h1'),
    b = document.createElement('p')
  a.textContent = h
  b.textContent = p
  a.dir = b.dir = dir
  $('#msg').replaceChildren(a, b)
  if (home) {
    const c = document.createElement('button')
    c.textContent = t('menu.tapes')
    c.onclick = leave
    $('#msg').append(c)
  }
  $('#msg').hidden = false
  $('#load').hidden = true
}

// ---------------------------------------------------------------- what one has set
const PLACE = tape.id + '-tape.settings',
  set = { sound: 6, words: true, shake: matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 5, speed: 4, flip: false, follow: coarse, tilt: '', buzz: true, brand: 'auto' }
try {
  const o = JSON.parse(localStorage.getItem(PLACE)) || {}
  for (const k in set) if (typeof o[k] === typeof set[k]) set[k] = o[k]
} catch {
  /* nothing is kept here: then these are the settings */
}
const keep = () => {
    try {
      localStorage.setItem(PLACE, JSON.stringify(set))
    } catch {
      /* as above */
    }
  },
  apply = () => {
    D.sim.calm = set.shake / 5
    D.sim.follow = set.follow
    keep()
  }

// a DualSense that 52in1 lets us feel the turns of; unless one has said otherwise, it aims if 52in1's own setting says so
const sensor = () => hub()?.dualsense,
  tiltable = () => !!(sensor()?.connected && sensor().motion),
  tilts = () => tiltable() && (set.tilt ? set.tilt === 'on' : !!sensor().aim)

const mode = () => (paper ? 'paper' : menu?.open ? 'menu' : 'film')

// ---------------------------------------------------------------- sound
// Browsers want to be touched before they make a sound, so the first key, button or finger switches it on.
const voice = () => {
  if (snd?.c.state === 'running') return
  if (!snd) {
    try {
      snd = new Sound(window.BOOK, tape)
      if (words) snd.voice(words)
      if (noises) snd.bank(noises, window.SOUNDS)
    } catch {
      return
    }
  }
  if (snd.c.state === 'suspended' && !document.hidden) snd.c.resume().catch(() => {})
}
// (while one watches what one has filmed, the kitchen is quiet)
const loud = () => (paper === 'reel' ? 0 : (set.sound / 7) ** 1.3 * (hub()?.effects ?? 1))

// ---------------------------------------------------------------- the window
const full = () => {
  if (document.fullscreenElement) document.exitFullscreen()
  else document.documentElement.requestFullscreen?.().catch(() => {})
}
// a screen that goes dark because nobody has touched it for a while is no way to end an interview
let lock = null
const awake = async () => {
  if (lock || document.hidden || !navigator.wakeLock) return
  try {
    lock = await navigator.wakeLock.request('screen')
    lock.addEventListener('release', () => (lock = null))
  } catch {
    lock = null
  }
}

// ---------------------------------------------------------------- what one can do
const click = () => D.sim.events.push('click')
const take = () => {
  if (demo.stop()) return false // whatever ends the demo does nothing else
  D.sim.hand(true)
  D.sim.idle = 0
  mine()
  return true
}
// it has just changed hands, by a button or simply because somebody walked off with it
const mine = () => {
  if (D.sim.auto === free) return
  free = D.sim.auto
  if (free) return
  took = performance.now()
  if (!played) {
    played = true
    dispatchEvent(new Event('52in1:playing'))
  }
}
// a word on the screen for a moment
say.soon = (text) => {
  $('#info').hidden = false
  $('#info').textContent = text
  setTimeout(() => ($('#info').hidden = !info), 4000)
}
const does = {
  // the one button for everything: open, take, put down, switch, hand over; and if there is nothing of the kind before the camera, it asks what is on the screen
  ask: () => {
    if (!take()) return
    if (D.sim.uses.press()) hands.rumble(0.22, 0.08, 28)
    else D.sim.talk.ask()
  },
  // what is in the hand, held before the lens
  peek: () => {
    const s = D.sim
    if (s.auto || !s.you.mine) return
    s.peek = !s.peek
    click()
  },
  other: (by) => take() && !D.sim.talk.busy && D.sim.talk.another(by),
  // what everybody wants to see
  trick: () => {
    if (!take()) return
    if (tape.trick.do) return tape.trick.do(D.sim), click()
    if (!D.sim.talk.busy && !D.who.doing('act')) D.sim.does(tape.trick)
  },
  light: () => {
    if (!take()) return
    const s = D.sim
    if (!tape.light?.(s)) s.torch = s.torch ? 0 : 1
    click()
    hands.rumble(0.35, 0, 30)
  },
  cam: (d) => {
    if (!take()) return
    D.rec.use(d || { tape: 'film', film: 'none', none: 'tape' }[D.rec.device])
    D.sim.jolt = Math.max(D.sim.jolt, 0.5)
    acc = seen = late = 0
    click()
  },
  // the red button
  rec: async () => {
    if (reel.on) return reel.stop(), click()
    if (!take()) return
    voice()
    // when this is the first thing somebody presses, the sound needs a moment to begin, or the film would have none
    if (snd && snd.c.state !== 'running') await Promise.race([snd.c.resume().catch(() => {}), new Promise((r) => setTimeout(r, 600))])
    if (reel.on || paper) return
    if (!reel.start()) return say.soon(t('rec.none'))
    click()
    hands.rumble(0.3, 0.1, 60)
  },
  lamps: (by = 1) => take() && (tape.turn ? tape.turn(D.sim, by) : D.sim.switch((D.sim.lamps + by + (tape.round ?? tape.lights.length)) % (tape.round ?? tape.lights.length))),
  scene: (to) => take() && D.sim.cut(0, to),
  made: (by = 1) => {
    if (!take()) return
    D.sim.shown = (D.sim.shown + by + 3) % 3
    click()
  },
  mute: () => {
    if (set.sound) set.was = set.sound
    set.sound = set.sound ? 0 : set.was || 6
    apply()
  },
}

// ---------------------------------------------------------------- something to read
const tag = (name, text, cls) => {
  const e = document.createElement(name)
  if (text !== undefined) e.textContent = text
  if (cls) e.className = cls
  return e
}
const ROWS = {
  pad: [['walk'], ['aim'], ['rec'], ['ask'], ['drop'], ['peek'], ['other'], ['trick'], ['near far', 'zoom'], ['run'], ['low high', 'high'], ['lamps'], ['light'], ['made'], ['frame'], ['menu']],
  keys: [['walk'], ['aim'], ['rec'], ['list'], ['ask'], ['drop'], ['peek'], ['other'], ['trick'], ['zoom'], ['run'], ['low high', 'high'], ['lamps'], ['light'], ['cam'], ['made'], ['frame'], ['menu'], ['mute'], ['info']],
  touch: [],
}
const manual = () => {
  $('#rows').replaceChildren(
    ...ROWS[hands.last].map(([a, id = a]) => {
      const li = tag('li'),
        k = tag('span')
      k.dir = 'ltr' // W A S D, whichever way one reads
      for (const x of a.split(' ')) for (const s of hands.label(x).split(' ')) k.append(tag('kbd', s), ' ')
      li.append(k, tag('span', t('do.' + called(id))))
      return li
    }),
  )
  $('#notes').replaceChildren(...[...(hands.last === 'touch' ? ['touch.walk', 'touch.aim', 'touch.rec', 'touch.use', 'touch.hold', 'touch.ask', 'touch.zoom'] : []), ...(tiltable() ? ['tilt'] : []), 'self'].map((id) => tag('p', t('do.' + id))))
  for (const b of document.querySelectorAll('.paper [data-key]')) {
    b.querySelector('kbd')?.remove()
    if (hands.last !== 'touch') b.append(tag('kbd', hands.label(b.dataset.key)))
  }
}
// the label on the cassette: what one would like to have on the tape, and what is on it already
const label = () => {
  $('#shots').replaceChildren(...wanted.list.map((w) => { const li = tag('li', t('want.' + w.id), w.got ? 'got' : ''); li.setAttribute('aria-label', t('want.' + w.id) + (w.got ? ' ✓' : '')); return li }))
  $('#count').textContent = t(wanted.got === wanted.list.length ? 'want.all' : 'want.how')
}
// how fast it runs, in numbers
const figures = () => $('#numbers').replaceChildren(...numbers().flatMap(([a, b]) => [tag('dt', a), tag('dd', b)]))
const copy = async () => {
  try {
    await navigator.clipboard.writeText(report())
  } catch {
    // (a page inside of another may not, but what is marked can always be copied)
    getSelection().selectAllChildren($('#numbers'))
    if (!document.execCommand('copy')) return
    getSelection().removeAllRanges()
  }
  $('#copy').firstElementChild.textContent = t('copied')
  setTimeout(() => ($('#copy').firstElementChild.textContent = t('copy')), 2500)
}
// what one has filmed
const film = $('#film')
const watch = async () => {
  const f = reel.film, turn = $('#rew')
  film.src = f.url
  film.muted = false
  $('#screen').style.setProperty('--shape', f.w / f.h)
  $('#share').hidden = !reel.shares
  $('#shotsgot').textContent = wanted.list.length ? t('reel.got', { n: wanted.got, all: wanted.list.length }) : ''
  turn.hidden = false
  await rewind(turn, f.strip, () => paper !== 'reel')
  turn.hidden = true
  // (somebody who has only touched a controller may not be allowed any sound)
  if (paper === 'reel') film.play().catch(() => { film.muted = true; film.play().catch(() => {}) })
}
// some browsers do not write down how long a film is until one has looked for its end
film.onloadedmetadata = () => {
  if (film.duration !== Infinity) return
  film.ondurationchange = () => { film.ondurationchange = null; film.currentTime = 0 }
  film.currentTime = 1e7
}
const again = () => { read(null); does.rec() }
function read(what) {
  if (paper === 'reel' && what !== 'reel') film.pause()
  if (what === 'label') label()
  if (what === 'speed') figures()
  if (what === 'reel') {
    if (!reel.film) return
    // (one that has not begun yet)
    still = 0
  }
  if (paper) $('#' + paper).hidden = true
  paper = what
  if (what === 'reel') watch()
  hands.clear()
  if (!what) return
  hands.free()
  manual()
  const e = $('#' + what)
  e.hidden = false
  e.scrollTop = 0
  e.querySelector('.first').focus({ preventScroll: true })
}
const translate = () => {
  for (const e of document.querySelectorAll('.paper')) e.dir = dir
  fillPage()
  if (hands) manual()
}

// ---------------------------------------------------------------- what is written on the picture
const caption = () => {
  const { talk } = D.sim
  if (!set.words || !talk.line) return null
  const id = talk.line,
    ask = id[0] === 'q',
    text = t(ask ? 'ask.' + id.slice(2) : 'say.' + id),
    long = D.sim.talk.words[id][1]
  // a long answer comes in pieces, each for as long as its share of the words
  const parts = typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter(lang, { granularity: 'sentence' }).segment(text)].map((s) => s.segment) : [text],
    cut = []
  for (const p of parts) {
    if (cut.length && (cut.at(-1) + p).length <= 58) cut[cut.length - 1] += p
    else cut.push(p)
  }
  let at = (talk.t / long) * text.length
  for (const p of cut) {
    if (at < p.length || p === cut.at(-1)) return { text: p.trim(), aside: ask }
    at -= p.length
  }
}
const titles = () => {
  const { sim: s, rec } = D,
    now = performance.now(),
    how = hands.last,
    thumb = (44 * rec.deckT.image.height) / innerHeight
  let what = {}
  if (paper || (bare && !reel.on)) what = {}
  else if (menu.open) what = { menu: { ...menu.look, title: t('menu'), foot: t(how === 'touch' ? 'foot.touch' : 'foot') } }
  else {
    const lines = reel.on ? [{ text: '● REC ' + clock(reel.t), ink: '#ff5a4d' }] : [],
      yours = !s.auto && !demo.on,
      fresh = now - took < 9000,
      over = yours && !s.you.busy ? s.uses.over : null,
      verb = over && over.verb !== 'ask' ? t('use.' + over.verb) : null,
      mine = yours && s.you.mine,
      ask = () => lines.push({ text: t(how === 'touch' ? 'ask.touch' : 'ask.line', { question: t('ask.' + s.talk.offer) }), id: 'ask' })
    // what one can do with what one holds is said the first few times
    if (mine && mine !== titles.held) titles.taken = (titles.taken || 0) + 1
    titles.held = mine
    // a shot that has been got is crossed off; and what would have been one is worth a word while one does not record
    if (got && now - got[1] < 3200) lines.push({ text: '✓ ' + t('want.' + got[0]) })
    else if (yours && wanted.word > 0) lines.push({ text: t(how === 'touch' ? 'hint.wanted.touch' : 'hint.wanted') })
    if (yours) {
      if (fresh && !reel.on) lines.push(...(how === 'pad' ? ['walk', 'aim', 'zoom.pad'] : how === 'keys' ? ['walk', 'aim', 'zoom.keys'] : ['touch.walk', 'touch.aim', 'touch.zoom']).map((h) => ({ text: t('hint.' + h) })))
      if (verb) how !== 'touch' && lines.push({ text: t('use.line', { what: verb }), id: 'use' })
      else if (!s.talk.busy && !s.who.doing('act')) ask()
      if (mine && titles.taken < 4 && how !== 'touch') lines.push({ text: t(s.you.close ? 'hint.spin' : 'hint.drop') }, { text: t(s.you.close ? 'hint.back' : 'hint.peek') })
      else if (fresh && how !== 'touch' && !reel.on) {
        if (!s.talk.busy) lines.push({ text: t('hint.other') })
        lines.push(...(tape.hints?.(s) || ['trick', 'lamps']).map((h) => ({ text: t('hint.' + h) })))
        lines.push({ text: t('hint.rec') }, { text: t('hint.menu') })
      }
    } else if (s.c > 0.6 || s.take > 1 || demo.on) {
      if (rec.device === 'tape' && !demo.on && s.take < 2 && s.c < 5.5) lines.push({ text: t('deck.play') + ' ▶', size: 1.15 }, { text: '' })
      lines.push({ text: t('take.' + how), dim: true })
    }
    what = {
      lines,
      caption: caption(),
      pads:
        how === 'touch' && yours
          ? [
              { id: 'menu', text: t('pad.menu'), place: 'top' },
              { id: 'rec', text: '● REC', place: 'top', on: reel.on },
              { id: 'ask', text: verb || t('pad.ask'), place: 'low', on: false },
              ...(mine ? [{ id: 'drop', text: t('pad.drop'), place: 'low', on: !!s.input.drop }] : (tape.thumb ? tape.thumb(s) : ['trick']).map((id) => ({ id, text: t('pad.' + id), place: 'low', on: id === 'light' && !!s.torch }))),
            ]
          : [],
    }
  }
  rec.say(what, { lang, dir, thumb })
  // and for those who listen to a screen
  const text = paper ? '' : menu.open ? [menu.look.rows[menu.look.at]].map((r) => r.label + (r.value ? ': ' + r.value : ''))[0] : plain((what.lines || []).map((l) => l.text).join(' '))
  if (text !== titles.was) $('#say').textContent = titles.was = text
}

// ---------------------------------------------------------------- how much a picture may cost
const level = (i) => {
  at = Math.min(LEVELS.length - 1, Math.max(0, i))
  put(LEVELS[at])
}
const put = (L) => {
  D.rec.scaled(L.size)
  D.rec.use(D.rec.device, L.n)
  D.room.ease(L.strips, L.map, L.few)
  D.glass(L.glass)
}
// goes one step up or down when this graphics card has time to spare, or not enough
function pace(T) {
  const room = T * 1000
  if (++seen < (gpu > room * 2.5 ? 8 : 50)) return
  if (late > 0.35 && gpu > room * 0.6 && at > 0) {
    ceiling = at
    retry = performance.now() + 30000
    level(at - (gpu > room * 1.6 ? 2 : 1))
    seen = late = 0
  } else if (late < 0.04 && gpu < room * 0.38 && at < LEVELS.length - 1 && (at + 1 < ceiling || performance.now() > retry)) {
    level(at + 1)
    seen = 0
  }
}
// A short test before the tape starts: how long a picture takes here, how much of that is the light and how much every exposure. So it begins with what
// it can do, and does not have to feel its way there while somebody is watching
async function trial() {
  const done = () => D.renderer.backend.device.queue.onSubmittedWorkDone(),
    shots = (k) => { for (let i = 0; i < k; i++) { D.shoot(1 / 60); D.show() } },
    time = async (L, k) => {
      put(L)
      shots(1)
      await done()
      const t0 = performance.now()
      shots(k)
      await done()
      return (performance.now() - t0) / k
    },
    base = { n: 1, size: 1, strips: 1, map: 1, few: false, glass: 2.1e6 },
    one = await time(base, 1)
  tried = { one }
  if (one > 90) return level(0)
  const a = Math.min(one, await time(base, 5)), b = await time({ ...base, n: 5 }, 5), c = await time({ ...base, strips: 4, map: 0.5 }, 5),
    each = Math.max(0.02, (b - a) / 4), light = Math.min(a * 0.95, Math.max(0, (a - c) / (15 / 16))), rest = Math.max(0.2, a - each - light),
    dots = innerWidth * innerHeight * Math.min(devicePixelRatio || 1, 2) ** 2, glass = (L) => Math.min(L.glass, dots) / Math.min(base.glass, dots),
    cost = (L) => rest * (0.4 + 0.6 * glass(L)) + (light * L.map ** 2) / L.strips + each * L.n * (0.35 + 0.65 * L.size ** 2) * (L.few && D.room.cloud ? 0.65 : 1)
  tried = { one: a, each, light, rest }
  let i = LEVELS.length - 1
  while (i > 0 && cost(LEVELS[i]) > 8) i--
  level(Math.min(i, coarse ? 6 : 9))
}
// all of that, to be read and to be sent to somebody
const numbers = () => {
  const { rec, room } = D, L = LEVELS[at], tris = ((room.meta.still?.tris || 0) + room.meta.moving.tris) / 1000, ms = (v) => v.toFixed(1) + ' ms'
  return [
    ['Tape', `${document.title.split(' \u2014 ')[0]}, ${rec.device}, ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`],
    ['Graphics', D.gpu],
    ['Pictures a second', rate.length ? `${rate.at(-1)} (${Math.min(...rate)} to ${Math.max(...rate)} in the last ${rate.length} s)` : '-'],
    ['Time for a picture', ms(gpu)],
    ['Level', `${at + 1} of ${LEVELS.length}: ${rec.n} exposure${rec.n > 1 ? 's' : ''} of ${rec.W} \u00d7 ${rec.H}, light in ${L.strips} strip${L.strips > 1 ? 's' : ''}${L.map < 1 ? ', small light map' : ''}${L.few && room.cloud ? ', half the yard' : ''}`],
    ['Test at the start', tried ? (tried.each ? `${ms(tried.one)}: light ${ms(tried.light)}, an exposure ${ms(tried.each)}, the rest ${ms(tried.rest)}` : ms(tried.one)) : 'none'],
    ['Drawn', `${Math.round(D.splats.drawn / 1000)},000 blobs, ${Math.round(tris)},000 triangles`],
    ['Window', `${D.renderer.domElement.width} \u00d7 ${D.renderer.domElement.height} for ${innerWidth} \u00d7 ${innerHeight}, ${devicePixelRatio} dots each`],
    ['Browser', navigator.userAgent.replace(/^Mozilla\/5.0 /, '').replace(/ ?\(KHTML, like Gecko\)/, '')],
  ]
}
const report = () => numbers().map(([a, b]) => a + ': ' + b).join('\n')
function picture(now, el) {
  const T = D.rec.device === 'film' ? 1 / 24 : 1 / 60
  acc += el
  if (acc < T * 0.92) return
  let steps = 0
  do {
    hands.read(now)
    if (demo.on && D.sim.busy) demo.stop()
    demo.step(T)
    // reading, or in the menu, nobody is asked anything
    D.sim.asks = mode() === 'film'
    if (mode() !== 'film') D.sim.idle = 0
    D.advance(T)
    mine()
    acc -= T
    steps++
  } while (acc >= T && steps < 5)
  if (acc > T) acc = 0
  late += ((steps > 1 ? 1 : 0) - late) * 0.04
  // (nobody takes the camera away from somebody who is recording)
  if (!D.sim.auto && !reel.on && D.sim.idle > WAIT && !D.sim.talk.busy && !D.who.doing('act') && !hands.touch.size) D.sim.hand(false)
  titles()
  D.rec.mark(D.sim, el, mode() === 'film' && !bare && !demo.on && !D.sim.auto)
  const t0 = performance.now()
  if (!globalThis.BLIND) {
    // (some tests have no use for a picture)
    D.shoot(T)
    D.show()
    if (reel.on) reel.frame(steps * T)
  }
  if (!D.sim.auto) {
    const w = wanted.step(steps * T, reel.on)
    if (w) { got = [w, performance.now()]; click(); hands.rumble(0.2, 0.2, 90) }
  }
  shown++
  if (!busy) {
    busy = true
    D.renderer.backend.device.queue.onSubmittedWorkDone().then(() => {
      gpu += (performance.now() - t0 - gpu) * (gpu ? 0.1 : 1)
      busy = false
    })
  }
  hands.feel(now)
  hands.sense(now)
  if (snd?.c.state === 'running') snd.update(D.sim, D.rec.device, loud(), hands.last === 'pad' ? sensor() : null)
  else D.sim.events.length = 0
  pace(T)
}
function loop(now) {
  requestAnimationFrame(loop)
  const el = Math.min(0.25, Math.max(0, (now - last) / 1000))
  last = now
  if (document.hidden) return
  hands.poll(now)
  // while one watches what one has filmed, the kitchen waits
  if (paper !== 'reel') still = 0
  else if ((still += el) > 0.4) return hands.read(now)
  picture(now, el)
  if (now - since > 1000) {
    const fps = (shown * 1000) / (now - since)
    shown = 0
    since = now
    rate.push(Math.round(fps))
    if (rate.length > 30) rate.shift()
    if (paper === 'speed') figures()
    if (info)
      $('#info').textContent =
        `${fps.toFixed(fps < 10 ? 1 : 0)} pictures a second · ${D.rec.n} exposure${D.rec.n > 1 ? 's' : ''} each, ${D.rec.W} × ${D.rec.H} · ${(D.splats.drawn / 1000).toFixed(0)},000 blobs, ${(((D.room.meta.still?.tris || 0) + D.room.meta.moving.tris) / 1000).toFixed(0)},000 triangles · ${gpu.toFixed(1)} ms per picture · ${D.gpu}`
  }
}
const bytes = (id) => {
  const e = document.getElementById(id),
    s = e.textContent.trim()
  e.remove()
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s)
  const b = atob(s),
    a = new Uint8Array(b.length)
  for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i)
  return a
}

;(async () => {
  translate()
  if (!navigator.gpu) return say(t('msg.webgpu'), t(window.isSecureContext ? 'msg.browser' : 'msg.secure'))
  try {
    await new Promise((r) => setTimeout(r, 30))
    // some browsers have WebGPU and no card to run it on. Asked first, or three.js goes looking for WebGL and trips over that
    if (!(await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }))) throw new Error('no-webgpu')
    const data = {}
    for (const k in window.META) data[k] = { meta: window.META[k], bin: bytes('data-' + k) }
    words = bytes('data-voice')
    noises = window.SOUNDS && bytes('data-sounds')
    D = window.D = await start($('#c'), tape, data, window.BOOK, {
      small: coarse,
      N: +q.get('n') || (coarse ? 3 : 8),
      // how much of the picture a notch or a rounded corner covers
      safe: () => {
        const c = getComputedStyle($('#safe')),
          px = (k) => parseFloat(c[k]) || 0
        return [px('paddingTop') / innerHeight, px('paddingRight') / innerWidth, px('paddingBottom') / innerHeight, px('paddingLeft') / innerWidth]
      },
    })
  } catch (e) {
    if (e.message === 'no-webgpu') return say(t('msg.webgpu'), t('msg.card'))
    console.error(e)
    return say(t('msg.fail'), String(e.message || e))
  }
  const dev = D.renderer.backend.device,
    a = dev.adapterInfo || {}
  D.gpu = [a.vendor, a.architecture, a.description].filter(Boolean).join(' ') || 'unnamed graphics card'
  dev.lost.then((i) => {
    if (i.reason !== 'destroyed') say(t('msg.lost'), t('msg.reload'))
  })
  reel = D.reel = new Reel(D, () => (snd?.c.state === 'running' ? snd : null), (film) => film && !demo.on && read('reel'))
  const KEPT = tape.id + '-tape.shots'
  let was = []
  try { was = JSON.parse(localStorage.getItem(KEPT)) || [] } catch { /* nothing is kept here */ }
  wanted = D.wanted = new Wanted(D.sim, D.rec, { was, put: (l) => { try { localStorage.setItem(KEPT, JSON.stringify(l)) } catch { /* as above */ } } })
  demo = D.demo = new Attract(D, () => menu.open && menu.shut())
  menu = D.menu = new Menu({
    ...does,
    D,
    set,
    apply,
    full,
    read,
    reel,
    wanted,
    home,
    leave,
    tiltable,
    tilts,
    tilt: () => {
      set.tilt = tilts() ? 'off' : 'on'
      keep()
    },
    click,
    tick: () => hands.rumble(0.12, 0, 18),
    words: translate,
    shut: () => {
      hands.clear()
      click()
      hands.lock()
      D.sim.idle = 0
    },
  })
  hands = D.hands = new Hands(D, $('#stage'), {
    ...does,
    set,
    menu,
    mode,
    tilts,
    open: () => {
      if (demo.stop()) return
      take()
      hands.free()
      hands.clear()
      menu.show('main')
    },
    button: (id) => ({ menu: () => (hands.clear(), menu.show('main')), rec: does.rec, ask: does.ask, trick: does.trick, light: does.light })[id]?.(),
    at: (x, y) => D.rec.deck.at(x, y),
    // is that point of the window on whoever is in the picture?
    him: (x, y) => {
      const s = D.sim,
        ray = D.rec.ray(x, y, s.fov),
        inv = s.pose(0).invert().elements,
        p = s.who.joint(6),
        [vx, vy, vz] = [0, 1, 2].map((r) => inv[r] * p[0] + inv[4 + r] * p[1] + inv[8 + r] * p[2] + inv[12 + r])
      return vz < 0 && Math.abs(ray[0] - vx / -vz) * -vz < 0.42 && Math.abs(ray[1] - vy / -vz) * -vz < 1.15
    },
    // a finger on something: that is what one wants to use
    tap: (x, y) => {
      const s = D.sim
      if (s.auto || demo.on) return take(), true
      const you = s.you, held = you.mine && D.rec.spot(s, you.mine.middle().toArray(), you.mine.r * 1.1), wide = innerWidth / innerHeight
      if (held && Math.hypot((x - held[0]) * wide, y - held[1]) < Math.max(0.07, held[2])) return does.peek(), true
      const [a, b] = D.rec.ray(x, y, s.fov), e = s.pose(0).elements, d = [0, 1, 2].map((r) => e[r] * a + e[4 + r] * b - e[8 + r]), l = Math.hypot(...d)
      s.idle = 0
      if (s.uses.tap(d.map((v) => v / l))) return hands.rumble(0.2, 0.1, 40), true
      if (!hands.on.him(x, y)) return false
      s.talk.ask()
      return true
    },
    closer: () => {
      take()
      D.sim.zoom = D.sim.zoom > 32 ? 24 : 45
    },
    zoom: (k) => take() && D.sim.zoomBy(k),
    speed: () => 2 ** ((set.speed - 4) / 2),
    flip: () => (set.flip ? -1 : 1),
    awake: (touched) => {
      if (!touched) return
      voice()
      awake()
    },
    changed: () => paper && manual(),
    list: () => take() && read('label'),
    // one of its buttons is chosen; pad: a controller has no Enter of its own
    paper: (code, pad) => {
      const on = [...$('#' + paper).querySelectorAll('button')].filter((b) => !b.hidden), i = on.indexOf(document.activeElement)
      if (/^Arrow(Left|Right)$/.test(code) && on.length > 1) return on[(i + (code === 'ArrowLeft' ? -1 : 1) + on.length) % on.length].focus(), true
      if (paper === 'reel') {
        if (code === 'KeyR') return again(), true
        if (/^(Enter|NumpadEnter|Space)$/.test(code)) return pad ? ((on[i] || on[0]).click(), true) : i < 0 && code === 'Space' ? (film.paused ? film.play() : film.pause(), true) : false
      }
      if (!/^(Escape|Enter|Space|NumpadEnter|Backspace|KeyL)$/.test(code)) return false
      read(null)
      return true
    },
    scroll: (y) => ($('#' + paper).scrollTop += y),
    info: () => {
      info = !info
      $('#info').hidden = !info
      $('#info').textContent = '…'
    },
  })
  apply()
  translate()
  for (const b of document.querySelectorAll('.paper .shut')) b.onclick = () => read(null)
  $('#save').onclick = () => reel.save()
  $('#share').onclick = () => navigator.share({ files: [reel.file()] }).catch(() => {})
  $('#again').onclick = again
  $('#copy').onclick = copy
  // paper can be swiped away
  for (const e of document.querySelectorAll('.paper')) {
    let from = null
    e.addEventListener('pointerdown', (p) => {
      hands.use(p.pointerType === 'mouse' ? 'keys' : 'touch')
      from = p.pointerType === 'mouse' ? null : [p.clientX, p.clientY, e.scrollTop]
    })
    e.addEventListener('touchend', (p) => {
      if (!from) return
      const f = p.changedTouches[0],
        dx = f.clientX - from[0],
        dy = f.clientY - from[1]
      if ((Math.abs(dx) > 90 && Math.abs(dx) > 2 * Math.abs(dy)) || (dy > 110 && from[2] <= 0 && dy > 2 * Math.abs(dx))) read(null)
      from = null
    })
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      reel.stop()
      snd?.c.suspend()
    }
    else {
      snd?.c.resume()
      awake()
    }
  })
  D.advance(1 / 60)
  titles()
  level(Math.max(0, LEVELS.findIndex((L) => L.size === 1 && L.map === 1 && L.n >= (+q.get('n') || (coarse ? 3 : 8)))))
  D.shoot(1 / 60)
  D.show()
  await dev.queue.onSubmittedWorkDone()
  if (!q.has('n') && !globalThis.BLIND) await trial()
  $('#load').hidden = true
  document.body.dataset.ready = '1'
  Object.assign(D, { Sound, words, noises }) // the sound of a scene can be worked out without playing it (tools/listen.mjs)
  // for whoever films it: one scene at a time
  window.attract = { clips: Object.keys(tape.clips), play: (name) => demo.play(name) }
  // in 52in1 somebody has just pressed Run, and one may be heard from the start
  if (window.top !== window) voice()
  if (q.has('hold')) return void (D.picture = picture) // for tests: one picture at a time
  since = last = performance.now()
  requestAnimationFrame(loop)
})()
}
