// Pictures of the built page as Chrome shows it, captions, menus and all, stepped by hand because software is far too slow to play it:
//   node tools/shot.mjs supper 844 390 1 2 - out.png "D.sim.hand(true)" 60 [out.png "js" steps ...]
// tape, width, height, 1 for a phone, exposures, query (- for none); then for every picture: where to, what to do first, how many pictures later
import { open } from './browser.mjs'
const [tape, w, h, touch, n, query, ...a] = process.argv.slice(2)
const { browser, p, S, errors } = await open({ tape, width: +w, height: +h, touch: touch === '1', query: query === '-' ? '' : query, hash: `#n=${n}&hold=1`, scale: touch === '1' ? 2 : 1 })
p.setDefaultTimeout(120000)
for (let i = 0; i < a.length; i += 3) {
  const t0 = Date.now()
  await S(async ([js, k]) => {
    window.clock ??= performance.now()
    const go = (blind) => { globalThis.BLIND = blind; D.picture((clock += 1000 / 60), 1 / 60) }, r = new Function('D', 'go', js)(D, go)
    await r
    for (let i = 0; i < k; i++) go(true)
    D.rec.fresh = true
    const j = D.sim.jolt,
      L = D.sim.look,
      m = L.meter
    L.meter = [m[0], 0.6, 0.6] // the iris has no time to look for the right opening
    for (let i = 0; i < 6; i++) { go(false); D.sim.jolt = 0; await D.renderer.backend.device.queue.onSubmittedWorkDone() }
    D.sim.jolt = j
    L.meter = m
  }, [a[i + 1], +a[i + 2]])
  await p.screenshot({ path: a[i] })
  console.log(a[i], Date.now() - t0, 'ms', errors.slice(0, 3))
}
await browser.close(); process.exit(0)
