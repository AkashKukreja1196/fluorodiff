# FluoroDiff

> **Deterministic 4-layer forensic PR reviewer and ultraviolet darkroom workbench for AI-authored TypeScript/JavaScript pull requests.**  
> Built for **Kiroween 2026** (*Costume Contest* track).

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

---

## What FluoroDiff Does

Green CI no longer means safe AI-authored code. **FluoroDiff** runs a single deterministic TypeScript Compiler API program pass across CLI, Kiro hooks, MCP Power, Web Workbench, and Kiro Crew—and pairs it with a one-keystroke **Sunlit → Ultraviolet Darkroom (`[B]`)** workbench where base syntax desaturates to cool monochrome (`#B4BCCB` on `#07080D`, `10.3:1` WCAG AAA) so four hidden AI defect classes fluoresce with non-color geometric gutter glyphs:

| Priority | Layer | Glyph | What It Catches |
| :---: | --- | :---: | --- |
| **1** | **Layer 3** | `✕` | **Unsafe Data Flow** — Diff-scoped bounded interprocedural compiler taint (`depth ≤ 3`) rendered as a linear `Source → Transform → Sink` autopsy strip |
| **2** | **Layer 4** | `⊘` | **Silent Failure & Bypass** — 6 AST rules (`catch {}`, `.skip`/`.only`, `@ts-ignore`/`@ts-nocheck`, disabled lints, unsafe type escapes) |
| **3** | **Layer 2** | `▲` | **Unasserted Coverage / Illusion Tests** — Vitest v8 LCOV + AST assertion/mock density + 1-hop helper tracing & weak-assertion detection (calibrated offline against StrykerJS) |
| **4** | **Layer 1** | `◆` | **Out-of-Scope Bloat** — Edits outside `.kiro/specs/` scope boundaries (with 1-hop imports + human-audited MCP Elicitation waivers) |

---

## Master Implementation Plan (`docs/plan/`)

| Document | Scope |
| --- | --- |
| **[docs/plan/README.md](./docs/plan/README.md)** | Executive Master Plan, Mermaid architecture diagram, cross-module contracts, repo trees, and M0–M5 roadmap |
| **[docs/plan/01-core-engine-and-4-layers.md](./docs/plan/01-core-engine-and-4-layers.md)** | `pnpm` monorepo, single-pass TS Compiler API, `FluoroReport` v1.0.0 Zod schema, 4 layers, and 5 `fast-check` PBTs |
| **[docs/plan/02-kiro-surfaces-mcp-and-crew.md](./docs/plan/02-kiro-surfaces-mcp-and-crew.md)** | Root `/.kiro/` specs/steering/hooks/`.kiro/workflows/fluorodiff-pr-gate.yaml`, `fluorodiff-exorcist` agent, MCP Elicitation Power, and companion Kiro Crew repo `fluorodiff-crew-exorcist` |
| **[docs/plan/03-web-workbench-and-ux.md](./docs/plan/03-web-workbench-and-ux.md)** | Sunlit → UV Darkroom (`[B]`), WCAG AAA tokens, Mode A (fixtures + live in-browser AST repair), Mode B (public GitHub PR static scan), and `$0` Cloudflare Pages hosting |
| **[docs/plan/04-demo-testing-and-submission.md](./docs/plan/04-demo-testing-and-submission.md)** | 5-tier test & StrykerJS calibration matrix, `<2:45` YouTube storyboard, Devpost 8-probe write-up, and 12-point Kiroween 2026 compliance QA |

---

## License

MIT — see [LICENSE](./LICENSE).
