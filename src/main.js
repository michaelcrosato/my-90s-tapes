import * as THREE from 'three/webgpu'
import { Splats, unpack } from './splats.js'
import { Light } from './light.js'
import { Room } from './room.js'
import { Yard } from './yard.js'
import { Air } from './air.js'
import { Sim } from './sim.js'
import { Recorder, screen } from './camera.js'
import { Things } from './things.js'
import { Cook } from './cook.js'
import { You } from './you.js'

// tape: which of them; data: { room or yard, hand, air, and everybody there is to film }, each { bin: Uint8Array, meta }; book: the spoken lines
export async function start(canvas, tape, data, book, opt = {}) {
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: false, powerPreference: 'high-performance', forceWebGL: false })
  await renderer.init()
  if (!renderer.backend.isWebGPUBackend) throw new Error('no-webgpu')
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace
  renderer.toneMapping = THREE.NoToneMapping
  renderer.sortObjects = false
  renderer.setPixelRatio(1)
  renderer.setClearColor(0x000000, 0)
  const scene = new THREE.Scene(),
    light = new Light(),
    tv = screen(),
    cast = tape.cast || ['cook'],
    // whoever holds the camera is drawn after whoever is being filmed: the hand is always nearer
    hand = new Splats(scene, renderer, light),
    { u } = hand,
    [Kind, place] = data.yard ? [Yard, data.yard] : [Room, data.room],
    [room, arm, ...bodies] = await Promise.all([Kind.open(renderer, scene, place.bin, place.meta, light, u, opt.small, [tape.eye[0], tape.eye[2]], tv.texture), unpack(data.hand.bin, data.hand.meta), ...cast.map((n) => unpack(data[n].bin, data[n].meta))]),
    things = new Things(room),
    people = {},
    crowd = {},
    line = (n) => ({ H: room.thingT, row: room.names.indexOf(n) })
  // whoever brings no movements of his own has the first one's
  for (const b of bodies) if (!Object.keys(b.moves).length) b.moves = bodies[0].moves
  cast.forEach((n, i) => {
    people[n] = new Cook(bodies[i], tape.manners?.[n] || tape.manner, room, things)
    crowd[n] = new Splats(scene, renderer, light, u)
    crowd[n].add(people[n], room.cloud && line('who'), room.cloud)
  })
  const you = new You(arm, room, things)
  hand.add(you, line('hand'))
  const air = data.air && (await Air.open(scene, data.air, light, u, tape)),
    sim = new Sim(tape, people, book, light, room, things, you),
    rec = new Recorder(renderer, scene, [...Object.values(crowd), hand], room, tv, tape),
    on = () => crowd[sim.scene.who]
  sim.tan = (fov) => rec.view(fov)
  if (opt.N) rec.use(rec.device, opt.N)
  const two = (n) => String(n).padStart(2, '0'),
    stamp = () => {
      const d = sim.state.stuck || new Date(sim.look.at.getTime() + (sim.take * 23 + sim.c) * 1000),
        H = d.getHours()
      rec.stamp([(H < 12 ? 'AM ' : 'PM ') + (H % 12 || 12) + ':' + two(d.getMinutes()) + ':' + two(d.getSeconds()), sim.look.date])
    }
  // the window is the picture, whatever its shape
  let most = 3.7e6 // more dots than this the window does not get
  const size = () => {
    const w = innerWidth || 4,
      h = innerHeight || 3,
      k = Math.min(Math.min(devicePixelRatio || 1, 2), Math.sqrt(most / (w * h)))
    renderer.setSize(Math.max(4, Math.round(w * k)), Math.max(4, Math.round(h * k)), false)
    rec.safe = opt.safe?.() ?? rec.safe
    rec.shape(w / h)
  }
  const glass = (n) => { if (n !== most) { most = n; size() } }
  size()
  let soon
  addEventListener('resize', () => {
    clearTimeout(soon)
    soon = setTimeout(size, 120)
  })
  let take = 0
  const advance = (dt) => {
      sim.step(dt)
      room.step()
      air?.step(sim, dt)
      const cut = take !== sim.take
      take = sim.take
      for (const n in crowd) crowd[n].show(n === sim.scene.who)
      on().sortFor(sim.view(), cut || opt.sync)
      hand.show(you.hands[0].w > 0.01)
      if (hand.on) hand.sortFor(sim.view(), true)
      stamp()
    },
    shoot = (dt) => rec.shoot(sim, dt),
    show = () => rec.show(canvas.width, canvas.height)
  return { renderer, scene, sim, rec, hand, room, things, you, air, light, people, tape, advance, shoot, show, size, glass, stamp, get who() { return sim.who }, get splats() { return on() } }
}
