// The capture, drawn on the processor: used to judge takes and to find out which splats are ever seen.
// gcc -O3 -march=native -ffast-math -fopenmp -shared -fPIC -o splat.so splat.c -lm
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include <omp.h>
typedef struct { float x, y, a, ixx, ixy, iyy, r, g, b; short x0, x1, y0, y1; } S;
static int cmpf(const void *p, const void *q) { float a = ((const float *)p)[0], b = ((const float *)q)[0]; return (a > b) - (a < b); }
// W: row-major world-to-camera (x right, y down, z forward); focal in pixels; seen: per splat, the sum and the largest of what it adds to a pixel
int render(int n, const float *pos, const float *drift, const float *tm, const float *covT, const float *cov, const float *alpha, const float *rgb, const float *W, const float *eye, float focal, int w, int h, float t, float *out, float minA, float *seen) {
  float *key = malloc(sizeof(float) * 2 * n); S *s = malloc(sizeof(S) * n); int m = 0;
#pragma omp parallel for schedule(static, 4096)
  for (int i = 0; i < n; i++) {
    key[2 * i] = 1e30f; ((int *)key)[2 * i + 1] = i;
    float dt = t - tm[i], mg = expf(-0.5f * dt * dt / covT[i]); if (mg <= 0.05f) continue;
    float a = alpha[i] * mg; if (a < minA) continue;
    float p[3]; for (int k = 0; k < 3; k++) p[k] = pos[3 * i + k] + drift[3 * i + k] * dt - eye[k];
    float x = W[0] * p[0] + W[1] * p[1] + W[2] * p[2], y = W[3] * p[0] + W[4] * p[1] + W[5] * p[2], z = W[6] * p[0] + W[7] * p[1] + W[8] * p[2]; if (z < 0.05f) continue;
    float lx = 1.3f * w / (2 * focal), ly = 1.3f * h / (2 * focal), tx = fminf(lx, fmaxf(-lx, x / z)), ty = fminf(ly, fmaxf(-ly, y / z)), k = focal / z, u[3], v[3];
    for (int j = 0; j < 3; j++) { u[j] = k * (W[j] - tx * W[6 + j]); v[j] = k * (W[3 + j] - ty * W[6 + j]); }
    const float *c = cov + 6 * i; float cu[3] = { c[0] * u[0] + c[1] * u[1] + c[2] * u[2], c[1] * u[0] + c[3] * u[1] + c[4] * u[2], c[2] * u[0] + c[4] * u[1] + c[5] * u[2] }, cv[3] = { c[0] * v[0] + c[1] * v[1] + c[2] * v[2], c[1] * v[0] + c[3] * v[1] + c[4] * v[2], c[2] * v[0] + c[4] * v[1] + c[5] * v[2] };
    float A = u[0] * cu[0] + u[1] * cu[1] + u[2] * cu[2] + 0.3f, B = v[0] * cu[0] + v[1] * cu[1] + v[2] * cu[2], C = v[0] * cv[0] + v[1] * cv[1] + v[2] * cv[2] + 0.3f, det = A * C - B * B; if (det <= 0) continue;
    float X = focal * x / z + 0.5f * w, Y = focal * y / z + 0.5f * h, e = fminf(3.0f, sqrtf(fmaxf(0, 2 * logf(255 * a)))), ex = e * sqrtf(A), ey = e * sqrtf(C);
    int x0 = (int)floorf(X - ex), x1 = (int)ceilf(X + ex), y0 = (int)floorf(Y - ey), y1 = (int)ceilf(Y + ey); if (x1 < 0 || y1 < 0 || x0 >= w || y0 >= h) continue;
    S *q = s + i; q->x = X; q->y = Y; q->a = a; q->ixx = C / det; q->ixy = -B / det; q->iyy = A / det; q->r = rgb[3 * i]; q->g = rgb[3 * i + 1]; q->b = rgb[3 * i + 2];
    q->x0 = x0 < 0 ? 0 : x0; q->x1 = x1 >= w ? w - 1 : x1; q->y0 = y0 < 0 ? 0 : y0; q->y1 = y1 >= h ? h - 1 : y1; key[2 * i] = z;
  }
  for (int i = 0; i < n; i++) if (key[2 * i] < 1e29f) { key[2 * m] = key[2 * i]; ((int *)key)[2 * m + 1] = ((int *)key)[2 * i + 1]; m++; }
  qsort(key, m, 8, cmpf); float *T = malloc(sizeof(float) * w * h); for (int i = 0; i < w * h; i++) T[i] = 1; memset(out, 0, sizeof(float) * w * h * 4);
#pragma omp parallel
  {
    int id = omp_get_thread_num(), nt = omp_get_num_threads();
    for (int j = 0; j < m; j++) {
      int i = ((int *)key)[2 * j + 1]; const S *q = s + i; float sum = 0, big = 0;
      for (int y = q->y0; y <= q->y1; y++) {
        if ((y >> 3) % nt != id) continue; float dy = y + 0.5f - q->y;
        for (int x = q->x0; x <= q->x1; x++) {
          int o = y * w + x; if (T[o] < 0.004f) continue; float dx = x + 0.5f - q->x, e = q->ixx * dx * dx + 2 * q->ixy * dx * dy + q->iyy * dy * dy; if (e > 9) continue;
          float a = q->a * expf(-0.5f * e); if (a > 0.99f) a = 0.99f; if (a < 0.0039f) continue;
          float k = a * T[o]; out[4 * o] += k * q->r; out[4 * o + 1] += k * q->g; out[4 * o + 2] += k * q->b; out[4 * o + 3] += k * key[2 * j]; T[o] *= 1 - a; sum += k; if (k > big) big = k;
        }
      }
      if (seen && sum > 0) {
#pragma omp critical
        { seen[2 * i] += sum; if (big > seen[2 * i + 1]) seen[2 * i + 1] = big; }
      }
    }
  }
  free(key); free(s); free(T); return m;
}
