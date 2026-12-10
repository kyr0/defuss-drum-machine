"""Project-local verifier policy. Agents MAY extend it; every gate executes it fail-closed."""

CONFIG = {
    "coverage_min": 60,
    "lint_command": None,          # None → `make lint` (uv run ruff check . | bunx oxlint --deny-warnings).
    "test_command": None,          # None → `make test`. Commands run in the repo root.
    "coverage_command": None,      # None → `make coverage`; output needs `TOTAL <n>%` or an `All files |…|` table.
    "integration_commands": [],    # [] → `make integration` if present.
    "e2e_commands": [],            # [] → `make e2e`: build + consume the publishable artifact.
    "e2e_paths": [],               # globs e2e depends on, e.g. ["web/*"]: e2e reruns only when one (or a build file) changed; [] → any code file.
    "timeout_s": 180,
    # `init` on a GitHub remote writes .github/workflows/verify.yml (uv/bun via their official setup actions) unless a
    # workflow already runs `make verify`, these commands or every verify verb. None → make setup, make verify.
    "ci": None,                    # None | False (no CI workflow) | ["make setup", "make ci"] (one step each)
    "layout": True,                # Makefile verbs + gitignored secrets, runtime state, dist/, caches and package folders.
    "strict": True,               # docs.pages, gitignore and package block; False makes them warnings (a project created before 0.6.0 has False).
    # dist/ is committed: README promises a prebuilt demo that runs without an install or a compiler, and `make build`
    # reproduces it byte for byte from src/ (VERIFIED: tsc output diffed against the shipped dist/, 2026-12-05).
    "gitignore_exempt": ["dist/"],
    "toolchain": True,             # new (sub)projects start on bun (JS/TS) / uv (Python): newly added npm/yarn/pnpm/poetry/pipenv/pdm/pip lockfiles fail.
    # Static check of every changed doc page (*.md|*.mdx|*.markdown); False disables it.
    # allow: {glob: characters a page may use as house style}, e.g. {"docs/de/*.md": "\u201e\u201c"} for German quotes.
    # phrases: extra slop regexes (any language), case-insensitive, flagged as findings.
    # html: globs of HTML pages that are prose (a project site, e.g. ["docs/*.html"]), checked in their text and
    # reader-facing attributes; other HTML files (templates, reports) are code.
    # HYPOTHESIS: most projects need no allow entry; add one only for a page whose house style needs a flagged character.
    # README.md covers the root and each package with a changed CLI|API; ARCH.md each package with changed production code
    # or deployment|schema files. A page covers the folders below it up to the next package manifest; tests, examples,
    # docs, config and data need none.
    "readme": {"exclude": []},     # folder globs exempt from README.md coverage; False drops it (the root still needs one)
    "arch": {"exclude": []},       # folder globs exempt from ARCH.md coverage; False drops it
    # Changed package.json: packageManager, description, license, author; new packages also type, linter, library build.
    # The human moved package management to bun on 2026-12-06 (packageManager, bun.lock). tsc still builds dist/ and
    # `make lint` lints: this package existed before VAE (AGENTS.md: an existing toolchain stays unless the human
    # approves migrating it). Until the repository has a first recorded revision the check cannot see that the package
    # is tracked and asks for the new-package linter and build, so those two are set to the tools the package has.
    "package": {"manager": "bun", "type": "module", "lint": None, "library_build": None},  # False disables
    # Optional for edit runs (references/EDIT.md): "guidelines" (textsorte, zielgruppe, kommunikationsziel, hausstil,
    # geschuetzte_begriffe: terms a replacement must keep) and "edit" (max_part_chars, heading_depth, attempts, the
    # budgets, tool_scope, trace, max_tokens_total); unset keys keep pro-edit's defaults.
    # AGENTS.md is the plugin's managed block, rewritten by `vae.py init`; its arrows are the plugin's notation.
    "prose": {"allow": {"AGENTS.md": "\u2192"}, "phrases": [], "html": []},
}

# Deterministic invariants only; no semantic guesses.
# kinds: command | file_exists | contains | regex | not_regex
# When none of these can express an invariant (it needs parsing, several files, a running program or project
# semantics), plan the check like a test: write .vae/checks/<id>.py (stdlib, exits non-zero and prints what to fix)
# and add {"id": "<id>", "kind": "command", "command": "python3 .vae/checks/<id>.py", "claim": "..."}.
# scope: "path" = one exact file; "glob" = every changed code file matching (fnmatch); "glob" + "docs": True = every
# changed doc page matching, e.g. {"id": "docs.arch.diagram", "kind": "contains", "path": "docs/ARCHITECTURE.md",
# "text": "```mermaid", "claim": "architecture page keeps its diagram"}.
RULES = [{
    "id": "tests.no-mocks",
    "kind": "not_regex",
    "glob": "*",
    # Every alternative contains an escape, so this file never matches its own pattern.
    "pattern": r"unittest\.mock|from\s+unittest\s+import\s+mock|MagicMock\(|mock\.patch|mocker\.|"
               r"jest\.(?:mock|fn|spyOn)\(|vi\.(?:mock|fn|spyOn)\(|sinon\.|gomock\.|mock\.Mock\b|Mockito\.|@Mock\s|mockk\(|"
               r"@Mock(?:ito)?Bean\b|new\s+Mock<|Mock\.Of<|Substitute\.For<|A\.Fake<|mockall:{2}|#\[automock\]",
    "claim": "tests exercise real subsystems, not mock frameworks",
}, {
    # VERIFIED: a bare `*.wav` ignore hid these from git while npm pack still shipped them, so a checkout lacked the
    # tapping fixtures and the demo's recorded example.
    "id": "fixtures.tracked",
    "kind": "command",
    "command": "git check-ignore --no-index demo/tap-example.wav tests/tapping/*.wav; test $? -eq 1",  # 1 = none ignored
    "claim": "the WAV fixtures and the demo example are not gitignored",
}, {
    # samples/TR909SET.TXT allows redistribution only of the complete, unchanged set with that notice: no file may be
    # changed, added or removed. The manifest was taken from the set as added on 2026-12-05.
    "id": "samples.unchanged",
    "kind": "command",
    "command": "cd samples && shasum -a 256 -c --quiet ../.vae/checks/samples.sha256 && test \"$(ls *.WAV | wc -l)\" -eq 160",
    "claim": "the 1995 909 sample set and its notice are complete and unchanged",
}, {
    # Decided by the human 2026-12-06: our own code, pages and UI never name the original model or its maker; upstream
    # (vendor/) keeps its names. Extended by the human 2026-12-10 to the 808. The check lists its exceptions (URLs,
    # upstream paths, third-party file names).
    "id": "names.neutral",
    "kind": "command",
    "command": "python3 .vae/checks/neutral_names.py",
    "claim": "the project's own files say DM-909/909 or DM-808/808, not the original model or maker name",
}]
