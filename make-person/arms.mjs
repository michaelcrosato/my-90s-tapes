// Better arms and hands for somebody: those of one of my-gecam's people, whose hands were photographed on their own.
//   GECAM=../my-gecam node --experimental-strip-types make-person/arms.mjs data/supper/cook pilot_white_shirt
//   ... make-person/arms.mjs data/breakfast/cook nurse hand=woman_wool_coat          the forearm of one, the hand of another
//   ... make-person/arms.mjs data/interview/woman woman_leather_jacket from=wrist     only what a sleeve leaves free
//   ... make-person/arms.mjs new data/supper/hand woman_cardigan sleeve=1             an arm with its sleeve, for whoever holds the camera
// Everything of the arm that is skin goes, the other one takes its place, in the colour of what was there. The skeleton keeps its elbows and wrists and gets new fingers.
import fs from 'node:fs'
import zlib from 'node:zlib'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
const G = path.resolve(process.env.GECAM || '../my-gecam'), of = (f) => import(pathToFileURL(path.join(G, 'engine/src/people', f)).href)
const { readBlobFile, axes } = await of('blobs-file.ts'), { J: N80, PARENT } = await of('rig.ts')
const args = process.argv.slice(2), opt = Object.fromEntries(args.filter((a) => a.includes('=')).map((a) => a.split('='))), names = args.filter((a) => !a.includes('=')), fresh = names[0] === 'new' && names.shift(), [to, donor] = names
const FINGERS = [['Index', 25], ['Middle', 28], ['Little', 31], ['Ring', 34], ['Thumb', 37]], PH = ['Proximal', 'Intermediate', 'Distal'], TH = ['Metacarpal', 'Proximal', 'Distal']
// my-gecam's joints as this skeleton counts them
const mine = new Map()
for (const [k, side] of [[0, 'left'], [1, 'right']]) {
  for (const [n, j] of [['Shoulder', 13 + k], ['UpperArm', 16 + k], ['LowerArm', 18 + k], ['Hand', 20 + k]]) mine.set(N80[side + n], j)
  for (const [f, j] of FINGERS) (f === 'Thumb' ? TH : PH).forEach((p, i) => mine.set(N80[side + f + p], j + 15 * k + i))
}
const sub = (a, b) => a.map((v, i) => v - b[i]), add = (a, b) => a.map((v, i) => v + b[i]), len = (a) => Math.hypot(...a), mul = (M, v) => [0, 1, 2].map((r) => M[r][0] * v[0] + M[r][1] * v[1] + M[r][2] * v[2]), clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const half = (v) => { const f = new Float32Array([v]), x = new Uint32Array(f.buffer)[0], s = (x >>> 16) & 0x8000, e = ((x >>> 23) & 255) - 112, m = (x >>> 13) & 1023; return e <= 0 ? s | Math.round(Math.abs(v) * 2 ** 24) : s | (e << 10) | m }
const full = (h) => { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, f = h & 1023; return e === 0 ? s * f * 2 ** -24 : s * 2 ** (e - 15) * (1 + f / 1024) }
const lin = (c) => (c / 255) ** 2.2, gam = (c) => clamp(Math.round(255 * Math.max(0, c) ** (1 / 2.2)), 0, 255)

// ---------------------------------------------------------------- a person of ours: columns, and whatever follows them
const LAYOUT = [['pos', 3, 2, 1], ['chol', 6, 2, 0], ['a', 1, 1, 0], ['c0', 3, 1, 0], ['bi', 4, 1, 0], ['bw', 4, 1, 0], ['nor', 3, 1, 0], ['part', 1, 1, 0], ['ao', 1, 1, 0]]
function read(file) {
  const J = JSON.parse(fs.readFileSync(file + '.json')), raw = zlib.gunzipSync(fs.readFileSync(file + '.bin')), n = J.n, C = {}
  let o = 0
  for (const [k, w, b, diff] of J.layout) {
    const a = (C[k] = b === 2 ? new Uint16Array(n * w) : new Uint8Array(n * w))
    for (let c = 0; c < w; c++) { for (let i = 0, p = 0; i < n; i++) { let v = b === 2 ? raw[o + i] | (raw[o + n + i] << 8) : raw[o + i]; if (diff) v = p = (p + v) & 65535; a[i * w + c] = v } o += b * n }
  }
  const box = J.box, L = []
  for (let i = 0; i < n; i++) L.push({ p: [0, 1, 2].map((k) => (C.pos[i * 3 + k] / 65535 - 0.5) * 2 * box), c: Array.from(C.chol.subarray(i * 6, i * 6 + 6), full), a: C.a[i], rgb: [...C.c0.subarray(i * 3, i * 3 + 3)], bi: [...C.bi.subarray(i * 4, i * 4 + 4)], bw: [...C.bw.subarray(i * 4, i * 4 + 4)], nor: [...C.nor.subarray(i * 3, i * 3 + 3)].map((v) => (v > 127 ? v - 256 : v)), part: C.part?.[i] ?? 0, ao: C.ao?.[i] ?? 255 })
  return { J, L, rest: raw.subarray(o) }
}
function write(file, J, L, rest) {
  // neighbours next to each other: packs smaller
  const code = (p) => { let v = 0; const q = p.map((x) => Math.floor(((clamp(x, -1.2, 1.2) + 1.2) / 2.4) * 1023)); for (let b = 9; b >= 0; b--) for (let j = 2; j >= 0; j--) v = v * 2 + ((q[j] >> b) & 1); return v }
  const S = L.map((b) => [code(b.p), b]).sort((a, b) => a[0] - b[0]).map((v) => v[1]), layout = LAYOUT.filter(([k]) => k !== 'ao' || J.layout.some((l) => l[0] === 'ao')), out = [], box = J.box
  const col = { pos: (b, k) => clamp(Math.round((b.p[k] / box / 2 + 0.5) * 65535), 0, 65535), chol: (b, k) => half(b.c[k]), a: (b) => b.a, c0: (b, k) => b.rgb[k], bi: (b, k) => b.bi[k], bw: (b, k) => b.bw[k], nor: (b, k) => b.nor[k] & 255, part: (b) => b.part, ao: (b) => b.ao }
  for (const [k, w, bytes, diff] of layout) for (let c = 0; c < w; c++) {
    const v = S.map((b) => col[k](b, c))
    if (bytes === 2) { const d = diff ? v.map((x, i) => (x - (i ? v[i - 1] : 0)) & 65535) : v; out.push(Buffer.from(d.map((x) => x & 255)), Buffer.from(d.map((x) => x >> 8))) } else out.push(Buffer.from(v))
  }
  const raw = Buffer.concat(out), z = zlib.gzipSync(Buffer.concat([raw, rest]), { level: 9 })
  fs.writeFileSync(file + '.bin', z)
  fs.writeFileSync(file + '.json', JSON.stringify({ ...J, n: S.length, layout, ...(J.moves !== undefined && { moves: raw.length }) }))
  console.log(file, S.length, 'blobs', (z.length / 1e3).toFixed(0), 'kB')
}

// ---------------------------------------------------------------- somebody of my-gecam's
async function other(id) {
  const f = await readBlobFile(new Uint8Array(fs.readFileSync(path.join(G, 'library/people', id + '.blobs'))), id), at = []
  for (let i = 0; i < 80; i++) at.push([0, 1, 2].map((k) => (i ? at[PARENT[i]][k] : 0) + f.rest[i * 3 + k]))
  if (!f.rest[0] && !f.rest[1] && !f.rest[2]) for (const p of at) p[1] += f.hip
  return { b: f.blobs, at, skin: f.skin }
}
// one turn that takes direction a to direction b
const turnTo = (a, b) => { const u = a.map((v) => v / len(a)), v = b.map((x) => x / len(b)), w = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], c = u[0] * v[0] + u[1] * v[1] + u[2] * v[2], k = 1 / (1 + c); return [[c + w[0] * w[0] * k, w[0] * w[1] * k - w[2], w[0] * w[2] * k + w[1]], [w[1] * w[0] * k + w[2], c + w[1] * w[1] * k, w[1] * w[2] * k - w[0]], [w[2] * w[0] * k - w[1], w[2] * w[1] * k + w[0], c + w[2] * w[2] * k]] }
const chol = (S) => { const x = Math.sqrt(Math.max(S[0][0], 1e-12)), y = S[1][0] / x, z = Math.sqrt(Math.max(S[1][1] - y * y, 1e-12)), u = S[2][0] / x, v = (S[2][1] - u * y) / z; return [x, y, z, u, v, Math.sqrt(Math.max(S[2][2] - u * u - v * v, 1e-12))] }

// a blob no longer than this: at the seam of a photographed hand some stick out like needles, and those would show as soon as the wrist bends
const short = (S, most) => {
  let v = [1, 0.7, 0.4], l = 0
  for (let t = 0; t < 40; t++) { const q = mul(S, v); l = len(q) || 1; v = q.map((x) => x / l) }
  const over = Math.max(0, l - most * most)
  return over ? S.map((r, i) => r.map((x, c) => x - over * v[i] * v[c])) : S
}

// What is not in keeping with its neighbours. A blob all by itself in the air is a rest of somebody's cuff; and one at the root of the thumb that hangs on the hand
// would stay where it is when the thumb moves away: it hangs on what the ones around it hang on
function tidy(list, u0) {
  const far = (a, b) => (b.p[0] - a.p[0]) ** 2 + (b.p[1] - a.p[1]) ** 2 + (b.p[2] - a.p[2]) ** 2
  for (const a of list) if (a.u >= u0) a.near = list.filter((b) => b !== a && Math.abs(b.p[0] - a.p[0]) < 0.03).map((b) => [far(a, b), b]).sort((x, y) => x[0] - y[0]).slice(0, 22)
  const on = (a) => a.near && (a.near.length < 12 || a.near.slice(0, 12).reduce((q, v) => q + Math.sqrt(v[0]), 0) / 12 > 0.0135), out = list.filter((a) => !on(a)), were = new Set()
  for (let pass = 0; pass < 4; pass++) {
    const to = []
    for (const a of out) if (a.near) {
      const w = new Map()
      let same = 0
      for (const [, b] of a.near) b.bi.forEach((j, i) => b.bw[i] && w.set(j, (w.get(j) || 0) + b.bw[i] / a.near.length / 255))
      a.bi.forEach((j, i) => a.bw[i] && (same += Math.min(a.bw[i] / 255, w.get(j) || 0)))
      if (same < 0.72) to.push([a, w])
    }
    for (const [a, w] of to) {
      const t = [...w].sort((x, y) => y[1] - x[1]).slice(0, 4), all = t.reduce((q, v) => q + v[1], 0)
      a.bi = [0, 0, 0, 0]; a.bw = [0, 0, 0, 0]
      t.forEach(([j, v], i) => { a.bi[i] = j; a.bw[i] = Math.round((v / all) * 255) })
      a.bw[0] += 255 - a.bw.reduce((q, v) => q + v, 0)
      were.add(a)
    }
  }
  console.log('  ', list.length - out.length, 'alone,', were.size, 'astray')
  return out
}

const A = await other(donor), H = opt.hand ? await other(opt.hand) : A, sleeve = !!opt.sleeve, wrist = opt.from === 'wrist', me = read(fresh ? opt.like || 'data/supper/hand' : to), j3 = (k) => me.J.J.slice(k * 3, k * 3 + 3), joints = [...me.J.J]
const hem = +(opt.hem || 0), cut = +(opt.cut || 0.985) // where the sleeve ends, and where the hand of another begins: 0 at the elbow, 1 at the wrist
const skin = ([r, g, b]) => r > g * 1.12 && g >= b * 0.92 && r - b > 26 && g / Math.max(1, r) > 0.4
// and where it was in the dark: hardly anything but red (dark=1; not for somebody in a red shirt)
const flesh = ([r, g, b]) => skin([r, g, b]) || (!!opt.dark && r > 30 && r > g * 1.4 && r > b * 1.4)
// the colour it has, in the light it was seen in: the mean of the lighter half
const mean = (list) => { const q = list.map((b) => [b, lin(b.rgb[0]) + lin(b.rgb[1]) + lin(b.rgb[2])]).sort((a, b) => b[1] - a[1]).slice(0, Math.ceil(list.length * 0.5)), S = [0, 0, 0, 0]; for (const [b] of q) { const m = (b.a / 255) * b.c[0] * b.c[2]; for (let i = 0; i < 3; i++) S[i] += m * lin(b.rgb[i]); S[3] += m } return S.slice(0, 3).map((v) => v / S[3]) }
let L = fresh ? [] : me.L
// an arm on its own is as long as it really is
if (fresh) for (const [n, up, j, p] of [['LowerArm', 'UpperArm', 18, 16], ['Hand', 'LowerArm', 20, 18]]) { const d = sub(A.at[N80['left' + n]], A.at[N80['left' + up]]); for (let c = 0; c < 3; c++) me.J.J[j * 3 + c] = joints[j * 3 + c] = +(joints[p * 3 + c] + d[c] * +(opt.size || 0.96)).toFixed(5) }

// what was there: everything beyond the hem, and what of it is skin in the sleeve
const sides = [[0, 'left'], [1, 'right']].slice(0, fresh ? 1 : 2).map(([k, side]) => {
  const s = k ? -1 : 1, e = j3(18 + k), w = j3(20 + k), along = (p) => (s * (p[0] - e[0])) / (s * (w[0] - e[0]))
  const armed = (b) => { let q = 0; for (let i = 0; i < 4; i++) { const j = b.bi[i]; if (j === 18 + k || j === 20 + k || j === 16 + k || (j >= 25 + 15 * k && j < 40 + 15 * k)) q += b.bw[i] } return q > 120 }
  const gone = L.filter((b) => (wrist ? armed(b) && along(b.p) > 0.86 && (skin(b.rgb) || along(b.p) > 1.02) : along(b.p) > hem + 0.03 && (hem === 0 || along(b.p) > 0.03 || flesh(b.rgb)) || (armed(b) && along(b.p) > -0.45 && flesh(b.rgb))))
  return { k, side, s, e, w, along, armed, gone, tone: gone.length > 200 ? mean(gone.filter((b) => (wrist || (along(b.p) > 0.15 && along(b.p) < 0.95)) && skin(b.rgb))) : null }
})
// both arms in one colour: in the picture one of them was in the light and the other was not
const tone = opt.tone ? opt.tone.split(',').map((v) => lin(+v)) : sides[0].tone && [0, 1, 2].map((i) => sides.reduce((q, v) => q + v.tone[i], 0) / sides.length)
for (const { gone, armed, along } of sides) {
  const set = new Set(gone)
  L = L.filter((b) => !set.has(b))
  if (wrist || !gone.length) continue
  // the sleeve ends where hardly any of it is left; the few crumbs beyond that are still the old arm, and would lie in the crook of the new one
  const cloth = L.filter((b) => armed(b) && along(b.p) > -0.6), much = (u) => cloth.filter((b) => Math.abs(along(b.p) - u) < 0.025).length
  let end = -0.6
  for (let u = -0.6; u < hem + 0.1; u += 0.01) if (much(u) >= 10) end = u + 0.02
  const crumbs = new Set(cloth.filter((b) => along(b.p) > end))
  L = L.filter((b) => !crumbs.has(b))
  console.log('   sleeve down to', end.toFixed(2) + ',', crumbs.size, 'crumbs')
}

for (const { k, side, s, e, w, along, armed, gone } of sides) {
  const at = (P, n) => P.at[N80[side + n]], cloth = L.filter(armed)
  // how big: the forearm as long as it was, the hand in keeping with it
  const eA = at(A, 'LowerArm'), wA = at(A, 'Hand'), wH = at(H, 'Hand'), eH = at(H, 'LowerArm'), size = len(sub(w, e)) / len(sub(wA, eA)), wide = +(opt.wide || 1) * size, big = +(opt.palm || 1) * (len(sub(w, e)) / len(sub(wH, eH)))
  const Rf = turnTo(sub(wA, eA), sub(w, e)), fore = (x) => { const d = sub(x, eA), u = sub(wA, eA), l = len(u), t = (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / l, v = u.map((q) => q / l), a = d.map((q, i) => (q - t * v[i]) * wide + t * v[i] * size); return add(e, mul(Rf, a)) }, hand = (x) => add(w, sub(x, wH).map((q) => q * big))
  const take = (P, put, R, m, keep) => {
    const { b } = P, list = [], eP = at(P, 'LowerArm'), wP = at(P, 'Hand')
    for (let i = 0; i < b.n; i++) {
      const x = [b.place[i * 3], b.place[i * 3 + 1], b.place[i * 3 + 2]]
      if (s * x[0] < 0 || b.alpha[i] < 6) continue
      let own = 0
      const bi = [0, 0, 0, 0], bw = [0, 0, 0, 0]
      for (let q = 0; q < 4; q++) { const v = b.weight[i * 4 + q], j = mine.get(b.joint[i * 4 + q]); if (!v) continue; if (j === undefined || (j % 2 !== k % 2 && j < 25)) { own = -1e9; continue } own += v; bi[q] = j; bw[q] = v }
      const p = b.part[i], rgb = [b.color[i * 3], b.color[i * 3 + 1], b.color[i * 3 + 2]], cloth = (p !== 5 && p !== 6) || (b.worn?.[i] ?? 0) > 0
      if (own < 200 || !keep((s * (x[0] - eP[0])) / (s * (wP[0] - eP[0])), cloth, rgb)) continue
      const y = put(x), l = b.shape.subarray(i * 6, i * 6 + 6), M = [[l[0], 0, 0], [l[1], l[2], 0], [l[3], l[4], l[5]]], T = [0, 1, 2].map((r) => [0, 1, 2].map((c) => (R[r][0] * M[0][c] + R[r][1] * M[1][c] + R[r][2] * M[2][c]) * m)), S = [0, 1, 2].map((r) => [0, 1, 2].map((c) => T[r][0] * T[c][0] + T[r][1] * T[c][1] + T[r][2] * T[c][2]))
      list.push({ p: y, c: chol(short(S, cloth ? 0.014 : 0.009)), a: b.alpha[i], rgb, bi, bw, nor: mul(R, [b.normal[i * 3], b.normal[i * 3 + 1], b.normal[i * 3 + 2]]).map((v) => clamp(Math.round(v), -127, 127)), part: 0, ao: 255, cloth, u: along(y) })
    }
    return list
  }
  // (what is left of a cuff at the edge of a hand is darker than skin, or not of its colour)
  // (and above the elbow it was in the shadow of its own sleeve)
  const armB = wrist ? [] : take(A, fore, Rf, wide, (u, cloth, rgb) => (sleeve || !cloth) && (sleeve ? u > -0.6 : u > -0.34 && u < cut + (opt.hand ? 0.07 : 0.004) && (u > 0.12 || rgb[0] > 84)))
  const handB = sleeve ? [] : take(H, hand, [[1, 0, 0], [0, 1, 0], [0, 0, 1]], big, (u, cloth, rgb) => !cloth && u > (wrist ? 0.8 : cut) && (u > cut + 0.14 || !opt.hand || (skin(rgb) && rgb[0] > 125)))

  // the new arm goes where the old one was, which did not run quite along the bones either; and in a sleeve it stays in the middle of that
  const lies = (list, a, b) => { const m = [0, 0, 0], q = list.filter((v) => along(v.p) > a && along(v.p) < b); for (const v of q) { const g = v.a * v.c[0], u = along(v.p); m[0] += g * (v.p[1] - e[1] - u * (w[1] - e[1])); m[1] += g * (v.p[2] - e[2] - u * (w[2] - e[2])); m[2] += g } return [q.length, m[0] / m[2], m[1] / m[2]] }
  const off = [[0, 0, 0], [0, 0, 0]]
  if (armB.length && gone.length) for (const c of [0, 1]) {
    // a straight line from elbow to wrist
    const q = [0.05, 0.2, 0.4, 0.6, 0.8, 0.95].map((u) => [u + 0.06, lies(gone, u, u + 0.12)[c + 1] - lies(armB, u, u + 0.12)[c + 1]]), n = q.length, mu = q.reduce((a, v) => a + v[0], 0) / n, mv = q.reduce((a, v) => a + v[1], 0) / n, g = q.reduce((a, [u, v]) => a + (u - mu) * (v - mv), 0) / q.reduce((a, [u]) => a + (u - mu) ** 2, 0), in0 = lies(cloth, hem - 0.14, hem - 0.02), in1 = lies(armB, hem - 0.14, hem - 0.02)
    off[c] = [mv - g * mu, g, in0[0] > 40 ? clamp(in0[c + 1] - in1[c + 1] - (mv - g * mu), -0.006, 0.006) : 0]
  }
  const shift = (u, c) => off[c][0] + off[c][1] * clamp(u, -0.05, 1) + off[c][2] * clamp((hem + 0.03 - u) / 0.08, 0, 1)
  for (const b of armB) {
    if (!sleeve && b.u < hem) { const c = 1 - 0.3 * clamp((hem - b.u) / 0.1, 0, 1), m = [e[1] + b.u * (w[1] - e[1]), e[2] + b.u * (w[2] - e[2])]; b.p[1] = m[0] + (b.p[1] - m[0]) * c; b.p[2] = m[1] + (b.p[2] - m[1]) * c }
    b.p[1] += shift(b.u, 0); b.p[2] += shift(b.u, 1)
  }
  for (const b of handB) { b.p[1] += shift(1, 0); b.p[2] += shift(1, 1) }

  // colour: one factor for each channel, worked out over the forearm (or the back of the hand), so that every vein stays what it is
  const gain = (list, want) => { const m = mean(list); return want ? m.map((v, i) => want[i] / v) : [1, 1, 1] }, dye = (list, g) => { for (const b of list) if (!b.cloth) b.rgb = b.rgb.map((v, i) => gam(lin(v) * g[i])) }
  if (armB.some((b) => !b.cloth)) { const g = gain(armB.filter((b) => b.u > 0.2 && !b.cloth), tone); dye(armB, g); dye(handB, opt.hand ? gain(handB.filter((b) => b.u < cut + 0.3), mean(armB.filter((b) => b.u > cut - 0.2 && !b.cloth))) : g) } else dye(handB, gain(handB, tone))
  // above the elbow a picture shows an arm in the shadow of whatever sleeve it had: no such spots here, but one skin, a little lighter or darker
  if (tone) for (const b of armB) if (!b.cloth && b.u < 0.1) { const sum = (v) => v[0] + v[1] + v[2], c = b.rgb.map(lin), k = clamp(sum(c) / sum(tone), 0.75, 1.15), f = clamp((0.1 - b.u) / 0.14, 0, 1); b.rgb = c.map((v, i) => gam(v + (tone[i] * k - v) * f)) }
  const ao = gone.length ? gone.reduce((q, b) => q + b.ao, 0) / gone.length : 255
  for (const b of tidy([...armB, ...handB], 0.9)) {
    // 4: skin, on which the limb next to it throws its shadow from close by (src/splats.js). It gets dark where it goes into a sleeve
    if (!b.cloth) b.part = 4
    b.ao = Math.round(Math.max(ao, 200) * (b.cloth || wrist ? 1 : 0.5 + 0.5 * clamp((b.u - hem + 0.07) / 0.14, 0, 1)))
    L.push(b)
  }
  // new fingers for the skeleton
  for (const [f, j] of FINGERS) (f === 'Thumb' ? TH : PH).forEach((p, i) => { const q = hand(at(H, f + p)); q[1] += shift(1, 0); q[2] += shift(1, 1); for (let c = 0; c < 3; c++) joints[(j + 15 * k + i) * 3 + c] = +q[c].toFixed(5) })
  // and elbow and wrist lie in the middle of it, so that it bends and turns about itself
  if (armB.length && gone.length) for (const [j, u] of [[18 + k, 0], [20 + k, 1]]) for (const c of [0, 1]) joints[j * 3 + 1 + c] = +(joints[j * 3 + 1 + c] + shift(u, c)).toFixed(5)
  console.log(side, gone.length, 'blobs went,', armB.length, '+', handB.length, 'came; forearm', len(sub(w, e)).toFixed(3), 'm, size', size.toFixed(3), big.toFixed(3) + ', moved', off.map((v) => v.map((x) => (x * 1000).toFixed(0)).join(' ')).join(' | '), 'mm, colour', tone?.map(gam).join(','))
}
write(to, { ...me.J, J: joints, ...(fresh && { clips: {}, moves: undefined }) }, L, fresh ? Buffer.alloc(0) : me.rest)
