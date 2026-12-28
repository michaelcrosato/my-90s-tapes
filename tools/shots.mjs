// Can every shot on the labels be got, and does none of them get itself? Films each of them in the tape without its pictures:  node tools/shots.mjs [tape]
import { world } from './play.mjs'
const face = (D) => D.who.skull(0, 0.02, 0.09),
  // stands so far before whoever it is, a little to the side
  before = (D, far, up = 1.55, side = 0.25) => { const f = face(D), b = D.who.skull(0, 0.02, 0), n = Math.atan2(f[0] - b[0], f[2] - b[2]) + side; D.at(f[0] + Math.sin(n) * far, up, f[2] + Math.cos(n) * far, 0, 0) },
  middle = (D, n) => D.things.list[n].middle().toArray()
// name: [what to do first, where to look, how narrow, and what else to do for every picture]
const KITCHEN = {
  face: [(D) => before(D, 1.5), face, 26],
  near: [(D) => { before(D, 2.4); D.sim.act('come') }, face, 45],
  tv: [(D) => { D.sim.state.tv = 1; D.at(1.35, 1.1, 3.19, 0, 0) }, () => [2.25, 0.72, 3.19], 40],
}
const HOW = {
  supper: {
    ...KITCHEN,
    turn: [(D) => { before(D, 2.2); D.sim.act('turn') }, (D) => D.who.things.steak.M.elements.slice(12, 15), 45],
    fire: [(D) => { before(D, 2.4); D.sim.act('flambe') }, face, 45],
    ceiling: [(D) => before(D, 1.8), (D) => [D.who.at[0] + 0.6, 2.6, D.who.at[1]], 45],
    beer: [(D) => { before(D, 2.4); D.sim.act('fetch') }, face, 50],
    dark: [(D) => { before(D, 2); D.sim.switch(2); D.sim.act('flambe') }, face, 40],
  },
  breakfast: {
    ...KITCHEN,
    flip: [(D) => { before(D, 2.2); D.sim.act('flip') }, (D) => D.who.things.cake.M.elements.slice(12, 15), 45],
    stuck: [(D) => { before(D, 2.2); D.sim.act('high') }, (D) => D.who.things.cake.M.elements.slice(12, 15), 45],
    butter: [(D) => { before(D, 2.4, 1.6, -0.5); D.sim.act('fetch') }, face, 50],
    sun: [(D) => { const f = face(D); D.at(f[0] - 0.35, 1.5, f[2] + 1.9, 0, 0) }, face, 45],
    photo: [(D) => { const p = middle(D, 'photo1'); D.at(p[0], p[1] + 0.1, p[2] + 0.45, 0, 0) }, (D) => middle(D, 'photo1'), 40],
  },
  interview: {
    hidden: [(D) => before(D, 2.2), face, 40],
    ellen: [(D) => { D.sim.cut(0, { who: 'woman', time: 'day' }); before(D, 1.5) }, face, 26],
    cab: [(D) => D.sim.hand(true), (D) => D.tape.places.cab(), 20],
    hat: [(D) => { D.sim.state.hung = 1; const r = D.tape.spots.find((s) => s.id === 'rail').at; D.at(r[0] + 0.8, 1.7, r[2] + 1.6, 0, 0) }, (D) => D.tape.spots.find((s) => s.id === 'rail').at, 45],
    deck: [(D) => { D.room.level = 1; const [x, , z] = D.tape.places.cab(); D.at(x + 1.2, 3.4, z + 1.2, 0, 0) }, (D) => D.who.joint(9), 40],
    lamp: [(D) => { D.sim.cut(0, { who: 'man', time: 'night' }); D.sim.lit = 1; before(D, 2.2) }, face, 40],
    lantern: [(D) => { D.sim.cut(0, { who: 'man', time: 'night' }); D.sim.state.lit = 1; const p = middle(D, 'lantern'); D.at(p[0] + 0.6, 1.4, p[2] + 1.4, 0, 0) }, (D) => middle(D, 'lantern'), 40],
    start: [(D) => { D.sim.cut(0, { who: 'man', time: 'night' }); D.sim.hand(true); D.tape.now.start(D.sim) }, (D) => { const [x, z] = D.room.along(0, 0.6); return [x, 2, z] }, 45],
  },
}
let bad = 0
for (const tape of process.argv[2] ? [process.argv[2]] : Object.keys(HOW)) {
  for (const id of ['', ...Object.keys((await world(tape)).tape.wanted)]) {
    const D = await world(tape), { sim, wanted } = D, stay = [], got = []
    D.go(0.5)
    let where = null
    if (id) {
      const [first, look, fov, then] = HOW[tape][id] || []
      if (!first) { console.log('missing a way to film', tape, id); bad++; continue }
      first(D)
      stay.push(...sim.eye)
      where = () => { sim.eye = [...stay]; sim.zoom = fov; sim.fov = fov; D.see(look(D)); then?.(D) }
    }
    for (let i = 0; i < (id ? 45 : 25) * 60 && !got.includes(id || '-'); i++) {
      where?.()
      sim.idle = 0
      sim.step(1 / 60)
      where?.()
      const w = wanted.step(1 / 60, true)
      if (w) got.push(w)
      if (w === id) console.log(tape, id, 'after', (i / 60).toFixed(1), 's')
    }
    if (id && !got.includes(id)) { bad++; console.log('NOT GOT', tape, id, 'but', got.join(' ') || 'nothing', JSON.stringify({ face: +wanted.face.toFixed(3), away: +wanted.away.toFixed(2) })) }
    if (!id && got.length) { bad++; console.log('GOT BY ITSELF', tape, got.join(' ')) }
  }
}
console.log(bad ? `shots: ${bad} wrong` : 'shots: every one can be got, and none gets itself')
process.exit(bad ? 1 : 0)
