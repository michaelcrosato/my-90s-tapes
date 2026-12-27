// What light there is in the air: rays from many points of the room, and what they see is taken out of the finished light maps.
// gcc -O3 -march=native -ffast-math -shared -fPIC -fopenmp grid.c -o grid.so -lm
#include <math.h>
#include <stdlib.h>
#include <string.h>
#define CELL 0.1f
typedef struct { const float *v; int n, d[3]; float lo[3]; int *start, *list; } Set;
static void box(const float *t, const float *lo, const int *d, int *a, int *b) {
  for (int k = 0; k < 3; k++) { float u = fminf(t[k], fminf(t[3 + k], t[6 + k])), w = fmaxf(t[k], fmaxf(t[3 + k], t[6 + k])); a[k] = (int)floorf((u - lo[k]) / CELL); b[k] = (int)floorf((w - lo[k]) / CELL); if (a[k] < 0) a[k] = 0; if (b[k] >= d[k]) b[k] = d[k] - 1; }
}
static int crosses(const float *t, const float *lo, int x, int y, int z) {
  float e1[3], e2[3], n[3], c[3] = {lo[0] + (x + 0.5f) * CELL - t[0], lo[1] + (y + 0.5f) * CELL - t[1], lo[2] + (z + 0.5f) * CELL - t[2]}; for (int k = 0; k < 3; k++) { e1[k] = t[3 + k] - t[k]; e2[k] = t[6 + k] - t[k]; }
  n[0] = e1[1] * e2[2] - e1[2] * e2[1]; n[1] = e1[2] * e2[0] - e1[0] * e2[2]; n[2] = e1[0] * e2[1] - e1[1] * e2[0]; return fabsf(n[0] * c[0] + n[1] * c[1] + n[2] * c[2]) <= (fabsf(n[0]) + fabsf(n[1]) + fabsf(n[2])) * CELL * 0.51f;
}
Set *sort(const float *v, int n) {
  Set *s = calloc(1, sizeof(Set)); s->v = v; s->n = n; float hi[3] = {-1e9, -1e9, -1e9}; for (int k = 0; k < 3; k++) s->lo[k] = 1e9;
  for (long i = 0; i < (long)n * 3; i++) for (int k = 0; k < 3; k++) { float q = v[i * 3 + k]; if (q < s->lo[k]) s->lo[k] = q; if (q > hi[k]) hi[k] = q; }
  for (int k = 0; k < 3; k++) { s->lo[k] -= 0.01f; s->d[k] = (int)((hi[k] - s->lo[k]) / CELL) + 1; } long cells = (long)s->d[0] * s->d[1] * s->d[2]; s->start = calloc(cells + 1, sizeof(int)); int *at = 0;
  for (int pass = 0; pass < 2; pass++) {
    for (int t = 0; t < n; t++) { int a[3], b[3]; box(v + t * 9, s->lo, s->d, a, b); int many = (long)(b[0] - a[0] + 1) * (b[1] - a[1] + 1) * (b[2] - a[2] + 1) > 8;
      for (int z = a[2]; z <= b[2]; z++) for (int y = a[1]; y <= b[1]; y++) for (int x = a[0]; x <= b[0]; x++) { if (many && !crosses(v + t * 9, s->lo, x, y, z)) continue; long c = x + (long)s->d[0] * (y + (long)s->d[1] * z); if (pass) s->list[at[c]++] = t; else s->start[c + 1]++; } }
    if (!pass) { for (long c = 0; c < cells; c++) s->start[c + 1] += s->start[c]; s->list = malloc(sizeof(int) * (s->start[cells] + 1)); at = malloc(sizeof(int) * cells); memcpy(at, s->start, sizeof(int) * cells); } }
  free(at); return s;
}
// the first triangle a ray meets, -1 for none; u, v: where on it; back: seen from behind
static int hit(const Set *s, const float *o, const float *d, float max, float *T, float *U, float *V, int *back) {
  int c[3], st[3]; float nx[3], mo[3], best = max; int tri = -1;
  for (int k = 0; k < 3; k++) { float p = o[k] - s->lo[k]; c[k] = (int)floorf(p / CELL); if (c[k] < 0 || c[k] >= s->d[k]) return -1; st[k] = d[k] > 0 ? 1 : -1; mo[k] = fabsf(d[k]) > 1e-9f ? CELL / fabsf(d[k]) : 1e9f; nx[k] = fabsf(d[k]) > 1e-9f ? (d[k] > 0 ? (c[k] + 1) * CELL - p : p - c[k] * CELL) / fabsf(d[k]) : 1e9f; }
  for (;;) {
    long g = c[0] + (long)s->d[0] * (c[1] + (long)s->d[1] * c[2]);
    for (int q = s->start[g]; q < s->start[g + 1]; q++) {
      const float *t = s->v + (long)s->list[q] * 9; float a[3], b[3], p[3], w[3], r[3]; for (int k = 0; k < 3; k++) { a[k] = t[3 + k] - t[k]; b[k] = t[6 + k] - t[k]; w[k] = o[k] - t[k]; }
      p[0] = d[1] * b[2] - d[2] * b[1]; p[1] = d[2] * b[0] - d[0] * b[2]; p[2] = d[0] * b[1] - d[1] * b[0]; float det = a[0] * p[0] + a[1] * p[1] + a[2] * p[2]; if (fabsf(det) < 1e-12f) continue; float inv = 1 / det, u = (w[0] * p[0] + w[1] * p[1] + w[2] * p[2]) * inv; if (u < -1e-5f || u > 1.00001f) continue;
      r[0] = w[1] * a[2] - w[2] * a[1]; r[1] = w[2] * a[0] - w[0] * a[2]; r[2] = w[0] * a[1] - w[1] * a[0]; float v = (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) * inv; if (v < -1e-5f || u + v > 1.00001f) continue; float z = (b[0] * r[0] + b[1] * r[1] + b[2] * r[2]) * inv; if (z > 1e-4f && z < best) { best = z; tri = s->list[q]; *U = u; *V = v; *back = det < 0; } }
    int k = nx[0] < nx[1] ? (nx[0] < nx[2] ? 0 : 2) : (nx[1] < nx[2] ? 1 : 2); if (best <= nx[k] || nx[k] > max) break; c[k] += st[k]; if (c[k] < 0 || c[k] >= s->d[k]) break; nx[k] += mo[k]; }
  *T = best; return tri;
}
// P: np points; for every triangle its light map corners lm (6), texture corners uv (6), colour (3), page (-1: none), glow (3: shines by itself)
// maps: size*size*3; pages: npages*ps*ps*3, linear. lamp: nl points of light, each x y z, r g b (what falls on a square facing it, times distance squared), and which way it looks (0 0 0: every way)
// out: np*12: the sum from all sides, and how it leans towards y, z and x; seen: np: the share of rays that met a back
void air(Set *s, const float *P, int np, int rays, const float *lm, const float *uv, const float *col, const int *page, const float *glow, const float *map, int size, const float *pages, int ps, const float *lamp, int nl, float *out, float *seen) {
  #pragma omp parallel for schedule(dynamic, 8)
  for (int i = 0; i < np; i++) {
    const float *o = P + i * 3; double S[12] = {0}; int backs = 0;
    for (int j = 0; j < rays; j++) {
      float y = 1 - 2 * (j + 0.5f) / rays, r = sqrtf(1 - y * y), a = j * 2.39996323f + i * 0.7f, d[3] = {cosf(a) * r, y, sinf(a) * r}, T, U, V; int back = 0, t = hit(s, o, d, 30, &T, &U, &V, &back); if (t < 0) continue; backs += back;
      float W = 1 - U - V, L[3]; const float *g = glow + t * 3;
      if (g[0] + g[1] + g[2] > 0) { for (int k = 0; k < 3; k++) L[k] = g[k]; }
      else { const float *m = lm + t * 6; int x = (int)((m[0] * W + m[2] * U + m[4] * V) * size), z = (int)((m[1] * W + m[3] * U + m[5] * V) * size); if (x < 0) x = 0; if (z < 0) z = 0; if (x >= size) x = size - 1; if (z >= size) z = size - 1; const float *E = map + ((long)z * size + x) * 3; float A[3] = {col[t * 3], col[t * 3 + 1], col[t * 3 + 2]};
        if (page[t] >= 0) { const float *q = uv + t * 6; float u = q[0] * W + q[2] * U + q[4] * V, v = q[1] * W + q[3] * U + q[5] * V; u -= floorf(u); v -= floorf(v); int c = (int)(u * ps), e = (int)((1 - v) * ps); if (c >= ps) c = ps - 1; if (e >= ps) e = ps - 1; if (e < 0) e = 0; const float *q2 = pages + ((long)page[t] * ps * ps + (long)e * ps + c) * 3; for (int k = 0; k < 3; k++) A[k] *= q2[k]; }
        for (int k = 0; k < 3; k++) L[k] = A[k] * E[k]; }
      for (int k = 0; k < 3; k++) { S[k] += L[k]; S[3 + k] += 2 * L[k] * d[1]; S[6 + k] += 2 * L[k] * d[2]; S[9 + k] += 2 * L[k] * d[0]; } }
    for (int k = 0; k < 12; k++) S[k] /= rays;
    for (int l = 0; l < nl; l++) { const float *q = lamp + l * 9; float d[3] = {q[0] - o[0], q[1] - o[1], q[2] - o[2]}, D = sqrtf(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]) + 1e-6f, T, U, V; int b; for (int k = 0; k < 3; k++) d[k] /= D; float c = q[6] * q[6] + q[7] * q[7] + q[8] * q[8] > 0 ? fmaxf(0, -(d[0] * q[6] + d[1] * q[7] + d[2] * q[8])) : 1;
      if (c <= 0 || hit(s, o, d, D - 0.03f, &T, &U, &V, &b) >= 0) continue; for (int k = 0; k < 3; k++) { float I = q[3 + k] * c / fmaxf(D * D, 0.01f); S[k] += I / 4; S[3 + k] += I / 2 * d[1]; S[6 + k] += I / 2 * d[2]; S[9 + k] += I / 2 * d[0]; } }
    for (int k = 0; k < 12; k++) out[i * 12 + k] = (float)S[k]; seen[i] = backs / (float)rays; }
}
void drop(Set *s) { free(s->start); free(s->list); free(s); }
