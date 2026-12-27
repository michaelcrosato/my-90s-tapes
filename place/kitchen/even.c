// Evens out light that has come by way of the walls: every spot takes the mean of the spots around it in the room (not in the flat picture, where a
// narrow strip has no neighbours), as long as they face the same way. A speck that is far brighter than everything near it counts only as much as its neighbours.
// gcc -O3 -march=native -ffast-math -shared -fPIC -fopenmp even.c -o even.so -lm
#include <math.h>
#include <stdlib.h>
#include <string.h>
typedef struct { float x, y, z, nx, ny, nz; } Spot;
// where every spot of the light map is. tri: 3 corners each of u, v, x, y, z, nx, ny, nz; out: size*size*7 (place, direction, how wide a spot is in the room; 0: nothing there)
void lay(const float *tri, int n, int size, float *out) {
  memset(out, 0, sizeof(float) * 7 * size * size);
  for (int pass = 0; pass < 2; pass++)      // first a little too much round the edges, then what is really covered on top of it
  for (int t = 0; t < n; t++) {
    const float *a = tri + t * 24, *b = a + 8, *c = a + 16;
    float ax = a[0] * size - 0.5f, ay = a[1] * size - 0.5f, bx = b[0] * size - 0.5f, by = b[1] * size - 0.5f, cx = c[0] * size - 0.5f, cy = c[1] * size - 0.5f, area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (fabsf(area) < 1e-9f) continue;
    float e1[3], e2[3], cr[3]; for (int k = 0; k < 3; k++) { e1[k] = b[2 + k] - a[2 + k]; e2[k] = c[2 + k] - a[2 + k]; }
    cr[0] = e1[1] * e2[2] - e1[2] * e2[1]; cr[1] = e1[2] * e2[0] - e1[0] * e2[2]; cr[2] = e1[0] * e2[1] - e1[1] * e2[0];
    float wide = sqrtf(sqrtf(cr[0] * cr[0] + cr[1] * cr[1] + cr[2] * cr[2]) / fabsf(area)), g = pass ? 0.0f : 0.75f;
    int x0 = (int)floorf(fminf(ax, fminf(bx, cx)) - g), x1 = (int)ceilf(fmaxf(ax, fmaxf(bx, cx)) + g), y0 = (int)floorf(fminf(ay, fminf(by, cy)) - g), y1 = (int)ceilf(fmaxf(ay, fmaxf(by, cy)) + g);
    if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0; if (x1 >= size) x1 = size - 1; if (y1 >= size) y1 = size - 1;
    float la = hypotf(cx - bx, cy - by) / fabsf(area), lb = hypotf(ax - cx, ay - cy) / fabsf(area), lc = hypotf(bx - ax, by - ay) / fabsf(area);
    for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) {
      float wb = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / area, wc = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / area, wa = 1 - wb - wc;
      if (wa < -g * la - 1e-5f || wb < -g * lb - 1e-5f || wc < -g * lc - 1e-5f) continue;
      float *o = out + 7 * ((long)y * size + x); if (!pass && o[6] > 0) continue;
      for (int k = 0; k < 6; k++) o[k] = a[2 + k] * wa + b[2 + k] * wb + c[2 + k] * wc;
      float l = sqrtf(o[3] * o[3] + o[4] * o[4] + o[5] * o[5]) + 1e-9f; o[3] /= l; o[4] /= l; o[5] /= l; o[6] = wide; } }
}
static void group(const float *at, float *rgb, int size, float from, float to, float R, float most) {
  long all = (long)size * size, n = 0; int *id = malloc(sizeof(int) * all);
  for (long i = 0; i < all; i++) if (at[i * 7 + 6] > from && at[i * 7 + 6] <= to) id[n++] = (int)i;
  if (!n) { free(id); return; }
  float lo[3] = {1e9, 1e9, 1e9}, hi[3] = {-1e9, -1e9, -1e9}; for (long k = 0; k < n; k++) for (int j = 0; j < 3; j++) { float v = at[(long)id[k] * 7 + j]; if (v < lo[j]) lo[j] = v; if (v > hi[j]) hi[j] = v; }
  int gx = (int)((hi[0] - lo[0]) / R) + 1, gy = (int)((hi[1] - lo[1]) / R) + 1, gz = (int)((hi[2] - lo[2]) / R) + 1; long cells = (long)gx * gy * gz; int *start = calloc(cells + 1, sizeof(int)), *cell = malloc(sizeof(int) * n);
  for (long k = 0; k < n; k++) { const float *p = at + (long)id[k] * 7; int cx = (int)((p[0] - lo[0]) / R), cy = (int)((p[1] - lo[1]) / R), cz = (int)((p[2] - lo[2]) / R); cell[k] = (cz * gy + cy) * gx + cx; start[cell[k] + 1]++; }
  for (long c = 0; c < cells; c++) start[c + 1] += start[c];
  int *fillat = malloc(sizeof(int) * cells); memcpy(fillat, start, sizeof(int) * cells); Spot *S = malloc(sizeof(Spot) * n); float *C = malloc(sizeof(float) * 4 * n), *cap = malloc(sizeof(float) * n), *mid = malloc(sizeof(float) * n), *res = malloc(sizeof(float) * 3 * n); int *who = malloc(sizeof(int) * n);
  for (long k = 0; k < n; k++) { int q = fillat[cell[k]]++; const float *p = at + (long)id[k] * 7; memcpy(S + q, p, sizeof(Spot)); const float *l = rgb + (long)id[k] * 3; C[q * 4] = l[0]; C[q * 4 + 1] = l[1]; C[q * 4 + 2] = l[2]; C[q * 4 + 3] = logf(l[0] * 0.3f + l[1] * 0.6f + l[2] * 0.1f + 1e-5f); who[q] = id[k]; }
  float s2 = 1.0f / (2 * (R / 2.1f) * (R / 2.1f));
  for (int pass = 0; pass < 2; pass++) {
    #pragma omp parallel for schedule(dynamic, 4096)
    for (long k = 0; k < n; k++) {
      Spot p = S[k]; int cx = (int)((p.x - lo[0]) / R), cy = (int)((p.y - lo[1]) / R), cz = (int)((p.z - lo[2]) / R); float W = 0, A = 0, r = 0, g = 0, b = 0;
      for (int z = cz - 1; z <= cz + 1; z++) for (int y = cy - 1; y <= cy + 1; y++) for (int x = cx - 1; x <= cx + 1; x++) {
        if (x < 0 || y < 0 || z < 0 || x >= gx || y >= gy || z >= gz) continue;
        long c = ((long)z * gy + y) * gx + x; int a0 = start[c], a1 = start[c + 1], step = 1 + (a1 - a0) / (pass ? 260 : 90);
        for (int q = a0; q < a1; q += step) {
          float dx = S[q].x - p.x, dy = S[q].y - p.y, dz = S[q].z - p.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > R * R) continue;
          float dn = S[q].nx * p.nx + S[q].ny * p.ny + S[q].nz * p.nz; if (dn < 0.7f) continue; dn = (dn - 0.7f) / 0.3f;
          // what lies in another plane, a step up or down, counts less, and so does what is a lot darker or brighter: there something stands on it
          float off = dx * p.nx + dy * p.ny + dz * p.nz, far = C[q * 4 + 3] - (pass ? mid[k] : C[k * 4 + 3]), w = expf(-d2 * s2 - off * off * 9e3f - far * far * (pass ? 1.1f : 0.6f)) * dn;
          W += w; if (!pass) A += w * C[q * 4 + 3];
          else { float L = expf(C[q * 4 + 3]), m = cap[q] < cap[k] ? cap[q] : cap[k], f = L > m ? m / L : 1.0f; f *= w; r += f * C[q * 4]; g += f * C[q * 4 + 1]; b += f * C[q * 4 + 2]; } } }
      if (!pass) { mid[k] = W > 1e-6f ? A / W : C[k * 4 + 3]; cap[k] = most * expf(mid[k]); }
      else if (W > 1e-6f) { res[k * 3] = r / W; res[k * 3 + 1] = g / W; res[k * 3 + 2] = b / W; } else memcpy(res + k * 3, C + k * 4, 12); } }
  for (long k = 0; k < n; k++) memcpy(rgb + (long)who[k] * 3, res + k * 3, 12);
  free(id); free(start); free(cell); free(fillat); free(S); free(C); free(cap); free(mid); free(res); free(who);
}
// at: from lay(); rgb: size*size*3, changed in place. Fine pictures take their mean over some three centimetres, coarse ones (walls, floor) over more
void even(const float *at, float *rgb, int size, float most) {
  group(at, rgb, size, 0, 0.0045f, 0.030f, most); group(at, rgb, size, 0.0045f, 0.009f, 0.050f, most); group(at, rgb, size, 0.009f, 1e9f, 0.10f, most);
  // and the edge outside of everything takes the colour of what it borders on
  long all = (long)size * size; unsigned char *in = malloc(all), *nx = malloc(all); for (long i = 0; i < all; i++) in[i] = at[i * 7 + 6] > 0;
  for (int k = 0; k < 6; k++) { memcpy(nx, in, all);
    for (int y = 1; y < size - 1; y++) for (int x = 1; x < size - 1; x++) { long i = (long)y * size + x; if (in[i]) continue; float s[3] = {0, 0, 0}; int c = 0; for (int j = -1; j <= 1; j++) for (int q = -1; q <= 1; q++) { long o = i + (long)j * size + q; if (in[o]) { for (int m = 0; m < 3; m++) s[m] += rgb[o * 3 + m]; c++; } } if (c) { for (int m = 0; m < 3; m++) rgb[i * 3 + m] = s[m] / c; nx[i] = 1; } }
    memcpy(in, nx, all); }
  free(in); free(nx);
}

// whose every spot is: id of the triangle's group, -1 where there is nothing
void whose(const float *tri, const int *id, int n, int size, int *out) {
  for (int i = 0; i < size * size; i++) out[i] = -1;
  for (int pass = 0; pass < 2; pass++)
  for (int t = 0; t < n; t++) {
    const float *a = tri + t * 24, *b = a + 8, *c = a + 16;
    float ax = a[0] * size - 0.5f, ay = a[1] * size - 0.5f, bx = b[0] * size - 0.5f, by = b[1] * size - 0.5f, cx = c[0] * size - 0.5f, cy = c[1] * size - 0.5f, area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (fabsf(area) < 1e-9f) continue;
    float g = pass ? 0.0f : 0.75f;
    int x0 = (int)floorf(fminf(ax, fminf(bx, cx)) - g), x1 = (int)ceilf(fmaxf(ax, fmaxf(bx, cx)) + g), y0 = (int)floorf(fminf(ay, fminf(by, cy)) - g), y1 = (int)ceilf(fmaxf(ay, fmaxf(by, cy)) + g);
    if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0; if (x1 >= size) x1 = size - 1; if (y1 >= size) y1 = size - 1;
    float la = sqrtf((cx - bx) * (cx - bx) + (cy - by) * (cy - by)), lb = sqrtf((ax - cx) * (ax - cx) + (ay - cy) * (ay - cy)), lc = sqrtf((bx - ax) * (bx - ax) + (by - ay) * (by - ay)), A = fabsf(area), s = area > 0 ? 1.0f : -1.0f;
    for (int y = y0; y <= y1; y++) for (int x = x0; x <= x1; x++) {
      float wa = s * ((cx - bx) * (y - by) - (cy - by) * (x - bx)), wb = s * ((ax - cx) * (y - cy) - (ay - cy) * (x - cx)), wc = s * ((bx - ax) * (y - ay) - (by - ay) * (x - ax));
      if (wa < -g * la - 1e-4f * A || wb < -g * lb - 1e-4f * A || wc < -g * lc - 1e-4f * A) continue;
      out[y * size + x] = id[t];
    }
  }
}
