import * as THREE from 'three/webgpu'
import TABLE from './grips.json'

// How a hand holds things. For bars, balls, flat things and tongs of every size it was worked out beforehand how the fingers close until they touch
// (tools/grips.mjs); here that is looked up, and which way the hand comes to it is chosen so that the wrist stays as straight as people's wrists do.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), D = Math.PI / 180, clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const BEND = V(0.541, -0.8, 0.26).normalize() // the axis a thumb bends about
// A hand's shape is 24 numbers: how far index, middle, little and ring finger bend at each of their three joints, and three turns of the thumb (of a right one)
const thumb = (out, a, b) => [Q().setFromEuler(new THREE.Euler(...out.map((v) => v * D))), Q().setFromAxisAngle(BEND, a * D), Q().setFromAxisAngle(BEND, b * D)].flatMap((q) => q.toArray())
const shape = (f, t) => Float32Array.from([...f.flat().map((v) => v * D), ...thumb(...t)])
export const SHAPE = {
  loose: shape([[16, 24, 14], [20, 30, 18], [28, 36, 22], [24, 34, 20]], [[0, 0, 0], 6, 8]),
  open: shape([[2, 8, 5], [0, 8, 5], [2, 10, 6], [0, 9, 5]], [[-8, 10, -14], 2, 2]),
  // one finger that presses something, and the others out of its way
  point: shape([[8, 14, 8], [62, 78, 42], [72, 84, 46], [68, 82, 44]], [[24, -4, 18], 30, 34]),
  fist: null,
}
// Where the thing is in a right hand, which way its axis points there (to where the thumb is), and the hand's shape. from: the way the hand comes to it
const FROM = { bar: V(0.012, 0.05, 0), slant: V(0.012, 0.05, 0), ball: V(0.01, 0.055, 0), tips: V(0.02, 0.05, 0), edge: V(0.075, 0.012, 0), tongs: V(0.05, 0.03, 0.01) }
const made = new Map()
export function hold(kind, size, more) {
  const key = kind + Math.round(size * 1e4)
  if (!more && made.has(key)) return made.get(key)
  // to carry something by its handle the thumb goes round the outside of the fingers, the way it would go round something as thick as they are
  if (kind === 'carry') {
    const g = hold('bar', size), h = { ...g, kind, shape: g.shape.slice() }
    h.shape.set(hold('bar', Math.max(size, 0.021)).shape.subarray(12), 12)
    made.set(key, h)
    return h
  }
  const { sizes, holds } = TABLE[kind], s = clamp(size * 1000, sizes[0], sizes[sizes.length - 1])
  let i = 0
  while (i < sizes.length - 2 && s > sizes[i + 1]) i++
  const k = (s - sizes[i]) / (sizes[i + 1] - sizes[i]), g = holds[i].map((v, n) => v + (holds[i + 1][n] - v) * k), shape = new Float32Array(24)
  // the table counts index, middle, ring, little, as people do; the skeleton has the little finger before the ring finger
  for (const [to, from] of [[0, 0], [1, 1], [2, 3], [3, 2]]) for (let n = 0; n < 3; n++) shape[to * 3 + n] = g[6 + from * 3 + n]
  for (let n = 0; n < 3; n++) { const t = g.slice(18 + n * 3, 21 + n * 3); shape.set([...t, Math.sqrt(Math.max(0, 1 - t[0] ** 2 - t[1] ** 2 - t[2] ** 2))], 12 + n * 4) }
  const h = { kind, size, at: V(...g.slice(0, 3)), axis: V(...g.slice(3, 6)).normalize(), shape, from: FROM[kind], ...more }
  if (!more) made.set(key, h)
  return h
}
SHAPE.fist = hold('bar', 0.007).shape
export const PALM = TABLE.palm
// between two shapes; the thumb may go another part of the way
export function between(a, b, k, out, thumb = k) {
  for (let n = 0; n < 12; n++) out[n] = a[n] + (b[n] - a[n]) * k
  for (let n = 12; n < 24; n += 4) {
    const f = a[n] * b[n] + a[n + 1] * b[n + 1] + a[n + 2] * b[n + 2] + a[n + 3] * b[n + 3] < 0 ? -1 : 1
    let l = 0
    for (let c = n; c < n + 4; c++) { out[c] = a[c] + (b[c] * f - a[c]) * thumb; l += out[c] ** 2 }
    l = 1 / (Math.sqrt(l) || 1)
    for (let c = n; c < n + 4; c++) out[c] *= l
  }
  return out
}
// the same hand a little further open, on its way to something
export const wider = (shape, k = 0.45) => between(shape, SHAPE.open, k, new Float32Array(24), k * 1.15)

const basis = (x, y, z) => Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
// Where a wrist has to be, and how it has to stand. x: 1 for a left hand, -1 for a right one; big: how big the hand is next to the one of the table.
// at: the point of the thing that lies in the hand; a: which way its axis points, on the side of the thumb; palm: where the palm looks
export function grasp(x, big, g, at, a, palm) {
  const z = V().copy(a).normalize(), y = V().copy(palm).negate(), zh = V(-x * g.axis.x, g.axis.y, g.axis.z), yh = V()
  y.addScaledVector(z, -y.dot(z)).normalize()
  yh.set(0, 1, 0).addScaledVector(zh, -zh.y).normalize()
  const q = basis(V().crossVectors(y, z), y, z).multiply(basis(V().crossVectors(yh, zh), yh, zh).invert())
  return { q, p: V(-x * g.at.x, g.at.y, g.at.z).multiplyScalar(-big).applyQuaternion(q).add(at), g }
}
