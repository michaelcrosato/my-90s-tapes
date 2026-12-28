// What is solid. Rays through the triangles of a place, where on its floor somebody fits, and the way round what stands there.
const BIG = 1e9
// triangles sorted into boxes of ten centimetres, or whatever suits the place; what moves (doors, things) comes on top as boxes of its own
export class Solid {
  // P: x y z of every corner; I: three corners for every triangle; lo, hi: the corners of the place; cell: how big those boxes are
  constructor(P, I, lo, hi, cell = 0.1) {
    const CELL = (this.cell = cell)
    const n = (this.n = [0, 1, 2].map((k) => Math.max(1, Math.ceil((hi[k] - lo[k]) / CELL)))),
      m = I.length / 3,
      count = new Uint32Array(n[0] * n[1] * n[2] + 1)
    Object.assign(this, { P, I, lo, hi, seen: new Uint32Array(m), turn: 0, boxes: new Map(), racks: false, hit: { t: BIG, n: [0, 1, 0], who: null } })
    const each = (put) => {
      const a = [0, 0, 0], b = [0, 0, 0], v = new Float32Array(9)
      for (let t = 0; t < m; t++) {
        for (let k = 0; k < 9; k++) v[k] = P[I[t * 3 + ((k / 3) | 0)] * 3 + (k % 3)] - lo[k % 3]
        for (let k = 0; k < 3; k++) {
          a[k] = Math.max(0, Math.min(n[k] - 1, Math.floor(Math.min(v[k], v[k + 3], v[k + 6]) / CELL)))
          b[k] = Math.max(0, Math.min(n[k] - 1, Math.floor(Math.max(v[k], v[k + 3], v[k + 6]) / CELL)))
        }
        // a big one passes through few of the boxes round it
        const many = (b[0] - a[0] + 1) * (b[1] - a[1] + 1) * (b[2] - a[2] + 1) > 8
        let nx = 0, ny = 0, nz = 0, d = 0, r = 0
        if (many) {
          const x1 = v[3] - v[0], y1 = v[4] - v[1], z1 = v[5] - v[2], x2 = v[6] - v[0], y2 = v[7] - v[1], z2 = v[8] - v[2]
          nx = y1 * z2 - z1 * y2; ny = z1 * x2 - x1 * z2; nz = x1 * y2 - y1 * x2
          d = nx * v[0] + ny * v[1] + nz * v[2]
          r = (Math.abs(nx) + Math.abs(ny) + Math.abs(nz)) * CELL * 0.501
        }
        for (let z = a[2]; z <= b[2]; z++)
          for (let y = a[1]; y <= b[1]; y++)
            for (let x = a[0]; x <= b[0]; x++) {
              if (many && Math.abs(nx * (x + 0.5) * CELL + ny * (y + 0.5) * CELL + nz * (z + 0.5) * CELL - d) > r) continue
              put(x + n[0] * (y + n[1] * z), t)
            }
      }
    }
    each((c) => count[c + 1]++)
    for (let i = 1; i < count.length; i++) count[i] += count[i - 1]
    const list = (this.list = new Uint32Array(count[count.length - 1])), at = count.slice()
    each((c, t) => (list[at[c]++] = t))
    this.start = count
  }
  // the first thing a ray meets: how far (o + t d), which way it faces, and what it is if it is one of the boxes. d has length 1
  ray(o, d, max = 20, skip = null) {
    const { P, I, lo, n, start, list, seen, hit, cell: CELL } = this, turn = ++this.turn
    let best = max, tri = -1
    // into the place first, if one stands outside it
    let t = 0
    const c = [0, 0, 0], step = [0, 0, 0], next = [0, 0, 0], more = [0, 0, 0]
    for (let k = 0; k < 3; k++) {
      const p = o[k] - lo[k], w = n[k] * CELL
      if (p < 0 || p > w) { if ((p < 0) === (d[k] > 0) && d[k]) t = Math.max(t, ((p < 0 ? 0 : w) - p) / d[k] + 1e-6); else return this.others(o, d, max, skip) }
    }
    for (let k = 0; k < 3; k++) {
      const p = o[k] - lo[k] + d[k] * t
      c[k] = Math.max(0, Math.min(n[k] - 1, Math.floor(p / CELL)))
      step[k] = d[k] > 0 ? 1 : -1
      more[k] = d[k] ? CELL / Math.abs(d[k]) : BIG
      next[k] = d[k] ? t + ((d[k] > 0 ? (c[k] + 1) * CELL - p : p - c[k] * CELL) / Math.abs(d[k])) : BIG
    }
    for (;;) {
      const g = c[0] + n[0] * (c[1] + n[1] * c[2])
      for (let q = start[g]; q < start[g + 1]; q++) {
        const i = list[q]
        if (seen[i] === turn) continue
        seen[i] = turn
        const A = I[i * 3] * 3, B = I[i * 3 + 1] * 3, C = I[i * 3 + 2] * 3,
          x0 = P[A], y0 = P[A + 1], z0 = P[A + 2], x1 = P[B] - x0, y1 = P[B + 1] - y0, z1 = P[B + 2] - z0, x2 = P[C] - x0, y2 = P[C + 1] - y0, z2 = P[C + 2] - z0,
          px = d[1] * z2 - d[2] * y2, py = d[2] * x2 - d[0] * z2, pz = d[0] * y2 - d[1] * x2, det = x1 * px + y1 * py + z1 * pz
        if (det > -1e-12 && det < 1e-12) continue
        const inv = 1 / det, sx = o[0] - x0, sy = o[1] - y0, sz = o[2] - z0, u = (sx * px + sy * py + sz * pz) * inv
        if (u < -1e-5 || u > 1.00001) continue
        const qx = sy * z1 - sz * y1, qy = sz * x1 - sx * z1, qz = sx * y1 - sy * x1, v = (d[0] * qx + d[1] * qy + d[2] * qz) * inv
        if (v < -1e-5 || u + v > 1.00001) continue
        const s = (x2 * qx + y2 * qy + z2 * qz) * inv
        if (s > 1e-6 && s < best) { best = s; tri = i }
      }
      const k = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : next[1] < next[2] ? 1 : 2
      if (best <= next[k] || !(next[k] <= max)) break
      c[k] += step[k]
      if (c[k] < 0 || c[k] >= n[k]) break
      next[k] += more[k]
    }
    hit.t = BIG
    if (tri >= 0) {
      const [A, B, C] = [0, 1, 2].map((k) => I[tri * 3 + k] * 3), a = [0, 1, 2].map((k) => P[B + k] - P[A + k]), b = [0, 1, 2].map((k) => P[C + k] - P[A + k]), m = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = (m[0] * d[0] + m[1] * d[1] + m[2] * d[2] > 0 ? -1 : 1) / (Math.hypot(...m) || 1)
      Object.assign(hit, { t: best, n: m.map((q) => q * l), who: null })
    }
    return this.others(o, d, best, skip, tri >= 0)
  }
  // a ball round a box, asked for again after that has moved (moved: true)
  ball(b) {
    const M = b.M.elements, m = [0, 1, 2].map((k) => (b.lo[k] + b.hi[k]) / 2)
    b.c = [0, 1, 2].map((k) => M[k] * m[0] + M[4 + k] * m[1] + M[8 + k] * m[2] + M[12 + k])
    b.r = Math.hypot(b.hi[0] - b.lo[0], b.hi[1] - b.lo[1], b.hi[2] - b.lo[2]) / 2 + 1e-4
    b.moved = false
  }
  others(o, d, max, skip, found = false) {
    const h = this.hit
    if (!found) h.t = BIG
    for (const [who, b] of this.boxes) {
      if (who === skip || !b.on || (b.rack && !this.racks)) continue
      if (b.moved !== false) this.ball(b)
      const X = b.c[0] - o[0], Y = b.c[1] - o[1], Z = b.c[2] - o[2], far = X * d[0] + Y * d[1] + Z * d[2]
      if (far < -b.r || far > max + b.r || X * X + Y * Y + Z * Z - far * far > b.r * b.r) continue
      const M = b.M.elements, v = [o[0] - M[12], o[1] - M[13], o[2] - M[14]]
      let t0 = 1e-6, t1 = max, ax = -1, sg = 0
      for (let k = 0; k < 3 && t0 <= t1; k++) {
        const p = v[0] * M[k * 4] + v[1] * M[k * 4 + 1] + v[2] * M[k * 4 + 2], q = d[0] * M[k * 4] + d[1] * M[k * 4 + 1] + d[2] * M[k * 4 + 2]
        if (Math.abs(q) < 1e-9) { if (p < b.lo[k] || p > b.hi[k]) t1 = -1; continue }
        const a = (b.lo[k] - p) / q, c = (b.hi[k] - p) / q
        if (Math.min(a, c) > t0) { t0 = Math.min(a, c); ax = k; sg = q > 0 ? -1 : 1 }
        t1 = Math.min(t1, Math.max(a, c))
      }
      if (ax < 0 || t0 > t1 || t0 >= max) continue
      max = t0
      Object.assign(h, { t: t0, n: [0, 1, 2].map((k) => sg * M[ax * 4 + k]), who })
    }
    return h.t < BIG ? h : null
  }
  // pushes a ball out of whatever triangles it touches, and says whether there were any
  clear(p, r) {
    const { P, I, lo, n, start, list, seen, cell: CELL } = this, turn = ++this.turn, a = [0, 1, 2].map((k) => Math.max(0, Math.floor((p[k] - r - lo[k]) / CELL))), b = [0, 1, 2].map((k) => Math.min(n[k] - 1, Math.floor((p[k] + r - lo[k]) / CELL)))
    let any = false
    for (let z = a[2]; z <= b[2]; z++)
      for (let y = a[1]; y <= b[1]; y++)
        for (let x = a[0]; x <= b[0]; x++) {
          const g = x + n[0] * (y + n[1] * z)
          for (let q = start[g]; q < start[g + 1]; q++) {
            const i = list[q]
            if (seen[i] === turn) continue
            seen[i] = turn
            const c = closest(p, P, I[i * 3] * 3, I[i * 3 + 1] * 3, I[i * 3 + 2] * 3), v = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], l = Math.hypot(...v)
            if (l >= r || l < 1e-7) continue
            any = true
            for (let k = 0; k < 3; k++) p[k] += (v[k] / l) * (r - l)
          }
        }
    return any
  }
}
// the point of a triangle closest to p (Ericson, Real-Time Collision Detection)
function closest(p, P, A, B, C) {
  const a = [P[A], P[A + 1], P[A + 2]], ab = [P[B] - a[0], P[B + 1] - a[1], P[B + 2] - a[2]], ac = [P[C] - a[0], P[C + 1] - a[1], P[C + 2] - a[2]], dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2], at = (v, w) => [a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w],
    ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], d1 = dot(ab, ap), d2 = dot(ac, ap)
  if (d1 <= 0 && d2 <= 0) return a
  const bp = [ap[0] - ab[0], ap[1] - ab[1], ap[2] - ab[2]], d3 = dot(ab, bp), d4 = dot(ac, bp)
  if (d3 >= 0 && d4 <= d3) return at(1, 0)
  const vc = d1 * d4 - d3 * d2
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return at(d1 / (d1 - d3), 0)
  const cp = [ap[0] - ac[0], ap[1] - ac[1], ap[2] - ac[2]], d5 = dot(ab, cp), d6 = dot(ac, cp)
  if (d6 >= 0 && d5 <= d6) return at(0, 1)
  const vb = d5 * d2 - d1 * d6
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return at(0, d2 / (d2 - d6))
  const va = d3 * d6 - d5 * d4
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + (d5 - d6)); return at(1 - w, w) }
  const k = 1 / (va + vb + vc)
  return at(vb * k, vc * k)
}

// ---------------------------------------------------------------- the floor
// How far it is from every spot of the floor to the nearest thing that stands in the way of a body; less than nothing inside of it.
export class Floor {
  // full: which squares are taken, a byte each, w x h of them, step metres wide, from x0, z0; from: a place somebody can stand
  constructor(full, w, h, x0, z0, step, from) {
    Object.assign(this, { w, h, x0, z0, step })
    // whatever cannot be walked to is as good as solid
    const free = new Uint8Array(w * h), todo = [Math.floor((from[0] - x0) / step) + w * Math.floor((from[1] - z0) / step)]
    free[todo[0]] = 1
    while (todo.length) {
      const i = todo.pop(), x = i % w
      for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !free[j] && !full[j]) { free[j] = 1; todo.push(j) }
    }
    const out = far(free, w, h, 0), inn = far(free, w, h, 1)
    this.d = Float32Array.from(out, (v, i) => (v - inn[i]) * step)
    this.moving = [] // doors that stand open: { M, lo, hi, on }
  }
  at(x, z) {
    const { w, h, d } = this, u = Math.max(0, Math.min(w - 1.001, (x - this.x0) / this.step - 0.5)), v = Math.max(0, Math.min(h - 1.001, (z - this.z0) / this.step - 0.5)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = i + j * w
    return (d[k] * (1 - a) + d[k + 1] * a) * (1 - b) + (d[k + w] * (1 - a) + d[k + w + 1] * a) * b
  }
  // with whatever has been opened, and people: [x, z, how wide]
  near(x, z, people = []) {
    let r = this.at(x, z), n = null
    for (const b of this.moving) {
      if (!b.on) continue
      const M = b.M.elements, X = x - M[12], Z = z - M[14], l = Math.hypot(M[0], M[2]) || 1, u = (X * M[0] + Z * M[2]) / l, v = (X * -M[2] + Z * M[0]) / l, cu = Math.min(b.hi[0], Math.max(b.lo[0], u)), cv = Math.min(b.hi[2], Math.max(b.lo[2], v)), q = Math.hypot(u - cu, v - cv)
      if (q < r) { r = q; const a = q > 1e-5 ? (u - cu) / q : 0, c = q > 1e-5 ? (v - cv) / q : 1; n = [(a * M[0] - c * M[2]) / l, (a * M[2] + c * M[0]) / l] }
    }
    for (const [px, pz, wide] of people) {
      const q = Math.hypot(x - px, z - pz), g = q - wide
      if (g < r) { r = g; n = q > 1e-5 ? [(x - px) / q, (z - pz) / q] : [1, 0] }
    }
    if (!n) { const e = this.step; n = [this.at(x + e, z) - this.at(x - e, z), this.at(x, z + e) - this.at(x, z - e)]; const l = Math.hypot(...n) || 1; n[0] /= l; n[1] /= l }
    return [r, n]
  }
  // moves p = [x, z] to where there is room for r around it
  fit(p, r, people) {
    for (let i = 0; i < 6; i++) {
      const [q, n] = this.near(p[0], p[1], people)
      if (q >= r - 1e-4) return
      p[0] += n[0] * (r - q)
      p[1] += n[1] * (r - q)
    }
  }
  // can one go there in a straight line?
  open(a, b, r) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(l / 0.06)
    for (let i = 1; i < n; i++) if (this.at(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n) < r) return false
    return true
  }
  // where to go next to get from a to b round everything
  way(a, b, r = 0.2) {
    if (this.open(a, b, r)) return b
    const S = 4, W = Math.ceil(this.w / S), H = Math.ceil(this.h / S), cell = this.step * S, id = (p) => Math.max(0, Math.min(W - 1, Math.floor((p[0] - this.x0) / cell))) + W * Math.max(0, Math.min(H - 1, Math.floor((p[1] - this.z0) / cell))), mid = (i) => [this.x0 + ((i % W) + 0.5) * cell, this.z0 + (Math.floor(i / W) + 0.5) * cell], to = id(b)
    if (this.to !== to) {
      const g = (this.goal = new Float32Array(W * H).fill(BIG)), q = [to]
      g[to] = 0
      for (let k = 0; k < q.length; k++) {
        const i = q[k], x = i % W, y = (i - x) / W
        for (let dy = -1; dy < 2; dy++)
          for (let dx = -1; dx < 2; dx++) {
            const X = x + dx, Y = y + dy, j = X + W * Y
            if (X < 0 || Y < 0 || X >= W || Y >= H) continue
            const c = g[i] + Math.hypot(dx, dy)
            if (c < g[j] - 1e-4 && (this.at(...mid(j)) >= r || j === to)) { g[j] = c; q.push(j) }
          }
      }
      this.to = to
    }
    // down the slope, as far as one can see
    const g = this.goal
    let i = id(a), best = null
    if (g[i] >= BIG) { let n = BIG; for (let j = 0; j < g.length; j++) if (g[j] < BIG) { const m = mid(j), l = Math.hypot(m[0] - a[0], m[1] - a[1]); if (l < n) { n = l; i = j } } best = mid(i) }
    for (let k = 0; k < 60; k++) {
      const x = i % W, y = (i - x) / W
      let j = i
      for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < W && Y < H && g[X + W * Y] < g[j]) j = X + W * Y }
      if (j === i) break
      const m = mid(j)
      if (best && !this.open(a, m, r * 0.9)) break
      best = m
      i = j
    }
    return best || b
  }
  // the whole way from a to b for somebody who needs r to either side and likes twice as much: its corners
  path(a, b, r = 0.22) {
    const S = 4, W = Math.ceil(this.w / S), H = Math.ceil(this.h / S), cell = this.step * S, id = (p) => Math.max(0, Math.min(W - 1, Math.floor((p[0] - this.x0) / cell))) + W * Math.max(0, Math.min(H - 1, Math.floor((p[1] - this.z0) / cell))), mid = (i) => [this.x0 + ((i % W) + 0.5) * cell, this.z0 + (Math.floor(i / W) + 0.5) * cell]
    const cost = new Float32Array(W * H).fill(BIG), back = new Int32Array(W * H).fill(-1), done = new Uint8Array(W * H), from = id(a), to = id(b), heap = [[0, to]]
    const push = (v) => { let i = heap.push(v) - 1; while (i) { const j = (i - 1) >> 1; if (heap[j][0] <= v[0]) break; heap[i] = heap[j]; i = j } heap[i] = v }
    const pop = () => { const top = heap[0], v = heap.pop(); if (heap.length) { let i = 0; for (;;) { let j = 2 * i + 1; if (j >= heap.length) break; if (j + 1 < heap.length && heap[j + 1][0] < heap[j][0]) j++; if (heap[j][0] >= v[0]) break; heap[i] = heap[j]; i = j } heap[i] = v } return top }
    cost[to] = 0
    while (heap.length) {
      const [c, i] = pop()
      if (done[i]) continue
      done[i] = 1
      if (i === from) break
      const x = i % W, y = (i - x) / W
      for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) {
        const X = x + dx, Y = y + dy, j = X + W * Y
        if (X < 0 || Y < 0 || X >= W || Y >= H || done[j]) continue
        const q = this.at(...mid(j)), end = j === from || i === to
        if (q < r && !end && Math.min(Math.hypot(mid(j)[0] - a[0], mid(j)[1] - a[1]), Math.hypot(mid(j)[0] - b[0], mid(j)[1] - b[1])) > 0.3) continue
        const n = c + Math.hypot(dx, dy) * (1 + 1.6 * Math.max(0, Math.min(1, (2 * r - q) / r)))
        if (n < cost[j]) { cost[j] = n; back[j] = i; push([n, j]) }
      }
    }
    if (back[from] < 0) return [[...a], [...b]]
    const all = [[...a]]
    for (let i = back[from]; i >= 0 && i !== to; i = back[i]) all.push(mid(i))
    all.push([...b])
    // drawn tight, but no tighter than the way was wide
    const out = [all[0]]
    for (let i = 0; i < all.length - 1; ) {
      let j = i + 1
      for (let k = i + 2; k < all.length; k++) {
        let wide = 9, seen = 9
        for (let m = i; m <= k; m++) wide = Math.min(wide, this.at(...all[m]))
        const l = Math.hypot(all[k][0] - all[i][0], all[k][1] - all[i][1]), n = Math.ceil(l / 0.05)
        for (let m = 0; m <= n; m++) seen = Math.min(seen, this.at(all[i][0] + ((all[k][0] - all[i][0]) * m) / n, all[i][1] + ((all[k][1] - all[i][1]) * m) / n))
        if (seen < Math.min(wide - 0.03, 2 * r)) break
        j = k
      }
      out.push(all[j])
      i = j
    }
    return out
  }
}
// how many squares it is to the nearest one that holds `what`, exactly (Felzenszwalb and Huttenlocher)
function far(a, w, h, what) {
  const f = new Float32Array(w * h), n = Math.max(w, h), v = new Int32Array(n), z = new Float32Array(n + 1), g = new Float32Array(n)
  for (let i = 0; i < f.length; i++) f[i] = a[i] === what ? 0 : 1e8
  const line = (o, s, m) => {
    for (let i = 0; i < m; i++) g[i] = f[o + i * s]
    let k = 0
    v[0] = 0; z[0] = -BIG; z[1] = BIG
    for (let q = 1; q < m; q++) {
      let x
      for (;;) { const p = v[k]; x = (g[q] + q * q - g[p] - p * p) / (2 * q - 2 * p); if (x > z[k] || !k) break; k--; }
      if (x <= z[k]) { v[k] = q; z[k + 1] = BIG } else { k++; v[k] = q; z[k] = x; z[k + 1] = BIG }
    }
    k = 0
    for (let q = 0; q < m; q++) { while (z[k + 1] < q) k++; f[o + q * s] = (q - v[k]) ** 2 + g[v[k]] }
  }
  for (let x = 0; x < w; x++) line(x, w, h)
  for (let y = 0; y < h; y++) line(y * w, 1, w)
  return f.map(Math.sqrt)
}
// the floor of a place made of triangles: whatever there is between knee and shoulder is in the way, and so are doors that are shut (boxes: [lo, hi])
export function floorOf(P, I, lo, hi, from, boxes = [], y0 = 0.1, y1 = 1.5, step = 0.025) {
  const w = Math.ceil((hi[0] - lo[0]) / step), h = Math.ceil((hi[2] - lo[2]) / step), full = new Uint8Array(w * h)
  for (let t = 0; t < I.length; t += 3) {
    const A = I[t] * 3, B = I[t + 1] * 3, C = I[t + 2] * 3
    if (Math.max(P[A + 1], P[B + 1], P[C + 1]) < y0 || Math.min(P[A + 1], P[B + 1], P[C + 1]) > y1) continue
    const e = [B, C].map((q) => Math.hypot(P[q] - P[A], P[q + 1] - P[A + 1], P[q + 2] - P[A + 2])), n = Math.max(1, Math.ceil(Math.max(...e, Math.hypot(P[B] - P[C], P[B + 1] - P[C + 1], P[B + 2] - P[C + 2])) / (step * 0.6)))
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n - i; j++) {
        const a = i / n, b = j / n, c = 1 - a - b, y = P[A + 1] * c + P[B + 1] * a + P[C + 1] * b
        if (y < y0 || y > y1) continue
        const x = Math.floor((P[A] * c + P[B] * a + P[C] * b - lo[0]) / step), z = Math.floor((P[A + 2] * c + P[B + 2] * a + P[C + 2] * b - lo[2]) / step)
        if (x >= 0 && z >= 0 && x < w && z < h) full[x + z * w] = 1
      }
  }
  for (const [a, b] of boxes) {
    if (a[1] > y1 || b[1] < y0) continue
    for (let z = Math.max(0, Math.floor((a[2] - lo[2]) / step)); z <= Math.min(h - 1, Math.floor((b[2] - lo[2]) / step)); z++) for (let x = Math.max(0, Math.floor((a[0] - lo[0]) / step)); x <= Math.min(w - 1, Math.floor((b[0] - lo[0]) / step)); x++) full[x + z * w] = 1
  }
  return new Floor(full, w, h, lo[0], lo[2], step, from)
}
