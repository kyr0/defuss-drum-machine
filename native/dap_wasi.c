// SPDX-License-Identifier: AGPL-3.0-only
// Local definitions of the WASI functions the DAP builds' C++ runtime links (wasi-libc's __imported_* symbols), so the
// modules import nothing, as a defuss-audio-processors host requires: an empty environment, no preopened directory
// and no file (every descriptor is bad), a clock at 0, deterministic "random" bytes and a trap for exit. The engines
// read no file, environment variable or clock while they sound; these answer the C++ runtime's start-up and error paths.
// Why definitions rather than patching the imports out of the binary: the linker resolves a defined symbol before it
// would import it, so the build stays one compiler run and the functions keep their WASI meaning.
// VERIFIED: tests/dap.test.mjs finds no import in either DAP module.
#include <stdint.h>

#define BADF 8
#define NOSYS 52
#define WASI(name) __attribute__((visibility("hidden"))) int32_t __imported_wasi_snapshot_preview1_##name

WASI(environ_get)(int32_t environ, int32_t buffer) { (void)environ; (void)buffer; return 0; }
WASI(environ_sizes_get)(int32_t count, int32_t size) {
  *(int32_t *)(uintptr_t)count = 0;
  *(int32_t *)(uintptr_t)size = 0;
  return 0;
}
WASI(clock_time_get)(int32_t id, int64_t precision, int32_t time) {
  (void)id; (void)precision;
  *(int64_t *)(uintptr_t)time = 0;
  return 0;
}
WASI(fd_close)(int32_t fd) { (void)fd; return BADF; }
WASI(fd_fdstat_get)(int32_t fd, int32_t stat) { (void)fd; (void)stat; return BADF; }
WASI(fd_fdstat_set_flags)(int32_t fd, int32_t flags) { (void)fd; (void)flags; return BADF; }
WASI(fd_prestat_get)(int32_t fd, int32_t prestat) { (void)fd; (void)prestat; return BADF; }
WASI(fd_prestat_dir_name)(int32_t fd, int32_t path, int32_t len) { (void)fd; (void)path; (void)len; return BADF; }
WASI(fd_read)(int32_t fd, int32_t iovs, int32_t count, int32_t read) { (void)fd; (void)iovs; (void)count; (void)read; return BADF; }
WASI(fd_seek)(int32_t fd, int64_t offset, int32_t whence, int32_t at) { (void)fd; (void)offset; (void)whence; (void)at; return BADF; }
WASI(fd_write)(int32_t fd, int32_t iovs, int32_t count, int32_t written) { (void)fd; (void)iovs; (void)count; (void)written; return BADF; }
WASI(path_open)(int32_t fd, int32_t dirflags, int32_t path, int32_t len, int32_t oflags, int64_t base, int64_t inheriting,
                int32_t fdflags, int32_t opened) {
  (void)fd; (void)dirflags; (void)path; (void)len; (void)oflags; (void)base; (void)inheriting; (void)fdflags; (void)opened;
  return BADF;
}
WASI(random_get)(int32_t buffer, int32_t length) {
  static uint32_t s = 0x9e3779b9u;
  uint8_t *p = (uint8_t *)(uintptr_t)buffer;
  for (int32_t i = 0; i < length; i++) { s ^= s << 13; s ^= s >> 17; s ^= s << 5; p[i] = (uint8_t)s; }
  return 0;
}
__attribute__((visibility("hidden"), noreturn)) void __imported_wasi_snapshot_preview1_proc_exit(int32_t code) {
  (void)code;
  __builtin_trap();
}
