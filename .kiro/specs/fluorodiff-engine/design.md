# FluoroDiff Engine — Architecture & Design Specification

## 1. System Architecture

FluoroDiff is a deterministic, `$0` hosted-inference forensic PR analyzer built as a `pnpm` monorepo with strict acyclic package boundaries:

```text
@fluorodiff/core (dual entry: "." Node, "./browser" Web Worker, "./schema" Zod v4)
   ├── @fluorodiff/fixtures  (3 curated green-CI defect PRs + LCOV + verified replays)
   ├── @fluorodiff/cli       (Commander CLI, preflight, verify-waivers, repair-wrapper)
   ├── @fluorodiff/mcp       (Kiro Power stdio MCP server + Elicitation Form Mode)
   └── @fluorodiff/web       (Ultraviolet Darkroom UI + Mode B Worker + CF Pages proxy)
```

## 2. Single-Pass Compiler Pipeline

Every scan constructs one immutable `SharedAnalysisContext`:
1. **Stage 0 (Guardrails & Diff Parse):** Validate `FullRepoAnalyzeInput` via Zod, enforce Mode B caps (`maxFiles <= 25`, `maxFileBytes <= 512KB`, `timeoutMs <= 15_000`), parse unified diff via `parse-diff@0.14.0`, and compute fail-closed `policyFilesModified`.
2. **Stage 1 (Single `ts.Program`):** Build virtual in-memory `ts.CompilerHost` using pinned `typescript@5.9.3`. Mode A runs type-aware `program.getTypeChecker()`; Mode B runs `noResolve: true` with `IntraPrSymbolTable` (zero `node_modules`). Build `ImportGraph` once for Layers 1–3.
3. **Stage 2 (4-Layer Deterministic Pass):**
   - **Layer 1 (`◆` Scope Bloat):** Live `.kiro/specs/fluorodiff-contract.json` + `.kiro/specs/**/*.md` frontmatter + 1-hop import closure + SHA-256 hash-chained `.kiro/specs/waivers.jsonl`.
   - **Layer 2 (`▲` Unasserted Coverage):** Vitest v8 LCOV fusion + AST strong/weak assertion classification + 1-hop helper tracing + offline StrykerJS mutation calibration (`Precision >= 0.85`, `Recall >= 0.80`).
   - **Layer 3 (`✕` Unsafe Data Flow):** Diff-scoped bounded interprocedural taint (`maxCallDepth <= 3`) with lattice `Untrusted > Sanitized > Clean`, curated sanitizer allowlist, and linear `TaintHop[]` (`2..5` nodes).
   - **Layer 4 (`⊘` Silent Failure & Bypass):** Diff-scoped 6-rule TS AST detector (`FD-L4-01`..`FD-L4-06`) with live browser AST repair for `FD-L4-01`, `FD-L4-03`, and `FD-L4-04`.
4. **Stage 3 (Priority Stacking & Canonical Hash):** Group findings by `(file, line)` with priority `L3 (1) > L4 (2) > L2 (3) > L1 (4)`, compute canonical SHA-256 `reportHash`, and validate output via `FluoroReportSchema` (`schemaVersion: "1.0.0"`).

## 3. Ultraviolet Darkroom UI (`[B]`) & Accessibility

- **Theme Switch:** `data-theme="sunlit"` (ordinary green-CI diff) transitions to `data-theme="uv"` (Ultraviolet Darkroom).
- **WCAG AAA Base Contrast:** Base diff text desaturates to cool monochrome `#B4BCCB` on `#07080D` (`10.3:1` contrast ratio).
- **Non-Color Redundancy:** Every layer pairs high-contrast fluorescence (`>= 7:1` AAA) with a unique geometric gutter glyph (`◆` L1, `▲` L2, `✕` L3, `⊘` L4).
- **Motion Safety:** `prefers-reduced-motion: reduce` collapses the blacklight sweep to an instant `0ms` cut.
- **Taint Autopsy:** Linear `TaintAutopsyStrip` renders `Source → Transform (0..3) → Sink` with click-to-jump line navigation.

## 4. Spec It Safe Threat Model & Defense-in-Depth

| Threat | Control | Enforcement Point |
| :--- | :--- | :--- |
| Untrusted public PR RCE / DoS | Zero code/test execution; Worker `15s` watchdog, `128MB` / `250k` AST cap | `@fluorodiff/core/browser`, `apps/web` Worker |
| Agent tampering with `.kiro/` or `.git/` | `PreToolUse` hook exits `2`; `fluorodiff-exorcist` `deniedPaths`; `policyAlert.tampered` | `.kiro/hooks/scripts/pre-tool-tamper-guard.mjs`, `.kiro/agents/fluorodiff-exorcist.json` |
| Symlink escape outside repo root | Repo-wide `lstat` walk before & after repair (`exit 10`) | `fluorodiff repair-wrapper`, `fluorodiff preflight` |
| Unauthorized file edits or leaked secrets | Pre-flight SHA-256 snapshot rollback on allowlist (`exit 11`) or secret pattern (`exit 12`) | `fluorodiff repair-wrapper` |
| Self-approved Layer 1 scope waivers | MCP Elicitation Form Mode (`server.elicitInput`), fail-closed if unsupported, SHA-256 hash chain | `packages/mcp`, `.kiro/specs/waivers.jsonl` |
