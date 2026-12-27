// The left arm of somebody, for whoever holds the camera:   node make-person/arm.mjs data/interview/woman data/supper/hand
import fs from 'node:fs'
import zlib from 'node:zlib'
const [from, to] = process.argv.slice(2), J = JSON.parse(fs.readFileSync(from + '.json')), raw = zlib.gunzipSync(fs.readFileSync(from + '.bin')), n = J.n, C = {}
let o = 0
for (const [k, w, b, diff] of J.layout) {
  const a = (C[k] = Array.from({ length: w }, () => (b === 2 ? new Uint16Array(n) : new Uint8Array(n))))
  for (const c of a) { for (let i = 0, p = 0; i < n; i++) { let v = b === 2 ? raw[o + i] | (raw[o + n + i] << 8) : raw[o + i]; if (diff) v = p = (p + v) & 65535; c[i] = v } o += b * n }
}
// elbow, wrist and fingers, and as much of the sleeve as hangs on them
const mine = new Set([18, 20, ...Array.from({ length: 15 }, (_, i) => 25 + i)]), up = 16, I = []
for (let i = 0; i < n; i++) {
  let s = 0, u = 0
  for (let k = 0; k < 4; k++) { const j = C.bi[k][i], w = C.bw[k][i] / 255; if (mine.has(j)) s += w; if (j === up) u += w }
  if (s > 0.35 || (s > 0.02 && s + u > 0.9)) I.push(i)
}
const out = []
for (const [k, w, b, diff] of J.layout) for (const c of C[k]) { const v = I.map((i) => c[i]); if (b === 2) { const d = diff ? v.map((x, i) => (x - (i ? v[i - 1] : 0)) & 65535) : v; out.push(Buffer.from(d.map((x) => x & 255)), Buffer.from(d.map((x) => x >> 8))) } else out.push(Buffer.from(v)) }
const z = zlib.gzipSync(Buffer.concat(out), { level: 9 })
fs.writeFileSync(to + '.bin', z)
fs.writeFileSync(to + '.json', JSON.stringify({ n: I.length, layout: J.layout, box: J.box, J: J.J, parents: J.parents, sole: J.sole, lid: J.lid, up: J.up, clips: {} }))
console.log(I.length, 'of', n, 'blobs', (z.length / 1e3).toFixed(0), 'kB')
