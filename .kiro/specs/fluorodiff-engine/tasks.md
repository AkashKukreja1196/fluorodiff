# FluoroDiff Engine — Sequenced Implementation Tasks

## M0: Monorepo Scaffold & Kiro 2026 Surfaces
- [x] **T0.1:** Initialize `pnpm` workspace (`packages/core`, `packages/cli`, `packages/mcp`, `apps/web`) with verified MIT/Apache-2.0 dependency pins (`typescript@5.9.3`, `zod@4.6.7`, `parse-diff@0.14.0`, `fast-check@4.11.0`, `vitest@5.1.2`, `@modelcontextprotocol/sdk@1.32.2`).
- [x] **T0.2:** Commit live root `/.kiro/` tree (`specs/`, `steering/`, `hooks/`, `workflows/`, `agents/`, `powers/`, `settings/`) and validate all JSON/YAML/hash-chain invariants.

## M1: Core 4-Layer Engine (`@fluorodiff/core`)
- [x] **T1.1:** Implement Zod v4 schemas (`FullRepoAnalyzeInputSchema`, `FluoroReportSchema`, `ScopeWaiverRecordSchema`, `LAYER_META`) in `packages/core/src/schema/`.
- [x] **T1.2:** Implement single-pass `ts.Program` + virtual `CompilerHost`, unified diff index, 1-hop `ImportGraph`, and fail-closed `policyFilesModified` detector in `packages/core/src/compiler/`.
- [x] **T1.3:** Implement Layers 1–4 (`layer1-scope.ts`, `layer2-coverage.ts`, `layer3-taint.ts`, `layer4-bypass.ts`) and live browser AST repair (`ast-repair.ts` for `FD-L4-01`, `FD-L4-03`, `FD-L4-04`).
- [x] **T1.4:** Implement unit tests + all 5 `fast-check` PBT invariants (`seed: 20261126`) in `packages/core/test/`.

## M2: Real Demo Target, CLI & MCP Power (`@fluorodiff/cli`, `@fluorodiff/mcp`)
- [x] **T2.1:** Replace mock fixtures with 100% real-input scanning against a public green-CI TypeScript PR (`AkashKukreja1196/fluorodiff-demo-target#1`).
- [x] **T2.2:** Implement `@fluorodiff/cli` (`scan` with `--json` / `--format`, `preflight`, `verify-waivers`, `hook-pre-tool`, `hook-subagent-stop`, `repair-wrapper` with 4 defense-in-depth gates).
- [x] **T2.3:** Implement `@fluorodiff/mcp` stdio server exposing `scan_pr_fluorescence` and `elicit_scope_waiver` (MCP Elicitation Form Mode + SHA-256 hash-chained `.kiro/specs/waivers.jsonl`).

## M3: Ultraviolet Darkroom Web Workbench (`@fluorodiff/web`)
- [x] **T3.1:** Implement Sunlit → Ultraviolet Darkroom (`[B]`) UI with WCAG AAA tokens (`#B4BCCB` on `#07080D`, `10.3:1`), geometric gutter glyphs (`◆ ▲ ✕ ⊘`), `TaintAutopsyStrip`, and `prefers-reduced-motion` support.
- [x] **T3.2:** Wire Mode A (local `FluoroReport` JSON import + live in-browser AST repair) and Mode B (isolated Web Worker + edge-cached `/api/github/pr` proxy with graceful fallback).

## M4: Verification & Submission Readiness
- [x] **T4.1:** Run full workspace build & test suite (`pnpm -r build`, `pnpm -r test`), `validate-kiro-schemas.mjs`, and live CLI/workflow smoke tests.
- [ ] **T4.2:** Final pre-submission verification: zero secrets, zero GPL/LGPL deps, live deployment smoke check, and Devpost submission sign-off.
