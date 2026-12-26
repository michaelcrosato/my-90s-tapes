// What happens when, as a list: what is said, what is being done, where the cook looks, what can be heard
//   node tools/when.mjs breakfast 20 "D.sim.talk.ask('higher')"
import { open } from './browser.mjs'
const [tape, secs, setup] = process.argv.slice(2), { browser, S, errors } = await open({ tape, blind: true, hash: '#n=1&hold=1' })
console.log((await S(([secs, setup]) => { const o = []; D.sim.cut(); D.sim.hand(true); D.sim.asks = false; new Function('D', setup)(D); let was = ''; for (let n = 0; n < secs * 60; n++) { D.advance(1 / 60); const s = [D.sim.talk.line, D.sim.who.acts.map((a) => a.name).join('+'), D.sim.who.sees, ...D.sim.events.filter((e) => !/^said/.test(e))].join(' · '); D.sim.events.length = 0; if (s !== was) o.push((n / 60).toFixed(2) + '  ' + s); was = s } return o }, [+secs, setup])).join('\n'), errors)
await browser.close(); process.exit(0)
