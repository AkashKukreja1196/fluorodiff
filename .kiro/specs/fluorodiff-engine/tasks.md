# FluoroDiff Engine — Sequenced Implementation Tasks

## M0: Monorepo Scaffold & Kiro 2026 Surfaces
- [x] **T0.1:** Initialize `pnpm` workspace (`packages/core`, `packages/fixtures`, `packages/cli`, `packages/mcp`, `apps/web`) with verified MIT/Apache-2.0 dependency pins (`typescript@5.9.3`, `zod@4.6.7`, `parse-diff@0.14.0`, `fast-check@4.11.0`, `vitest@5.1.2`, `@modelcontextprotocol/sdk@1.32.2`).
- [x] **T0.2:** Commit live root `/.kiro/` tree (`specs/`, `steering/`, `hooks/`, `workflows/`, `agents/`, `powers/`, `settings/`) and validate all JSON/YAML/hash-chain invariants.

## M1: Core 4-Layer Engine (`@fluorodiff/core`)
- [ ] **T1.1:** Implement Zod v4 schemas (`FullRepoAnalyzeInputSchema`, `FluoroReportSchema`, `ScopeWaiverRecordSchema`, `LAYER_META`) in `packages/core/src/schema/`.
- [ ] **T1.2:** Implement single-pass `ts.Program` + virtual `CompilerHost`, unified diff index, 1-hop `ImportGraph`, and fail-closed `policyFilesModified` detector in `packages/core/src/compiler/`.
- [ ] **T1.3:** Implement Layers 1–4 (`layer1-scope.ts`, `layer2-coverage.ts`, `layer3-taint.ts`, `layer4-bypass.ts`) and live browser AST repair (`ast-repair.ts` for `FD-L4-01`, `FD-L4-03`, `FD-L4-04`).
- [ ] **T1.4:** Implement unit tests + all 5 `fast-check` PBT invariants (`seed: 20261126`) in `packages/core/test/`.

## M2: Fixtures, CLI & MCP Power (`@fluorodiff/fixtures`, `@fluorodiff/cli`, `@fluorodiff/mcp`)
- [ ] **T2.1:** Author 3 curated green-CI defect PR fixtures with Vitest v8 LCOV and hash-verified replay reports in `packages/fixtures/`.
- [ ] **T2.2:** Implement `@fluorodiff/cli` (`scan`, `preflight`, `verify-waivers`, `repair-wrapper` with 4 defense-in-depth gates).
- [ ] **T2.3:** Implement `@fluorodiff/mcp` stdio server exposing `scan_pr_fluorescence` and `elicit_scope_waiver` (MCP Elicitation Form Mode + SHA-256 hash-chained `.kiro/specs/waivers.jsonl`).

## M3: Ultraviolet Darkroom Web Workbench (`@fluorodiff/web`)
- [ ] **T3.1:** Implement Sunlit → Ultraviolet Darkroom (`[B]`) UI with WCAG AAA tokens (`#B4BCCB` on `#07080D`, `10.3:1`), geometric gutter glyphs (`◆ ▲ ✕ ⊘`), `TaintAutopsyStrip`, and `prefers-reduced-motion` support.
- [ ] **T3.2:** Wire Mode A (curated fixtures + live browser AST repair + local `FluoroReport` JSON import) and Mode B (isolated Web Worker + edge-cached `/api/github/pr` proxy with graceful fallback).

## M4: Verification, Offline Calibration & Submission
- [ ] **T4.1:** Run full test suite (`pnpm test`), `validate-kiro-schemas.mjs`, and offline StrykerJS Layer 2 calibration.
- [ ] **T4.2:** Verify zero secrets, zero GPL/LGPL deps, committed root `/.kiro/`, and build-verifier sign-off.
