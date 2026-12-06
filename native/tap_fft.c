// SPDX-License-Identifier: AGPL-3.0-only
// One causal FFT analyser per Wasm instance. Trigonometry is evaluated only at
// setup.
#define MAX_N 4096
#define MAX_HOP 384
#define BANDS 7
#define API(n) __attribute__((export_name(#n)))
__attribute__((import_module("env"), import_name("cos"))) double
host_cos(double);
__attribute__((import_module("env"), import_name("sin"))) double
host_sin(double);
static float input[MAX_HOP], ring[MAX_N], window[MAX_N], re[MAX_N], im[MAX_N];
static float tw_re[MAX_N / 2], tw_im[MAX_N / 2], out[BANDS + 6];
static unsigned short bitrev[MAX_N];
static int bin_band[MAX_N / 2 + 1], next_band[MAX_N / 2 + 1];
static float bin_weight[MAX_N / 2 + 1], next_weight[MAX_N / 2 + 1];
static int n, hop, head;
static float dc, dc_rate;
API(tap_input) float *tap_input(void) { return input; }
API(tap_output) float *tap_output(void) { return out; }
API(tap_init) int tap_init(int rate, int size, int step) {
  if (rate < 16000 || rate > 96000 || size < 256 || size > MAX_N ||
      (size & (size - 1)) || step < 4 || step > MAX_HOP)
    return 0;
  const double pi = 3.14159265358979323846;
  const int edges[] = {28, 65, 115, 200, 450, 1200, 3200, 10000};
  n = size;
  hop = step;
  head = 0;
  dc = 0;
  dc_rate = (float)(2 * pi * 18 / rate);
  int bits = 0;
  for (int k = n; k > 1; k >>= 1)
    ++bits;
  for (int i = 0; i < n; ++i) {
    int v = i, r = 0;
    for (int j = 0; j < bits; ++j) {
      r = (r << 1) | (v & 1);
      v >>= 1;
    }
    bitrev[i] = (unsigned short)r;
    ring[i] = 0;
    window[i] = (float)(.5 - .5 * host_cos(2 * pi * i / n));
    if (i < n / 2) {
      tw_re[i] = (float)host_cos(2 * pi * i / n);
      tw_im[i] = (float)-host_sin(2 * pi * i / n);
    }
  }
  for (int k = 0; k <= n / 2; ++k) {
    double width = (double)rate / n, a = (k - .5) * width, z = a + width;
    bin_band[k] = next_band[k] = -1;
    bin_weight[k] = next_weight[k] = 0;
    if (k == 0)
      continue;
    for (int b = 0; b < BANDS; ++b) {
      double lo = a > edges[b] ? a : edges[b],
             hi = z < edges[b + 1] ? z : edges[b + 1];
      if (hi <= lo)
        continue;
      float w = (float)((hi - lo) / width * 2.0 / (0.375 * n * n));
      if (bin_band[k] < 0) {
        bin_band[k] = b;
        bin_weight[k] = w;
      } else {
        next_band[k] = b;
        next_weight[k] = w;
      }
    }
  }
  return 1;
}
API(tap_frame) void tap_frame(void) {
  for (int j = 0; j < BANDS + 6; ++j)
    out[j] = 0;
  int counts[4] = {0, 0, 0, 0};
  for (int i = 0; i < hop; ++i) {
    float x = input[i];
    if (x > .985f || x < -.985f)
      ++out[BANDS + 4];
    dc += dc_rate * (x - dc);
    x -= dc;
    ring[head] = x;
    head = (head + 1) & (n - 1);
    int q = 4 * i / hop;
    ++counts[q];
    out[BANDS + q] += x * x;
    float a = x < 0 ? -x : x;
    if (a > out[BANDS + 5])
      out[BANDS + 5] = a;
  }
  for (int q = 0; q < 4; ++q)
    out[BANDS + q] /= counts[q];
  for (int i = 0; i < n; ++i) {
    int k = bitrev[i];
    re[k] = ring[(head + i) & (n - 1)] * window[i];
    im[k] = 0;
  }
  for (int size = 2; size <= n; size *= 2) {
    int h = size / 2, step = n / size;
    for (int first = 0; first < n; first += size)
      for (int j = 0; j < h; ++j) {
        int l = first + j, r = l + h, k = j * step;
        float a = tw_re[k] * re[r] - tw_im[k] * im[r],
              b = tw_re[k] * im[r] + tw_im[k] * re[r];
        re[r] = re[l] - a;
        im[r] = im[l] - b;
        re[l] += a;
        im[l] += b;
      }
  }
  for (int k = 1; k <= n / 2; ++k) {
    float v = re[k] * re[k] + im[k] * im[k];
    if (bin_band[k] >= 0)
      out[bin_band[k]] += bin_weight[k] * v;
    if (next_band[k] >= 0)
      out[next_band[k]] += next_weight[k] * v;
  }
}
