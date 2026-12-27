// my-gecam's models as plain arrays:  ENGINE=../my-gecam node place/gecam.mjs id ...  ->  /tmp/k/gm/<id>.json + .bin (positions, normals, uv as f32, triangles as u32) + <id>.<n>.avif
import fs from 'node:fs'; import { MeshoptDecoder } from 'meshoptimizer'
const L = (process.env.ENGINE || '../my-gecam') + '/library/models/', O = process.env.GECAM || '/tmp/k/gm/'
await MeshoptDecoder.ready
const T = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }
const mul = (a, b) => { const o = Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o }
for (const id of process.argv.slice(2)) {
  const b = fs.readFileSync(L + id + '.glb'), n = b.readUInt32LE(12), g = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n), views = []
  const view = (i) => {
    if (views[i]) return views[i]
    const v = g.bufferViews[i], e = v.extensions?.EXT_meshopt_compression
    if (!e) return (views[i] = { a: new Uint8Array(bin.buffer, bin.byteOffset + (v.byteOffset || 0), v.byteLength), s: v.byteStride || 0 })
    const out = new Uint8Array(e.count * e.byteStride); MeshoptDecoder.decodeGltfBuffer(out, e.count, e.byteStride, new Uint8Array(bin.buffer, bin.byteOffset + (e.byteOffset || 0), e.byteLength), e.mode, e.filter)
    return (views[i] = { a: out, s: v.byteStride || e.byteStride })
  }
  const acc = (i) => { const a = g.accessors[i], A = T[a.componentType], k = NC[a.type], v = view(a.bufferView), s = (a.type === 'SCALAR' ? 0 : v.s) || k * A.BYTES_PER_ELEMENT, o = new Float32Array(a.count * k), d = new DataView(v.a.buffer, v.a.byteOffset, v.a.byteLength), z = A.BYTES_PER_ELEMENT, get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType], q = a.normalized ? { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[a.componentType] : 1
    for (let j = 0; j < a.count; j++) for (let c = 0; c < k; c++) o[j * k + c] = Math.max(-1e9, d[get]((a.byteOffset || 0) + j * s + c * z, true) / q); return o }
  const parts = [], blobs = []; let at = 0
  const put = (a) => { const u = Buffer.from(a.buffer, a.byteOffset, a.byteLength), o = at; blobs.push(u); at += u.length; return o }
  const walk = (i, P) => {
    const n = g.nodes[i]; let M = n.matrix
    if (!M) { const [x, y, z, w] = n.rotation || [0, 0, 0, 1], s = n.scale || [1, 1, 1], t = n.translation || [0, 0, 0]; M = [(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0, 2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0, 2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, ...t, 1] }
    M = mul(P, M)
    if (n.mesh !== undefined) for (const p of g.meshes[n.mesh].primitives) {
      const x = acc(p.attributes.POSITION), N = acc(p.attributes.NORMAL), uv = p.attributes.TEXCOORD_0 !== undefined ? acc(p.attributes.TEXCOORD_0) : new Float32Array((x.length / 3) * 2), I = Uint32Array.from(acc(p.indices)), X = new Float32Array(x.length), Q = new Float32Array(x.length), m = g.materials?.[p.material] || {}, r = m.pbrMetallicRoughness || {}
      for (let j = 0; j < x.length; j += 3) { for (let k = 0; k < 3; k++) { X[j + k] = M[k] * x[j] + M[4 + k] * x[j + 1] + M[8 + k] * x[j + 2] + M[12 + k]; Q[j + k] = M[k] * N[j] + M[4 + k] * N[j + 1] + M[8 + k] * N[j + 2] } const l = Math.hypot(Q[j], Q[j + 1], Q[j + 2]) || 1; for (let k = 0; k < 3; k++) Q[j + k] /= l }
      const tt = r.baseColorTexture, tr = tt?.extensions?.KHR_texture_transform; if (tr) for (let j = 0; j < uv.length; j += 2) { uv[j] = uv[j] * (tr.scale?.[0] ?? 1) + (tr.offset?.[0] ?? 0); uv[j + 1] = uv[j + 1] * (tr.scale?.[1] ?? 1) + (tr.offset?.[1] ?? 0) }
      const tex = tt ? g.textures[tt.index] : null, im = tex ? tex.extensions?.EXT_texture_avif?.source ?? tex.source : null
      parts.push({ node: n.name || '', n: x.length / 3, tris: I.length / 3, v: put(X), no: put(Q), uv: put(uv), t: put(I), color: r.baseColorFactor || [1, 1, 1, 1], rough: r.roughnessFactor ?? 1, metal: r.metallicFactor ?? 1, alpha: m.alphaMode || 'OPAQUE', image: im })
    }
    for (const c of n.children || []) walk(c, M)
  }
  for (const r of g.scenes[g.scene || 0].nodes) walk(r, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
  for (const p of parts) if (p.image !== null) { const v = view(g.images[p.image].bufferView); fs.writeFileSync(`${O}${id}.${p.image}.avif`, v.a) }
  fs.writeFileSync(O + id + '.bin', Buffer.concat(blobs)); fs.writeFileSync(O + id + '.json', JSON.stringify(parts))
  const lo = [9, 9, 9], hi = [-9, -9, -9]; for (const p of parts) { const x = new Float32Array(Buffer.concat(blobs).buffer.slice(0), 0) ; void x }
  console.log(id, parts.map((p) => `${p.node}:${p.tris}${p.image !== null ? ' img' + p.image : ''} ${p.alpha}`).join(' | '))
}
