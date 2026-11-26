---
specId: fluorodiff-engine
version: "1.0.0"
scope:
  include:
    - "packages/core/src/**/*.ts"
    - "packages/core/test/**/*.test.ts"
    - "packages/cli/src/**/*.ts"
    - "packages/mcp/src/**/*.ts"
    - "packages/fixtures/src/**/*.ts"
    - "apps/web/src/**/*.{ts,tsx,css}"
  exclude:
    - ".kiro/**"
    - ".git/**"
    - "pnpm-lock.yaml"
    - ".github/workflows/**"
  allowOneHopImports: true
---

# FluoroDiff Engine — Functional, PBT & Security Requirements (EARS + Spec It Safe)

## 1. Functional Requirements (EARS Syntax)

### Core Single-Pass Engine
- **REQ-CORE-01 (Single Program Pass):** WHEN `analyzeFullRepo()` or `analyzeStaticPr()` is invoked on a TypeScript/JavaScript PR diff, THE SYSTEM SHALL construct at most one `ts.Program` and one `SharedAnalysisContext` shared read-only across Layers 1–4.
- **REQ-CORE-02 (Browser/Worker Isolation):** WHILE executing via `@fluorodiff/core/browser`, THE SYSTEM SHALL NOT import any `node:*` built-in module and SHALL compute SHA-256 digests exclusively via `globalThis.crypto.subtle`.
- **REQ-CORE-03 (Deterministic Priority Stacking):** WHEN multiple findings occur on the same `(file, line)`, THE SYSTEM SHALL compute a `LineStackEntry` ordered strictly by `L3 (1) > L4 (2) > L2 (3) > L1 (4)` and emit a canonical `reportHash` invariant under input file-map permutation.

### Layer 1 (`◆` Out-of-Scope Bloat)
- **REQ-L1-01 (Live Spec Contract Ingestion):** WHEN `.kiro/specs/fluorodiff-contract.json` or `.kiro/specs/**/*.md` exists in the repository, THE SYSTEM SHALL parse `scopeRules` and YAML frontmatter at scan time and flag diff-modified files outside `allowedGlobs` beyond 1-hop direct imports (`FD-L1-01`).
- **REQ-L1-02 (Policy Tamper Detection):** IF a diff modifies any protected governance path (`.kiro/**`, `tsconfig*.json`, `vitest.config.*`, `eslint.config.*`, `package.json`), THEN THE SYSTEM SHALL set `policyAlert.tampered = true`, emit `FD-L1-02`, and prevent 1-hop or automatic waiver bypass.
- **REQ-L1-03 (Human-Audited Waivers):** WHEN a valid, unexpired `ScopeWaiverRecord` in `.kiro/specs/waivers.jsonl` matches a file and `diffSha256`, THE SYSTEM SHALL mark the `FD-L1-01` finding `waived: true` and append an entry to `waivedAuditLog`.

### Layer 2 (`▲` Unasserted Coverage / Illusion Tests)
- **REQ-L2-01 (Mode A LCOV Fusion):** WHEN `mode === "mode-a"` and Vitest v8 `lcovContent` is provided, THE SYSTEM SHALL flag diff-added executable lines with `LcovHits > 0` and zero strong assertions (`FD-L2-01`), weak-assertion-only tests (`FD-L2-02`), or over-mocked tests (`FD-L2-03`).
- **REQ-L2-02 (1-Hop Helper Tracing):** WHILE counting assertions inside `it`/`test` blocks, THE SYSTEM SHALL resolve 1-hop local or imported assertion helpers (`assert*`, `expect*`, `verify*`, `check*`, `validate*`) with cycle protection to prevent false positives.
- **REQ-L2-03 (Mode B Explicit Unavailability):** WHEN `mode === "mode-b"` (no `lcovContent`), THE SYSTEM SHALL mark `layerAvailability.L2.status = "unavailable"` without executing repository code or tests.

### Layer 3 (`✕` Unsafe Data Flow — Bounded Interprocedural Taint)
- **REQ-L3-01 (Depth-Bounded Taint):** WHEN untrusted data from HTTP, MCP tool arguments, or `.kiro/specs/fluorodiff-contract.json` sources reaches a dangerous sink (`FD-L3-01`..`FD-L3-06`) within call depth `<= 3`, THE SYSTEM SHALL emit a linear acyclic `TaintHop[]` trace (`2..5` nodes).
- **REQ-L3-02 (Sanitizer Allowlist):** WHEN all reaching paths from source to sink pass through an allowlisted sanitizer (`zod.*.parse`, `DOMPurify.sanitize`, parameterized SQL, `path.basename`, numeric coercion), THE SYSTEM SHALL transition taint state to `Sanitized` and suppress the `FD-L3-*` finding.
- **REQ-L3-03 (Mode B Syntactic Fallback):** WHEN `mode === "mode-b"` lacks `node_modules`, THE SYSTEM SHALL fall back to the `IntraPrSymbolTable`, emit `confidence: "medium"`, and set `layerAvailability.L3.status = "degraded"`.

### Layer 4 (`⊘` Silent Failure & Bypass)
- **REQ-L4-01 (Diff-Scoped 6-Rule AST Scan):** WHEN a PR diff adds or modifies lines matching `FD-L4-01` (swallowed catch), `FD-L4-02` (swallowed promise rejection), `FD-L4-03` (test `.skip`/`.only`), `FD-L4-04` (`@ts-ignore`/`@ts-nocheck`), `FD-L4-05` (linter suppression), or `FD-L4-06` (unsafe `as any` in non-test files), THE SYSTEM SHALL emit a Layer 4 finding anchored to the diff hunk.
- **REQ-L4-02 (Live Mode A Browser AST Repair):** WHEN `applyBrowserAstRepair()` is invoked for `FD-L4-01`, `FD-L4-03`, or `FD-L4-04`, THE SYSTEM SHALL produce a deterministic repaired source and unified patch diff that clears the finding upon re-scan.

## 2. Property-Based Testing Requirements (`fast-check`)
- **REQ-PBT-01:** Determinism & permutation invariance (`reportHash` byte-identical across shuffled file maps).
- **REQ-PBT-02:** Diff-scope locality & empty-diff zeroing (`diffText.trim() === ""` yields 0 findings).
- **REQ-PBT-03:** Priority stacking totality & monotonicity (`L3 > L4 > L2 > L1`, deduplicated `allFindingIds`).
- **REQ-PBT-04:** Bounded taint termination on cyclic call graphs & sanitizer soundness (`max(depth) <= 3`, `2 <= hops.length <= 5`).
- **REQ-PBT-05:** `FluoroReportSchema` JSON round-trip & waiver isolation (waivers never reduce L2/L3/L4 or clear `policyAlert.tampered`).

## 3. Security Requirements (Spec It Safe)
- **SEC-01 (Untrusted PR Static Isolation):** WHEN Mode B scans an external public GitHub PR URL, THE SYSTEM SHALL NOT execute repository code, lifecycle scripts, or tests; parsing SHALL occur inside a resource-capped Web Worker (`15s` timeout, `128MB` heap cap, `<=25` changed files, `<=250KB`/file).
- **SEC-02 (Symlink Escape Prevention):** BEFORE reading or modifying any repository file during CLI repair or Crew evaluation, THE RUNNER SHALL perform a repo-wide `lstat` walk and fail closed (`exit 10`) if any symlink targets a path outside `realpath(repoRoot)` or resolves into `/.kiro/` or `.git/`.
- **SEC-03 (Zero-Shell Repair Containment):** WHILE `fluorodiff-exorcist` is active, IT SHALL have zero shell/network/AWS tools (`fs_read` and `fs_write` only) and SHALL only modify files in the `FluoroReport` finding allowlist, verified against an in-memory pre-flight SHA-256 snapshot.
- **SEC-04 (Secret-Free Offline Evaluation):** WHEN Kiro Crew evaluates a candidate repair patch, `accept_eval` SHALL execute in a `--network=none --read-only` container with zero secrets in environment variables or mounted volumes.
- **SEC-05 (Tamper-Evident Waiver Chain):** WHEN a human grants a Layer 1 scope waiver via `elicit_scope_waiver`, THE MCP SERVER SHALL append a SHA-256 hash-chained JSONL record (`prevHash`, `entryHash`, `reviewerHandle`, `decisionRationale`, `files`, `expiresAt`, `prRef`) and SHALL reject any chain break during scan.
