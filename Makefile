# Developer interface (defuss-vae layout): the same verbs for humans, agents and CI; `make` lists them with usage.
# Toolchain: bun 1.4.3 manages packages (packageManager, bun.lock), Node 24 runs everything; `wasm` additionally needs WASI SDK 34 and Binaryen 134
# (`make toolchain` downloads the pinned, SHA-256-checked releases into .cache/toolchain/),
# the browser half of `e2e` needs uv (it fetches the pinned Python Playwright).
# Service: the static docs site (docs/, its engine copied into docs/lib/ by `make docs`). RUN = foreground command;
# stdout/stderr → var/log/$(NAME).*, pid → tmp/$(NAME).pid. The repository demo: `node scripts/serve.mjs`.
NAME ?= docs
RUN  ?= node scripts/serve.mjs docs
# Its own port: 4173, the server's default, is commonly taken by other local dev servers. Override with PORT=<n>.
PORT ?= 4909
export PORT
N    ?= 50
PLAYWRIGHT ?= 1.65.2
BROWSER_PYTHON ?= uv run --no-project --with playwright==$(PLAYWRIGHT) python
export RUN
# Config: KEY=value lines of the gitignored .env reach every recipe and the server (e.g. PORT, DM909_ROM_DIR).
-include .env
ENV_KEYS := $(shell sed -n 's/^\([A-Za-z_][A-Za-z0-9_]*\)=.*/\1/p' .env 2>/dev/null)
ifneq ($(ENV_KEYS),)
export $(ENV_KEYS)
endif
export PATH := $(PATH):$(HOME)/.local/bin
LOG   = var/log/$(NAME)
PID   = tmp/$(NAME).pid
ALIVE = [ -f $(PID) ] && kill -0 "$$(cat $(PID))" 2>/dev/null
# The locked compiler, never `npx tsc`: without node_modules npx would fetch the unrelated `tsc` package.
TSC   = node_modules/.bin/tsc
E2E   = tmp/e2e

.PHONY: help setup build docs toolchain vendor wasm native start stop restart status log metrics bench test coverage lint e2e verify
.DEFAULT_GOAL := help

help: ## list the verbs with their usage (default goal)
	@awk -F':.*## ' '/^[a-zA-Z0-9_ -]+:.*## /{printf "  %-12s %s\n", $$1, $$2}' $(firstword $(MAKEFILE_LIST))

setup: ## install exactly the locked dependencies (TypeScript) with bun
	bun install --frozen-lockfile

$(TSC): bun.lock
	@$(MAKE) --no-print-directory setup

build: $(TSC) ## compile src/*.ts to dist/ (committed: the prebuilt demo runs without a compiler)
	$(TSC) -p tsconfig.json
	node scripts/build-ui.mjs demo

# The site loads the package the way a consumer does, so docs/lib/ mirrors the package layout: dist/ beside engines/,
# and the demo helpers it reuses (score, WAV encoder, ROM reader, export worker) under demo/. The 1995
# 909 sample set goes along complete and unchanged with its notice, as TR909SET.TXT requires for redistribution, and
# the 116 CC0 808 reference recordings go along under samples/dm808/ with their README, dedication and metadata.
# licenses/ carries the notices the served binaries and bundles need: the Wasm runtimes', MIT defuss-morph and
# defuss-query in the panel bundles, the BSD CPU cores in both engines, and the AGPL.
DOCS_DEMO = score.js wav.js rom-files.js export-worker.js
docs: build ## compile both TSX panels and copy the engine, demo helpers and both sample sets into docs/lib/ (gitignored) so docs/ serves statically
	@rm -rf docs/lib && mkdir -p docs/lib/demo docs/lib/vendor docs/lib/samples
	@cp -R dist engines docs/lib/ && cp -R vendor/fflate docs/lib/vendor/
	@cd demo && cp $(DOCS_DEMO) ../docs/lib/demo/
	@cp samples/*.WAV samples/TR909SET.TXT docs/lib/samples/ && cp -R samples/dm808 docs/lib/samples/
	@mkdir -p docs/lib/licenses && cp vendor/runtime-licenses/* docs/lib/licenses/ && cp LICENSE docs/lib/licenses/AGPL-3.0.txt && \
	  cp vendor/lemus808/NOTICES.txt docs/lib/licenses/lemus808-notices.txt && cp vendor/lemus/tr909/core/upd7810/LICENSE docs/lib/licenses/upd7810.txt
	node scripts/build-ui.mjs docs
	@echo "docs/lib: $$(find docs/lib -type f | wc -l | tr -d ' ') files"

toolchain: ## download WASI SDK 34.0 and Binaryen version_134.a into .cache/toolchain/ (pinned SHA-256; once)
	@python3 scripts/toolchain.py

# Upstream keeps its names and layout; the port's changes are vendor/lemus-port.patch. `make vendor CHECK=1` only
# compares. Both need the network (GitHub).
vendor: ## re-create vendor/lemus/ from the pinned Lemus commit + vendor/lemus-port.patch (CHECK=1: compare only)
	python3 scripts/vendor.py $(if $(CHECK),--check)
	python3 scripts/vendor-808.py --check

wasm: toolchain ## rebuild engines/*.wasm from native/ + vendor/ (WASI_SDK_PATH, WASM_OPT override the pinned copy)
	python3 scripts/build.py simd scalar parallel dap && python3 scripts/build-tap.py
	python3 firmware/dm808/build.py && python3 scripts/build-808.py simd scalar dap

native: ## build the native C++ oracle and compare it with the Wasm output (envelope set on Linux GCC + glibc)
	python3 scripts/build.py native && python3 tests/native_parity.py
	python3 scripts/build-808.py native && python3 tests/native808_parity.py

# Own process group (setsid, else job control) so stop reaps children too; redirected stdio keeps agent shells from hanging.
start: docs ## serve docs/ statically, detached (PORT, default 4909): pid in tmp/, stdout|stderr appended to var/log/
	@mkdir -p var/log tmp
	@if $(ALIVE); then echo "running pid=$$(cat $(PID))"; exit 0; fi; \
	if command -v setsid >/dev/null 2>&1; then nohup setsid sh -c "$$RUN" >>$(LOG).stdout 2>>$(LOG).stderr </dev/null & \
	else set -m; nohup sh -c "$$RUN" >>$(LOG).stdout 2>>$(LOG).stderr </dev/null & set +m; fi; \
	echo $$! >$(PID); sleep 1; \
	if $(ALIVE); then echo "running pid=$$(cat $(PID)) $$(tail -n1 $(LOG).stdout)"; else echo "dead; see: make log"; exit 1; fi

stop: ## SIGTERM the server group, SIGKILL after 5 s
	@if $(ALIVE); then p=$$(cat $(PID)); kill -s TERM -- -$$p 2>/dev/null || kill -s TERM $$p; \
	i=0; while kill -0 $$p 2>/dev/null && [ $$i -lt 50 ]; do sleep 0.1; i=$$((i+1)); done; \
	kill -s KILL -- -$$p 2>/dev/null || true; fi; rm -f $(PID); echo stopped

restart: stop start ## stop, then start

# LSB codes (make prints them as Error N): 0 running, 1 dead with stale pid, 3 stopped.
status: ## running | dead (stale pid) | stopped, as LSB exit codes
	@if $(ALIVE); then echo "running pid=$$(cat $(PID))"; \
	elif [ -f $(PID) ]; then echo "dead pid=$$(cat $(PID)); see: make log"; exit 1; \
	else echo stopped; exit 3; fi

log: ## tail the server's stdout and stderr logs (N=50 lines)
	@for f in $(LOG).stdout $(LOG).stderr; do [ -f $$f ] && { echo "== $$f"; tail -n $(N) $$f; }; done; \
	ls $(LOG).* >/dev/null 2>&1 || echo "∅ no logs for $(NAME)"

metrics: ## bytes and SHA-256 of each shipped Wasm engine (compare VERIFICATION.md)
	@for f in engines/*.wasm; do printf '%9s  %s  %s\n' "$$(wc -c <$$f | tr -d ' ')" "$$(shasum -a 256 $$f | cut -d' ' -f1)" $$f; done

bench: build ## render 4 s of a dense score with each engine variant (JSON lines)
	node scripts/bench.mjs
	node tests/native808-bench.mjs

test: build ## Node suite against the fresh dist/ (DM909_ROM_DIR adds the original-firmware test)
	node --test tests/*.test.mjs
	python3 tests/disassemble808_test.py

# Measures dist/, the code users import. Modules only a browser loads (worker, worklet, capture) are not counted here;
# the browser half of e2e runs them.
coverage: build ## line coverage of dist/ under the Node suite: TOTAL <n>%
	@mkdir -p tmp
	@node --test --experimental-test-coverage --test-coverage-include='dist/**' \
	  --test-reporter=dot --test-reporter-destination=stdout \
	  --test-reporter=lcov --test-reporter-destination=tmp/lcov.info tests/*.test.mjs
	@awk -F: '/^LF:/{f+=$$2} /^LH:/{h+=$$2} END{if(!f) exit 1; printf "TOTAL %.2f%% (%d of %d dist/ lines)\n", 100*h/f, h, f}' tmp/lcov.info

lint: $(TSC) ## strict type-check of src/, syntax check of every own JS module (docs included) and Python script
	$(TSC) -p tsconfig.json --noEmit
	$(TSC) -p tsconfig.ui.json
	@for f in $$(find demo scripts tests docs -type f \( -name '*.js' -o -name '*.mjs' \) -not -path 'docs/vendor/*' -not -path 'docs/lib/*'); do \
	  node --check $$f || exit 1; done
	@python3 -c 'import ast, sys; [ast.parse(open(p, encoding="utf-8").read(), p) for p in sys.argv[1:]]' \
	  $$(find scripts tests -type f -name '*.py')

# The consumer sees only the packed tarball: bun pm pack → fresh project → bun add <tgz> → the installed package's
# exports, then its demo in Chromium: sequencer, live worklet vs offline PCM and WAV export (tests/browser.py), and the
# tap panel with a fake microphone (tests/tapping/browser.py). Then the built docs site, served statically
# (tests/docs/browser.py). Results land in output/e2e/.
e2e: docs ## pack + install in a clean consumer, render every engine, drive the demo and the docs site in Chromium
	@rm -rf $(E2E) output/e2e && mkdir -p $(E2E)/consumer output/e2e
	bun pm pack --quiet --destination $(E2E) >/dev/null
	cd $(E2E)/consumer && printf '{"private":true,"type":"module"}\n' >package.json && \
	  bun add --silent $$(ls ../defuss-drum-machine-*.tgz) defuss-audio-processors@0.2.1
	cp tests/e2e/consumer.mjs $(E2E)/consumer/ && node $(E2E)/consumer/consumer.mjs $(CURDIR)/output/e2e
	cd $(E2E)/consumer/node_modules/defuss-drum-machine && \
	  for t in tests/browser.py tests/tapping/browser.py; do \
	    $(BROWSER_PYTHON) $$t >>$(CURDIR)/output/e2e/browser.jsonl || \
	    { s=$$?; cat $(CURDIR)/output/e2e/browser.jsonl; echo "FAIL $$t"; exit $$s; }; \
	  done; cat $(CURDIR)/output/e2e/browser.jsonl
	$(BROWSER_PYTHON) tests/docs/browser.py $(CURDIR)/output/e2e
	$(BROWSER_PYTHON) tests/docs/dm808.py $(CURDIR)/output/e2e

# What CI runs; the gate runs the same verbs one by one. Fail-fast order: cheapest first.
verify: lint test coverage e2e ## lint, test, coverage, e2e
