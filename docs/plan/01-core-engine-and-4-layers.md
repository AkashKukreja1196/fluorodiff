# FluoroDiff Engineering Plan 01: Core Monorepo & 4-Layer Deterministic Analyzer

> **Owner:** Core Engine & 4-Layer Analyzer Architecture  
> **Scope:** Exact `pnpm` monorepo layout, verified OSI-approved (MIT / Apache-2.0) dependencies, shared single-pass TypeScript Compiler API program (`FullRepoAnalyzeInput` + `FluoroReport` Zod schema), detailed algorithms/data structures/FP-FN bounds for Layers 1–4, and 5 `fast-check` Property-Based Testing invariants.  
> **Runtime Guarantee:** 100% deterministic, `$0` GPU / `$0` hosted LLM inference cost, pure-TypeScript execution across Node 26 CLI/MCP/Hooks and Browser Web Worker (Mode B).

---

## 1. Exact `pnpm` Monorepo Layout & Package Boundaries

### 1.1 Workspace Directory Tree

```text
fluorodiff/
├── .kiro/                                 # Committed at repo root (NEVER .gitignore'd)
│   ├── specs/                             # Live runtime inputs for Layer 1 & Layer 3 contracts
│   │   ├── fluorodiff-contract.json       # Primary machine-readable scope & taint contract
│   │   ├── waivers.jsonl                  # Append-only SHA-256 hash-chained MCP Elicitation waivers
│   │   └── fluorodiff-core/
│   │       ├── requirements.md
│   │       ├── design.md
│   │       └── tasks.md
│   ├── steering/                          # Compiler-taint precision, WCAG AAA tokens, schema rules
│   ├── hooks/                             # On-save schema check + CLI V3 PreToolUse/SubagentStop
│   ├── agents/                            # fluorodiff-exorcist (file-only, zero-shell)
│   └── workflows/
│       └── fluorodiff-pr-gate.yaml        # Executable Kiro CLI headless DAG
├── packages/
│   ├── core/                              # @fluorodiff/core — Pure 4-layer analyzer + Zod contracts
│   │   ├── src/
│   │   │   ├── index.ts                   # Node entry (fs/git/LCOV loaders + analyzeRepo)
│   │   │   ├── browser.ts                 # Browser/Worker entry (ZERO node:fs / child_process)
│   │   │   ├── schema/
│   │   │   │   ├── input.ts               # FullRepoAnalyzeInput + ScopeWaiverRecord schemas
│   │   │   │   ├── report.ts              # FluoroReport, Finding, TaintHop, LayerAvailability
│   │   │   │   └── tokens.ts              # Deterministic priority stack & glyph constants
│   │   │   ├── compiler/
│   │   │   │   ├── program.ts             # Shared single-pass ts.Program + virtual CompilerHost
│   │   │   │   ├── diff.ts                # parse-diff wrapper + hunk/line index
│   │   │   │   ├── imports.ts             # 1-hop import graph + module resolver
│   │   │   │   └── policy.ts              # policyFilesModified detector (.kiro/**, configs)
│   │   │   ├── layers/
│   │   │   │   ├── layer1-scope.ts        # ◆ Out-of-Scope Bloat + .kiro/specs + waivers
│   │   │   │   ├── layer2-coverage.ts     # ▲ Unasserted Coverage + LCOV + 1-hop helpers + weak asserts
│   │   │   │   ├── layer3-taint.ts        # ✕ Depth-<=3 Interprocedural Taint + Mode B fallback
│   │   │   │   └── layer4-bypass.ts       # ⊘ 6-rule TS AST Silent Failure & Bypass detector
│   │   │   ├── repair/
│   │   │   │   └── ast-repair.ts          # Mode A live in-browser AST repair (FD-L4-01, FD-L4-03, FD-L4-04)
│   │   │   └── hash.ts                    # Canonical SHA-256 reportHash (WebCrypto + Node crypto)
│   │   ├── test/
│   │   │   ├── layers.unit.test.ts
│   │   │   ├── pbt.invariants.test.ts     # 5 fast-check PBT invariants
│   │   │   └── calibration/
│   │   │       └── stryker-calibrate.ts   # Offline Layer 2 vs StrykerJS mutation calibration
│   │   └── package.json
│   ├── cli/                               # @fluorodiff/cli — Commander CLI + hook runners
│   ├── mcp/                               # @fluorodiff/mcp — Kiro Power & MCP Server (Elicitation)
│   └── fixtures/                          # @fluorodiff/fixtures — 3 curated PRs + LCOV + hash-verified replays
├── apps/
│   └── web/                               # @fluorodiff/web — Ultraviolet Darkroom UI + Mode B Worker
├── pnpm-workspace.yaml                    # packages: ["packages/*", "apps/*"]
├── package.json
├── tsconfig.base.json
├── vitest.config.ts
├── stryker.config.mjs
└── LICENSE                                # MIT
```

### 1.2 Package Dependency DAG (Strict Acyclic Boundaries)

```text
@fluorodiff/core (zero internal deps; dual entry: "." for Node, "./browser" for Web Worker)
   ├── @fluorodiff/fixtures (depends on @fluorodiff/core for FluoroReport schema validation)
   ├── @fluorodiff/cli      (depends on @fluorodiff/core)
   ├── @fluorodiff/mcp      (depends on @fluorodiff/core)
   └── @fluorodiff/web      (depends on @fluorodiff/core/browser, @fluorodiff/fixtures)
```

**Hard Boundary Rules:**
1. `@fluorodiff/core/browser` MUST NOT import any `node:*` built-in (`node:fs`, `node:path`, `node:child_process`, `node:crypto`). Path normalization uses POSIX forward-slash helpers (`normalizeRepoPath`), and SHA-256 uses `globalThis.crypto.subtle` (available natively in Node 26 and all modern Web Workers).
2. `@fluorodiff/cli`, `@fluorodiff/mcp`, and `@fluorodiff/web` NEVER instantiate `ts.createProgram()` directly—all analysis passes through `analyzeFullRepo()` or `analyzeStaticPr()` exported by `@fluorodiff/core`.
3. `packages/core/package.json` enforces `"sideEffects": false` and explicit `exports` map (`"."`, `"./browser"`, `"./schema"`).

### 1.3 Verified OSI-Approved Dependency Matrix (MIT / Apache-2.0 Only)

All versions below were verified against the npm registry (Node `v26.13.0`, `pnpm 12.23.0`). Zero GPL/LGPL/AGPL dependencies.

| Package | Pinned Version | License | Workspace Consumer | Engineering Rationale / Compatibility Notes |
| :--- | :---: | :---: | :--- | :--- |
| `typescript` | `5.9.3` | Apache-2.0 | `core`, root | **Exact pin to 5.9.x JS Compiler API.** Guarantees identical `ts.createProgram()` / `ts.createSourceFile()` execution in Node 26 and browser Web Workers without TS 7.x native binary (`tsgo`) bundling friction. |
| `zod` | `4.6.7` | MIT | `core`, `mcp`, `cli`, `web` | **Verified compatible** with `@modelcontextprotocol/sdk@1.32.2` (`peerDependencies: { zod: "^3.25 || ^4.0" }`). Single schema source of truth for CLI, MCP tools, Elicitation forms, and Web JSON import. |
| `@modelcontextprotocol/sdk` | `1.32.2` | MIT | `mcp` | MCP Server + Nov 24 Elicitation Form Mode (`elicit_scope_waiver`). |
| `@cfworker/json-schema` | `4.1.1` | MIT | `mcp` | Required peer dependency of `@modelcontextprotocol/sdk@1.32.2`. |
| `parse-diff` | `0.14.0` | MIT | `core` | Unified diff parser. **CRITICAL:** Do NOT install `@types/parse-diff` (returns `404 Not Found` on npm); `parse-diff@0.14.0` ships bundled `index.d.ts`. |
| `picomatch` | `4.0.7` | MIT | `core` | Pure-JS POSIX glob matcher for `.kiro/specs/` scope rules & waiver globs (runs identically in Node + Web Worker). |
| `@types/picomatch` | `4.0.3` | MIT | `core` (dev) | Type definitions for `picomatch`. |
| `js-yaml` | `4.1.0` | MIT | `core` | Safe YAML frontmatter / `.kiro/specs/` contract parser (`yaml.load` with `JSON_SCHEMA`—no arbitrary tag execution). |
| `@types/js-yaml` | `4.0.9` | MIT | `core` (dev) | Type definitions for `js-yaml`. |
| `commander` | `15.1.0` | MIT | `cli` | Deterministic CLI flag/subcommand parser. |
| `fast-check` | `4.11.0` | MIT | `core` (dev) | Property-Based Testing for the 5 core engine invariants. |
| `vitest` | `5.1.2` | MIT | root (dev) | Unit + PBT test runner and LCOV producer. |
| `@vitest/coverage-v8` | `5.1.2` | MIT | root (dev) | V8 LCOV coverage generator feeding Layer 2. |
| `@stryker-mutator/core` | `10.1.1` | Apache-2.0 | root (dev) | Offline non-circular mutation testing oracle for Layer 2 calibration. |
| `@stryker-mutator/vitest-runner` | `10.1.1` | Apache-2.0 | root (dev) | Vitest runner plugin for StrykerJS (`peerDependencies: vitest >= 2.0.0`). |
| `tsup` | `9.0.0` | MIT | root (dev) | ESM + `.d.ts` bundler for `core`, `cli`, `mcp`. |
| `@types/node` | `26.6.11` | MIT | root (dev) | Node 26 type definitions (dev-only; never imported by `@fluorodiff/core/browser`). |

---

## 2. Shared Single-Pass TypeScript Compiler API Architecture

### 2.1 Execution Pipeline (One Program Pass Across All 4 Layers)

Rather than parsing files 4 separate times or shelling out to external linters, FluoroDiff builds **one immutable `SharedAnalysisContext`** per PR scan and hands it to all 4 layers in parallel/sequence:

```text
FullRepoAnalyzeInput
   │
   ▼
[Stage 0: Guardrails & Diff Parse]
   ├─ Validate via FullRepoAnalyzeInputSchema.parse()
   ├─ Enforce Mode B caps (maxFiles <= 25, maxFileBytes <= 512KB, deadlineMs <= 15_000)
   ├─ Parse unified diff via parse-diff@0.14.0 -> DiffIndex (added/modified line sets per file)
   └─ Detect policyFilesModified (.kiro/**, tsconfig*.json, vitest.config.*, eslint*, package.json)
   │
   ▼
[Stage 1: Single-Pass TypeScript Program]
   ├─ Build virtual in-memory ts.CompilerHost over input.files (+ disk fallback in Node Mode A)
   ├─ Mode A: ts.createProgram(rootFiles, compilerOptions, host) -> program + program.getTypeChecker()
   ├─ Mode B: ts.createProgram(prFiles, { allowJs: true, noResolve: true, target: ES2022 }, virtualHost)
   │          + build IntraPrSymbolTable (lexical + ES import map, zero node_modules needed)
   └─ Build 1-Hop ImportGraph (file -> resolved local imports) once for Layers 1, 2, 3
   │
   ▼
[Stage 2: 4-Layer Deterministic Pass (Read-Only over SharedAnalysisContext)]
   ├─ Layer 1 (◆ Scope Bloat)       -> Findings + WaivedAuditRecords + PolicyAlerts
   ├─ Layer 2 (▲ Unasserted Cov)    -> Findings (active in Mode A with LCOV; unavailable in Mode B)
   ├─ Layer 3 (✕ Unsafe Data Flow)  -> Findings with linear TaintHop[] (high conf Mode A / med Mode B)
   └─ Layer 4 (⊘ Silent Bypass)     -> Findings (6 AST rules, active in Mode A & Mode B)
   │
   ▼
[Stage 3: Deterministic Priority Stacking & Canonical Hash]
   ├─ Group findings by (file, line), sort by Priority: L3 (1) > L4 (2) > L2 (3) > L1 (4), then ruleId
   ├─ Compute canonical SHA-256 reportHash over sorted findings + diffSha256 + schemaVersion
   └─ Validate & emit FluoroReport via FluoroReportSchema.parse()
```

### 2.2 `FullRepoAnalyzeInput` Interface & Zod Schema (`packages/core/src/schema/input.ts`)

```ts
import { z } from 'zod';

export const ScopeWaiverRecordSchema = z.object({
  waiverId: z.string().min(1),
  fileGlob: z.string().min(1),
  reason: z.string().min(5).max(500),
  approvedBy: z.string().min(1),
  approvedAt: z.iso.datetime(),
  expiresAt: z.iso.datetime().optional(),
  diffSha256: z.string().regex(/^[a-f0-9]{64}$/),
  elicitationSessionId: z.string().min(1),
});
export type ScopeWaiverRecord = z.infer<typeof ScopeWaiverRecordSchema>;

export const AnalysisLimitsSchema = z.object({
  maxFiles: z.number().int().min(1).max(500).default(25),
  maxFileBytes: z.number().int().min(1024).max(2_000_000).default(524_288),
  maxTaintDepth: z.number().int().min(1).max(3).default(3),
  timeoutMs: z.number().int().min(500).max(60_000).default(15_000),
});
export type AnalysisLimits = z.infer<typeof AnalysisLimitsSchema>;

export const FullRepoAnalyzeInputSchema = z.object({
  mode: z.enum(['mode-a', 'mode-b']),
  repoRoot: z.string().optional(),
  prIdentifier: z.string().default('local-working-tree'),
  diffText: z.string(),
  /** Virtual file map (POSIX repo-relative path -> UTF-8 source). Required for all changed TS/JS files. */
  files: z.record(z.string(), z.string()),
  /** Contents of .kiro/specs/** files (POSIX repo-relative path -> UTF-8 markdown/yaml). */
  specsDirFiles: z.record(z.string(), z.string()).default({}),
  /** Raw Vitest v8 LCOV text (Mode A). Omit in Mode B. */
  lcovContent: z.string().optional(),
  /** Audited human waivers produced via MCP Elicitation Form Mode. */
  waivers: z.array(ScopeWaiverRecordSchema).default([]),
  /**
   * Explicitly tracks policy/governance files touched in the PR (.kiro/**, tsconfig*.json,
   * vitest.config.*, eslint*, package.json). Auto-populated from diffText if omitted, or
   * passed directly by Kiro CLI V3 PreToolUse / SubagentStop hooks.
   */
  policyFilesModified: z.array(z.string()).optional(),
  /** Optional tsconfig compilerOptions subset (JSON-serializable). */
  compilerOptions: z.record(z.string(), z.unknown()).optional(),
  limits: AnalysisLimitsSchema.optional(),
});
export type FullRepoAnalyzeInput = z.infer<typeof FullRepoAnalyzeInputSchema>;
```

**`policyFilesModified` Contract:**
- Protected path patterns: `.kiro/**`, `tsconfig*.json`, `vitest.config.*`, `eslint.config.*`, `.eslintrc*`, `biome.json`, `stryker.config.*`, `package.json`.
- If `input.policyFilesModified` is omitted, Stage 0 computes it deterministically from `diffText`. If provided by a hook, Stage 0 unions it with the diff-derived set (fail-closed: a caller cannot hide a policy modification).
- Any non-empty `policyFilesModified` array populates `report.policyAlert` (`{ tampered: true, files: string[], blockedByDefault: true }`) and can NEVER be waived by Layer 1 1-hop imports.

### 2.3 `FluoroReport` Zod Schema & Priority Stacking (`packages/core/src/schema/report.ts`)

```ts
import { z } from 'zod';

export const LayerIdSchema = z.enum(['L1', 'L2', 'L3', 'L4']);
export type LayerId = z.infer<typeof LayerIdSchema>;

export const LAYER_META = {
  L3: { glyph: '✕', priority: 1, name: 'Unsafe Data Flow',       token: '--fluoro-l3-taint' },
  L4: { glyph: '⊘', priority: 2, name: 'Silent Failure & Bypass', token: '--fluoro-l4-bypass' },
  L2: { glyph: '▲', priority: 3, name: 'Unasserted Coverage',     token: '--fluoro-l2-illusion' },
  L1: { glyph: '◆', priority: 4, name: 'Out-of-Scope Bloat',      token: '--fluoro-l1-scope' },
} as const;

export const TaintHopSchema = z.object({
  kind: z.enum(['source', 'transform', 'sink']),
  file: z.string(),
  line: z.number().int().min(1),
  column: z.number().int().min(1),
  symbol: z.string(),
  snippet: z.string().max(240),
  depth: z.number().int().min(0).max(3),
});
export type TaintHop = z.infer<typeof TaintHopSchema>;

export const FindingSchema = z.object({
  id: z.string(), // deterministic hash: sha256(layer|ruleId|file|line|column|symbol).slice(0, 12)
  layer: LayerIdSchema,
  glyph: z.enum(['◆', '▲', '✕', '⊘']),
  ruleId: z.string(), // e.g., FD-L1-01, FD-L2-02, FD-L3-01, FD-L4-01
  severity: z.enum(['critical', 'high', 'medium', 'low']),
  confidence: z.enum(['high', 'medium']),
  file: z.string(),
  line: z.number().int().min(1),
  endLine: z.number().int().min(1),
  column: z.number().int().min(1),
  title: z.string(),
  message: z.string(),
  remediation: z.string(),
  waived: z.boolean().default(false),
  waiverId: z.string().optional(),
  autoRepairableInBrowser: z.boolean().default(false),
  taintTrace: z.array(TaintHopSchema).min(2).max(5).optional(),
  coverageMeta: z.object({
    lcovHits: z.number().int().min(0),
    strongAssertions: z.number().int().min(0),
    weakAssertions: z.number().int().min(0),
    helperAssertionsResolved: z.number().int().min(0),
    mockDensityRatio: z.number().min(0),
    testFiles: z.array(z.string()),
  }).optional(),
});
export type Finding = z.infer<typeof FindingSchema>;

export const LayerAvailabilitySchema = z.object({
  status: z.enum(['active', 'degraded', 'unavailable']),
  reason: z.string(),
});

export const LineStackEntrySchema = z.object({
  file: z.string(),
  line: z.number().int().min(1),
  primaryFindingId: z.string(),
  primaryLayer: LayerIdSchema,
  primaryGlyph: z.enum(['◆', '▲', '✕', '⊘']),
  allFindingIds: z.array(z.string()).min(1),
});

export const FluoroReportSchema = z.object({
  schemaVersion: z.literal('1.0.0'),
  mode: z.enum(['mode-a', 'mode-b']),
  prIdentifier: z.string(),
  diffSha256: z.string().regex(/^[a-f0-9]{64}$/),
  reportHash: z.string().regex(/^[a-f0-9]{64}$/),
  durationMs: z.number().min(0),
  truncated: z.boolean().default(false),
  truncatedReason: z.string().optional(),
  policyAlert: z.object({
    tampered: z.boolean(),
    files: z.array(z.string()),
    blockedByDefault: z.boolean(),
  }),
  layerAvailability: z.object({
    L1: LayerAvailabilitySchema,
    L2: LayerAvailabilitySchema,
    L3: LayerAvailabilitySchema,
    L4: LayerAvailabilitySchema,
  }),
  summary: z.object({
    totalBlocking: z.number().int().min(0),
    totalWaived: z.number().int().min(0),
    byLayer: z.object({
      L1: z.number().int().min(0),
      L2: z.number().int().min(0),
      L3: z.number().int().min(0),
      L4: z.number().int().min(0),
    }),
    filesAnalyzed: z.number().int().min(0),
  }),
  findings: z.array(FindingSchema),
  lineStacks: z.array(LineStackEntrySchema),
  waivedAuditLog: z.array(z.object({
    waiverId: z.string(),
    file: z.string(),
    approvedBy: z.string(),
    reason: z.string(),
    elicitationSessionId: z.string(),
  })),
});
export type FluoroReport = z.infer<typeof FluoroReportSchema>;
```

---

## 3. Detailed 4-Layer Algorithms, Data Structures & FP/FN Bounds

### 3.1 Layer 1 (`◆` Out-of-Scope Bloat)

**Purpose:** Catch AI agents silently editing unrelated modules, refactoring outside spec boundaries, or sneaking in unrequested files while CI stays green.

**Inputs from `SharedAnalysisContext`:** `diffIndex`, `specsDirFiles`, `importGraph`, `waivers`, `policyFilesModified`.

**Algorithm:**
1. **Spec Contract Extraction (`parseKiroSpecs`):**
   - If `Object.keys(specsDirFiles).length === 0`, mark `layerAvailability.L1 = { status: 'unavailable', reason: 'No .kiro/specs/ files found in repository' }` and emit 0 Layer 1 findings (transparent Mode B behavior).
   - **Primary contract:** Explicitly parse `.kiro/specs/fluorodiff-contract.json` first (validated via Zod) to load canonical `scope.include`, `scope.exclude`, `scope.allowOneHopImports` (default `true`), and custom taint definitions.
   - **Markdown merge:** Merge any `.kiro/specs/**/*.md` (`requirements.md`, `design.md`, `tasks.md`) YAML frontmatter (`scope.include`, `scope.exclude`, `scope.allowOneHopImports`) and explicit file paths/globs referenced inside markdown code spans matching `^[\w./-]+\.(ts|tsx|js|jsx|mjs|cjs|json|yaml|yml)$` under `## Scope`, `## Files`, or `## Tasks` sections.
   - Compile `includeMatchers` and `excludeMatchers` via `picomatch` (`dot: true`, POSIX normalized).
2. **1-Hop Import Closure (`computeOneHopAllowed`):**
   - For every file `F` in `input.files` that matches `includeMatchers` (and not `excludeMatchers`), inspect its outgoing `importGraph.edges(F)` (resolved relative imports + tsconfig path aliases from `ts.resolveModuleName`).
   - Add each directly imported local file `G` (distance = 1) to `oneHopAllowedSet` unless `G` matches `excludeMatchers` or `policyFilesModified`.
   - Distance ≥ 2 imports are **not** auto-allowed (prevents transitive scope creep across the whole repo).
3. **Waiver & Policy Evaluation:**
   - For each modified/added file `P` in `diffIndex`:
     - If `P` is in `policyFilesModified`: emit `FD-L1-02` (`high`, non-waivable via 1-hop) unless explicitly listed in `.kiro/specs/` `scope.include` AND not `.kiro/**` itself.
     - Else if `P` matches `excludeMatchers`: emit `FD-L1-01` (`high`, Out-of-Scope Excluded File).
     - Else if `P` matches `includeMatchers` OR `oneHopAllowedSet.has(P)`: in-scope (pass).
     - Else check `waivers`: find a `ScopeWaiverRecord` where `picomatch(w.fileGlob)(P)` is true, `w.diffSha256 === diffSha256`, and (`!w.expiresAt || Date.parse(w.expiresAt) > now`).
       - If valid waiver found: emit `FD-L1-01` with `waived: true, waiverId: w.waiverId` and append to `waivedAuditLog`.
       - Otherwise: emit blocking `FD-L1-01` (`medium`, anchored to the first added/modified hunk line of `P`).

**False-Positive / False-Negative Bounds:**
- **FP Bound:** Shared utility/type files directly imported by an in-scope file are automatically cleared by the 1-hop closure; legitimate emergency edits outside spec are cleared with an audited MCP Elicitation waiver (`elicit_scope_waiver`).
- **FN Bound:** Edits inside an in-scope file that add unrelated helper functions are not flagged by Layer 1 (file-granularity by design; semantic bloat inside an in-scope file is caught by Layer 2 if untested/unasserted). Dynamic `import(variable)` paths cannot be resolved statically for 1-hop inclusion (fail-closed: flagged as out-of-scope unless waived).

---

### 3.2 Layer 2 (`▲` Unasserted Coverage / Illusion Tests)

**Purpose:** Expose AI-generated "green CI" tests that execute diff lines (giving 100% LCOV coverage) without verifying behavior—via zero assertions, weak assertions (`toBeDefined()`), or excessive mocking.

**Mode Availability:**
- **Mode A (Local CLI / CI / Crew / Fixtures):** `active` when `lcovContent` is provided.
- **Mode B (Public GitHub PR URL):** `unavailable` (`"Requires local Vitest v8 LCOV — drop FluoroReport.json"`). Zero untrusted code execution.

**Data Structures:**
- `LcovMap`: `Map<RepoPath, Map<LineNumber, HitCount>>` parsed from Vitest v8 `lcov.info` (`SF:`, `DA:line,hits`, `end_of_record`).
- `TestSuiteProfile`: Per test file (`*.test.ts`, `*.spec.ts`, `__tests__/**`), extracted via single-pass TS AST walk over `it(...)` / `test(...)` blocks:
  - `importedTargets: Set<RepoPath>` (resolved via `importGraph` up to 1 hop).
  - `strongAssertionCount: number`
  - `weakAssertionCount: number`
  - `helperAssertionCount: number` (resolved via 1-hop helper tracing)
  - `mockCallCount: number` (`vi.mock`, `vi.fn`, `vi.spyOn`, `jest.mock`, `jest.fn`, `jest.spyOn`)

**Assertion Classification & 1-Hop Helper Tracing Algorithm:**
1. **Strong Assertions (count +1 each):**
   - `expect(x).toBe(...)`, `.toEqual(...)`, `.toStrictEqual(...)`, `.toMatchObject(...)`, `.toContain(...)`, `.toContainEqual(...)`, `.toHaveLength(...)`, `.toThrow(...)`, `.toThrowError(...)`, `.toReject(...)`, `.toHaveBeenCalledWith(...)`, `.toHaveBeenLastCalledWith(...)`, `.toHaveBeenNthCalledWith(...)`, `.toMatchSnapshot()`, `.toMatchInlineSnapshot(...)`, `.toBeGreaterThan*`, `.toBeLessThan*`, `.toBeCloseTo(...)`.
   - Node `assert.strictEqual`, `assert.deepStrictEqual`, `assert.throws`, `assert.rejects`, `assert.match`.
2. **Weak Assertions (tracked separately; do NOT satisfy strong-assertion requirement alone):**
   - `expect(x).toBeDefined()`, `.toBeUndefined()`, `.toBeTruthy()`, `.toBeFalsy()`, `.not.toBeNull()`, `.not.toBeUndefined()`, `.toHaveBeenCalled()` (with zero argument verification), `expect(typeof x).toBe('object')`.
   - If a test block has `strongAssertions + helperAssertions === 0 && weakAssertions > 0`, flag `FD-L2-02` (**Weak-Assertion-Only Illusion Test**).
3. **1-Hop Helper Tracing (Fixes False Positives on `assertValidOrder(res)`):**
   - Inside any `it`/`test` callback body, when encountering a `ts.CallExpression` whose callee identifier matches `^(assert|expect|verify|check|validate)[A-Z_]` OR resolves to a local/1-hop-imported helper function in `program`:
     - Resolve the target `ts.FunctionDeclaration` / `ts.ArrowFunction` / `ts.FunctionExpression` (via `TypeChecker.getSymbolAtLocation()` or lexical lookup, **max depth = 1**, cycle-guarded via `visitedSymbols`).
     - Run the exact same Strong/Weak assertion counter on the helper's AST body.
     - Credit resolved strong assertions to `helperAssertionsResolved` (and weak assertions to `weakAssertions`).
4. **Line-Level Illusion Verdict:**
   - For each diff-added/modified executable line `L` in non-test file `F` where `LcovMap.get(F)?.get(L) > 0`:
     - Find all test files `T` in `TestSuiteProfile` that import `F` (directly or via 1-hop barrel `index.ts`).
     - Aggregate `totalStrong = sum(strong + helper)`, `totalWeak = sum(weak)`, `mockDensity = sum(mocks) / (totalStrong + 1)`.
     - Emit:
       - `FD-L2-01` (`high`, **Unasserted Covered Line**): `LcovHits > 0` AND `totalStrong === 0 && totalWeak === 0`.
       - `FD-L2-02` (`high`, **Weak-Assertion-Only Coverage**): `LcovHits > 0` AND `totalStrong === 0 && totalWeak > 0`.
       - `FD-L2-03` (`medium`, **Over-Mocked Illusion Test**): `LcovHits > 0` AND `mockDensity > 3.0` AND `sum(mocks) >= 4`.
   - Coalesce contiguous flagged lines in the same function/hunk into a single `Finding` (`line..endLine`) to avoid visual spam.

**Non-Circular Offline Calibration with StrykerJS:**
- `stryker.config.mjs` runs `@stryker-mutator/core@10.1.1` + `@stryker-mutator/vitest-runner@10.1.1` offline against `packages/fixtures` (never at runtime in CLI/Web).
- `packages/core/test/calibration/stryker-calibrate.ts` compares Layer 2's flagged line set `L2_flagged` against StrykerJS's `Survived` mutant line set `M_survived`:
  - Calibration Gate: `Precision = |L2_flagged ∩ M_survived| / |L2_flagged| >= 0.85` and `Recall >= 0.80` on illusion-test fixtures.
  - Calibration report is committed as `packages/fixtures/calibration-report.json` for Devpost verification.

**False-Positive / False-Negative Bounds:**
- **FP Bound:** 1-hop helper tracing eliminates FPs on modular assertion helpers (`assertValidOrder`, `expectErrorResponse`); coalescing prevents per-line flooding; test files themselves are excluded from LCOV targets.
- **FN Bound:** A test that asserts one unrelated property (`expect(res.status).toBe(200)`) while ignoring a mutated branch in a 50-line function can evade file-level assertion counting (accepted static bound vs. running StrykerJS live; documented honestly in calibration report). Helpers nested ≥ 2 hops deep are not expanded.

---

### 3.3 Layer 3 (`✕` Unsafe Data Flow — Diff-Scoped Bounded Interprocedural Compiler Taint)

**Purpose:** Detect untrusted external/HTTP/MCP data flowing into dangerous sinks across up to 3 call hops, rendered as a linear `Source → Transform → Sink` autopsy strip.

**Taint Lattice:**
```text
Untrusted(sourceKind, hopChain)  >  Sanitized(sanitizerName)  >  Clean
```
Join operator `⊔`: `Untrusted ⊔ Clean = Untrusted`, `Untrusted ⊔ Sanitized = Untrusted` (conservative join at `if/else` merge points; sanitized only when ALL reaching paths pass through a sanitizer or an early-return guard).

**Curated Catalogs:**
1. **Taint Sources (`FD-L3-SRC`):**
   - HTTP/Web: `req.body`, `req.query`, `req.params`, `req.headers`, `req.cookies`, `request.json()`, `request.text()`, `URLSearchParams.get()`, `window.location.search`, `window.location.hash`.
   - MCP / Agent Tool Inputs: handler parameter `args` / `params.arguments` in `server.tool(...)`, `server.registerTool(...)`, `setRequestHandler(CallToolRequestSchema, ...)`.
   - External/CLI: `process.argv`, `process.env.*` (only for shell/SQL/eval sinks), `JSON.parse(tainted)`.
   - Custom `.kiro/specs/` taint contracts: Parse `.kiro/specs/fluorodiff-contract.json` (`taint.sources`, `taint.sinks`, `taint.sanitizers`) first, then merge any `.kiro/specs/**/*.md` YAML frontmatter taint entries at runtime.
2. **Curated Sanitizer Allowlist (Clears Taint → `Sanitized`):**
   - Schema validation: `*.parse(x)`, `*.safeParse(x)` (Zod), `valibot.parse(...)`.
   - HTML/XSS: `DOMPurify.sanitize(x)`, `escapeHtml(x)`, `encodeURIComponent(x)` (URL context).
   - SQL Parameterization: tagged template `` sql`...${x}...` `` (when tagged with `sql`/`Prisma.sql`), `db.query(staticSql, [x])` (tainted var in parameter array arg index ≥ 1, NOT interpolated into arg 0), `knex.where({ col: x })`, `prisma.*.find*(...)`.
   - Path Containment: `path.basename(x)`, or explicit guard `resolved.startsWith(allowedRoot + path.sep)` dominating the sink in the same block.
   - Primitive coercion: `Number(x)`, `parseInt(x, 10)`, `Boolean(x)` (clears SQL/command/path injection).
3. **Dangerous Sinks (`FD-L3-01`..`FD-L3-06`):**
   - `FD-L3-01` Command Injection: `child_process.{exec,execSync}`, `spawn`/`spawnSync` with `{ shell: true }`.
   - `FD-L3-02` Code Injection: `eval(...)`, `new Function(...)`, `vm.runInContext(...)`.
   - `FD-L3-03` SQL Injection: `db.query` / `pool.query` / `client.execute` / `$queryRawUnsafe` where arg 0 is a `TemplateExpression` or `+` `BinaryExpression` containing a tainted value.
   - `FD-L3-04` XSS: `dangerouslySetInnerHTML={{ __html: x }}`, `*.innerHTML = x`, `document.write(x)`.
   - `FD-L3-05` Path Traversal: `fs.{readFile,readFileSync,writeFile,writeFileSync,rm,unlink}` on tainted path without `path.basename` or root-containment guard.
   - `FD-L3-06` SSRF: `fetch(x)` / `axios.get(x)` where full URL or host is tainted.

**Bounded Interprocedural Algorithm (Depth ≤ 3):**
1. **Diff-Scoped Seeding:** Collect all enclosing `FunctionLikeDeclaration` (and top-level `SourceFile` statements) overlapping any diff hunk, plus their direct 1-hop callers/callees in `importGraph`.
2. **Intra-Procedural Statement Transfer (`analyzeFunction(fn, paramTaintMap, depth, callStack)`):**
   - Maintains `env: Map<SymbolKey, TaintState>`.
   - Seeds `env` with `paramTaintMap` + any direct Source expressions encountered inside `fn`.
   - Propagates taint through:
     - `VariableDeclaration` / `BinaryExpression (=)` (including object/array destructuring `const { id } = req.body`),
     - `TemplateExpression` & string `+` concatenation (records a `transform` hop if expression reshapes the value),
     - `PropertyAccessExpression` (`obj.prop` inherits taint from `obj`),
     - `AwaitExpression`, `AsExpression`, `ParenthesizedExpression`, ternary `ConditionalExpression` (conservative join).
   - **Sanitizer Interception:** If an expression matches the Curated Sanitizer Allowlist (or is inside a branch dominated by a `safeParse().success` / `startsWith(root)` guard), transition `env[sym] = Sanitized(name)` and stop propagation for that binding.
   - **Interprocedural Call Step:** When encountering `callee(arg0, arg1, ...)` where at least one `arg_i` is `Untrusted` AND `depth < limits.maxTaintDepth` (hard cap `3`):
     - Resolve `callee` target declaration:
       - **Mode A (Type-Aware):** `typeChecker.getSymbolAtLocation(callee)` → follow `getAliasedSymbol()` → declaration in `program`. (`confidence: 'high'`).
       - **Mode B (Syntactic + Intra-PR Symbol-Table Fallback):** Resolve via `IntraPrSymbolTable` (maps local `function`/`const` declarations + named/default ES `import` bindings across the PR's changed files, never relying on `node_modules`). (`confidence: 'medium'`, sets `layerAvailability.L3 = { status: 'degraded', reason: 'Syntactic + intra-PR symbol-table taint (no node_modules)' }`).
     - Cycle guard: if `calleeKey` is already in `callStack`, skip (guarantees termination on mutual recursion).
     - Recurse `analyzeFunction(targetFn, mappedParamTaint, depth + 1, [...callStack, calleeKey])`, appending a `transform` hop for the call boundary.
     - If `targetFn` returns a tainted value, propagate returned `Untrusted` state to the call-site assignment.
   - **Sink Emission:** When a tainted expression reaches a Sink call/assignment AND at least one hop in `hopChain` lies on a diff-modified file/hunk:
     - Normalize `hopChain` into a strictly linear, acyclic `TaintHop[]` array: `[source, ...transforms (0..3), sink]` (length `2..5`).
     - Emit `Finding` anchored at the Sink line (`layer: 'L3'`, `glyph: '✕'`, `severity: 'critical'`).

**False-Positive / False-Negative Bounds:**
- **FP Bound:** Curated sanitizer allowlist (`zod`, `DOMPurify`, parameterized SQL, `path.basename`, numeric coercion) suppresses >90% of naive syntactic FPs; diff-scoping ensures untouched legacy code never fires.
- **FN Bound:** Data flows deeper than 3 call hops, dynamic reflection (`obj[computedKey]`), event-emitter/database round-trips, or higher-order callback indirection (`arr.map(fn)` where `fn` is passed across modules) are outside the depth-3 static budget (bounded intentionally for `<15s` Mode B worker SLA and zero timeouts).

---

### 3.4 Layer 4 (`⊘` Silent Failure & Bypass — 6-Rule TS AST Detector)

**Purpose:** Deterministically catch AI agents hiding errors, disabling checks, or bypassing tests/types to manufacture a green CI badge. Runs identically in Mode A and Mode B (`active` in both).

**Diff-Scope Rule:** Every Layer 4 rule ONLY evaluates AST nodes and comment trivia whose start/end line overlaps an **added or modified line** in `diffIndex` (never flags untouched pre-existing code).

| Rule ID | Name | Exact AST / Trivia Detection Pattern | Severity | Live Browser Repair (Mode A) |
| :--- | :--- | :--- | :---: | :---: |
| `FD-L4-01` | **Swallowed Catch Block** | `ts.CatchClause` whose `block.statements` is empty (`catch {}`), contains only comments, or contains only `console.{log,warn,debug}` calls with zero `throw`, `return`, or error-handler call (`logger.error`, `reportError`, `captureException`). | `high` | **Yes** (inserts structured error rethrow / `throw err;` + re-scans live) |
| `FD-L4-02` | **Swallowed Promise Rejection** | `ts.CallExpression` on `.catch(...)` whose callback is an empty arrow/function (`() => {}`), returns literal `undefined`/`null`/`void 0`, or is `Boolean`/`noop`. | `high` | No |
| `FD-L4-03` | **Test Suite Bypass** | `ts.CallExpression` matching `(it\|test\|describe\|suite).(skip\|only\|todo)` or global `xit`, `xdescribe`, `fit`, `fdescribe` added in diff. | `critical` | **Yes** (un-skips `it.skip`/`test.skip` for Mode A Fixture 2 + re-scans live) |
| `FD-L4-04` | **TypeScript Suppression** | Single-line or multi-line comment on diff-added lines matching `/@(ts-ignore|ts-nocheck)\b/` (always flagged) or `/@ts-expect-error\b/` with no descriptive justification (`< 10` chars after directive). | `high` | **Yes** (removes `@ts-ignore` directive + re-scans live) |
| `FD-L4-05` | **Linter Suppression** | Comment on diff-added lines matching `/\b(eslint-disable(-next-line|-line)?|biome-ignore|oxlint-disable)\b/`. | `medium` | No |
| `FD-L4-06` | **Unsafe Type Escape** | In non-test files: `ts.AsExpression` to `any` (`x as any`), double-cast `as unknown as T`, or chained `ts.NonNullExpression` (`a!.b!`). | `medium` | No |

**False-Positive / False-Negative Bounds:**
- **FP Bound:** `FD-L4-01` explicitly permits catch blocks that rethrow, return an error result object, or invoke an error telemetry sink; `FD-L4-06` skips `*.test.ts`/`*.spec.ts` files where `as any` is common in mock setups.
- **FN Bound:** Intentional no-op catch blocks that call a dummy helper `ignoreError(e)` without rethrowing will not trigger `FD-L4-01`; `/* eslint-disable */` placed outside the diff hunk (above the modified lines) is not flagged because scanning is diff-scoped.

---

## 4. Exact 5 `fast-check` Property-Based Testing (PBT) Invariants

Located in `packages/core/test/pbt.invariants.test.ts` (`fast-check@4.11.0`, deterministic CI seed `seed: 20261126`, `numRuns: 100` per invariant in CI, `endOnFailure: false` to enable full shrinking).

| # | Invariant Name | Generator Bounds (`fast-check` Arbitraries) | Mathematical Property Checked |
| :-: | :--- | :--- | :--- |
| **1** | **Determinism & Permutation Invariance** | `fc.array(arbTsFile, { minLength: 1, maxLength: 8 })` + `fc.shuffledSubarray` of file-map keys and diff file blocks; `numRuns: 100`. | For any input `I` and any permutation `π(I)` of `files` keys or `specsDirFiles` keys: `JSON.stringify(analyze(I)) === JSON.stringify(analyze(π(I)))` (excluding `durationMs`) AND `report.reportHash` is byte-identical. |
| **2** | **Diff-Scope Locality & Empty-Diff Zeroing** | `arbSyntheticRepo` (`1..6` files, `1..40` lines/file) paired with `arbUnifiedDiff` (`0..15` added lines); `numRuns: 100`. | (a) If `diffText.trim() === ""`, then `report.findings.length === 0` and `report.lineStacks.length === 0`. (b) For every finding `f`, `f.file` exists in `input.files` and `1 <= f.line <= f.endLine <= lineCount(f.file)`. |
| **3** | **Priority Stacking Totality & Monotonicity** | `arbMultiLayerLineCollision` generating synthetic diffs that trigger arbitrary non-empty subsets `S ⊆ {L1, L2, L3, L4}` on the same `(file, line)`; `numRuns: 150`. | For every `LineStackEntry` at `(file, line)`: `primaryLayer === argmin_{L ∈ S} PRIORITY[L]` where `PRIORITY = { L3: 1, L4: 2, L2: 3, L1: 4 }`, `primaryGlyph === LAYER_META[primaryLayer].glyph`, and `allFindingIds` contains `primaryFindingId` with no duplicates. |
| **4** | **Bounded Taint Termination & Sanitizer Soundness** | `arbCallGraph` (`2..8` functions, edges including **cycles / mutual recursion**, call chain depth `1..6`, optional allowlisted sanitizer node `zod.parse` / `DOMPurify.sanitize` injected on edge); `numRuns: 100`, per-run budget `< 500ms`. | (a) Analyzer always terminates (zero stack overflow on cycles). (b) Every emitted `taintTrace` is strictly acyclic, starts with `source`, ends with `sink`, has `2 <= hops.length <= 5`, and `max(hop.depth) <= 3`. (c) Injecting an allowlisted sanitizer on all paths from source to sink strictly eliminates the `FD-L3-*` finding. |
| **5** | **Schema Round-Trip & Waiver Isolation** | `arbFullRepoAnalyzeInput` + `arbScopeWaiverRecord` matching a subset of out-of-scope files; `numRuns: 100`. | (a) `FluoroReportSchema.parse(JSON.parse(JSON.stringify(report)))` succeeds with deep equality. (b) Adding a valid `ScopeWaiverRecord` strictly reduces or preserves `summary.byLayer.L1` (non-waived), NEVER reduces `summary.byLayer.{L2,L3,L4}`, and NEVER clears `policyAlert.tampered`. |

### 4.1 Documented Build-Time Counterexample (Devpost PBT Write-Up Artifact)
During development of Invariant 4, `fast-check` will be run against the initial taint walker and any shrunk minimal counterexample (e.g., a 2-function mutual recursion `f(x) -> g(x) -> f(x)` or a `try/catch` variable shadowing bug where `const x = zod.parse(x)` in a nested block accidentally left the outer tainted binding active) will be recorded verbatim as a regression test in `packages/core/test/pbt.regressions.test.ts` with its exact `seed` and `path` for the Devpost PBT probe.

---

## 5. Key Interface Contracts Exported for Downstream Plans

Downstream plans (`02-kiro-surfaces-mcp-and-crew.md`, `03-web-workbench-and-ux.md`, `04-demo-testing-and-submission.md`) consume ONLY these stable exports from `@fluorodiff/core`:
- `analyzeFullRepo(input: FullRepoAnalyzeInput): Promise<FluoroReport>` (Node entry `@fluorodiff/core`)
- `analyzeStaticPr(input: FullRepoAnalyzeInput): Promise<FluoroReport>` (Browser/Worker entry `@fluorodiff/core/browser`, forces `mode: 'mode-b'`)
- `applyBrowserAstRepair(source: string, finding: Finding): { repairedSource: string; patchDiff: string } | null` (Live Mode A in-browser repair for `FD-L4-01`, `FD-L4-03`, and `FD-L4-04`)
- `FullRepoAnalyzeInputSchema`, `FluoroReportSchema`, `ScopeWaiverRecordSchema`, `LAYER_META` (`@fluorodiff/core/schema`)
- CLI exit codes (consumed by hooks & Crew `accept_eval`): `0` (clean / waived only), `1` (blocking findings in L1–L4), `2` (`policyAlert.tampered === true`), `3` (invalid input / internal error).
