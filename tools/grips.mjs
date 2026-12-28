// How a hand closes round things of every size, worked out once, with my-gecam's solver: the palm is laid on it, then every finger closes joint by
// joint until its skin touches, and the thumb settles along it. Writes src/grips.json, which src/hold.js reads.
//   GECAM=../my-gecam node tools/grips.mjs [data/supper/cook]
import fs from 'node:fs'
import zlib from 'node:zlib'
import path from 'node:path'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('..', import.meta.url)), G = path.resolve(process.env.GECAM || '../my-gecam')
const made = await build({ stdin: { contents: `export { Hold, HandSkin, rod } from ${JSON.stringify(path.join(G, 'engine/src/vehicles/grip.ts'))}; export { BufferGeometry, BufferAttribute, Quaternion, Vector3 } from 'three/webgpu'`, resolveDir: root }, nodePaths: [root + 'node_modules'], bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'error' })
const { Hold, HandSkin, rod, BufferGeometry, BufferAttribute, Quaternion, Vector3 } = await import('data:text/javascript;base64,' + Buffer.from(made.outputFiles[0].text).toString('base64'))
const V = (x, y, z) => new Vector3(x, y, z)

// somebody's right hand: its skin is where its blobs are
export function skinOf(file) {
  const J = JSON.parse(fs.readFileSync(root + file + '.json')), raw = zlib.gunzipSync(fs.readFileSync(root + file + '.bin')), n = J.n, C = {}
  let o = 0
  for (const [k, w, b, diff] of J.layout) { const a = (C[k] = b === 2 ? new Uint16Array(n * w) : new Uint8Array(n * w)); for (let c = 0; c < w; c++) { for (let i = 0, p = 0; i < n; i++) { let v = b === 2 ? raw[o + i] | (raw[o + n + i] << 8) : raw[o + i]; if (diff) v = p = (p + v) & 65535; a[i * w + c] = v } o += b * n } }
  const names = [], ids = []
  for (const [f, j] of [['Index', 40], ['Middle', 43], ['Little', 46], ['Ring', 49], ['Thumb', 52]]) (f === 'Thumb' ? ['Metacarpal', 'Proximal', 'Distal'] : ['Proximal', 'Intermediate', 'Distal']).forEach((p, i) => { names.push(f + p); ids.push(j + i) })
  const bones = [['Hand', 21], ...names.map((q, i) => [q, ids[i]])].map(([name, j]) => ({ name, j, at: V(...J.J.slice(j * 3, j * 3 + 3)) })), of = new Map(bones.map((b, i) => [b.j, i])), pos = [], idx = [], wei = []
  for (let i = 0; i < n; i++) {
    let own = 0
    const a = [0, 0, 0, 0], w = [0, 0, 0, 0]
    for (let k = 0; k < 4; k++) { const q = of.get(C.bi[i * 4 + k]); if (q === undefined) continue; a[k] = q; w[k] = C.bw[i * 4 + k] / 255; own += w[k] }
    if (own < 0.7 || C.a[i] < 100) continue
    pos.push(...[0, 1, 2].map((k) => (C.pos[i * 3 + k] / 65535 - 0.5) * 2 * J.box)); idx.push(...a); wei.push(...w)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('skinIndex', new BufferAttribute(new Uint8Array(idx), 4)); g.setAttribute('skinWeight', new BufferAttribute(new Float32Array(wei), 4))
  return { skin: new HandSkin(g, bones), palm: bones[0].at.distanceTo(bones[4].at), n: pos.length / 3 }
}
// a box with round edges, half as big as h; something round of three sizes
const box = (h, r) => (x, y, z) => { const a = Math.abs(x) - h[0] + r, b = Math.abs(y) - h[1] + r, c = Math.abs(z) - h[2] + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - r }
const ball = (r) => (x, y, z) => Math.hypot(x, y, z) - r

// The thumb, where it has to come from the far side of something flat and lie along it: where its tip should be, and which way it points, in the space of the hand
const BEND = V(0.541, -0.8, 0.26).normalize(), FLAT = ['Metacarpal', 'Proximal', 'Distal']
function thumbAt(skin, h, tip, dir, far) {
  const J = FLAT.map((n) => skin.joint.get('Thumb' + n)), P = skin.part[4], len = J[2].distanceTo(J[1]) * 0.86, rest = J[2].clone().sub(J[1]).normalize()
  const q = [new Quaternion(), new Quaternion(), new Quaternion()], Q = [new Quaternion(), new Quaternion(), new Quaternion()], O = [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)], e = V(0, 0, 0), a = V(0, 0, 0), b = V(0, 0, 0)
  const pose = (p) => { const l = Math.hypot(p[0], p[1], p[2]); q[0].setFromAxisAngle(e.set(p[0], p[1], p[2]).divideScalar(l || 1), l); q[1].setFromAxisAngle(BEND, p[3]); q[2].setFromAxisAngle(BEND, p[4]); Q[0].copy(q[0]); O[0].copy(J[0]); for (const i of [1, 2]) { O[i].copy(J[i]).sub(J[i - 1]).applyQuaternion(Q[i - 1]).add(O[i - 1]); Q[i].copy(Q[i - 1]).multiply(q[i]) } }
  const cost = (p) => {
    pose(p)
    let deep = 0, near = 9
    for (let i = 0; i < P.length; i += 14) { const w = [P[i + 4], P[i + 5], P[i + 6]]; b.set(P[i], P[i + 1], P[i + 2]).multiplyScalar(P[i + 3]); for (let k = 0; k < 3; k++) if (w[k]) b.addScaledVector(a.set(P[i], P[i + 1], P[i + 2]).sub(J[k]).applyQuaternion(Q[k]).add(O[k]), w[k]); const d = far(b); if (d < 0) deep += (d * 1000) ** 2; if (w[2] > 0.5) near = Math.min(near, Math.abs(d)) }
    a.copy(rest).applyQuaternion(Q[2]); const t = b.copy(a).multiplyScalar(len).add(O[2]).distanceTo(tip) * 1000
    return deep * 2 + (near * 1000) ** 2 * 0.6 + t * t * 0.05 + 25 * (1 - a.dot(dir)) + 6 * (p[0] ** 2 + p[1] ** 2 + p[2] ** 2 + p[3] ** 2 + p[4] ** 2) + 400 * (Math.max(0, -0.25 - p[3]) + Math.max(0, p[3] - 0.9) + Math.max(0, -0.35 - p[4]) + Math.max(0, p[4] - 1.1) + Math.max(0, Math.hypot(p[0], p[1], p[2]) - 1.15))
  }
  let best = null, least = 1e18
  for (const from of [[0, 0, 0, 0, 0], [0.5, 0, 0, 0, 0], [0.6, 0, 0.5, 0, 0], [0.4, 0.3, 0.6, 0, 0], [0.8, -0.3, 0.3, 0, 0], [0, 0, 0.8, 0, 0]]) {
    const p = [...from]; let c = cost(p)
    for (let step = 0.25; step > 0.004; step *= 0.6) for (let r = 0; r < 8; r++) { let on = false; for (let k = 0; k < 5; k++) for (const d of [step, -step]) { p[k] += d; const n = cost(p); if (n < c - 1e-6) { c = n; on = true; break } p[k] -= d } if (!on) break }
    if (c < least) { least = c; best = [...p] }
  }
  pose(best); for (const i of [0, 1, 2]) h.closed.thumb[i].copy(q[i])
  return h
}
// a finger that has nothing to hold keeps its neighbours company
function quiet(h) {
  const b = h.closed.bend, d = h.measure().tips, on = [0, 1, 2, 3].filter((f) => d[f] < 0.004)
  if (on.length) for (const f of [0, 1, 2, 3]) if (!on.includes(f)) { const n = on.reduce((p, q) => (Math.abs(q - f) < Math.abs(p - f) ? q : p)); for (let k = 0; k < 3; k++) b[f * 3 + k] = b[n * 3 + k] + 0.12 * Math.abs(f - n) }
  return h
}
// Where between thumb and fingertips something of this size sits best: tried out all over the place
function tips(skin, r) {
  let best = null, least = 1e9
  const found = []
  for (let x = 0.112; x < 0.165; x += 0.008) for (let y = 0.012; y < 0.075; y += 0.008) for (const z of [0.004, 0.016, 0.028]) {
    const h = new Hold(skin, ball(r)); h.hand.makeBasis(V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)).setPosition(y, -x, -z); h.T = h.hand.elements
    h.fingers([0, 1, 2], 0.0004, [1.2, 1.2, 0.7])
    const m = h.measure(), b = h.closed.bend, want = [0.75, 0.75, 0.35]
    let c = 0
    for (const f of [0, 1, 2]) { c += (f < 2 ? 3 : 0.6) * Math.min(1, Math.max(0, m.tips[f]) / 0.006); for (let k = 0; k < 3; k++) c += 0.35 * (b[f * 3 + k] - want[k]) ** 2 }
    if (m.palm < 0.002) c += 2
    found.push([c, [x, y, z]])
  }
  // among the best of them, the one the thumb gets to as well
  for (const [c, at] of found.sort((a, b) => a[0] - b[0]).slice(0, 14)) { const m = put(at).measure(), all = c + 2.5 * Math.min(2, Math.max(0, m.thumb) / 0.004); if (all < least) { least = all; best = at } }
  return put(best)
  function put([x, y, z]) {
  const h = new Hold(skin, ball(r)); h.hand.makeBasis(V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)).setPosition(y, -x, -z); h.T = h.hand.elements
  quiet(h.fingers([0, 1, 2], 0.0004, [1.2, 1.2, 0.7]))
  const b = h.closed.bend; for (let k = 0; k < 3; k++) b[9 + k] = b[6 + k] + 0.15
  return h.thumb(V(-0.35, 0.8, -0.1), V(-0.8, -0.35, 0.3), { along: 8, side: 60 })
  }
}

// t thick, half as wide as w, and it begins at `from` from the wrist; tip: how far from there the tip of the thumb lies. wedge: thin where it begins, like tongs at their hinge
function flat(skin, t, w, from, tip, fingers, most, side = 0, wedge = 0) {
  const L = 0.13, h = new Hold(skin, box([t / 2, L, w], Math.min(t / 2, 0.002))).place(V(0, 0, -side), Z, X, 0.0, from + L, 0).fingers(fingers, 0.0006, most), inv = h.hand.clone().invert(), n = V(-1, 0, 0).transformDirection(inv), on = V(-t / 2, -L, 0).applyMatrix4(inv), a = V(0, 1, 0).transformDirection(inv)
  // for the thumb it has no other side: it is on this one, beside it, or in front of its edge
  const less = (u) => (wedge ? (t - wedge) * Math.max(0, 1 - Math.max(0, u) / (tip - from)) : 0), far = (p) => { const d = p.clone().sub(on), u = d.dot(a); return Math.max(d.dot(n) + less(u), Math.abs(d.z) - w, -u) }
  return thumbAt(skin, h, on.clone().addScaledVector(a, tip - from).addScaledVector(n, 0.008).add(V(0, 0, wedge ? 0.002 : 0.012)), a.clone().multiplyScalar(0.94).add(V(0, 0, 0.1)).normalize(), far)
}

// The wall of a bowl that is curved like r: the palm and the fingers lie round its outside, and the thumb hooks over its rim, which is `up` from the middle of the hand
function round(skin, r, up = 0.032, t = 0.006) {
  const wall = (x, y, z) => Math.max(Math.hypot(x + r, y) - r, z - up), h = new Hold(skin, wall).place(V(0, 0, 0), Z, X, 0.16, 0.086).fingers([0, 1, 2, 3], 0.0006, [0.6, 0.5, 0.35]), inv = h.hand.clone().invert(), m = h.hand
  const far = (p) => { const q = p.clone().applyMatrix4(m); return Math.max(Math.abs(Math.hypot(q.x + r, q.y) - r + t / 2) - t / 2, q.z - up) }, at = V(-t - 0.007, 0.012, up - 0.006).applyMatrix4(inv), dir = V(-0.62, 0.62, -0.48).normalize().transformDirection(inv)
  return thumbAt(skin, h, at, dir, far)
}

// Every kind of grip for things of several sizes (millimetres: how thick, or for what is round half of that). In all of them the thing lies in the middle, z is where the thumb goes, x is where the palm is and y where the fingers come round
const X = V(1, 0, 0), Z = V(0, 0, 1)
export const KINDS = {
  // round a bar: a handle, the neck of a bottle, a tin
  bar: [[6, 8, 10, 12, 15, 18, 22, 27, 33, 40, 48], (s, skin) => { const r = s / 1000, k = Math.min(1, Math.max(0, (s - 14) / 14)), tilt = 0.30 - 0.16 * k; return quiet(new Hold(skin, rod(r, 0.09)).place(V(0, 0, 0), Z, X, tilt, 0.082 - 0.010 * k).fingers()).thumb(V(0, 0.5 * k - 0.1, 1 - 0.55 * k), V(-0.75, 0.55 - 1.15 * k, 0.1), { along: 26, side: 44 }) }],
  // the same with the bar lying slantwise through the hand, towards the forearm: the handle of a pan
  slant: [[8, 10, 12, 15, 18, 23, 29], (s, skin) => new Hold(skin, rod(s / 1000, 0.09)).place(V(0, 0, 0), Z, X, 0.62, 0.080).fingers().thumb(V(0, 0.1, 1), V(-0.2, -0.9, 0), { along: 60, side: 50 })],
  // something big and round, or a corner of it, in the whole hand
  ball: [[36, 43, 52, 62], (s, skin) => quiet(new Hold(skin, ball(s / 1000)).place(V(0, 0, 0), Z, X, 0.0, 0.094 - 0.1 * (s / 1000 - 0.02), 0.004).fingers()).thumb(V(-0.75, 0.25, 0.25), V(-0.25, -0.75, 0.5), { along: 20, side: 60 })],
  // something small at the tips of thumb and fingers
  tips: [[5, 9, 14, 20, 25, 31, 38], (s, skin) => tips(skin, s / 1000)],
  // something flat, held at its edge: it lies on the fingers, and the thumb comes over it
  edge: [[2, 6, 12, 20, 30, 44], (s, skin) => flat(skin, s / 1000, 0.115, 0.072, 0.102, [0, 1, 2, 3], [0.45, 0.4, 0.3])],
  // the wall of a bowl or a pot: size is how far its rim is from its middle
  rim: [[90, 115, 140], (s, skin) => round(skin, s / 1000)],
  // two long legs that run along the fingers: tongs, squeezed between thumb and fingers
  tongs: [[14, 22, 32, 46], (s, skin) => { const h = flat(skin, s / 1000, 0.0165, 0.045, 0.112, [0, 1], [0.6, 0.6, 0.35], 0.014, 0.009); h.closed.bend.set([0.75, 1.05, 0.55, 0.85, 1.1, 0.6], 6); return h }],
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { skin, palm, n } = skinOf(process.argv[2] || 'data/supper/cook'), out = { palm: +palm.toFixed(4) }
  console.log(n, 'points of skin, palm', palm.toFixed(4))
  for (const [kind, [sizes, make]] of Object.entries(KINDS)) {
    out[kind] = { sizes, holds: [] }
    for (const s of sizes) {
      const h = make(s, skin), m = h.measure(), inv = h.hand.clone().invert(), c = V(0, 0, 0).applyMatrix4(inv), z = Z.clone().transformDirection(inv), q = h.closed.thumb.map((t) => (t.w < 0 ? [-t.x, -t.y, -t.z] : [t.x, t.y, t.z]))
      // where the thing is in the hand, which way it points, how far each joint bends, and three turns of the thumb
      out[kind].holds.push([...c.toArray().map((v) => +v.toFixed(4)), ...z.toArray().map((v) => +v.toFixed(3)), ...Array.from(h.closed.bend, (v) => +v.toFixed(3)), ...q.flat().map((v) => +v.toFixed(3))])
      console.log(kind, s, 'palm', (m.palm * 1000).toFixed(1), 'tips', m.tips.map((v) => (v * 1000).toFixed(1)).join(' '), 'thumb', (m.thumb * 1000).toFixed(1), 'deep', (m.deep * 1000).toFixed(1), 'bend', Array.from(h.closed.bend, (v) => Math.round((v * 180) / Math.PI)).join(' '))
    }
  }
  fs.writeFileSync(root + 'src/grips.json', JSON.stringify(out))
  console.log('src/grips.json', fs.statSync(root + 'src/grips.json').size, 'bytes')
}
