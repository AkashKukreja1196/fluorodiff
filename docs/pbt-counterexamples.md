# Property-Based Testing (PBT) Invariants & Counterexample Regressions

FluoroDiff's deterministic 4-layer TypeScript Compiler API engine (`@fluorodiff/core`) is verified with 5 mathematical invariants written in `fast-check` (`packages/core/test/pbt.invariants.test.ts`) and pinned regression tests (`packages/core/test/pbt.regressions.test.ts`).

## Running the PBT Suite

```bash
pnpm test:pbt
```

This runs both `packages/core/test/pbt.invariants.test.ts` and `packages/core/test/pbt.regressions.test.ts` under Vitest using the deterministic seed `20261126`.

---

## The 5 Core Engine Invariants

Defined in [`packages/core/test/pbt.invariants.test.ts`](../packages/core/test/pbt.invariants.test.ts) (`PBT_SEED = 20261126`):

| # | Invariant | Generator (`fast-check`) | Runs | Property Asserted |
| :-: | :--- | :--- | :-: | :--- |
| **1** | **Determinism & Permutation Invariance** | `fc.uniqueArray(arbTsFileName, { minLength: 1, maxLength: 6 })` paired with `arbTsSnippet`, reversed file/diff order, and reordered `specsDirFiles` keys | `100` | `r1.reportHash === r2.reportHash` and serialized `FluoroReport` (excluding `durationMs`) is byte-identical under input permutation. |
| **2** | **Diff-Scope Locality & Empty-Diff Zeroing** | `fc.uniqueArray(arbTsFileName, { minLength: 1, maxLength: 5 })`, `arbTsSnippet`, and `fc.boolean()` (`emptyDiff`) | `100` | (a) When `diffText` is empty, `findings` and `lineStacks` are both empty. (b) Every finding's `file` exists in `input.files` and satisfies `1 <= line <= endLine <= lineCount(file)`. |
| **3** | **Priority Stacking Totality & Monotonicity (`L3 > L4 > L2 > L1`)** | `fc.record({ triggerL1, triggerL2, triggerL3, triggerL4 })` constructing single-line collisions on line 1 of `src/collide.ts` | `150` | For every `LineStackEntry`, `primaryLayer` is the minimum-priority layer present (`LAYER_PRIORITY`: `L3 < L4 < L2 < L1`), `primaryGlyph === LAYER_META[primaryLayer].glyph`, `allFindingIds` contains `primaryFindingId`, and `allFindingIds` has no duplicates. |
| **4** | **Bounded Taint Termination & Sanitizer Soundness** | Call chains of `fnCount ∈ [2, 6]` functions, `hasCycle: boolean`, and `injectSanitizer: boolean` (`schema.parse(v)`) | `100` | (a) Analysis terminates in `< 500ms` with no stack overflow on cyclic call graphs. (b) Injecting `schema.parse(v)` eliminates all `L3` findings. (c) Every emitted `taintTrace` is acyclic, starts with `source`, ends with `sink`, has length `2..5`, and has `hop.depth <= 3`. |
| **5** | **Schema Round-Trip & Waiver Isolation** | `fc.uniqueArray(arbTsFileName, { minLength: 1, maxLength: 4 })`, `touchPolicy: boolean` (`.kiro/specs/tamper.json`), and a valid `ScopeWaiverRecord` (`fileGlob: 'src/*.ts'`) | `100` | (a) `FluoroReportSchema.parse(JSON.parse(JSON.stringify(before)))` deep-equals `before`. (b) Applying a valid Layer 1 waiver reduces or preserves `summary.byLayer.L1`, never changes `summary.byLayer.{L2, L3, L4}`, and never clears `policyAlert.tampered`. |

---

## Pinned Counterexample Regressions

Defined in [`packages/core/test/pbt.regressions.test.ts`](../packages/core/test/pbt.regressions.test.ts) (`describe('@fluorodiff/core — PBT Regressions (Seed 20261126)')`):

### Regression 1 — Mutual Recursion Termination (`f(x) -> g(x) -> f(x)`)

- **Invariant exercised:** Invariant 4 (Bounded Taint Termination)
- **Seed:** `20261126`
- **Minimal counterexample (`src/mutual.ts`):**
  ```ts
  function f(x: string): void { g(x); }
  function g(x: string): void { f(x); eval(x); }
  export function handler(req: any) { f(req.body.payload); }
  ```
- **Failure mode prevented:** Without cycle-aware visited-call tracking during interprocedural taint propagation, mutually recursive helpers `f` and `g` can loop infinitely or exceed the `maxTaintDepth <= 3` hop bound.
- **Verified behavior:** `analyzeFullRepo` terminates cleanly, emits `FD-L3-02` for `eval(x)`, and produces an acyclic `taintTrace` with `2 <= taintTrace.length <= 5`.

### Regression 2 — Block-Scoped Variable Shadowing After Sanitization

- **Invariant exercised:** Invariant 4 (Sanitizer Soundness)
- **Seed:** `20261126`
- **Minimal counterexample (`src/shadow.ts`):**
  ```ts
  export function handler(req: any, schema: any) {
    const x = req.body.input;
    {
      const x = schema.parse(req.body.input);
      eval(x);
    }
    return x;
  }
  ```
- **Failure mode prevented:** A flat function-scoped taint environment can leak the outer tainted binding `const x = req.body.input` into an inner lexical block where `const x = schema.parse(...)` shadows and sanitizes the identifier before `eval(x)`.
- **Verified behavior:** `analyzeFullRepo` tracks block-scoped bindings and reports `0` Layer 3 findings for `src/shadow.ts`.

---

## Adding New Counterexamples

Whenever `pnpm test:pbt` surfaces a new failure:

1. Record the `seed`, `path`, and shrunk input emitted by `fast-check`.
2. Add a minimal deterministic regression test to `packages/core/test/pbt.regressions.test.ts`.
3. Document the counterexample, root cause, and verified behavior in this file alongside the fix.
