# FluoroDiff

> **Expose what green CI hides.**  
> Deterministic 4-layer forensic PR reviewer and ultraviolet darkroom workbench for AI-authored TypeScript/JavaScript pull requests — built for **Kiroween 2026** (*Costume Contest* + *Best Kiro Crew App*).

- **Live Deployed App (`github.io`):** [https://akashkukreja1196.github.io/fluorodiff/](https://akashkukreja1196.github.io/fluorodiff/)
- **1-Click Judge Demo (Real Green-CI PR #1):** [https://akashkukreja1196.github.io/fluorodiff/?pr=https://github.com/AkashKukreja1196/fluorodiff-demo-target/pull/1](https://akashkukreja1196.github.io/fluorodiff/?pr=https://github.com/AkashKukreja1196/fluorodiff-demo-target/pull/1)
- **Live Demo Target PR:** [AkashKukreja1196/fluorodiff-demo-target#1](https://github.com/AkashKukreja1196/fluorodiff-demo-target/pull/1)
- **Companion Kiro Crew App:** [AkashKukreja1196/fluorodiff-crew-exorcist](https://github.com/AkashKukreja1196/fluorodiff-crew-exorcist)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

---

## What FluoroDiff Does

Green CI no longer proves AI-authored code is safe. Coding agents routinely pass every check while smuggling swallowed exceptions, silenced type/lint checks, command/SQL injection flows, assertion-free coverage tests, and out-of-scope edits.

**FluoroDiff** runs a single deterministic TypeScript Compiler API program pass (`0` LLM inference cost during scanning) across CLI, Kiro CLI/IDE hooks, MCP Power, Web Worker Workbench, and Kiro Crew — paired with a one-keystroke **Sunlit ↔ Ultraviolet Darkroom (`[B]`)** interface where base syntax desaturates to cool monochrome (`#B4BCCB` on `#07080D`, `10.48:1` WCAG AAA) so four hidden AI defect classes fluoresce with deterministic priority stacking (`L3 > L4 > L2 > L1`) and non-color geometric gutter glyphs:

| Priority | Layer | Glyph | UV Contrast (AAA) | What It Catches |
| :---: | --- | :---: | :---: | --- |
| **1** | **Layer 3** | `✕` | `#FF8AD4` on `#21101C` (`8.51:1`) | **Unsafe Data Flow** — Diff-scoped bounded interprocedural TypeScript Compiler API taint (`depth ≤ 3`) rendered as a linear `Source → Transform → Sink` autopsy strip |
| **2** | **Layer 4** | `⊘` | `#FFD166` on `#1F180A` (`12.20:1`) | **Silent Failure & Bypass** — 6 AST rules (`catch {}`, `.skip`/`.only`, `@ts-ignore`/`@ts-nocheck`, disabled lints, unsafe type escapes) with live in-browser TypeScript AST repair (`FD-L4-01`, `FD-L4-03`, `FD-L4-04`) |
| **3** | **Layer 2** | `▲` | `#5CE1E6` on `#0A1D21` (`11.04:1`) | **Unasserted Coverage / Illusion Tests** — Vitest v8 LCOV + AST assertion/mock density + 1-hop helper tracing & weak-assertion detection (local CLI Mode A + JSON diff overlay in browser) |
| **4** | **Layer 1** | `◆` | `#B8FF57` on `#131F0A` (`14.23:1`) | **Out-of-Scope Bloat** — Edits outside `.kiro/specs/fluorodiff-contract.json` scope boundaries (with 1-hop imports + SHA-256 hash-chained human MCP Elicitation waivers) |

---

## Zero-Mock Guarantee & Mode A / Mode B Transparency

FluoroDiff ships **zero hardcoded mock reports, zero fake seed data, and zero `node:*` runtime imports in browser bundles** (`packages/core/dist/` and `apps/web/dist/`). Every finding rendered in the workbench is computed live from real TypeScript AST analysis:

- **Mode A — Local CLI + `FluoroReport.json` Import (`L1–L4` Full Forensics):** Runs full 4-layer analysis against any local git repository, including Vitest v8 LCOV coverage forensics (**L2 `▲`**) and SHA-256 hash-chained `.kiro/specs/waivers.jsonl` verification. Importing a local `FluoroReport.json` into the web workbench overlays L1–L4 findings directly onto matching live PR diffs or opens the grouped findings inspector.
- **Mode B — Browser Web Worker on Public GitHub PRs (`L1`, `L3`, `L4` + Live AST Repair):** Zero-login client-side TypeScript Compiler API scan on up to 25 changed JS/TS files fetched directly from GitHub (`api.github.com` + `raw.githubusercontent.com` with 5-minute `sessionStorage` cache and optional in-memory PAT). Against live green-CI PR [AkashKukreja1196/fluorodiff-demo-target#1](https://github.com/AkashKukreja1196/fluorodiff-demo-target/pull/1), Mode B detects **`L1:1, L3:1, L4:2`** (`FD-L1-01`, `FD-L4-04`, `FD-L3-01`, `FD-L4-01`) and live in-browser AST repair clears **`2/2` L4** findings on the spot. **L2 `▲`** is explicitly badged as local-only because browser mode cannot execute repository test suites.

### `33/33` WCAG 2.2 AAA Sunlit ↔ Ultraviolet Darkroom (`[B]`)

- Every foreground/background token pair across canvas, surface, and elevated tiers meets **WCAG 2.2 AAA (`>= 7.0:1`)** in both `data-theme="sunlit"` (`#FCFCFD` canvas, `#14171D` ink) and `data-theme="uv"` (`#07080D` canvas, `#B4BCCB` desaturated monochrome code).
- Typography discipline: `Space Grotesk` (brand/hero display), `Inter` (`cv01`/`ss03` workbench chrome), and `JetBrains Mono` (`tabular-nums` diffs, line numbers, rule IDs, keycaps).
- Full keyboard navigation (`[B]` optical lamp toggle, `J`/`K` next/previous finding, `Esc` dismiss, roving `tabIndex` in `TaintAutopsyStrip`) and `0ms` instant cuts under `prefers-reduced-motion: reduce`.

---

## Verified Quick Start

**Prerequisites:** Node.js `>= 22`, `pnpm >= 10`, and `git`.

### 1. Install, Build, Typecheck & Test All 4 Workspaces (`81/81` Passing)

```bash
pnpm install --frozen-lockfile
pnpm -r build
VITE_BASE_PATH=/fluorodiff/ pnpm --filter @fluorodiff/web build
pnpm -r --if-present typecheck
pnpm -r test
```

> Verified test suite: **81/81 passing** (`@fluorodiff/core`: 27/27 incl. 5 `fast-check` property-based invariants, `@fluorodiff/web`: 37/37, `@fluorodiff/cli`: 13/13, `@fluorodiff/mcp`: 4/4).

### 2. Run the Ultraviolet Darkroom Web Workbench Locally

```bash
pnpm --filter @fluorodiff/web dev
```

### 3. Run the Built FluoroDiff CLI (Mode A)

```bash
# Inspect all supported CLI subcommands
node packages/cli/dist/index.js --help

# Preflight symlink hygiene & .kiro/ integrity check
node packages/cli/dist/index.js preflight --check-symlinks --verify-kiro-clean

# Verify SHA-256 hash-chained human scope waivers
node packages/cli/dist/index.js verify-waivers --waivers .kiro/specs/waivers.jsonl

# Single-pass deterministic scan emitting FluoroReport v1.0.0 JSON
node packages/cli/dist/index.js scan --json
node packages/cli/dist/index.js scan --base HEAD~1 --head HEAD --format json

# Full 4-layer scan with Vitest v8 LCOV coverage for browser import
node packages/cli/dist/index.js scan --base HEAD~1 --head HEAD --lcov coverage/lcov.info --json > fluororeport.json
```

### 4. Run the Built MCP Server (Stdio JSON-RPC `2024-11-05`)

```bash
node packages/mcp/dist/index.js
```

Exposes two MCP tools wired into `.kiro/settings/mcp.json` and `.kiro/powers/fluorodiff/`:
- `scan_pr_fluorescence` — Executes deterministic Mode A scanning and returns `FluoroReport` v1.0.0.
- `elicit_scope_waiver` — Appends human-approved Layer 1 scope waivers into the SHA-256 hash-chained `.kiro/specs/waivers.jsonl` ledger.

---

## Kiro Integration (`kiro-cli 3.5.0`, Kiro IDE & Kiro Crew)

All `.kiro/` surfaces are committed to git (`grep -n "\.kiro" .gitignore` returns `0` matches) and validated by automated schema checks.

| Kiro Surface | Location | Purpose |
| --- | --- | --- |
| **Specs & Scope Contract** | `.kiro/specs/fluorodiff-engine/`, `.kiro/specs/fluorodiff-contract.json`, `.kiro/specs/waivers.jsonl` | EARS requirements, architecture design, task tracker, Layer 1 allowed paths, and hash-chained waiver ledger |
| **Steering Rules** | `.kiro/steering/` (`anti-spec-gaming.md`, `compiler-taint-precision.md`, `design-system.md`, `kiro-surface-hygiene.md`) | File-matched governance enforcing deterministic taint, anti-gaming rules, WCAG AAA tokens, and `.kiro/` cleanliness |
| **IDE & CLI Hooks** | `.kiro/hooks/cli-hooks.json`, `.kiro/hooks/on-save-schema-validate.kiro.hook`, `.kiro/hooks/scripts/*.mjs` | Schema validator, `PreToolUse` tamper guard (exit `2` on `.kiro/` edits), and `SubagentStop` forensic bounce hook |
| **Custom File-Only Agent** | `.kiro/agents/fluorodiff-exorcist.json` | Zero-shell surgical repair agent (`fs_read`/`fs_write` only, protected paths denied) |
| **MCP Power & Server Config** | `.kiro/powers/fluorodiff/` (`POWER.md`, `plugin.json`, `mcp.json`), `.kiro/settings/mcp.json` | Connects Kiro CLI/IDE to `node ./packages/mcp/dist/index.js` |
| **Declarative PR Gate Workflow** | `.kiro/workflows/fluorodiff-pr-gate.yaml` | 5-stage fresh-context PR gate specification (`preflight-integrity` → `scan-fluorescence` → `waiver-audit-check` → `exorcise-defects` → `verify-post-repair`) |
| **Companion Kiro Crew App** | [AkashKukreja1196/fluorodiff-crew-exorcist](https://github.com/AkashKukreja1196/fluorodiff-crew-exorcist) | Unattended Conductor Mode PR patrol, TS Compiler API AST offline evaluator, and hardened `--network=none --read-only` containers |

### Verified Live Kiro CLI & Hook Commands

```bash
# 1. Validate all .kiro/ contracts, hash-chain waivers, hooks, agent, power, and workflow schemas
node .kiro/hooks/scripts/validate-kiro-schemas.mjs

# 2. Verify Kiro CLI login, workspace agent discovery, and MCP registration (kiro-cli 3.5.0)
kiro-cli whoami
kiro-cli agent list
kiro-cli agent validate --path .kiro/agents/fluorodiff-exorcist.json
kiro-cli mcp list
kiro-cli mcp status --name fluorodiff

# 3. Execute live MCP tool scan via Kiro CLI (starts local @fluorodiff/mcp stdio server)
kiro-cli chat --no-interactive --trust-workspace --require-mcp-startup \
  --trust-tools=@fluorodiff/scan_pr_fluorescence,fs_read \
  "Run @fluorodiff/scan_pr_fluorescence on this repository and summarize any blocking findings."

# 4. Run the file-only fluorodiff-exorcist custom agent
kiro-cli chat --no-interactive --trust-workspace --agent fluorodiff-exorcist \
  --trust-tools=fs_read \
  "Summarize your repair rules and denied paths from workspace steering."
```

---

## Companion Repositories & Documentation

- **Real Green-CI Demo Target PR #1:** [AkashKukreja1196/fluorodiff-demo-target#1](https://github.com/AkashKukreja1196/fluorodiff-demo-target/pull/1) — Public MIT TypeScript PR whose GitHub Actions Vitest CI passes **100% green** (`2/2` tests, 100% coverage on `src/checkout/refund.ts`) while triggering real L1, L2, L3, and L4 findings.
- **Companion Kiro Crew Repository:** [AkashKukreja1196/fluorodiff-crew-exorcist](https://github.com/AkashKukreja1196/fluorodiff-crew-exorcist) — Standalone Kiro Crew Conductor Mode patrol (`24/24` tests passing, `node dist/cli.js patrol` & `node dist/cli.js eval`).

| Documentation | Scope |
| --- | --- |
| **[docs/DEVPOST_SUBMISSION_PACKET.md](./docs/DEVPOST_SUBMISSION_PACKET.md)** | Complete copy-paste Kiroween 2026 Devpost submission guide, URLs, video specs, and pre-submit checklist |
| **[docs/SUBMISSION_LEDGER.md](./docs/SUBMISSION_LEDGER.md)** | Verified end-to-end audit receipts, fix ledger, and final readiness report |
| **[docs/plan/README.md](./docs/plan/README.md)** | Architecture overview, Mermaid diagrams, and cross-module contracts |
| **[docs/plan/01-core-engine-and-4-layers.md](./docs/plan/01-core-engine-and-4-layers.md)** | Single-pass TS Compiler API engine, `FluoroReport` v1.0.0 schema, 4 layers, and 5 `fast-check` PBTs |
| **[docs/plan/02-kiro-surfaces-mcp-and-crew.md](./docs/plan/02-kiro-surfaces-mcp-and-crew.md)** | `.kiro/` specs, steering, hooks, declarative workflow, custom agent, MCP Power, and Crew Exorcist |
| **[docs/plan/03-web-workbench-and-ux.md](./docs/plan/03-web-workbench-and-ux.md)** | Sunlit ↔ UV Darkroom (`[B]`), WCAG 2.2 AAA tokens, Mode A/B architecture, and live AST repair |

---

## License

MIT — see [LICENSE](./LICENSE).
