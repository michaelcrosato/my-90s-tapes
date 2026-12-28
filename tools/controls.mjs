// Tries every control in the built pages, with a stand-in controller, real keys, a mouse and fingers: node tools/controls.mjs [interview|breakfast|supper]
// Nothing is drawn for it, so it needs no graphics card, only a browser that has WebGPU in software.
import { open } from './browser.mjs'
const giveUp = setTimeout(() => {
  console.log('✗ controls: gave up after 40 minutes')
  process.exit(2)
}, 2400000)
let bad = 0,
  good = 0
for (const tape of process.argv[2] ? [process.argv[2]] : ['interview', 'supper', 'breakfast']) {
const night = tape === 'supper',
  yard = tape === 'interview',
  kept = tape + '-tape.settings',
  rows = yard ? 12 : 11
const ok = (what, right, more = '') => {
  if (right) return void good++
  bad++
  console.log('✗ ' + tape + ': ' + what, more)
}
const before = () => {
  window.felt = []
  window.played = 0
  addEventListener('52in1:playing', () => window.played++)
  window.pad = null
  window.newPad = (id) => ({
    connected: true,
    mapping: 'standard',
    id,
    index: 0,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 18 }, () => ({ value: 0, pressed: false })),
    vibrationActuator: { playEffect: async (kind, o) => window.felt.push(o) },
  })
  navigator.getGamepads = () => [window.pad]
}
const session = async (o) => {
  const s = await open({ tape, blind: true, before, ...o }),
    { p, S } = s,
    wait = async (ms) => {
      await p.waitForTimeout(ms)
      // and at least three pictures, or a slow machine misses a short press
      await S(
        () =>
          new Promise((done) => {
            let n = 3
            const f = () => (n-- ? requestAnimationFrame(f) : done())
            f()
          }),
      )
    }
  // how far one stands from the cook, and how far to the right
  await S(() => (window.where = () => { const { eye: e, yaw: y, tape: { at } } = D.sim; return [Math.hypot(e[0] - at[0], e[2] - at[1]), e[0] * Math.cos(y) + e[2] * Math.sin(y)] })).catch(() => {})
  // the camera there, looking at that; a row of the menu
  await S(() => {
    window.put = (eye, to) => { const s = D.sim; s.hand(true); s.path = null; s.eye = [...eye]; const d = [0, 1, 2].map((i) => to[i] - eye[i]); s.yaw = Math.atan2(d[0], -d[2]); s.pitch = Math.atan2(d[1], Math.hypot(d[0], d[2])); s.vy = s.vp = s.ty = s.tp = s.mx = s.mz = s.my = 0; s.talk.hush(); s.told = s.t + 1e6; s.own = -1e6 }
    window.row = (id) => D.menu.rows().findIndex((r) => r.id === id)
  }).catch(() => {})
  return {
    ...s,
    wait,
    set: (k) => S(([kept, k]) => JSON.parse(localStorage[kept])[k], [kept, k]),
    key: async (k, ms = 40) => {
      await p.keyboard.down(k)
      await wait(ms)
      await p.keyboard.up(k)
      await wait(20)
    },
    push: (i, v) => S(([i, v]) => (pad.buttons[i].value = v), [i, v]),
    stick: (...axes) => S((a) => (pad.axes = a), axes),
    said: () => S(() => document.querySelector('#say').textContent),
    until: (f, ms = 20000) =>
      p.waitForFunction(f, null, { timeout: ms }).then(
        () => true,
        () => false,
      ),
  }
}

// ---------------------------------------------------------------- keys and mouse
{
  const { browser, p, S, errors, asked, wait, key, said, until, set } = await session({ width: 1200, height: 675 })
  ok('it films by itself', await S(() => D.sim.auto && !D.menu.open))
  ok('and says how to take the camera', (await until(() => /take the camera/i.test(document.querySelector('#say').textContent))) && /^Play ▶|^Click/.test(await said()), await said())
  ok('it asks the first question by itself', await until(() => D.sim.talk.line === 'q_what'))
  ok('nobody has played yet', await S(() => played === 0))
  await p.keyboard.down('KeyW')
  await wait(500)
  ok('W: yours, and it walks', await S(() => !D.sim.auto && D.sim.mz > 0.3 && played === 1), await S(() => [D.sim.auto, D.sim.mz, played]))
  await p.keyboard.up('KeyW')
  await S(() => D.sim.talk.hush())
  await wait(150)
  ok('it says what the keys do', /W\sA\sS\sD/.test(await said()) && /Wheel/.test(await said()) && /Esc/i.test(await said()), await said())
  const z0 = await S(() => where()[0])
  await key('KeyS', 500)
  ok('S: back', await S((z) => where()[0] > z, z0))
  await S(() => D.sim.cut())
  await S(() => D.sim.hand(true))
  const x0 = await S(() => where()[1])
  await key('KeyD', 500)
  ok('D: right', await S((x) => where()[1] > x, x0))
  const x1 = await S(() => where()[1])
  await key('KeyA', 500)
  ok('A: left', await S((x) => where()[1] < x, x1))
  const yaw = await S(() => D.sim.yaw)
  await key('ArrowRight', 400)
  ok('arrow right: looks right', await S((y) => D.sim.yaw > y + 0.03, yaw))
  const pitch = await S(() => D.sim.pitch)
  await key('ArrowDown', 300)
  ok('arrow down: looks down', await S((y) => D.sim.pitch < y - 0.02, pitch))
  await key('KeyZ', 900)
  ok('Z: frames them', await S(() => { const c = D.sim.who.joint(9), e = D.sim.eye; return Math.abs(Math.atan2(c[0] - e[0], -(c[2] - e[2])) - D.sim.yaw) < 0.12 }))
  await key('Equal', 500)
  ok('+: closer', await S(() => D.sim.zoom < 40))
  await p.mouse.move(600, 300)
  await p.mouse.wheel(0, 300)
  await wait(60)
  const zoom = await S(() => D.sim.zoom)
  await p.mouse.wheel(0, -300)
  await wait(60)
  ok('wheel: closer and farther', await S((z) => D.sim.zoom < z, zoom))
  const h = await S(() => D.sim.eye[1])
  await key('KeyC', 500)
  ok('C: low', await S((y) => D.sim.eye[1] < y - 0.1, h))
  await key('Space', 700)
  ok('Space: high', await S((y) => D.sim.eye[1] > y - 0.1, h))
  await S(() => D.sim.cut())
  await S(() => D.sim.hand(true))
  const q0 = await S(() => D.sim.talk.offer)
  await key('KeyQ')
  ok('Q: another question', await S((q) => D.sim.talk.offer !== q, q0))
  await key('KeyE')
  ok('E: asks', await until(() => D.sim.talk.busy && /^q_/.test(D.sim.talk.line || '')))
  const deck = await S(() => D.rec.deck.key)
  ok('and it is written under the picture', /"aside":true/.test(deck), deck.slice(0, 200))
  await S(() => D.sim.talk.hush())
  if (yard) {
    await key('KeyB')
    ok('B: his face', await S(() => D.sim.masks.man === false && D.sim.face().r === 0))
    await key('KeyB')
    ok('B: hidden again', await S(() => D.sim.face().r > 0.1))
  } else {
    await key('KeyB')
    ok('B: the pancake, or the fire', await S(() => D.who.doing('act')))
    await key('KeyE')
    ok('and nobody asks meanwhile', await S(() => !D.sim.talk.busy))
    ok('it is over after a while', await until(() => !D.who.doing('act'), 40000))
  }
  await key('KeyX')
  ok('X: he is made of beads', await S(() => D.sim.shown === 1))
  await key('KeyX')
  ok('X: everything is', await S(() => D.sim.shown === 2))
  await key('KeyX')
  ok('X: and back', await S(() => D.sim.shown === 0))
  await key('KeyV')
  ok('V: film', await S(() => D.rec.device === 'film'))
  await key('Digit3')
  ok('3: no camera', await S(() => D.rec.device === 'none'))
  await key('Digit1')
  ok('1: camcorder', await S(() => D.rec.device === 'tape'))
  if (yard) {
    await key('KeyF')
    ok('F by day: nothing', await S(() => D.sim.torch === 1))
    await key('KeyN')
    ok('N: at night', await S(() => D.sim.scene.time === 'night' && D.sim.look.white < 100 && !D.sim.auto))
    await key('KeyF')
    ok('F: the lamp off', await S(() => D.sim.torch === 0))
    await key('KeyF')
    ok('F: and on', await S(() => D.sim.torch === 1))
    await key('KeyN')
    ok('N: by day again', await S(() => D.sim.scene.time === 'day'))
  } else {
    await key('KeyF')
    ok('F: the light on the camera', await S(() => D.sim.torch === 1))
    await key('KeyF')
    ok('F: off again', await S(() => D.sim.torch === 0))
    for (let i = 1; i <= (night ? 3 : 2); i++) {
      await key('KeyN')
      ok('N: the lamps, ' + i, await S((n) => D.sim.lamps === n, i % (night ? 3 : 2)))
    }
  }
  // ---- all the way round, and at a run
  await S(() => { D.sim.cut(); put(D.sim.eye, D.sim.who.joint(9)); window.y0 = D.sim.yaw })
  await S(() => (D.sim.turn[0] += Math.PI * 2))
  await wait(700)
  ok('one can turn right round', await S(() => D.sim.yaw - y0 > 6), await S(() => D.sim.yaw - y0))
  await S((yard) => (yard ? put([-3, 1.5, 2.2], [3, 1.5, 2.2]) : put([1.2, 1.5, 3.2], [1.2, 1.5, -1])), yard)
  await p.keyboard.down('KeyW')
  await wait(500)
  const slow = await S(() => D.sim.moved)
  await S((yard) => (yard ? put([-3, 1.5, 2.2], [3, 1.5, 2.2]) : put([1.2, 1.5, 3.2], [1.2, 1.5, -1])), yard)
  await p.keyboard.down('ShiftLeft')
  await wait(500)
  ok('Shift: faster', await S((v) => D.sim.moved > v * 1.4, slow), [slow, await S(() => D.sim.moved)])
  await p.keyboard.up('ShiftLeft')
  await p.keyboard.up('KeyW')
  // ---- what one can do with one's hand
  const thing = yard ? 'thermos' : night ? 'beer1' : 'butter1'
  if (!yard) {
    await S(() => { const h = D.things.doors.fridge.handle.toArray(); put([h[0] + 0.85, 1.4, h[2] + 0.05], h) })
    await wait(200)
    ok('before the refrigerator it says what E does', /Open/.test(await said()), await said())
    ok('and the finder has it', await S(() => D.rec.u.af.value.w > 0.2 && D.sim.uses.over.ref.name === 'fridge'))
    await key('KeyE')
    ok('E: it opens', await until(() => D.things.doors.fridge.open > 0.95, 9000))
  }
  await S((n) => { const o = D.things.list[n].middle().toArray(); put([o[0] + 0.75, Math.max(1.0, o[1] + 0.35), o[2] + 0.1], o) }, thing)
  await wait(200)
  ok('before something loose: Take', /Take/.test(await said()), await said())
  await key('KeyE')
  ok('E: it is in the hand', await until(() => D.sim.you.mine && !D.sim.you.busy, 9000))
  await wait(100)
  ok('and it says how to throw it', /throw/i.test(await said()), await said())
  await key('KeyZ')
  await wait(500)
  ok('Z: held before the lens', await S(() => D.sim.peek && D.sim.you.near > 0.5), await S(() => D.sim.you.near))
  const turned = await S(() => D.sim.yaw)
  await key('ArrowRight', 300)
  ok('and the arrows turn it, not the camera', await S((y) => Math.abs(D.sim.yaw - y) < 0.02 && Math.abs(D.sim.you.spin[0]) > 0.1, turned))
  await key('KeyZ')
  await key('KeyG', 60)
  ok('G: it drops', await until(() => !D.sim.you.mine, 6000))
  ok('and comes to rest', await until(() => Object.values(D.things.list).every((o) => !o.awake), 15000))
  await S((n) => { const o = D.things.list[n].middle().toArray(); put([o[0] + 0.5, 1.2, o[2] + 0.35], o) }, thing)
  await wait(200)
  await key('KeyE')
  await until(() => D.sim.you.mine && !D.sim.you.busy, 9000)
  await S(() => { D.sim.pitch = 0.1; D.sim.yaw += 2.2; D.sim.events.length = 0; window.heard = []; const h = D.sim.happens; D.sim.happens = function (w, k, a) { heard.push([w, k]); return h.call(this, w, k, a) }; D.things.event = (w, k = 1, a = null) => D.sim.happens(w, k, a) })
  await key('KeyG', 900)
  ok('G held down: thrown', await until(() => heard.some(([w, k]) => w === 'throw' && k > 0.4), 6000), await S(() => heard.slice(0, 5)))
  await wait(300)
  ok('it is somewhere else', await S(() => !D.sim.you.mine))
  // ---- handed over
  await S((n) => { const { sim, things } = D, y = sim.you, o = things.list[n === 'thermos' ? 'news' : 'apple1'] || things.list[n]; things.lift(o); o.held = { by: y }; o.gone = false; y.mine = o; y.acts = []; y.run(y.have(o, () => y.keep(o), 1e9), 'hold'); y.hands[0].want = 1; const c = sim.who.joint(9); put(sim.room.level === undefined ? [0.1, 1.5, 1.75] : [0.15, 1.5, 1.45], [c[0], c[1] + 0.1, c[2]]); sim.told = -99 }, thing)
  await wait(300)
  ok('before somebody, with something in the hand: Hand over', /Hand over/.test(await said()), await said())
  await key('KeyE')
  ok('E: it is taken', await until(() => !D.sim.you.mine, 9000))
  ok('and there is something to say about it', await until(() => D.sim.talk.busy, 9000))
  await until(() => !D.who.doing('act') && !D.sim.talk.busy, 20000)
  if (yard) {
    ok('he hangs on to it', await S(() => D.who.got?.name === 'news' && !!D.who.got.held))
    await S(() => { const o = D.who.got.middle().toArray(); put([o[0] * 1.2 + 0.1, 1.45, o[2] + 0.75], o) })
    await wait(200)
    await key('KeyE')
    ok('E: and gives it back', await until(() => D.sim.you.mine?.name === 'news' && !D.who.got, 9000))
    await key('KeyG', 60)
    await until(() => !D.sim.you.mine, 6000)
    // ---- up on the engine
    await S(() => { const at = D.tape.spots[0].at(D.sim), f = D.room.along(-6.9, 2.3); put([f[0], D.room.high(...f) + 1.5, f[1]], at) })
    await wait(200)
    ok('before the steps: Climb up', /Climb up/.test(await said()), await said())
    await key('KeyE')
    ok('E: up on the engine', await until(() => D.room.level === 1 && !D.sim.path, 15000))
    const e1 = await S(() => { const a = D.room.along(-6.8, 1.25), b = D.room.along(3, 1.25); put([a[0], 2.8, a[1]], [b[0], 2.8, b[1]]); return D.room.along(-6.8, 1.25)[0] })
    await key('KeyW', 1500)
    ok('and along the walkway', await S((x) => D.sim.eye[0] > x + 0.6 && Math.abs(D.sim.eye[1] - 2.8) < 0.3, e1), await S(() => D.sim.eye))
    await S(() => D.sim.cut())
    ok('the next take begins on the ground', await S(() => D.room.level === 0))
    // ---- a stone
    await S(() => put([-1.2, 1.4, 1.9], [-1.2, 0, 1.2]))
    await wait(200)
    ok('looking down: Pick up a stone', /stone/i.test(await said()), await said())
    await key('KeyE')
    ok('E: and one has it', await until(() => D.sim.you.mine?.kind === 'stone' && !D.sim.you.busy, 9000))
    await S(() => { heard.length = 0; const q = D.room.along(-1.5, 1); put([-1.2, 1.5, 0.9], [q[0], 2.2, q[1]]) })
    await key('KeyG', 900)
    ok('G: against the engine', await until(() => heard.some(([w]) => /^knock:stone:iron/.test(w)), 9000), await S(() => heard.map(([w]) => w)))
  } else {
    // ---- the switch by the door, and the television
    await S(() => { const o = D.tape.spots.find((q) => q.id === 'tv').at; put([o[0] - 1.0, 1.1, o[2]], o) })
    await wait(200)
    await key('KeyE')
    ok('E: the television is on', await until(() => D.sim.state.tv === 1, 6000))
    const l0 = await S(() => [D.sim.lamps, D.sim.state.bulb])
    await S(() => { const o = D.tape.spots.find((q) => q.id === 'switch').at; put([o[0] - 0.8, 1.4, o[2]], o) })
    await wait(200)
    await key('KeyE')
    ok('E: the switch by the door', await until(`JSON.stringify([D.sim.lamps, D.sim.state.bulb]) !== '${JSON.stringify(l0)}'`, 6000))
  }
  await S(() => D.sim.cut())
  await S(() => { D.sim.lamps && D.sim.switch(0); D.sim.hand(true) })
  // ---- the recorder, and the label
  await S(() => { D.wanted.told.clear(); D.wanted.list[0].there = () => true })
  ok('something on the label is in the picture: it says so', await until(() => /on the list/.test(document.querySelector('#say').textContent), 12000), await said())
  await key('KeyR')
  ok('R: it records', await S(() => D.reel.on))
  ok('and says so', /REC 0:0/.test(await said()), await said())
  // (as if the camera saw nothing but what is wanted)
  await S(() => { for (const w of D.wanted.list.slice(0, 2)) w.there = () => true })
  ok('what is on the label is ticked off', await until(() => D.wanted.got >= 1 && /✓/.test(document.querySelector('#say').textContent), 12000), await said())
  await S(() => { for (const w of D.wanted.list) w.there = () => false; D.sim.idle = 19.8 })
  await wait(900)
  ok('nobody takes the camera away from somebody who records', await S(() => !D.sim.auto && D.reel.on))
  await key('KeyR')
  ok('R: the film is there', await until(() => !document.querySelector('#reel').hidden && D.reel.film?.blob.size > 2000, 30000), await S(() => [D.reel.film?.type, D.reel.film?.blob.size]))
  ok('first it is wound back, then it plays', await until(() => document.querySelector('#rew').hidden && !document.querySelector('#film').paused, 30000), await S(() => [document.querySelector('#rew').hidden, document.querySelector('#film').paused, document.querySelector('#film').error?.message]))
  const [down] = await Promise.all([p.waitForEvent('download', { timeout: 10000 }).catch(() => null), p.click('#save')])
  ok('Save: a file', /-tape-\d{8}-\d{6}\.(mp4|webm)$/.test(down?.suggestedFilename() || ''), down?.suggestedFilename())
  await key('Escape')
  ok('Esc: put away', await S(() => document.querySelector('#reel').hidden && !D.menu.open))
  await key('KeyL')
  ok('L: the label, with what is still wanted', await S(() => !document.querySelector('#label').hidden && document.querySelectorAll('#shots li').length === D.wanted.list.length && document.querySelectorAll('#shots .got').length === D.wanted.got && D.wanted.got > 0))
  await key('KeyL')
  ok('L: put away', await S(() => document.querySelector('#label').hidden))
  await key('KeyM')
  ok('M: silent', (await set('sound')) === 0)
  await key('KeyM')
  ok('M: and back', (await set('sound')) === 6)
  await key('KeyI')
  ok('I: how fast it runs', await S(() => !document.querySelector('#info').hidden))
  await key('KeyI')
  // ---- the menu
  await key('Escape')
  ok('Esc: the menu', await S(() => D.menu.page === 'main'))
  ok('it is read out', /Go on filming/.test(await said()), await said())
  await wait(500)
  const e0 = await S(() => D.sim.eye[2])
  await key('KeyW', 300)
  ok('W in the menu: up, and nobody walks', await S((e) => D.menu.at.main === D.menu.rows().length - 1 && Math.abs(D.sim.eye[2] - e) < 0.02, e0), await S(() => [D.menu.at.main, D.sim.eye[2]]))
  const hour = yard ? 'time' : 'lamps'
  await S((id) => (D.menu.at.main = row(id) - 2), hour)
  await key('ArrowDown')
  await key('ArrowDown')
  await key('ArrowRight')
  ok('arrows: other lamps, or another hour', await S((yard) => (yard ? D.sim.scene.time === 'night' : D.sim.lamps === 1) && D.menu.open, yard))
  await key('ArrowLeft')
  ok('and back', await S((yard) => (yard ? D.sim.scene.time === 'day' : D.sim.lamps === 0), yard))
  await S(() => (D.menu.at.main = row('set') - 1))
  await key('ArrowDown', 20)
  await key('Enter')
  ok('Enter: settings', await S(() => D.menu.page === 'set'))
  await key('ArrowLeft')
  ok('left: quieter', (await set('sound')) === 5)
  await key('ArrowRight')
  await key('Escape')
  ok('Esc: back a page', await S(() => D.menu.page === 'main'))
  await S(() => (D.menu.at.main = row('keys')))
  await key('Enter')
  ok('controls: a sheet of paper', await S(() => !document.querySelector('#keys').hidden && document.querySelectorAll('#rows li').length === 20))
  await key('Escape')
  ok('Esc: put away, and the menu is still there', await S(() => document.querySelector('#keys').hidden && D.menu.page === 'main'))
  await S(() => D.menu.show('set'))
  await S(() => (D.menu.at.set = row('fast')))
  await key('Enter')
  ok('how fast it runs, in numbers', await S(() => !document.querySelector('#speed').hidden && document.querySelectorAll('#numbers dt').length === 9 && !/undefined|NaN/.test(document.querySelector('#numbers').textContent)), await S(() => document.querySelector('#numbers').textContent))
  await p.click('#copy')
  ok('and they can be copied', await until(() => /Copied/.test(document.querySelector('#copy').textContent), 4000))
  await key('Escape')
  await S(() => D.menu.show('main'))
  await S(() => (D.menu.at.main = row('about')))
  await key('Enter')
  ok('how it works', await S(() => !document.querySelector('#about').hidden && /do(es)? not exist/.test(document.querySelector('#about').textContent)))
  await key('Enter')
  ok('Enter: closed', await S(() => document.querySelector('#about').hidden && D.menu.open))
  await key('Escape')
  ok('Esc: filming again', await S(() => !D.menu.open))
  // ---- the mouse in the menu, on what is written there
  await key('Escape')
  const spot = (id) => S((id) => { const h = D.rec.deck.hits.find((h) => h.id === id); return h && [((h.x0 + h.x1) / 2) * innerWidth, ((h.y0 + h.y1) / 2) * innerHeight] }, id)
  await wait(60)
  const second = yard ? 'time' : 'lamps', changed = (n) => S(([yard, n]) => (yard ? D.sim.scene.time === (n ? 'night' : 'day') : D.sim.lamps === n), [yard, n])
  let at = await spot(second)
  await p.mouse.move(...at)
  await wait(60)
  ok('the arrow picks a row', await S((id) => D.menu.rows()[D.menu.at.main].id === id, second))
  await p.mouse.click(...at)
  await wait(60)
  ok('a click changes it', (await changed(1)) && (await S(() => D.menu.open)))
  await p.mouse.click(...at)
  await p.mouse.click(1100, 600)
  await wait(80)
  ok('a click beside it closes it', await S(() => !D.menu.open))
  // ---- the mouse on the picture: held, where the browser allows it, or dragged
  if (await S(() => !!document.pointerLockElement)) {
    await S(() => D.sim.cut())
    await S(() => D.sim.hand(true))
    await wait(100)
    const y0 = await S(() => D.sim.yaw)
    // (a browser that is steered by a script gets the movements of a mouse it holds wrong, so these are made up)
    const mouse = (type, o) => S(([type, o]) => void document.querySelector('#stage').dispatchEvent(new PointerEvent(type, { pointerType: 'mouse', bubbles: true, ...o })), [type, o])
    for (let i = 0; i < 5; i++) await mouse('pointermove', { movementX: 20 })
    await wait(200)
    ok('the mouse in hand: it looks about', await S((y) => D.sim.yaw > y + 0.05, y0), await S(() => D.sim.yaw))
    await p.mouse.down()
    await p.mouse.up()
    ok('its button asks', await S(() => D.sim.talk.busy))
    await S(() => { D.sim.talk.hush(); put(D.sim.eye, D.sim.who.joint(9)) })
    for (let i = 0; i < 12; i++) {
      await mouse('pointerdown', { button: 2, buttons: 2 }) // (again and again: that browser lets go of it by itself)
      await wait(40)
    }
    ok('the other one looks closer', await S(() => D.sim.zoom < 38), await S(() => D.sim.zoom))
    await mouse('pointerup', { button: 2, buttons: 0 })
    ok('for as long as it is down', await until(() => D.sim.zoom > 40, 20000), await S(() => D.sim.zoom))
    await S(() => document.exitPointerLock()) // what Esc does
    ok('the mouse is given back: the menu', await until(() => D.menu.open, 3000))
  } else console.log('  (this browser keeps its mouse: not tried)')
  await S(() => (HTMLElement.prototype.requestPointerLock = Element.prototype.requestPointerLock = undefined))
  if (await S(() => D.menu.open)) await key('Escape')
  await S(() => D.sim.cut())
  await S(() => D.sim.hand(true))
  const y1 = await S(() => D.sim.yaw)
  await p.mouse.move(600, 340)
  await p.mouse.down()
  await p.mouse.move(700, 340, { steps: 6 })
  await wait(200)
  await p.mouse.up()
  ok('dragged to the right: looks right', await S((y) => D.sim.yaw > y + 0.02, y1), await S(() => D.sim.yaw))
  await S(() => D.sim.talk.hush())
  await wait(200)
  at = await spot('ask')
  ok('the question can be clicked', !!at)
  await p.mouse.click(...at)
  ok('and is asked', await until(() => D.sim.talk.busy, 3000))
  // ---- nobody there
  await S(() => {
    D.sim.talk.hush()
    D.sim.idle = 19.7
  })
  await p.mouse.move(605, 341)
  ok('twenty seconds without anybody: it films by itself', await until(() => D.sim.auto, 9000))
  ok('and asks', await until(() => D.sim.talk.busy, 9000))
  // ---- scenes for a trailer
  ok('the scenes have names', await S(() => attract.clips.length >= 9 && attract.clips.length === Object.keys(D.tape.clips).length))
  const toured = await S(async () => { const end = attract.play(Object.keys(D.tape.clips).find((k) => D.tape.clips[k].tour)); await new Promise((r) => setTimeout(r, 1500)); const on = !!D.sim.tour && D.demo.on; D.sim.tour = D.sim.lead = null; D.sim.talk.hush(); D.demo.after = 5; await Promise.race([end, new Promise((r) => setTimeout(r, 6000))]); return [on, D.demo.on] })
  ok('one of them is a walk', toured[0] && !toured[1], toured)
  const played = await S(async () => {
    const end = attract.play('film')
    await new Promise((r) => setTimeout(r, 900))
    const on = D.rec.device === 'film' && D.demo.on
    D.sim.talk.hush()
    D.demo.after = 5
    await Promise.race([end, new Promise((r) => setTimeout(r, 6000))])
    return [on, D.demo.on]
  })
  ok('one plays, and says when it is over', played[0] && !played[1], played)
  // ---- every shape of window
  for (const [w, h] of [[1600, 900], [2100, 900], [1200, 900], [390, 844], [844, 390], [500, 500]]) {
    await p.setViewportSize({ width: w, height: h })
    await wait(260)
    const r = await S(() => { const c = document.querySelector('#c'), b = c.getBoundingClientRect(); return [b.width === innerWidth && b.height === innerHeight, Math.abs(c.width / c.height / (innerWidth / innerHeight) - 1), Math.abs(D.rec.aspect / (innerWidth / innerHeight) - 1)] })
    ok(`${w} × ${h}: the picture is as big as the window`, r[0] && r[1] < 0.01 && r[2] < 0.01, r)
  }
  ok('it keeps its settings, and the shots one has got, under its own name only', await S((k) => Object.keys(localStorage).every((x) => x === k || x === k.replace('settings', 'shots')), kept))
  ok('nothing went wrong', !errors.length, errors)
  ok('and nothing was loaded from anywhere', !asked.length, asked)
  await browser.close()
}

// ---------------------------------------------------------------- a controller
{
  const { browser, S, errors, wait, push, stick, said, until } = await session({ width: 1280, height: 720 }),
    press = async (i, ms = 60) => {
      await push(i, 1)
      await wait(ms)
      await push(i, 0)
      await wait(30)
    }
  await S(() => (window.pad = newPad('DualSense Wireless Controller (Vendor: 054c Product: 0ce6)')))
  await wait(100)
  ok('pad: lying there it does nothing', await S(() => D.sim.auto))
  await stick(0, -1, 0, 0)
  await wait(500)
  ok('left stick: yours, forward', await S(() => !D.sim.auto && D.sim.mz > 0.4 && D.hands.last === 'pad'))
  await stick(0, 0, 0, 0)
  await S(() => D.sim.talk.hush())
  await wait(120)
  ok('it says what the buttons do', /✕/.test(await said()) && /R2/.test(await said()) && /OPTIONS/i.test(await said()), await said())
  const y = await S(() => D.sim.yaw)
  await stick(0, 0, 1, 0)
  await wait(400)
  await stick(0, 0, 0, 0)
  ok('right stick: looks right', await S((y) => D.sim.yaw > y + 0.05, y))
  await push(7, 1)
  await wait(500)
  ok('R2: closer', await S(() => D.sim.zoom < 38))
  await push(7, 0)
  await push(6, 1)
  await wait(900)
  await push(6, 0)
  ok('L2: farther', await S(() => D.sim.zoom > 40))
  await wait(60)
  await S(() => (felt.length = 0))
  await push(6, 1)
  await wait(900)
  await push(6, 0)
  ok('the end of the zoom is felt', await S(() => felt.length > 0))
  const h = await S(() => D.sim.eye[1])
  await press(4, 500)
  ok('L1: low', await S((h) => D.sim.eye[1] < h - 0.1, h))
  await press(5, 700)
  ok('R1: high', await S((h) => D.sim.eye[1] > h - 0.1, h))
  await press(11, 200)
  ok('R3: them', await S(() => D.sim.input.frame === true))
  const q = await S(() => D.sim.talk.offer)
  await press(15)
  ok('▶: another question', await S((q) => D.sim.talk.offer !== q, q))
  await press(14)
  ok('◀: the one before', await S((q) => D.sim.talk.offer === q, q))
  await press(0)
  ok('✕: asks', await S(() => D.sim.talk.busy))
  await S(() => D.sim.talk.hush())
  await press(1)
  if (yard) { ok('○: his face', await S(() => D.sim.masks.man === false)); await press(1) }
  else {
    ok('○: the pancake, or the fire', await S(() => D.who.doing('act')))
    ok('and that ends', await until(() => !D.who.doing('act'), 40000))
  }
  await press(2)
  ok('□: it records', await S(() => D.reel.on))
  await wait(700)
  await press(2)
  ok('□: and stops, and what it has filmed can be watched', await until(() => !D.reel.on && !document.querySelector('#reel').hidden, 30000))
  await wait(300)
  ok('Save is chosen first', await S(() => document.activeElement?.id === 'save'))
  await press(15)
  ok('cross right: the next button', await S(() => document.activeElement?.id === 'again'), await S(() => document.activeElement?.id))
  await press(0)
  ok('✕: films again', await S(() => D.reel.on && document.querySelector('#reel').hidden))
  await press(2)
  await until(() => !document.querySelector('#reel').hidden, 30000)
  await press(1)
  ok('○: back to the tape', await S(() => document.querySelector('#reel').hidden && !D.menu.open))
  await press(3)
  ok('△: other lamps, or another hour', await S((yard) => (yard ? D.sim.scene.time === 'night' : D.sim.lamps === 1), yard))
  const lamp = await S(() => D.sim.torch)
  await press(12)
  ok('▲: light', await S((v) => D.sim.torch !== v, lamp))
  await press(12)
  // something in the hand: ✕ takes it, ○ throws it
  await S((yard) => { const o = D.things.list[yard ? 'lantern' : 'apple1'] || D.things.list.lemon1, m = o.middle().toArray(); put([m[0] + 0.6, Math.max(1.1, m[1] + 0.35), m[2] + 0.35], m); window.kept = o }, yard)
  await wait(200)
  await S(() => (window.kept = D.sim.uses.over?.kind === 'thing' ? D.sim.uses.over.ref : kept)) // another apple may lie in front of it
  await press(0)
  ok('✕: takes what lies there', await until(() => D.sim.you.mine === kept && !D.sim.you.busy, 9000))
  if (yard) ok('and at night the lantern burns', await until(() => D.sim.state.lantern > 0.8, 6000))
  await press(11)
  await wait(400)
  ok('R3: looks at it', await S(() => D.sim.peek && D.sim.you.near > 0.4))
  await press(11)
  await press(1, 700)
  ok('○: thrown', await until(() => !D.sim.you.mine, 6000))
  await S(() => put(D.tape.eye, D.sim.who.joint(9)))
  await press(13)
  ok('▼: beads', await S(() => D.sim.shown === 1))
  await press(13)
  await press(13)
  await press(16)
  ok('the PS button does nothing', await S(() => !D.menu.open))
  await push(8, 1)
  await wait(50)
  await push(9, 1)
  await wait(60)
  await push(9, 0)
  await push(8, 0)
  await wait(60)
  ok('Create and Options together: nothing', await S(() => !D.menu.open))
  await press(8)
  ok('Create: nothing', await S(() => !D.menu.open))
  await press(9)
  ok('Options: the menu', await S(() => D.menu.page === 'main'))
  await press(13)
  ok('cross down', await S(() => D.menu.at.main === 1))
  await S((id) => (D.menu.at.main = row(id) - 1), yard ? 'time' : 'lamps')
  await press(13)
  await press(14)
  ok('cross left: back again', await S((yard) => (yard ? D.sim.scene.time === 'day' : D.sim.lamps === 0), yard))
  await S(() => (D.menu.at.main = 1))
  await stick(0, 1, 0, 0)
  await wait(60)
  await stick(0, 0, 0, 0)
  await wait(40)
  ok('the stick moves too, by one', await S(() => D.menu.at.main === 2), await S(() => D.menu.at.main))
  await stick(0, 1, 0, 0)
  await wait(1100)
  await stick(0, 0, 0, 0)
  ok('held, it goes on', await S(() => D.menu.at.main >= 5), await S(() => D.menu.at.main))
  await S(() => (D.menu.at.main = row('set')))
  await press(0)
  ok('✕: settings', await S(() => D.menu.page === 'set'))
  await S(() => (D.menu.at.set = D.menu.rows().findIndex((r) => r.id === 'brand')))
  await press(15)
  await press(15)
  ok('button names: Xbox', await S((k) => D.hands.label('ask') === 'A' && JSON.parse(localStorage[k]).brand === 'xbox', kept))
  await press(15)
  await press(1)
  ok('○: back a page', await S(() => D.menu.page === 'main'))
  await S(() => (D.menu.at.main = row('keys')))
  await press(0)
  ok('✕: how to film', await S(() => !document.querySelector('#keys').hidden && /OPTIONS/i.test(document.querySelector('#rows').textContent)))
  await press(1)
  ok('○: put away', await S(() => document.querySelector('#keys').hidden && D.menu.open))
  await press(9)
  ok('Options: filming again', await S(() => !D.menu.open))
  await press(0, 30)
  ok('✕ asks again', await S(() => D.sim.talk.busy))
  await S(() => {
    D.sim.talk.hush()
    D.sim.idle = 19.8
  })
  ok('left alone it films by itself', await until(() => D.sim.auto, 8000))
  await press(0)
  ok('✕ takes the camera and asks', await S(() => !D.sim.auto && D.sim.talk.busy))
  await S(() => (window.pad = newPad('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b12)')))
  await wait(60)
  await press(0)
  ok('an Xbox controller: its own names', await S(() => D.hands.label('ask') === 'A' && D.hands.label('menu') === 'MENU'))
  ok('nothing went wrong', !errors.length, errors)
  await browser.close()
}

// ---------------------------------------------------------------- a DualSense in 52in1
{
  const { browser, S, errors, wait, push, stick } = await session({
    width: 1280,
    height: 720,
    before: () => {
      window.pad = { connected: true, mapping: 'standard', id: 'DualSense Wireless Controller (Vendor: 054c)', index: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 18 }, () => ({ value: 0, pressed: false })) }
      navigator.getGamepads = () => [window.pad]
      window.got = { light: [], trigger: [], speaker: 0, own: 0 }
      window.AIHubSettings = {
        music: 1,
        effects: 0.5,
        dualsense: {
          connected: true, lightbar: true, triggers: true, motion: true, speaker: true, aim: true,
          gyro: { x: 0, y: 0, z: 0 },
          light: (c) => got.light.push(c),
          trigger: (which, e) => got.trigger.push([which, e]),
          openSpeaker: async (c) => (got.speaker++, c.createGain()),
        },
      }
    },
  })
  await S(() => (AIHubSettings.dualsense.gyro.y = -60))
  await wait(200)
  ok('DualSense: turned while nobody films, nothing happens', await S(() => D.sim.auto))
  await S(() => (AIHubSettings.dualsense.gyro.y = 0))
  await stick(0, -1, 0, 0)
  await wait(200)
  await stick(0, 0, 0, 0)
  await wait(300)
  const y = await S(() => D.sim.yaw)
  await S(() => (AIHubSettings.dualsense.gyro.y = -40))
  await wait(400)
  await S(() => (AIHubSettings.dualsense.gyro.y = 0))
  ok('turned to the right, it looks right', await S((y) => D.sim.yaw > y + 0.12, y), await S(() => D.sim.yaw))
  const x = await S(() => D.sim.pitch)
  await S(() => (AIHubSettings.dualsense.gyro.x = 30))
  await wait(300)
  await S(() => (AIHubSettings.dualsense.gyro.x = 0.4))
  ok('its front up: looks up', await S((x) => D.sim.pitch > x + 0.05, x))
  await S(() => (D.sim.idle = 0))
  await wait(300)
  ok('lying on a table it is left alone', await S(() => D.sim.idle > 0.15))
  ok('the light bar shines', await S(() => got.light.some((c) => /^#[0-9A-F]{6}$/i.test(c || ''))))
  ok('the zoom has something behind it', await S(() => got.trigger.some(([w, e]) => w === 'both' && e.kind === 'resist')))
  await wait(400)
  ok('its loudspeaker is asked for once', await S(() => got.speaker === 1), await S(() => got))
  await push(9, 1)
  await wait(50)
  await push(9, 0)
  await wait(60)
  ok('in the menu the triggers are free', await S(() => got.trigger.at(-1)[1] === null && got.light.at(-1) === null))
  await S(() => D.menu.show('set'))
  ok('Tilt to aim is in the settings, and on', await S(() => D.menu.rows().some((r) => r.id === 'tilt' && r.value === 'On')))
  await S(() => (D.menu.at.set = D.menu.rows().findIndex((r) => r.id === 'tilt')))
  await push(0, 1)
  await wait(50)
  await push(0, 0)
  await wait(50)
  ok('and can be turned off', await S((k) => JSON.parse(localStorage[k]).tilt === 'off' && D.menu.rows().some((r) => r.id === 'tilt' && r.value === 'Off'), kept))
  ok('nothing went wrong', !errors.length, errors)
  await browser.close()
}

// ---------------------------------------------------------------- fingers
for (const [width, height] of [[390, 844], [844, 390]]) {
  const name = width < height ? 'upright: ' : 'on its side: ',
    { browser, p, S, errors, wait, said, until } = await session({ width, height, touch: true }),
    cdp = await p.context().newCDPSession(p),
    touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x: x * width, y: y * height, id })) }),
    slide = async (from, to, ms = 300) => {
      await touch('touchStart', from)
      for (let i = 1; i <= 6; i++) {
        await touch('touchMove', from.map((v, k) => v + ((to[k] - v) * i) / 6))
        await wait(ms / 6)
      }
    },
    tap = async (x, y) => {
      await touch('touchStart', [x, y])
      await wait(30)
      await touch('touchEnd')
      await wait(60)
    },
    spot = (id) => S((id) => { const h = D.rec.deck.hits.find((h) => h.id === id); return h && [(h.x0 + h.x1) / 2, (h.y0 + h.y1) / 2, (h.x1 - h.x0) * innerWidth, (h.y1 - h.y0) * innerHeight] }, id)
  ok(name + 'it says to touch it', (await until(() => /Touch/i.test(document.querySelector('#say').textContent))) && !(await spot('menu')), await said())
  await tap(0.8, 0.12)
  ok(name + 'a touch takes the camera', await S(() => D.hands.last === 'touch'))
  await slide([0.2, 0.7], [0.2, 0.55], 500)
  ok(name + 'left thumb up: forward', await S(() => !D.sim.auto && D.sim.mz > 0.4))
  await touch('touchEnd')
  await wait(400)
  const yaw = await S(() => D.sim.yaw)
  await slide([0.7, 0.5], [0.9, 0.5], 300)
  await touch('touchEnd')
  await wait(200)
  ok(name + 'right thumb to the right: looks right', await S((y) => D.sim.yaw > y + 0.02, yaw))
  await S(() => (D.sim.zoom = 45))
  await touch('touchStart', [0.65, 0.5], [0.75, 0.5])
  for (let i = 1; i <= 6; i++) {
    await touch('touchMove', [0.65 - 0.015 * i, 0.5], [0.75 + 0.03 * i, 0.5])
    await wait(30)
  }
  await touch('touchEnd')
  ok(name + 'two fingers apart: closer', await S(() => D.sim.zoom < 40), await S(() => D.sim.zoom))
  await S(() => {
    D.sim.cut()
    D.sim.hand(true)
  })
  await wait(120)
  for (const id of ['menu', 'rec', 'ask']) {
    const b = await spot(id === 'ask' ? 'ask' : id)
    ok(name + id + ' has a button big enough for a finger', b && b[2] >= 44 && b[3] >= 36, b)
  }
  const him = await S(() => { const f = D.sim.who.joint(9), m = D.sim.pose(0).invert().elements, v = [0, 1, 2].map((r) => m[r] * f[0] + m[4 + r] * f[1] + m[8 + r] * f[2] + m[12 + r]), [tx, ty] = D.rec.view(D.sim.fov); return [0.5 + v[0] / -v[2] / tx / 2, 0.5 - v[1] / -v[2] / ty / 2] })
  await tap(...him)
  ok(name + 'a tap on him asks', await S(() => D.sim.talk.busy), him)
  await S(() => D.sim.talk.hush())
  await wait(500)
  const pads = await S(() => D.rec.deck.hits.filter((h) => h.id === 'ask').at(-1)) // (the next question is as wide as it is)
  await tap((pads.x0 + pads.x1) / 2, (pads.y0 + pads.y1) / 2)
  ok(name + 'so does the button', await S(() => D.sim.talk.busy))
  await S(() => D.sim.talk.hush())
  await S(() => D.sim.cut())
  await S(() => D.sim.hand(true))
  await wait(120)
  if (!yard) {
    await tap(...(await spot('trick')).slice(0, 2))
    ok(name + 'the pancake, or the fire, has one', await S(() => D.who.doing('act')))
    await until(() => !D.who.doing('act'), 40000)
  }
  // a tap on something: that is what one wants to use
  const where = (f) => S(f).then((at) => S((at) => { const r = D.rec.spot(D.sim, at, 0.05); return [r[0], r[1]] }, at))
  await S((yard) => { const o = D.things.list[yard ? 'thermos' : 'apple1'] || D.things.list.lemon1, m = o.middle().toArray(); put([m[0] + 0.65, Math.max(1.1, m[1] + 0.4), m[2] + 0.4], m); window.kept = o }, yard)
  await wait(150)
  await tap(...(await where(() => kept.middle().toArray())))
  ok(name + 'a tap on a thing takes it', await until(() => D.sim.you.mine === kept && !D.sim.you.busy, 9000))
  await wait(500)
  const throws = await spot('drop')
  ok(name + 'and there is a button to throw it, big enough', throws && throws[2] >= 44 && throws[3] >= 36, throws)
  await tap(...(await where(() => kept.middle().toArray())))
  ok(name + 'a tap on it holds it up', await until(() => D.sim.peek, 4000))
  await touch('touchStart', throws.slice(0, 2))
  await wait(600)
  await touch('touchEnd')
  ok(name + 'Throw: it flies', await until(() => !D.sim.you.mine, 6000))
  await S(() => { D.sim.cut(); D.sim.hand(true) })
  await wait(120)
  await tap(...(await spot('menu')).slice(0, 2))
  ok(name + 'Menu opens it', await S(() => D.menu.page === 'main'))
  const row = await spot(yard ? 'time' : 'lamps')
  ok(name + 'its rows are as high as there is room', row[3] >= (height > 500 ? 30 : 18), row[3])
  await tap(...row.slice(0, 2))
  ok(name + 'a tap on a row changes it', await S((yard) => (yard ? D.sim.scene.time === 'night' : D.sim.lamps === 1) && D.menu.open, yard))
  await tap(...(await spot('set')).slice(0, 2))
  ok(name + 'settings', await S(() => D.menu.page === 'set'))
  await tap(...(await spot('back')).slice(0, 2))
  await tap(...(await spot('keys')).slice(0, 2))
  ok(name + 'how to film, for fingers', await S(() => !document.querySelector('#keys').hidden && /left thumb/i.test(document.querySelector('#notes').textContent)))
  const fits = await S(() => { const s = document.querySelector('#keys .sheet').getBoundingClientRect(); return s.left >= 0 && s.right <= innerWidth && s.top >= 0 })
  ok(name + 'and it fits', fits)
  await S(() => (document.querySelector('#keys').scrollTop = 0))
  await touch('touchStart', [0.5, 0.2])
  for (let i = 1; i <= 6; i++) await touch('touchMove', [0.5, 0.2 + i * (height > 500 ? 0.05 : 0.09)])
  await touch('touchEnd')
  await wait(100)
  ok(name + 'swiped away', await S(() => document.querySelector('#keys').hidden && D.menu.open))
  await touch('touchStart', [0.5, 0.2])
  for (let i = 1; i <= 6; i++) await touch('touchMove', [0.5, 0.2 + i * (height > 500 ? 0.05 : 0.09)])
  await touch('touchEnd')
  await wait(100)
  ok(name + 'the menu, too', await S(() => !D.menu.open))
  ok(name + 'nothing went wrong', !errors.length, errors)
  await browser.close()
}

// ---------------------------------------------------------------- words
for (const lang of ['en-XA', 'zh-XC', 'ar-XB']) {
  const { browser, S, errors, wait } = await session({ width: 960, height: 540, query: '?lang=' + lang })
  await S(() => D.hands.on.open())
  await wait(80)
  const r = await S(() => ({ dir: document.documentElement.dir, rows: D.menu.look.rows.map((r) => r.label + (r.value ? ' = ' + r.value : '')) }))
  ok(`${lang}: the menu is all in it`, lang === 'en-XA' ? r.rows.every((x) => /[^\x20-\x7e]/.test(x)) : r.rows.length === rows, r.rows)
  if (lang === 'ar-XB') ok('ar-XB: from right to left', await S(() => D.rec.deck.hits.find((h) => h.id === 'panel').x1 > 0.9 && document.querySelector('#about').dir === 'rtl'))
  await S(() => D.menu.on.read('about'))
  ok(`${lang}: nothing missing in the text`, await S((l) => [...document.querySelectorAll('#about [data-line]')].every((e) => e.textContent.trim() && (l !== 'en-XA' || e.dataset.line.startsWith('dev.') || /[^\x20-\x7e’“”—–]/.test(e.textContent))), lang))
  ok(`${lang}: nothing went wrong`, !errors.length, errors)
  await browser.close()
}

// ---------------------------------------------------------------- how much a picture may cost
// Stand-ins for graphics cards: so many milliseconds for the light, for every exposure and for the rest. Which level does the test at the start pick?
if (night) for (const [what, light, each, rest, from, to] of [['a fast card', 0.5, 0.2, 0.5, 9, 10], ['a laptop', 6, 1.6, 3, 3, 5], ['a slow one', 30, 9, 60, 1, 1]]) {
  const before = `window.CARD = [${light}, ${each}, ${rest}]; Object.defineProperty(window, 'D', { get() { return this.tape_ }, set(v) { this.tape_ = v; v.show = () => {}; v.shoot = () => { const t0 = performance.now(), [l, e, r] = CARD, t = r + (l * (v.room.live.width / 2048) ** 2) / (v.room.parts || 1) + e * v.rec.n * (0.35 + 0.65 * v.rec.scale ** 2); while (performance.now() - t0 < t); } } })`,
    { browser, S, errors, until } = await session({ width: 960, height: 540, before, blind: false, hash: '' }),
    level = () => S(() => { D.menu.on.read('speed'); const t = document.querySelector('#numbers').textContent; D.menu.on.read(null); return [+/(\d+) of 11/.exec(t)[1], t] }),
    [got, text] = await level()
  ok(`${what}: begins with what it has time for`, got >= from && got <= to, text)
  if (what === 'a fast card') {
    await S(() => (CARD = [12, 5, 8]))
    ok('and does less when that is no longer enough', await until(() => { D.menu.on.read('speed'); const t = +/(\d+) of 11/.exec(document.querySelector('#numbers').textContent)[1]; D.menu.on.read(null); return t <= 4 }, 60000), (await level())[1])
  }
  ok(`${what}: nothing went wrong`, !errors.length, errors)
  await browser.close()
}

// ---------------------------------------------------------------- where it can't run
for (const [what, before, says] of [
  ['no WebGPU', () => Object.defineProperty(Navigator.prototype, 'gpu', { get: () => undefined }), /doesn’t have it|secure pages/],
  ['no graphics card', () => (GPU.prototype.requestAdapter = async () => null), /found no graphics card/],
]) {
  const { browser, S, errors } = await session({ width: 960, height: 540, before })
  const r = await S(() => [document.querySelector('#msg').hidden, document.querySelector('#msg').textContent])
  ok(`${what}: it says so in plain words`, !r[0] && /needs WebGPU/.test(r[1]) && says.test(r[1]), r)
  ok(`${what}: nothing went wrong`, !errors.length, errors)
  await browser.close()
}
}
clearTimeout(giveUp)
console.log(bad ? `${bad} of ${good + bad} wrong` : `controls: all ${good} right`)
process.exit(bad ? 1 : 0)
