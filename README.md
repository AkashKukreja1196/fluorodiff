# FluoroDiff

> **Deterministic 4-layer forensic PR reviewer and ultraviolet darkroom workbench for AI-authored TypeScript/JavaScript pull requests.**  
> Built for **Kiroween 2026** (*Costume Contest* track).  
> **Live App (`github.io`):** [https://akashkukreja1196.github.io/fluorodiff/?pr=https://github.com/AkashKukreja1196/fluorodiff-demo-target/pull/1](https://akashkukreja1196.github.io/fluorodiff/?pr=https://github.com/AkashKukreja1196/fluorodiff-demo-target/pull/1)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

---

## What FluoroDiff Does

Green CI no longer means safe AI-authored code. **FluoroDiff** runs a single deterministic TypeScript Compiler API program pass across CLI, Kiro hooks, MCP Power, Web Workbench, and Kiro Crew—and pairs it with a one-keystroke **Sunlit → Ultraviolet Darkroom (`[B]`)** workbench where base syntax desaturates to cool monochrome (`#B4BCCB` on `#07080D`, `10.3:1` WCAG AAA) so four hidden AI defect classes fluoresce with non-color geometric gutter glyphs:

| Priority | Layer | Glyph | What It Catches |
| :---: | --- | :---: | --- |
| **1** | **Layer 3** | `✕` | **Unsafe Data Flow** — Diff-scoped bounded interprocedural compiler taint (`depth ≤ 3`) rendered as a linear `Source → Transform → Sink` autopsy strip |
| **2** | **Layer 4** | `⊘` | **Silent Failure & Bypass** — 6 AST rules (`catch {}`, `.skip`/`.only`, `@ts-ignore`/`@ts-nocheck`, disabled lints, unsafe type escapes) with live in-browser AST repair (`FD-L4-01`, `FD-L4-03`, `FD-L4-04`) |
| **3** | **Layer 2** | `▲` | **Unasserted Coverage / Illusion Tests** — Vitest v8 LCOV + AST assertion/mock density + 1-hop helper tracing & weak-assertion detection (local CLI Mode A) |
| **4** | **Layer 1** | `◆` | **Out-of-Scope Bloat** — Edits outside `.kiro/specs/` scope boundaries (with 1-hop imports + human-audited MCP Elicitation waivers) |

---

## Quick Start

**Prerequisites:** Node.js `>= 22`, `pnpm` (`>= 10`), and `git`.

```bash
# 1. Install dependencies & build all workspace packages
pnpm install --frozen-lockfile
pnpm -r build

# 2. Run the full test suite across core, CLI, MCP, and Web
pnpm -r test

# 3. Run the CLI locally (preflight, single-pass 4-layer JSON scan, waiver check)
node packages/cli/dist/index.js preflight --check-symlinks --verify-kiro-clean
node packages/cli/dist/index.js scan --json
node packages/cli/dist/index.js verify-waivers

# 4. Run full 4-layer scan with local Vitest LCOV and export FluoroReport JSON
node packages/cli/dist/index.js scan --base HEAD~1 --head HEAD --lcov coverage/lcov.info --json > fluororeport.json

# 5. Start the Ultraviolet Darkroom Web Workbench locally
pnpm --filter @fluorodiff/web dev
```

### Capability Boundaries (Mode A vs Mode B)

- **Mode A (Local CLI + `FluoroReport.json` Import):** Full 4-layer analysis (**L1–L4**), including Vitest v8 LCOV coverage forensics (**L2 `▲`**) and SHA-256 hash-chained `.kiro/specs/waivers.jsonl` auditing.
- **Mode B (Browser Web Worker on Public GitHub PRs):** Zero-login client-side TypeScript Compiler API scan on up to 25 changed JS/TS files (**L1 `◆`** when `.kiro/specs/` is present, **L3 `✕`**, **L4 `⊘`** + live in-browser AST repair). **L2 `▲`** is transparently badged as local-only because browser mode cannot execute repository test suites.

---

## Live Demo Target & Companion Kiro Crew Repo

- **Real Green-CI Demo PR #1:** [AkashKukreja1196/fluorodiff-demo-target#1](https://github.com/AkashKukreja1196/fluorodiff-demo-target/pull/1) — Public MIT TypeScript PR whose Vitest CI passes green while containing real L1, L2, L3, and L4 defects for zero-mock inspection.
- **Companion Kiro Crew Repository:** [AkashKukreja1196/fluorodiff-crew-exorcist](https://github.com/AkashKukreja1196/fluorodiff-crew-exorcist) — Unattended Conductor Mode patrol, file-only `fluorodiff-exorcist` repair agent (zero shell access), and `--network=none` offline acceptance evaluation.

---

## Master Implementation Plan (`docs/plan/`)

| Document | Scope |
| --- | --- |
| **[docs/plan/README.md](./docs/plan/README.md)** | Executive Master Plan, Mermaid architecture diagram, cross-module contracts, repo trees, and M0–M5 roadmap |
| **[docs/plan/01-core-engine-and-4-layers.md](./docs/plan/01-core-engine-and-4-layers.md)** | `pnpm` monorepo, single-pass TS Compiler API, `FluoroReport` v1.0.0 Zod schema, 4 layers, and 5 `fast-check` PBTs |
| **[docs/plan/02-kiro-surfaces-mcp-and-crew.md](./docs/plan/02-kiro-surfaces-mcp-and-crew.md)** | Root `/.kiro/` specs/steering/hooks/`.kiro/workflows/fluorodiff-pr-gate.yaml`, `fluorodiff-exorcist` agent, MCP Elicitation Power, and companion Kiro Crew repo `fluorodiff-crew-exorcist` |
| **[docs/plan/03-web-workbench-and-ux.md](./docs/plan/03-web-workbench-and-ux.md)** | Sunlit → UV Darkroom (`[B]`), WCAG AAA tokens, Mode A (local `FluoroReport.json` import + live in-browser AST repair), Mode B (public GitHub PR static scan), and `$0` Cloudflare Pages hosting |
| **[docs/plan/04-demo-testing-and-submission.md](./docs/plan/04-demo-testing-and-submission.md)** | Test & verification matrix, `<2:45` YouTube storyboard, Devpost write-up, and Kiroween 2026 compliance QA |

---

## License

MIT — see [LICENSE](./LICENSE).
