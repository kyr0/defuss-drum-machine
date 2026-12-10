#pragma once
// The pinned solver's non-ARM branch uses these six SSE2 operations. Map their
// lane-wise double semantics to Wasm, keeping the cross-platform sources intact.
#if !defined(__wasm__)
#error The dm808 SIMD adapter only applies to the Wasm target
#endif
#if defined(__wasm_simd128__)
#include <wasm_simd128.h>
using __m128d = v128_t;
inline __m128d _mm_loadu_pd(const double *p) { return wasm_v128_load(p); }
inline void _mm_storeu_pd(double *p, __m128d v) { wasm_v128_store(p, v); }
inline __m128d _mm_set1_pd(double x) { return wasm_f64x2_splat(x); }
inline __m128d _mm_add_pd(__m128d a, __m128d b) { return wasm_f64x2_add(a, b); }
inline __m128d _mm_sub_pd(__m128d a, __m128d b) { return wasm_f64x2_sub(a, b); }
inline __m128d _mm_mul_pd(__m128d a, __m128d b) { return wasm_f64x2_mul(a, b); }
#else
struct __m128d { double low, high; };
inline __m128d _mm_loadu_pd(const double *p) { return {p[0], p[1]}; }
inline void _mm_storeu_pd(double *p, __m128d v) { p[0] = v.low; p[1] = v.high; }
inline __m128d _mm_set1_pd(double x) { return {x, x}; }
inline __m128d _mm_add_pd(__m128d a, __m128d b) { return {a.low + b.low, a.high + b.high}; }
inline __m128d _mm_sub_pd(__m128d a, __m128d b) { return {a.low - b.low, a.high - b.high}; }
inline __m128d _mm_mul_pd(__m128d a, __m128d b) { return {a.low * b.low, a.high * b.high}; }
#endif
