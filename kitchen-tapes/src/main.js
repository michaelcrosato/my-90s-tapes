import * as THREE from 'three/webgpu'
import { Splats, unpack } from './splats.js'
import { Light } from './light.js'
import { Room } from './room.js'
import { Air } from './air.js'
import { Sim } from './sim.js'
import { Recorder } from './camera.js'
import { Cook } from './cook.js'

// tape: which of the two; data: { room, cook, air }, each { bin: Uint8Array, meta }; book: the spoken lines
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
    splats = new Splats(scene, renderer, light),
    [room, body] = await Promise.all([Room.open(renderer, scene, data.room.bin, data.room.meta, light, splats.u, opt.small), unpack(data.cook.bin, data.cook.meta)]),
    who = new Cook(body, tape.manner, room)
  splats.add(who)
  const air = await Air.open(scene, data.air, light, splats.u, tape),
    sim = new Sim(tape, who, book, light, room),
    rec = new Recorder(renderer, scene, splats, room)
  sim.tan = (fov) => rec.view(fov)
  if (opt.N) rec.use(rec.device, opt.N)
  const two = (n) => String(n).padStart(2, '0'),
    stamp = () => {
      const d = new Date(sim.look.at.getTime() + (sim.take * 23 + sim.c) * 1000),
        H = d.getHours()
      rec.stamp([(H < 12 ? 'AM ' : 'PM ') + (H % 12 || 12) + ':' + two(d.getMinutes()) + ':' + two(d.getSeconds()), sim.look.date])
    }
  // the window is the picture, whatever its shape
  const size = () => {
    const w = innerWidth || 4,
      h = innerHeight || 3,
      k = Math.min(Math.min(devicePixelRatio || 1, 2), Math.sqrt(3.7e6 / (w * h)))
    renderer.setSize(Math.max(4, Math.round(w * k)), Math.max(4, Math.round(h * k)), false)
    rec.safe = opt.safe?.() ?? rec.safe
    rec.shape(w / h)
  }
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
      air.step(sim, dt)
      const cut = take !== sim.take
      take = sim.take
      splats.sortFor(sim.view(), cut || opt.sync)
      stamp()
    },
    shoot = (dt) => rec.shoot(sim, dt),
    show = () => rec.show(canvas.width, canvas.height)
  return { renderer, scene, sim, rec, splats, room, air, light, who, tape, advance, shoot, show, size, stamp }
}
