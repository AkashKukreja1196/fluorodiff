---
name: fluorodiff-power
version: "1.0.0"
displayName: FluoroDiff Forensic PR Power
keywords:
  - fluorodiff
  - ultraviolet
  - fluorescence
  - scope waiver
  - illusion test
  - taint autopsy
  - pr review
---

# FluoroDiff Forensic PR Power

FluoroDiff exposes four hidden failure modes inside green-CI TypeScript/JavaScript pull requests using a single deterministic TypeScript Compiler API pass (`$0` hosted LLM inference):

- **Layer 3 (`✕` Unsafe Data Flow):** Diff-scoped bounded interprocedural taint (`depth <= 3`) with `Source → Transform → Sink` autopsy traces.
- **Layer 4 (`⊘` Silent Failure & Bypass):** Swallowed `catch {}`, `.catch(() => {})`, `.skip`/`.only`, `@ts-ignore`, `eslint-disable`, unsafe `as any`.
- **Layer 2 (`▲` Unasserted Coverage):** Vitest v8 LCOV lines executed with zero strong assertions, weak-only assertions (`toBeDefined()`), or excessive mocking (with 1-hop helper tracing).
- **Layer 1 (`◆` Out-of-Scope Bloat):** Edits outside `.kiro/specs/fluorodiff-contract.json` beyond 1-hop direct imports.

## Available MCP Tools

### 1. `scan_pr_fluorescence`
Invoke when reviewing a local git diff or PR branch to produce a canonical `FluoroReport` v1.0.0 JSON payload.
- Pass `mode: "mode-a"` for full local 4-layer analysis (with optional `lcovPath`).
- Pass `mode: "mode-b"` for static-only analysis (L3/L4 + L1 if `.kiro/specs/` exists, zero code execution).

### 2. `elicit_scope_waiver`
Invoke **only** when `scan_pr_fluorescence` reports a blocking Layer 1 (`◆` `FD-L1-01`) out-of-scope file that legitimately needs to be included in the PR.
- Uses **MCP Elicitation Form Mode** (`server.elicitInput({ mode: "form", ... })`) to prompt the human reviewer for `reviewerHandle`, `decisionRationale`, `scopeLimit`, and `expiresInHours`.
- Appends a SHA-256 hash-chained record to `.kiro/specs/waivers.jsonl` only upon explicit human approval.
- **Fail-Closed:** Never attempt to edit `.kiro/specs/waivers.jsonl` directly or bypass Elicitation if the client reports `unsupported-client`.
