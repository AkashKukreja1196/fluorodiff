---
inclusion: fileMatch
fileMatchPattern: "packages/{core,cli,mcp}/**"
---

# Steering: Compiler & Taint Precision

1. **Single `ts.createProgram()` Pass:** All 4 FluoroDiff layers MUST share a single `SharedAnalysisContext` and a single `ts.Program` per PR scan. Never parse files 4 separate times or shell out to external linters.
2. **Zero Regex Code Parsing:** Use the TypeScript Compiler API (`typescript@5.9.3` AST + `TypeChecker`) for all code analysis, assertion classification, import resolution, and Layer 4 bypass detection. Never use regexes to parse TypeScript/JavaScript syntax.
3. **Bounded Interprocedural Taint (Depth <= 3):**
   - Layer 3 taint MUST be strictly diff-scoped and bounded to call depth `<= 3` with cycle guards on `callStack`.
   - Honor the curated sanitizer allowlist (`zod.*.parse`, `zod.*.safeParse`, `DOMPurify.sanitize`, `escapeHtml`, `encodeURIComponent`, parameterized SQL, `path.basename`, numeric coercion) so sanitized paths transition to `Sanitized` and do not produce false positives.
   - Emit strictly linear, acyclic `TaintHop[]` arrays (`2..5` nodes: `source`, `0..3` `transform`, `sink`).
4. **Honest Mode B Degradation:** When running in Mode B (browser Web Worker, no `node_modules`), explicitly downgrade Layer 3 to the syntactic + `IntraPrSymbolTable` fallback (`confidence: "medium"`, `layerAvailability.L3.status = "degraded"`) and mark Layer 2 `unavailable`—never silently swallow `any` types as false negatives.
5. **Browser Entry Purity:** `@fluorodiff/core/browser` MUST NOT import any `node:*` built-in (`node:fs`, `node:path`, `node:child_process`, `node:crypto`). Use POSIX path helpers and `globalThis.crypto.subtle`.
