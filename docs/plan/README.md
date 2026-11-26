# FluoroDiff — Executive Master Plan

> **Project:** **FluoroDiff** — Deterministic 4-Layer Forensic PR Reviewer & Ultraviolet Darkroom Workbench for AI-Authored TypeScript  
> **Primary Track:** **Costume Contest** (`$5,000` Category · Targeting 1st Place Overall `$30,000`)  
> **Bonus Prize Stack:** **Best Kiro Crew App** (`$1,000` via separate same-account repo `fluorodiff-crew-exorcist`) · **Best Demo** (`$1,000`) · **Bonus Blog Prize** (`2,000` Kiro credits) · **Social Blitz Prize** (`3-mo Kiro Pro+`)  
> **Runtime & License Guarantee:** 100% Deterministic · `$0` GPU / `$0` Hosted LLM Inference · 100% OSI-Approved **MIT / Apache-2.0** Dependencies Only  
> **Hard Deadlines:** Kiro Credits Request **Dec 1, 2026 12:00 PM PT** · Final Devpost Lock **Dec 4, 2026 2:00 PM PT** · Live App Uptime Through **Jan 29, 2027 1:00 PM PT**

---

## 1. Master Plan Document Suite

This executive plan synthesizes and locks cross-module contracts across the 4 detailed architecture specifications:

| Plan | File | Scope & Ownership |
| :---: | :--- | :--- |
| **01** | [01-core-engine-and-4-layers.md](file:///Users/akash/Desktop/kiroween-hackathon/plan/fluorodiff/01-core-engine-and-4-layers.md) | `pnpm` monorepo boundaries, verified MIT/Apache-2.0 dependency pins, shared single-pass TS Compiler API engine (`FullRepoAnalyzeInput` + `FluoroReport`), Layers 1–4 algorithms/FP-FN bounds, 5 `fast-check` PBT invariants, offline StrykerJS Layer 2 calibration. |
| **02** | [02-kiro-surfaces-mcp-and-crew.md](file:///Users/akash/Desktop/kiroween-hackathon/plan/fluorodiff/02-kiro-surfaces-mcp-and-crew.md) | Committed root `/.kiro/` tree (live runtime specs + Spec It Safe, 4 modular steering docs, IDE on-save + CLI V3 `PreToolUse`/`SubagentStop` hooks, `.kiro/workflows/fluorodiff-pr-gate.yaml`), file-only `fluorodiff-exorcist` agent + 4-gate `repair-wrapper`, Kiro Power + MCP Server (`Agent Plugins 1.0.0` + Nov 24 MCP Elicitation Form Mode), and companion repo `fluorodiff-crew-exorcist`. |
| **03** | [03-web-workbench-and-ux.md](file:///Users/akash/Desktop/kiroween-hackathon/plan/fluorodiff/03-web-workbench-and-ux.md) | **Sunlit → Ultraviolet Darkroom (`[B]`)** WCAG AAA (`>=7:1`) design system, `prefers-reduced-motion`, non-color glyphs (`✕ ⊘ ▲ ◆`), priority stacking, linear `Source → Transform → Sink` autopsy strip, Mode A (3 zero-login fixtures, live in-browser AST repair, SHA-256 CLI replay, JSON import), Mode B (edge-cached GitHub proxy + isolated 15s/128MB Web Worker), `$0` Cloudflare Pages deploy & `/health`. |
| **04** | [04-demo-testing-and-submission.md](file:///Users/akash/Desktop/kiroween-hackathon/plan/fluorodiff/04-demo-testing-and-submission.md) | 5-tier Verification Matrix (Unit, 5 PBTs + real counterexample workflow, offline StrykerJS calibration, Playwright Desktop/Mobile + WCAG AAA E2E, Kiro Crew browser/eval review), `<2:45` public YouTube storyboard, Devpost 8-probe write-up + Honest Boundaries, Blog/Social Blitz plans, 12-point DQ/Compliance QA Checklist, and M0→M5 milestone gates. |

---

## 2. End-to-End System Architecture

Every FluoroDiff surface—CLI, Kiro Hooks, Workflow DAG, MCP Power, Web Mode A/B, and the companion Kiro Crew repository—consumes the **exact same single-pass TypeScript Compiler API engine** (`@fluorodiff/core`) and emits the **exact same canonical `FluoroReport` v1.0.0** Zod contract.

```mermaid
flowchart TB
    subgraph INPUTS["Untrusted & Repo Inputs"]
        DIFF["Unified Git Diff + TS/JS Files"]
        SPECS[".kiro/specs/ Live Runtime Contracts<br/>(fluorodiff-contract.json + EARS + waivers.jsonl)"]
        LCOV["Vitest v8 LCOV (Mode A / Local CI)"]
        GHPR["Public GitHub PR URL (Mode B)"]
    end

    subgraph CORE["@fluorodiff/core — Single-Pass TS Compiler API Engine"]
        S0["Stage 0: Zod Input Validation + parse-diff@0.14.0<br/>policyFilesModified Detector + Mode B Caps"]
        S1["Stage 1: Single ts.createProgram() Pass<br/>Mode A: Full TypeChecker | Mode B: Intra-PR Symbol Table<br/>+ 1-Hop Import Graph"]
        L1["Layer 1 (◆ Scope Bloat)<br/>.kiro/specs + 1-Hop + Waivers"]
        L2["Layer 2 (▲ Unasserted Cov)<br/>LCOV + 1-Hop Helpers + Weak Asserts"]
        L3["Layer 3 (✕ Unsafe Data Flow)<br/>Depth <= 3 Taint + Sanitizer Allowlist"]
        L4["Layer 4 (⊘ Silent Bypass)<br/>6-Rule Diff-Scoped TS AST"]
        S3["Stage 3: Priority Stack (L3 > L4 > L2 > L1)<br/>+ Canonical SHA-256 FluoroReport v1.0.0"]

        S0 --> S1
        S1 --> L1 & L2 & L3 & L4
        L1 & L2 & L3 & L4 --> S3
    end

    subgraph KIRO["Kiro 2026 Surfaces (Main Repo: fluorodiff)"]
        CLI["@fluorodiff/cli<br/>scan | preflight | verify-waivers | repair-wrapper"]
        HOOKS["Kiro Hooks<br/>IDE On-Save + CLI V3 PreToolUse (.kiro/ Tamper Guard)<br/>+ SubagentStop (Exit 2 Defect Bounce)"]
        WF["Kiro Workflow DAG<br/>.kiro/workflows/fluorodiff-pr-gate.yaml"]
        EXORCIST["Custom Agent: fluorodiff-exorcist<br/>File-Only, Zero Shell + 4-Gate Repair Wrapper"]
        MCP["@fluorodiff/mcp — Kiro Power (Agent Plugins 1.0.0)<br/>scan_pr_fluorescence + elicit_scope_waiver<br/>(Nov 24 MCP Elicitation Form Mode)"]
    end

    subgraph WEB["apps/web — Ultraviolet Darkroom Workbench ($0 Cloudflare Pages)"]
        PROXY["Edge Proxy: GET /api/github/pr<br/>Auth PAT + s-maxage=300 + <=25 Files + /health"]
        WORKER["Isolated Browser Web Worker (@fluorodiff/core/browser)<br/>15s Timeout | 128MB / 250k AST Cap | Zero eval/Test Exec"]
        UI["React + Vite Darkroom UI ([B] Toggle, WCAG AAA >=7:1)<br/>Mode A: 3 Fixtures + Live AST Repair + SHA-256 Replay + JSON Import<br/>Mode B: Live Static Scan + Explicit Layer Badges + Taint Strip"]
    end

    subgraph CREW["Companion Repo: fluorodiff-crew-exorcist (Same GitHub Account)"]
        COND["Kiro Crew Conductor Mode PR Patrol<br/>(100% Kiro Harness)"]
        WCONT["Dockerfile.worker (Pinned Node 22)<br/>Isolated Single-Pass fluorodiff-exorcist"]
        ECONT["Dockerfile.eval (Pinned Node 22 + tsx)<br/>--network=none --read-only, Zero Secrets<br/>Baked /opt/crew/evals/accept-eval.ts"]
        PUB["Host Branch Publisher<br/>fluorodiff/exorcise-pr-N-SHA (Draft Review PR Only)"]
    end

    DIFF --> S0
    SPECS --> S0
    LCOV --> S0
    GHPR --> PROXY --> WORKER
    WORKER -. "uses @fluorodiff/core/browser" .-> S0

    S3 --> CLI
    S3 --> MCP
    S3 --> UI
    CLI --> HOOKS
    CLI --> WF
    WF --> EXORCIST
    MCP -- "Human Form Approval" --> SPECS
    UI <--> WORKER

    COND --> WCONT --> ECONT -- "eval-verdict.json PASS" --> PUB
    WCONT -. "runs @fluorodiff/cli" .-> CLI
    ECONT -. "runs @fluorodiff/core" .-> S3
```

---

## 3. Cross-Module Contract Index

All 4 plans bind to these exact, verified cross-module contracts.

### 3.1 Canonical Core Schemas (`@fluorodiff/core/schema`)

| Contract | Source of Truth | Key Required Fields & Invariants | Consumers |
| :--- | :--- | :--- | :--- |
| **`FullRepoAnalyzeInput`** | `packages/core/src/schema/input.ts` | `mode: 'mode-a' \| 'mode-b'`, `diffText`, `files`, `specsDirFiles`, `lcovContent?`, `waivers`, **`policyFilesModified?: string[]`** (auto-derived from diff and unioned fail-closed if passed by hooks), `limits` (`maxFiles <= 25`, `maxTaintDepth <= 3`, `timeoutMs <= 15000`). | CLI, MCP, Web Worker, Crew `accept-eval.ts` |
| **`FluoroReport` (`1.0.0`)** | `packages/core/src/schema/report.ts` | `schemaVersion: '1.0.0'`, `mode`, `prIdentifier`, `diffSha256`, `reportHash` (canonical SHA-256), `policyAlert: { tampered, files, blockedByDefault }`, `layerAvailability: { L1..L4: { status, reason } }`, `summary: { totalBlocking, totalWaived, byLayer, filesAnalyzed }`, `findings: Finding[]`, `lineStacks: LineStackEntry[]`, `waivedAuditLog`. | CLI JSON output, MCP `scan_pr_fluorescence`, Web Mode A/B & JSON Import, Crew `accept-eval.ts` |
| **`ScopeWaiverRecord`** | `packages/core/src/schema/input.ts` + `.kiro/specs/waivers.jsonl` | `waiverId`, `fileGlob` / `files`, `reason` / `decisionRationale`, `approvedBy` / `reviewerHandle`, `approvedAt`, `expiresAt`, `diffSha256`, `elicitationSessionId`, plus SHA-256 hash chain (`prevHash`, `entryHash`) in `.kiro/specs/waivers.jsonl`. Never suppresses `policyAlert.tampered` or L2–L4. | Layer 1 Engine, MCP `elicit_scope_waiver`, `verify-waivers` CLI |
| **`TaintHop[]`** | `packages/core/src/schema/report.ts` | Linear, acyclic array length `2..5`: `[source, ...transforms(0..3), sink]`, each with `kind`, `file`, `line`, `column`, `symbol`, `snippet`, `depth <= 3`. | Layer 3 Engine, `TaintAutopsyStrip.tsx` |
| **`eval-verdict.json`** | `fluorodiff-crew-exorcist/evals/accept-eval.ts` | `schemaVersion: '1.0.0'`, `verdict: 'PASS' \| 'FAIL'`, `beforeBlockingCount`, `afterBlockingCount`, `checks: { symlinkHygiene, allowlistDiff, secretScan, kiroDirUntouched, zeroBlockingFindings }`, `patchSha256`. | Crew Host Branch Publisher, Web Mode A CLI/Crew Replay Badge |

### 3.2 Layer Glyphs, Deterministic Priority Stack & WCAG AAA Tokens

Identical across Core Engine (`LAYER_META`), Steering (`.kiro/steering/design-system.md`), Web UI (`tokens.css`), and Playwright E2E assertions:

| Priority | Layer | Glyph | Name | UV Foreground / Background | Verified UV Contrast | Mode A | Mode B (Public PR) |
| :---: | :---: | :---: | :--- | :---: | :---: | :---: | :--- |
| **1 (Highest)** | **L3** | `✕` | Unsafe Data Flow | `#FF8AD4` / `#21101C` | **8.4:1** (AAA) | Full TypeChecker (`depth <= 3`) | Syntactic + Intra-PR Symbol Table (`degraded` badge) |
| **2** | **L4** | `⊘` | Silent Failure & Bypass | `#FFD166` / `#1F180A` | **11.6:1** (AAA) | 6-Rule TS AST + Live Browser Repair | 6-Rule TS AST (`active`) |
| **3** | **L2** | `▲` | Unasserted Coverage | `#5CE1E6` / `#0A1D21` | **11.1:1** (AAA) | Vitest v8 LCOV + 1-Hop Helpers + Weak Asserts | `unavailable` (`LOCAL ONLY · Drop FluoroReport.json`) |
| **4 (Lowest)** | **L1** | `◆` | Out-of-Scope Bloat | `#B8FF57` / `#131F0A` | **13.5:1** (AAA) | `.kiro/specs/` + 1-Hop Imports + MCP Waivers | `active` if `.kiro/specs/` exists, else `unavailable` |

- **Monochrome UV Base:** Canvas `#07080D`, desaturated code `#B4BCCB` (**10.3:1** AAA), muted metadata `#97A2B6` (**7.6:1** AAA).
- **Multi-Layer Collision Rule:** `L3 (1) > L4 (2) > L2 (3) > L1 (4)`, tie-broken by `ruleId` then `id`; gutter displays primary glyph + `+{k-1}` stack badge.

### 3.3 MCP Tools, Kiro CLI V3 Flags & Exit Codes

- **MCP Tools (`@fluorodiff/mcp`, Agent Plugins 1.0.0):**
  1. `scan_pr_fluorescence` — invokes `@fluorodiff/core` single-pass scan and returns `FluoroReport` v1.0.0.
  2. `elicit_scope_waiver` — invokes Nov 24 **MCP Elicitation Form Mode** (`server.elicitInput({ mode: "form", ... })`); writes SHA-256 hash-chained waiver to `.kiro/specs/waivers.jsonl` only on human approval; fails closed (`status: "unsupported-client"`) if host lacks Elicitation support.
- **Kiro CLI V3 Guardrail:**
  - **Allowed:** `kiro-cli chat --no-interactive --agent fluorodiff-exorcist` (prompt via `stdin`), `kiro-cli workflow run .kiro/workflows/fluorodiff-pr-gate.yaml`.
  - **Forbidden (Non-Existent Flags):** `--headless`, `--auto-approve`, `--no-shell`, `--max-turns`, `--json-output`, `--yolo`. Zero-shell permissions live strictly in `.kiro/agents/fluorodiff-exorcist.json`.
- **Canonical Exit Codes:**
  - `fluorodiff scan`: `0` (clean / waived only), `1` (blocking L1–L4 findings), `2` (`policyAlert.tampered === true`), `3` (invalid input / internal error).
  - Kiro CLI V3 Hooks (`PreToolUse`, `SubagentStop`): `0` (allow), `2` (block & bounce diagnostics back to agent; `SubagentStop` capped at `FLUORODIFF_BOUNCE_COUNT <= 2`).
  - `fluorodiff repair-wrapper`: `10` (symlink escape), `11` (`ALLOWLIST_VIOLATION`), `12` (`SECRET_PATTERN_DETECTED`).
  - Crew `accept-eval.ts`: `0` (`verdict === "PASS"`), `1` (fail-closed on any check).

### 3.4 Verified OSI Dependency Pins & Runtime Compatibility

- **Runtime:** `engines.node >= 22.0.0` (compatible with local Node 26 dev and pinned `node:22.14.0-alpine` Crew Docker images; `globalThis.crypto.subtle` is native in Node 22+, Node 26, and Web Workers).
- **Locked Versions (100% MIT / Apache-2.0):** `typescript@5.9.3` (Apache-2.0), `zod@4.6.7` (MIT), `@modelcontextprotocol/sdk@1.32.2` (MIT, peer `zod: "^3.25 || ^4.0"`), `@cfworker/json-schema@4.1.1` (MIT), `parse-diff@0.14.0` (MIT — **never** install non-existent `@types/parse-diff`), `picomatch@4.0.7` (MIT), `js-yaml@4.1.0` (MIT), `commander@15.1.0` (MIT), `fast-check@4.11.0` (MIT), `vitest@5.1.2` + `@vitest/coverage-v8@5.1.2` (MIT), `@stryker-mutator/{core,vitest-runner}@10.1.1` (Apache-2.0).

### 3.5 Cross-Plan Reconciliation Notes (Authoritative Resolutions)

During synthesis, four minor cross-document naming/schema deltas were identified across Plans 01–04 and are locked here as authoritative for M0–M5 implementation:

1. **Workspace Package Paths:** Canonical layout is `packages/core` (`@fluorodiff/core`), `packages/cli` (`@fluorodiff/cli`), `packages/mcp` (`@fluorodiff/mcp`), `packages/fixtures` (`@fluorodiff/fixtures`), and `apps/web` (`@fluorodiff/web`). Plan 04 references to `packages/engine` and `packages/mcp-server` map to `packages/core` and `packages/mcp`; Plan 01 reference to `packages/web` maps to `apps/web`.
2. **Single `FluoroReport` Schema Source of Truth:** `packages/mcp` MUST import `FluoroReportSchema` directly from `@fluorodiff/core/schema` (Plan 01: `mode: 'mode-a' | 'mode-b'`, `file`/`line`/`endLine`, `summary.totalBlocking`/`totalWaived`, `taintTrace: TaintHop[]`) rather than duplicating the abridged draft schema shown in Plan 02 §7.2 (`filePath`/`startLine`, `blockingCount`, object `taintTrace`).
3. **Live Browser AST Repair Rule Coverage:** `@fluorodiff/core/browser` `applyBrowserAstRepair` MUST support all 3 Mode A browser-repairable Layer 4 rules referenced across Plans 01 & 03: `FD-L4-01` (Swallowed Catch), `FD-L4-04` (`@ts-ignore`/`@ts-nocheck`), and `FD-L4-03` (`it.skip`/`test.skip` un-skip for Fixture 2 `auth-webhook-pr-209`).
4. **StrykerJS Calibration Thresholds:** Use the stricter gate from Plan 04 (**Precision `>= 0.90`**, **Recall `>= 0.85`**, **0 false positives** on 1-hop assertion helpers) which strictly satisfies Plan 01's floor (`>= 0.85` / `>= 0.80`).

---

## 4. Complete Repository Trees

### 4.1 Primary Repository: `fluorodiff` (Public GitHub, MIT License)

```text
fluorodiff/
├── .gitignore                                 # NEVER ignores .kiro/ or .kiro/*
├── LICENSE                                    # MIT License (visible in GitHub About)
├── README.md                                  # Quickstart, architecture, live URL, honest boundaries
├── package.json                               # Root pnpm scripts (test:unit, test:pbt, calibrate:layer2, test:e2e, licenses:check)
├── pnpm-workspace.yaml                        # packages: ["packages/*", "apps/*"]
├── tsconfig.base.json
├── vitest.config.ts
├── stryker.config.mjs
├── .github/
│   └── workflows/
│       ├── ci.yml                             # Lint, typecheck, unit, 5 PBTs, Playwright E2E, gitleaks, license check
│       └── uptime-ping.yml                    # 6h cron polling GET /health through Jan 29, 2027
├── .kiro/                                     # COMMITTED AT ROOT (Live Runtime + Kiro 2026 Surfaces)
│   ├── specs/
│   │   ├── fluorodiff-contract.json           # LIVE Layer 1 scope + Layer 3 taint contract
│   │   ├── waivers.jsonl                      # Append-only SHA-256 hash-chained MCP Elicitation waivers
│   │   ├── fluorodiff-core/
│   │   │   ├── requirements.md                # EARS requirements + 5 PBT specs
│   │   │   ├── design.md
│   │   │   ├── tasks.md
│   │   │   └── security-spec.md               # "Spec It Safe" threat model (SEC-01..SEC-05)
│   │   ├── web-darkroom/{requirements.md,design.md,tasks.md}
│   │   └── kiro-surfaces/{requirements.md,design.md,tasks.md}
│   ├── steering/
│   │   ├── compiler-taint-precision.md
│   │   ├── design-system.md
│   │   ├── anti-spec-gaming.md
│   │   └── kiro-surface-hygiene.md
│   ├── hooks/
│   │   ├── on-save-schema-validate.kiro.hook  # IDE on-save contract & WCAG token validation
│   │   ├── cli-hooks.json                     # Kiro CLI V3 PreToolUse + SubagentStop registry
│   │   └── scripts/
│   │       ├── pre-tool-tamper-guard.mjs      # Blocks writes/shell targeting /.kiro/** or .git/** (exit 2)
│   │       ├── subagent-stop-bounce.mjs       # Runs 4-layer scan; exits 2 to bounce defects (max 2)
│   │       └── validate-kiro-schemas.mjs
│   ├── workflows/
│   │   └── fluorodiff-pr-gate.yaml            # Executable Kiro CLI headless fresh-context DAG
│   ├── agents/
│   │   └── fluorodiff-exorcist.json           # File-only (fs_read/fs_write), zero-shell repair agent
│   ├── powers/
│   │   └── fluorodiff/
│   │       ├── POWER.md                       # Dynamic keyword-activated Kiro Power manual
│   │       ├── plugin.json                    # Agent Plugins 1.0.0 manifest
│   │       └── mcp.json                       # Stdio MCP config (zero hardcoded secrets)
│   └── settings/
│       └── mcp.json
├── packages/
│   ├── core/                                  # @fluorodiff/core (exports: ".", "./browser", "./schema")
│   │   ├── src/
│   │   │   ├── index.ts                       # Node entry (analyzeFullRepo)
│   │   │   ├── browser.ts                     # Zero node:* entry (analyzeStaticPr, applyBrowserAstRepair)
│   │   │   ├── hash.ts                        # Canonical SHA-256 via globalThis.crypto.subtle
│   │   │   ├── schema/{input.ts,report.ts,tokens.ts}
│   │   │   ├── compiler/{program.ts,diff.ts,imports.ts,policy.ts}
│   │   │   ├── layers/{layer1-scope.ts,layer2-coverage.ts,layer3-taint.ts,layer4-bypass.ts}
│   │   │   └── repair/ast-repair.ts           # Deterministic TS AST fixes (FD-L4-01, FD-L4-03, FD-L4-04)
│   │   └── test/
│   │       ├── layers.unit.test.ts
│   │       ├── pbt.invariants.test.ts         # 5 fast-check invariants
│   │       ├── pbt.regressions.test.ts        # Pinned real shrunk counterexample(s)
│   │       └── calibration/stryker-calibrate.ts
│   ├── cli/                                   # @fluorodiff/cli
│   │   └── src/{index.ts,scan.ts,preflight.ts,verify-waivers.ts,repair-wrapper.ts}
│   ├── mcp/                                   # @fluorodiff/mcp (Agent Plugins 1.0.0 + Elicitation)
│   │   └── src/{index.ts,tools.ts,waiver-chain.ts}
│   └── fixtures/                              # @fluorodiff/fixtures (3 curated PRs + LCOV + SHA-256 CLI replays)
├── apps/
│   └── web/                                   # @fluorodiff/web (React + Vite + Cloudflare Pages)
│       ├── public/
│       │   ├── _headers                       # Strict CSP (no unsafe-eval) + security headers
│       │   └── fixtures/{checkout-mcp-pr-418,auth-webhook-pr-209,scope-waiver-pr-512}.bundle.json
│       ├── functions/
│       │   ├── health.ts                      # GET /health (inferenceCostUsd: 0)
│       │   └── api/github/pr.ts               # GET /api/github/pr (auth PAT, s-maxage=300, <=25 files)
│       ├── src/
│       │   ├── styles/{tokens.css,darkroom.css}
│       │   ├── components/{TopForensicBar,LayerCapabilityStrip,FileTreeRail,UnifiedDiffViewport,TaintAutopsyStrip,AutopsyDrawer,CliReplayVerifier,ImportReportModal}.tsx
│       │   ├── workers/{fluoro-scan.worker.ts,workerClient.ts}
│       │   └── state/workbenchStore.ts
│       └── tests/
│           ├── e2e/{uv-darkroom-a11y.spec.ts,live-ast-repair.spec.ts,mode-b-guardrails.spec.ts}
│           └── unit/priorityStacking.test.ts
├── benchmarks/
│   └── layer2-calibration/                    # 20-module labeled corpus + offline calibration-report.json
└── docs/
    └── pbt-counterexamples.md                 # Real shrunk fast-check counterexample + seed + fix commit
```

### 4.2 Companion Repository: `fluorodiff-crew-exorcist` (Separate Public GitHub Repo, Same Account, MIT)

```text
fluorodiff-crew-exorcist/
├── LICENSE                                    # MIT License (visible in GitHub About)
├── README.md                                  # Conductor Mode architecture, safety model & setup
├── package.json
├── .kiro/                                     # Committed at root (100% Kiro-native harness)
│   ├── specs/crew-exorcist/{requirements.md,design.md,tasks.md}
│   ├── steering/crew-safety-boundaries.md
│   └── workflows/crew-pr-patrol.yaml
├── crew/
│   ├── crew.yaml                              # Conductor Mode PR patrol (green-CI TS/JS PRs, single-pass)
│   └── policies/approval-rules.json           # Never push to main; draft stacked PR on review branch only
├── docker/
│   ├── Dockerfile.worker                      # Pinned node:22.14.0-alpine + Kiro CLI + read-only exorcist.json
│   └── Dockerfile.eval                        # Pinned node:22.14.0-alpine + tsx + read-only /opt/crew/evals/accept-eval.ts
├── evals/
│   ├── package.json                           # Pinned tsx + @fluorodiff/core offline deps
│   └── accept-eval.ts                         # Secret-free --network=none --read-only evaluator -> eval-verdict.json
└── src/
    ├── conductor-dispatch.ts                  # Patrol -> isolated worker -> offline eval -> publisher
    └── branch-publisher.ts                    # Host-side publisher -> fluorodiff/exorcise-pr-<PR>-<SHA>
```

---

## 5. Step-by-Step Milestone Execution Roadmap (M0 → M5)

Execution is strictly **exit-criteria-gated**. Advance only when every gate of the current milestone passes.

```mermaid
flowchart LR
    M0["M0: Scaffolding, Specs & Credits"] --> M1["M1: 4-Layer Engine, 5 PBTs & Stryker Calibration"]
    M1 --> M2["M2: Kiro Hooks, Workflow DAG, Exorcist & MCP Power"]
    M1 --> M3["M3: Web Darkroom Mode A & Mode B"]
    M2 --> M4["M4: Companion Crew Repo (fluorodiff-crew-exorcist)"]
    M3 --> M5["M5: E2E QA, $0 Deploy, <2:45 Demo & Devpost Submit"]
    M4 --> M5
```

| Milestone | Key Deliverables | Hard Exit Criteria (Stop-Ship Gates) |
| :---: | :--- | :--- |
| **M0** | Monorepo scaffold (`packages/{core,cli,mcp,fixtures}`, `apps/web`), MIT `LICENSE`, root `/.kiro/` specs + steering, Kiro 4,000 credits requested (**by Dec 1 12:00 PM PT**). | `git ls-files .kiro` populated; `grep "\.kiro" .gitignore` empty; `pnpm install && pnpm typecheck && pnpm lint` green; MIT badge visible on GitHub About. |
| **M1** | `@fluorodiff/core` single-pass TS Compiler API engine (Layers 1–4, `policyFilesModified`, L2 1-hop helper tracing + weak assertions, L3 depth-<=3 taint + Mode B symbol-table fallback, L4 6 AST rules + live browser repair), `@fluorodiff/cli`, 5 `fast-check` PBTs, offline StrykerJS calibration. | `pnpm test:unit` `>=90%` branch coverage on `packages/core`; `pnpm test:pbt` 100% pass + real shrunk counterexample logged in `docs/pbt-counterexamples.md`; `pnpm calibrate:layer2` Precision `>=0.90`, Recall `>=0.85`, 0 FPs on 1-hop helpers. |
| **M2** | IDE on-save hook, CLI V3 `PreToolUse` tamper guard + `SubagentStop` bounce hook, `.kiro/workflows/fluorodiff-pr-gate.yaml`, file-only `fluorodiff-exorcist` + 4-gate `repair-wrapper`, `@fluorodiff/mcp` (`scan_pr_fluorescence` + Nov 24 MCP Elicitation `elicit_scope_waiver`) + Kiro Power bundle. | Hook tests prove `.kiro/` write block (`exit 2`) & defect bounce; `elicit_scope_waiver` writes verified SHA-256 hash-chained record; workflow DAG runs headless end-to-end; `gitleaks detect` reports 0 secrets. |
| **M3** | `apps/web` Sunlit → UV Darkroom (`[B]`, WCAG AAA `>=7:1`, `prefers-reduced-motion`), 3 Mode A fixtures + live in-browser AST repair + SHA-256 CLI replay + local JSON import, Mode B edge proxy (`<=25` files, `s-maxage=300`, `503` fallback) + isolated Web Worker (`15s` / `128MB` / `250k` AST cap) + `/health`. | `pnpm test:e2e` 100% pass on Desktop (`1440×900`) & Mobile (`390×844`); `@axe-core/playwright` + luminance audit verifies `>=7.0:1` across all 4 UV layers; live AST repair clears `⊘` fluorescence; Mode B handles real PR + mocked `429`. |
| **M4** | Separate public GitHub repo `fluorodiff-crew-exorcist` (same account, MIT, 100% Kiro harness): Conductor patrol, pinned `Dockerfile.worker`, pinned `Dockerfile.eval` (`tsx` + read-only `/opt/crew/evals/accept-eval.ts`), `--network=none` `accept_eval`, dedicated review branch publisher. | Seeded PR repaired in single pass (0 shell tools), `accept_eval` exits `0` under `--network=none --read-only` with 0 secrets, review branch published, Crew `FluoroReport.json` renders in Web Workbench with 0 console errors. |
| **M5** | Cloudflare Pages `$0` production deploy (PAT expiry `>= Feb 28, 2027`, 6h `/health` cron), live-URL E2E re-run, `<2:45` public YouTube demo video, **Kiroween 2026** Blog Post, `#KiroweenHackathon26` Social Blitz, Devpost submission (Costume Contest + Best Kiro Crew App + bonuses). | All 12 items in Plan 04 §3.6 Compliance QA Checklist `[x]` verified in incognito; live URL, both repos, YouTube `<2:45` public video, blog & social posts return `200 OK`; submitted before **Dec 4, 2026 2:00 PM PT**. |

---

## 6. Quick-Start Scaffolding Checklist (M0 Bootstrap)

Run in order to stand up a clean, compliant M0 workspace with zero dependency traps:

- [ ] **1. Request Kiro Credits & Create Both Public GitHub Repos (Same Account):**
  - Request 4,000 Kiro credits before **Dec 1, 2026 12:00 PM PT** (Didit ID name = exact Devpost name).
  - Create public GitHub repos `fluorodiff` and `fluorodiff-crew-exorcist` under the exact same GitHub account, both initialized with an **MIT `LICENSE`** (confirm `MIT license` appears in GitHub About).
- [ ] **2. Initialize `fluorodiff` Workspace & Guard `.gitignore`:**
  - Create `pnpm-workspace.yaml` with `packages: ["packages/*", "apps/*"]`.
  - Add `.gitignore` covering `node_modules`, `dist`, `.fluorodiff-work`, `coverage` — and verify `grep -n "\.kiro" .gitignore` returns **zero matches**.
- [ ] **3. Pin Verified OSI Dependencies (Zero Traps):**
  - Install exact verified pins from Plan 01 §1.3 (`typescript@5.9.3`, `zod@4.6.7`, `@modelcontextprotocol/sdk@1.32.2`, `@cfworker/json-schema@4.1.1`, `parse-diff@0.14.0`, `picomatch@4.0.7`, `js-yaml@4.1.0`, `commander@15.1.0`, `fast-check@4.11.0`, `vitest@5.1.2`, `@vitest/coverage-v8@5.1.2`, `@stryker-mutator/{core,vitest-runner}@10.1.1`).
  - **Do NOT install `@types/parse-diff`** (non-existent on npm; `parse-diff@0.14.0` bundles its own types).
  - Set `"engines": { "node": ">=22.0.0" }` in root `package.json`.
- [ ] **4. Commit Root `/.kiro/` Foundation First:**
  - Create `.kiro/specs/fluorodiff-contract.json`, empty `.kiro/specs/waivers.jsonl`, `.kiro/specs/fluorodiff-core/{requirements,design,tasks,security-spec}.md`, and the 4 `.kiro/steering/*.md` files.
  - Commit and verify `git ls-files .kiro` lists every spec and steering file.
- [ ] **5. Lock Shared Schema Package (`packages/core/src/schema/`):**
  - Implement `input.ts` (`FullRepoAnalyzeInputSchema` with `policyFilesModified?: string[]`), `report.ts` (`FluoroReportSchema` v1.0.0), and `tokens.ts` (`LAYER_META` with `✕ ⊘ ▲ ◆` and priority `L3 > L4 > L2 > L1`) before writing any CLI, MCP, or Web code.
- [ ] **6. Verify Baseline Gate:**
  - Run `pnpm install && pnpm typecheck && pnpm lint` and confirm green exit `0`, then proceed to **M1**.
