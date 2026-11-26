# FluoroDiff — Web Workbench, UX & Zero-Cost Deployment Plan

> **Scope:** Complete, implementation-ready specification for `apps/web` (React + Vite + TypeScript), the **Sunlit → Ultraviolet Darkroom (`[B]`)** visual design system, **Mode A** (3 zero-login fixtures + live in-browser AST repair + hash-verified Kiro CLI replay + local `FluoroReport` JSON import), **Mode B** (edge-proxied static live GitHub PR scan in an isolated Web Worker), and **$0-cost deployment** guaranteed live through **January 29, 2027**.
> **Target Judging Anchors:** Floor Mesters (20% Design — WCAG AAA, Cloudscape-grade ergonomics, functional theming), Sameer Ali (20% Presentation — 0:00–0:15 `[B]` blacklight hook, zero-friction interactive craft), Geethanjali Jayakumar Uma (Operational reliability, `/health`, Jan 29, 2027 uptime).
> **License Hygiene:** 100% MIT / Apache-2.0 dependencies only. Zero GPU / zero hosted LLM inference cost.

---

## 1. Visual Design System: Sunlit → Ultraviolet Darkroom (`[B]` Toggle)

All tokens defined here are mirrored verbatim in `.kiro/steering/design-system.md` and enforced via CSS custom properties (`apps/web/src/styles/tokens.css`) plus automated `axe-core` contrast assertions in CI.

### 1.1 Aesthetic Mandate (Costume Contest Craft vs. Plain Dark Mode)
FluoroDiff opens in **Sunlit Mode** — a crisp, familiar, daylight GitHub-style unified diff showing a **green-CI passing PR** (`✓ 42/42 checks passed · 94% coverage`). Nothing looks spooky or broken. Pressing **`[B]`** (or clicking the top-bar **Ultraviolet Darkroom** switch) snaps the workbench into a **forensic ultraviolet darkroom**:
1. **Chromatic Subtraction (Monochrome Base):** All standard syntax highlighting and green/red git diff colors desaturate into cool slate monochrome so *zero* benign code competes for attention.
2. **Fluorescent Revelation:** Only the 4 deterministic AI defect layers fluoresce at **WCAG AAA contrast (≥7:1)** against the darkroom canvas, anchored by non-color geometric gutter glyphs (`◆ ▲ ✕ ⊘`).
3. **Forensic Atmosphere (Non-Intrusive):** A subtle top-center UV lamp radial vignette (`rgba(110, 74, 255, 0.09)`) and ultra-faint horizontal optical scanlines (`2px` repeat, `opacity: 0.035`, `pointer-events: none`) frame the viewport without ever reducing code sharpness or contrast.

### 1.2 Verified WCAG AAA (≥7:1) Color & Contrast Tokens

Every text/glyph foreground token below is verified against its background surface for **WCAG AAA (≥7.0:1)** contrast:

| Token | Sunlit Mode (`data-theme="sunlit"`) | Ultraviolet Darkroom (`data-theme="uv"`) | Verified Contrast Ratio (UV Mode) | Usage |
| :--- | :--- | :--- | :---: | :--- |
| `--bg-canvas` | `#FFFFFF` | `#07080D` | — | Main diff viewport background |
| `--bg-surface` | `#F6F8FA` | `#0E111A` | — | Top bar, side autopsy drawer, cards |
| `--bg-elevated` | `#EEF1F5` | `#151926` | — | Hover states, popovers, code headers |
| `--border-subtle` | `#D0D7DE` | `#232A3B` | — | Hairline dividers, diff hunk borders |
| `--text-primary` | `#1F2328` *(15.7:1)* | `#D6DCE8` | **14.3:1** on `#07080D` | Active labels, drawer headings, diff code on focus |
| `--text-code-mono` | `#1F2328` *(15.7:1)* | `#B4BCCB` | **10.3:1** on `#07080D` | Desaturated monochrome base code in UV mode |
| `--text-muted` | `#525A65` *(7.1:1)* | `#97A2B6` | **7.6:1** on `#07080D` | Line numbers, timestamps, secondary metadata |
| `--diff-add-bg` / `-fg` | `#E6FFEC` / `#116329` *(7.5:1)* | `#101520` / `#9AA6BA` | **7.9:1** on `#101520` | Added lines (saturated in Sunlit → monochrome in UV) |
| `--diff-del-bg` / `-fg` | `#FFEBE9` / `#82071E` *(9.3:1)* | `#12131B` / `#9AA6BA` | **7.8:1** on `#12131B` | Deleted lines (saturated in Sunlit → monochrome in UV) |
| `--layer-3-fg` / `-bg` | *Hidden in Sunlit* | `#FF8AD4` / `#21101C` | **8.4:1** on `#21101C` | **Layer 3 (`✕` Unsafe Data Flow)** — UV Magenta |
| `--layer-4-fg` / `-bg` | *Hidden in Sunlit* | `#FFD166` / `#1F180A` | **11.6:1** on `#1F180A` | **Layer 4 (`⊘` Silent Failure & Bypass)** — UV Amber |
| `--layer-2-fg` / `-bg` | *Hidden in Sunlit* | `#5CE1E6` / `#0A1D21` | **11.1:1** on `#0A1D21` | **Layer 2 (`▲` Unasserted Coverage)** — UV Cyan |
| `--layer-1-fg` / `-bg` | *Hidden in Sunlit* | `#B8FF57` / `#131F0A` | **13.5:1** on `#131F0A` | **Layer 1 (`◆` Out-of-Scope Bloat)** — UV Acid-Lime |
| `--status-clean-fg` | `#116329` *(7.5:1)* | `#7CF29C` / `#0B1F14` | **12.2:1** on `#0B1F14` | Cleared fluorescence / passing `accept_eval` badge |
| `--focus-ring` | `#0969DA` | `#9ECBFF` | **11.8:1** on `#07080D` | `2px solid` keyboard focus ring (`outline-offset: 2px`) |

> **Sunlit Mode Note:** When `data-theme="sunlit"`, defect fluorescence and gutter glyphs are intentionally concealed (`opacity: 0` on UV overlays, standard diff rendering) while a subtle top-bar prompt reads `Press [B] for Ultraviolet Darkroom · N hidden findings` (count optionally revealed only after first toggle or via a subtle forensic indicator so the `0:05` reveal lands cleanly).

### 1.3 Typography & Spatial Grid
- **Code Font:** `'JetBrains Mono', 'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace` at `13px` / `line-height: 20px`, `font-variant-ligatures: none`, `font-variant-numeric: tabular-nums`.
- **UI Font:** `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif` at `13px–14px` body, `600` weight for controls, `tabular-nums` for line numbers, finding counts, and scan latencies.
- **3-Zone Workbench Layout:**
  1. **Top Forensic Bar (`56px` fixed):** Brand mark + Mode Switcher (`Mode A: Forensic` / `Mode B: Live PR Scan`) + Fixture Selector / PR URL Bar + Primary **`[B] Ultraviolet Darkroom`** toggle button + `Import JSON` button.
  2. **Layer Filter & Capability Strip (`40px` fixed):** 4 interactive layer filter pills (`[1] ◆ Scope`, `[2] ▲ Coverage`, `[3] ✕ Data Flow`, `[4] ⊘ Silent Failure`) showing exact counts + Mode B layer-availability badges.
  3. **Split Workspace (`calc(100vh - 96px)`):**
     - **Left/Center (`flex: 1`, min `600px`):** File tree rail (`220px` collapsible) + Unified Diff Viewport with `44px` forensic glyph gutter + `48px` old/new line numbers + code column.
     - **Right Autopsy & Repair Drawer (`400px` desktop; bottom sheet `<1024px`):** Active Finding Details, linear `Source → Transform → Sink` Autopsy Strip, Live In-Browser AST Repair controls, and Hash-Verified Kiro CLI Replay inspector.

### 1.4 `[B]` Toggle Interaction & `prefers-reduced-motion` Specification
- **Trigger:** Keyboard shortcut `b` / `B` (suppressed when `event.target` is `<input>`, `<textarea>`, `<select>`, or `[contenteditable="true"]`) or clicking `#uv-toggle-btn`.
- **ARIA Contract:** `role="switch"` (or `<button aria-pressed="true|false">`), `aria-keyshortcuts="b"`, live region (`aria-live="polite"`) announcing `"Ultraviolet Darkroom enabled. 6 forensic findings revealed across 4 layers."` or `"Sunlit diff mode enabled."`
- **Standard Motion (`@media (prefers-reduced-motion: no-preference)`):**
  - `240ms cubic-bezier(0.22, 1, 0.36, 1)` top-to-bottom UV sweep overlay (`clip-path: inset(0 0 100% 0)` → `inset(0 0 0 0)`), simultaneous `180ms` color desaturation of base syntax/diff tokens, and `40ms` staggered opacity bloom on visible defect gutters.
- **Reduced Motion (`@media (prefers-reduced-motion: reduce)`):**
  - **Zero animation, zero sweep, zero pulse:** `transition: none !important; animation: none !important;`. Immediate single-frame switch between `data-theme="sunlit"` and `data-theme="uv"` with full WCAG AAA fluorescence intact.

### 1.5 Four Non-Color Geometric Gutter Glyphs & Deterministic Priority Stacking

Color is **never** the sole carrier of meaning. Each layer has a unique geometric Unicode/SVG glyph rendered at `14px` inside the `44px` forensic gutter:

| Priority | Layer | Glyph | Shape Name | UV Accent | Meaning |
| :---: | :--- | :---: | :--- | :--- | :--- |
| **1 (Highest)** | **Layer 3** | `✕` | Heavy Cross | `#FF8AD4` | Unsafe Data Flow (interprocedural compiler taint) |
| **2** | **Layer 4** | `⊘` | Slashed Circle | `#FFD166` | Silent Failure & Bypass (swallowed `catch`, `.skip`, `@ts-ignore`) |
| **3** | **Layer 2** | `▲` | Solid Triangle | `#5CE1E6` | Unasserted Coverage / Illusion Test |
| **4 (Lowest)** | **Layer 1** | `◆` | Solid Diamond | `#B8FF57` | Out-of-Scope Bloat (outside `.kiro/specs/` + 1-hop) |

**Deterministic Multi-Layer Line Collision Algorithm:**
When multiple findings target the same `(filePath, lineNumber)`:
1. Filter findings to currently enabled layers (user can toggle layers `1`–`4` on/off).
2. Sort active findings deterministically by:
   ```ts
   const LAYER_PRIORITY: Record<LayerId, number> = { L3: 1, L4: 2, L2: 3, L1: 4 };
   // Comparator: (a, b) => LAYER_PRIORITY[a.layer] - LAYER_PRIORITY[b.layer]
   //   || a.ruleId.localeCompare(b.ruleId)
   //   || a.id.localeCompare(b.id)
   ```
3. **Visual Resolution:**
   - **Row wash & 3px left accent rail:** Strictly inherit `sorted[0]` (the highest-priority active layer).
   - **Forensic gutter cell (`44px`):** Renders `sorted[0].glyph` plus a high-contrast `+{k-1}` stack badge (e.g., `✕ +1`) when `sorted.length > 1`.
   - **End-of-line inline chip:** Displays secondary glyphs (e.g., `⊘ Silent Failure`) as a clickable pill that opens the stacked findings tabs in the Autopsy Drawer.
   - **Screen Reader Label:** `"Line 42 has 2 findings: primary Unsafe Data Flow (Layer 3), plus Silent Failure (Layer 4). Press Enter to inspect."`

### 1.6 Linear `Source → Transform → Sink` Autopsy Strip Component Spec

For every Layer 3 (`✕`) finding, FluoroDiff renders a **strictly linear, 3-stage horizontal autopsy strip** (never a cluttered node-link hairball). It appears both as an **inline expandable callout** directly beneath the sink line in the diff and in full detail inside the Right Autopsy Drawer.

```text
┌───────────────────────────┐     ┌──────────────────────────────┐     ┌──────────────────────────────┐
│ [SOURCE]  MCP_TOOL_ARG    │ ──▶ │ [HOP 1]  PARAM_PASS          │ ──▶ │ [SINK]  SQL_RAW_EXEC         │
│ src/mcp/promo.ts:18:14    │     │ src/checkout/query.ts:31:9   │     │ src/checkout/apply.ts:47:12  │
│ input.promoCode           │     │ buildRawPromoQuery(code)     │     │ db.executeRaw(sql)           │
└───────────────────────────┘     └──────────────────────────────┘     └──────────────────────────────┘
                                         ⚠ Missing Sanitizer: zod.parse() | parameterized query
```

**Component Contract (`TaintAutopsyStrip`):**
- **Props:** `finding: Layer3TaintFinding`, `onJumpToLocation: (file: string, line: number, col: number) => void`, `analysisMode: 'full_typecheck' | 'syntactic_intra_pr'`.
- **Nodes:** Strictly `1` Source node, `0..3` Transform hop nodes (total `2..5` nodes, matching `@fluorodiff/core/schema` `TaintHopSchema` and `depth <= 3`), and `1` Sink node.
- **Node Card Anatomy:**
  - Stage badge (`SOURCE`, `HOP 1`, `HOP 2`, `SINK`) + semantic category tag (`HTTP_REQ_BODY`, `MCP_TOOL_ARG`, `STRING_TEMPLATE`, `SQL_RAW_EXEC`, `EXEC_SHELL`, `UNSAFE_REDIRECT`, `INNER_HTML`).
  - Clickable `file:line:col` jump button (scrolls diff viewport smoothly—or instantly under `prefers-reduced-motion`—and pulses focus ring on that line).
  - Monospace expression excerpt (max 64 chars with title tooltip) + Mode B provenance chip (`Syntactic symbol` when `analysisMode === 'syntactic_intra_pr'`).
- **Missing Sanitizer Footer:** Lists the exact allowlisted sanitizers that would break the taint chain (e.g., `zod.parse`, `DOMPurify.sanitize`, `sql.param`), directly educating the reviewer on the fix.
- **Keyboard Ergonomics:** `role="list"` with `ArrowLeft` / `ArrowRight` roving tabindex across nodes; `Enter` jumps to the focused node's source location.

---

## 2. Mode A (Full 4-Layer Forensic): Curated Fixtures, Live In-Browser AST Repair & Local JSON Import

Mode A requires **zero login, zero API keys, and zero network calls** after initial static asset load.

### 2.1 Three Curated Zero-Login Fixtures (`apps/web/public/fixtures/`)

Each fixture bundles: (a) raw `before` and `after` TypeScript source files, (b) pre-computed full 4-layer `FluoroReport` JSON (including real Vitest v8 LCOV + Stryker-calibrated Layer 2 data and `.kiro/specs/` Layer 1 scope boundaries), and (c) a **SHA-256 hash-verified Kiro CLI repair replay** bundle (`repairedDiff`, `acceptEvalReceipt`, `sha256`).

| Fixture ID | Title & Scenario | Layers Demonstrated | Live In-Browser AST Repair | Kiro CLI Replay |
| :--- | :--- | :--- | :--- | :--- |
| **`checkout-mcp-pr-418`** *(Default Hero)* | **"Green-CI AI Checkout PR"** — AI agent adds promo-code discount; CI is 100% green (`42/42` tests, `94%` coverage) | **All 4 Layers (`◆ ▲ ✕ ⊘`)** + **Multi-layer line collision (`✕ +1`)** | **YES (Live Worker AST Repair):** Fixes swallowed `catch (err) {}` + removes `// @ts-ignore`, re-scans live in Web Worker, clears `⊘` fluorescence in `<60ms` | Hash-verified 4-layer `fluorodiff-exorcist` + `--network=none` `accept_eval` receipt |
| **`auth-webhook-pr-209`** | **"Depth-3 Webhook Redirect Taint & Skipped Security Test"** — Open-redirect taint across 3 functions + `it.skip(...)` | **Layer 3 (`✕` depth-3 chain)** + **Layer 4 (`⊘` `.skip` test bypass)** | **YES (Live Worker AST Repair):** Un-skips `it.skip(...)` → `it(...)` via TS AST transform & re-scans live | Hash-verified 2-layer Kiro CLI repair replay |
| **`scope-waiver-pr-512`** | **"Audited MCP Elicitation Waiver & Helper-Calibrated Tests"** — Shows zero-FP governance & calibration | **Layer 1 (`◆ WAIVED` MCP Elicitation receipt)** + **Layer 2 (`assertValidOrder` 1-hop helper NOT false-flagged)** | N/A (Clean/Waived reference fixture) | Shows full MCP Elicitation Form Mode audit JSON (`waivedBy`, `reason`, `sha256`) |

### 2.2 Live In-Browser AST Repair (Neutralizing the "Pre-Recorded Only" Critique)
To prove genuine real-time remediation in the browser with **$0 LLM cost**:
1. On Fixture 1 (`checkout-mcp-pr-418`) and Fixture 2 (`auth-webhook-pr-209`), every Layer 4 (`⊘`) finding displays a **`⚡ Run Live In-Browser AST Repair`** button inside the Autopsy Drawer.
2. Clicking it sends `{ type: 'AST_REPAIR_AND_RESCAN', files, targetFindingIds }` to the isolated browser **Web Worker** (`fluoro-scan.worker.ts`).
3. Inside the Worker, a deterministic **TypeScript Compiler API AST Transformer** (`ts.transform`) parses the actual TypeScript file, applies the structural AST fix:
   - `FD-L4-01`: transforms empty `catch (e) {}` into `catch (e) { console.error('[FluoroDiff:rethrow]', e); throw e; }`.
   - `FD-L4-04`: removes `// @ts-ignore` / `// @ts-nocheck` comment trivia and inserts an explicit `unknown` type narrowing guard where applicable.
   - `FD-L4-03`: transforms `it.skip(` / `test.skip(` / `describe.skip(` → `it(` / `test(` / `describe(`.
4. The Worker **immediately re-runs the real Layer 3 + Layer 4 TypeScript AST scanner** on the transformed source code, computes a real unified diff against the `before` snapshot, and posts back `{ repairedFiles, updatedUnifiedDiff, freshFindings, clearedFindingIds, elapsedMs }`.
5. The UI updates live: the repaired lines flip from UV Amber (`⊘`) to **UV Clean (`✓ Cleared by Live AST Repair · 34ms`)**, the Layer 4 counter decrements live, and a `Reset Fixture` button lets judges replay the repair at will.
6. Alongside it, a separate clearly badged tab — **`Kiro CLI 4-Layer Replay (Hash-Verified)`** — verifies `crypto.subtle.digest('SHA-256', payload)` client-side in real time and displays `✓ SHA-256 Verified` next to the full 4-layer `fluorodiff-exorcist` + `--network=none` `accept_eval` output. **Zero ambiguity between live in-browser repair and offline CLI replay.**

### 2.3 Drag-and-Drop `Import Local FluoroReport JSON`
- **Entry Points:** Top-bar `Import JSON` button + global drag-over dropzone overlay (`Drop FluoroReport.json to inspect locally`).
- **Validation:** Parsed via `JSON.parse` (size cap `10 MB`) and validated against strict Zod `FluoroReportSchema` (`schemaVersion: "1.0.0"`). Invalid files render a non-destructive toast listing the first 3 Zod path errors.
- **Privacy Guarantee:** 100% client-side `FileReader` processing; zero bytes sent over the network (`Local Only — Never Uploaded` badge).
- **Judge Convenience:** Includes a `Download Sample Report JSON` link in the import modal so any judge can test the import workflow in 2 clicks.

---

## 3. Mode B (Static Live Scan): Public GitHub PR URL + Edge Proxy + Isolated Worker

Mode B lets any judge paste **any public GitHub PR URL** and run a real static forensic scan in seconds, with zero untrusted code execution and hard resource caps.

### 3.1 Explicit Layer-Availability Badges (Zero False Promises)
Because Mode B never executes untrusted PR test suites in the browser/edge, the Mode B header **always** displays 4 explicit capability badges:

| Layer | Badge in Mode B | Behavior |
| :--- | :--- | :--- |
| **Layer 3 (`✕` Data Flow)** | `LIVE · Intra-PR Syntactic + Sanitizer Allowlist` | Runs diff-scoped syntactic + intra-PR symbol-table taint (depth ≤ 3) with curated sanitizer allowlist (`zod`, `DOMPurify`, `validator`, parameterized SQL builders). |
| **Layer 4 (`⊘` Silent Failure)** | `LIVE · 6-Rule TS AST` | Runs all 6 deterministic TypeScript AST rules (`FD-L4-01` swallowed `catch {}`, `FD-L4-02` empty promise `.catch(() => {})`, `FD-L4-03` `.skip`/`.only` test bypass, `FD-L4-04` `@ts-ignore`/`@ts-nocheck`, `FD-L4-05` `eslint-disable`, `FD-L4-06` `as any` / unsafe type escape). |
| **Layer 1 (`◆` Scope Bloat)** | `ACTIVE (.kiro/specs/ found)` **or** `UNAVAILABLE (No .kiro/specs/ in repo)` | Automatically fetches `.kiro/specs/*` from PR head SHA if present; otherwise displays transparent unavailable badge. |
| **Layer 2 (`▲` Coverage)** | `LOCAL ONLY · Drop FluoroReport.json` | Explicitly explains that untrusted test execution is disabled for security; links to 1-command local CLI (`npx fluorodiff scan --json`) + drag-and-drop import. |

### 3.2 Edge-Cached Authenticated GitHub Proxy (`GET /api/github/pr`)
Implemented as a **Cloudflare Pages Function** (`functions/api/github/pr.ts`, with identical signature portable to Vercel Edge Functions):

1. **Strict Input Validation:**
   - Accepts `?url=https://github.com/<owner>/<repo>/pull/<number>`.
   - Rejects non-GitHub URLs, private/non-existent repos, or malformed PR numbers with `400 Bad Request`.
2. **Authenticated Upstream & Edge Caching:**
   - Uses a read-only fine-grained GitHub PAT (`env.GITHUB_READONLY_TOKEN`, scope: `public_repo` read-only, expiration set `>= Feb 15, 2027`) to lift GitHub API quota from `60/hr` to `5,000/hr`.
   - Caches normalized PR bundles in Cloudflare Cache API (`Cache-Control: public, s-maxage=300, stale-while-revalidate=3600`) keyed by `(owner, repo, prNumber, headSha)` so repeated judge scans of the same PR consume **0** GitHub API calls.
   - Per-IP sliding-window guard (`20 requests / 10 minutes`) prevents accidental loops from draining quota.
3. **Hard Guardrails Enforced at Edge Proxy:**
   - **File Count Cap:** Maximum **25 changed TS/JS files** (`.ts`, `.tsx`, `.js`, `.jsx`, `.mts`, `.cts`). Deterministic alphabetical slice if `>25`; returns `truncated: true, totalMatchingFiles: N`.
   - **File Size & Payload Cap:** Skips any single file `>250 KB` or minified (`avgLineLength > 300`), and enforces a **2.5 MB total JSON response cap** (`skippedFiles` array explains every omission).
   - **Optional `.kiro/specs/` Probe:** Single lightweight GitHub contents request for `.kiro/specs` at `headSha` (capped at 10 markdown/yaml files, `100 KB` total).
   - **Graceful Degradation:** On GitHub `403`/`429` or `5xx`, returns structured JSON `{ error: "GITHUB_RATE_LIMITED", retryAfterSec, fallbackRecommended: true }` (`HTTP 503`) and the UI displays an actionable banner with a 1-click button to switch to Mode A's 3 curated fixtures.

### 3.3 Isolated Web Worker Static Scanner (`apps/web/src/workers/fluoro-scan.worker.ts`)
- **Zero Untrusted Execution:** Uses `ts.createSourceFile` + intra-PR symbol table inside a dedicated browser Web Worker. Never runs `eval()`, `new Function()`, user tests, or build scripts.
- **Hard 15-Second Wall-Clock Timeout:** Main thread wraps every worker job in a `15,000 ms` watchdog timer. On timeout, main thread immediately calls `worker.terminate()`, instantiates a fresh worker, and displays a clean `Scan Timed Out (15s limit)` state with the file count processed.
- **Hard 128 MB Memory Cap:** Guaranteed structurally by the `2.5 MB` source payload ceiling + a strict **250,000 AST node budget** checked during traversal (aborting gracefully with `astBudgetExceeded: true` if exceeded) + automatic worker recycling after every 5 Mode B scans (or if `performance.memory.usedJSHeapSize > 96 MB` in Chromium).

---

## 4. Exact API, Worker & State Contracts

### 4.1 `GET /api/github/pr` Response Schema
```ts
export interface GitHubPrProxyResponse {
  pr: {
    owner: string;
    repo: string;
    number: number;
    title: string;
    url: string;
    baseSha: string;
    headSha: string;
    author: string;
  };
  files: Array<{
    path: string;
    status: 'added' | 'modified' | 'removed' | 'renamed';
    patch: string;           // Unified diff hunk from GitHub
    headContent: string;     // Full head file content for AST parsing
    baseContent?: string;    // Optional base content for diff context
    byteLength: number;
  }>;
  kiroSpecs: Array<{
    path: string;
    content: string;
  }>;                        // Empty if target repo has no .kiro/specs/
  limits: {
    maxFiles: 25;
    truncated: boolean;
    totalMatchingFiles: number;
    skippedFiles: Array<{ path: string; reason: 'oversized' | 'minified' | 'binary' | 'cap_reached' }>;
  };
  cache: {
    hit: boolean;
    fetchedAt: string;       // ISO-8601
  };
}
```

### 4.2 `GET /health` Response Schema
```ts
export interface HealthResponse {
  status: 'ok' | 'degraded';
  service: 'fluorodiff-web';
  version: string;           // package.json version
  commitSha: string;         // injected at build time
  timestamp: string;         // ISO-8601
  inferenceCostUsd: 0;
  modes: {
    modeA: 'ready';
    modeB: 'ready' | 'degraded_rate_limit';
  };
  githubProxy: {
    authenticated: boolean;
    quotaRemaining: number | null; // cached 60s so /health never burns quota
  };
}
```

### 4.3 Web Worker Message Protocol (`fluoro-scan.worker.ts`)
```ts
export type WorkerRequest =
  | {
      type: 'SCAN_MODE_B';
      requestId: string;
      files: GitHubPrProxyResponse['files'];
      kiroSpecs: GitHubPrProxyResponse['kiroSpecs'];
      limits: { maxAstNodes: 250_000 };
    }
  | {
      type: 'AST_REPAIR_AND_RESCAN';
      requestId: string;
      files: Array<{ path: string; baseContent: string; headContent: string }>;
      targetFindingIds: string[];
    };

export type WorkerResponse =
  | {
      type: 'SCAN_RESULT';
      requestId: string;
      report: FluoroReport;        // Shared v1.0.0 schema from @fluorodiff/core
      elapsedMs: number;
      astNodesVisited: number;
      astBudgetExceeded: boolean;
    }
  | {
      type: 'AST_REPAIR_RESULT';
      requestId: string;
      repairedFiles: Array<{ path: string; content: string; unifiedDiff: string }>;
      freshFindings: Finding[];    // Shared Finding type from @fluorodiff/core/schema
      clearedFindingIds: string[];
      elapsedMs: number;
    }
  | {
      type: 'WORKER_ERROR';
      requestId: string;
      code: 'PARSE_ERROR' | 'BUDGET_EXCEEDED' | 'INTERNAL_ERROR';
      message: string;
    };
```

---

## 5. `apps/web` Directory & Component Architecture

```text
apps/web/
├── public/
│   └── fixtures/
│       ├── checkout-mcp-pr-418.bundle.json    # Mode A Fixture 1 (All 4 layers + CLI replay + SHA-256)
│       ├── auth-webhook-pr-209.bundle.json    # Mode A Fixture 2 (Depth-3 taint + .skip)
│       └── scope-waiver-pr-512.bundle.json    # Mode A Fixture 3 (MCP Elicitation waiver + L2 calibration)
├── functions/                                 # Cloudflare Pages Functions (Edge runtime)
│   ├── health.ts                              # GET /health
│   └── api/
│       └── github/
│           └── pr.ts                          # GET /api/github/pr (auth proxy + cache + caps)
├── src/
│   ├── styles/
│   │   ├── tokens.css                         # Sunlit & UV Darkroom WCAG AAA tokens + reduced-motion
│   │   └── darkroom.css                       # UV vignette, scanline overlay, glyph gutter styles
│   ├── components/
│   │   ├── TopForensicBar.tsx                 # Mode switcher, Fixture/URL bar, [B] toggle, Import JSON
│   │   ├── LayerCapabilityStrip.tsx           # [1..4] filter pills + Mode B capability badges
│   │   ├── FileTreeRail.tsx                   # Changed files list with per-file highest-priority glyph
│   │   ├── UnifiedDiffViewport.tsx            # Diff renderer + deterministic multi-layer gutter stacking
│   │   ├── TaintAutopsyStrip.tsx              # Linear Source -> Transform -> Sink interactive strip
│   │   ├── AutopsyDrawer.tsx                  # Finding inspector, Live AST Repair button, CLI Replay tab
│   │   ├── CliReplayVerifier.tsx              # Client-side crypto.subtle SHA-256 verification badge
│   │   └── ImportReportModal.tsx              # Drag-and-drop Zod-validated FluoroReport.json importer
│   ├── workers/
│   │   ├── fluoro-scan.worker.ts              # Isolated TS AST static scan + Live AST Repair transformer
│   │   └── workerClient.ts                    # 15s watchdog timeout, termination & memory recycling
│   └── state/
│       └── workbenchStore.ts                  # Pure reducer: theme, mode, activeLayers, selection, repair state
└── tests/
    ├── e2e/
    │   ├── uv-darkroom-a11y.spec.ts           # Playwright + axe-core WCAG AAA & prefers-reduced-motion
    │   ├── live-ast-repair.spec.ts            # Verifies live worker AST repair clears L4 fluorescence
    │   └── mode-b-guardrails.spec.ts          # Verifies 25-file cap, 15s timeout & rate-limit fallback
    └── unit/
        └── priorityStacking.test.ts           # Deterministic L3 > L4 > L2 > L1 collision sorting
```

---

## 6. Zero-Cost Deployment & Uptime Architecture (Guaranteed Live Through Jan 29, 2027)

### 6.1 Hosting & Cost Proof ($0/month Total)
- **Platform:** **Cloudflare Pages + Cloudflare Pages Functions** (zero-config GitHub deploy; drop-in compatible with Vercel Hobby if desired).
  - **Static Assets (`apps/web/dist`):** Unlimited bandwidth, global CDN, `$0/month`.
  - **Edge Functions (`/health`, `/api/github/pr`):** Cloudflare free tier includes `100,000 requests/day` (`~3M/month`) with zero cold-start hibernation (`$0/month`).
  - **Compute / AI Inference:** `$0/month` (zero GPUs, zero hosted LLM API keys, zero external DB).
- **Security Headers (`apps/web/public/_headers`):**
  ```text
  /*
    Content-Security-Policy: default-src 'self'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'
    X-Content-Type-Options: nosniff
    Referrer-Policy: no-referrer
    Permissions-Policy: camera=(), microphone=(), geolocation=()
  ```
  *(Note: `'unsafe-eval'` is strictly absent; Mode B executes zero untrusted code.)*

### 6.2 Jan 29, 2027 Uptime & Resilience Guarantees
1. **Token Expiration Safety:** The read-only `GITHUB_READONLY_TOKEN` fine-grained PAT is created with an expiration date of **February 28, 2027** (30 days past the Jan 29, 2027 judging deadline).
2. **Zero Single Point of Failure:** Even if GitHub API experiences an outage, **Mode A** (all 3 fixtures, `[B]` Ultraviolet Darkroom, `Source → Transform → Sink` autopsy, Live In-Browser AST Repair, Hash-Verified CLI Replay, and Local JSON Import) operates **100% statically from CDN edge** with zero external dependencies.
3. **Automated Synthetic Monitoring:** A lightweight GitHub Actions cron workflow (`.github/workflows/uptime-ping.yml`) polls `GET https://<live-url>/health` every 6 hours, asserting `HTTP 200` and `status === "ok"`.

---

## 7. Verification & Acceptance Checklist (Before Dec 4, 2026)

- [ ] **WCAG AAA Audit:** `axe-core` + custom luminance checker passes `≥7.0:1` across all 4 UV layer tokens, monochrome base code, muted line numbers, and Sunlit mode.
- [ ] **`prefers-reduced-motion` Check:** Playwright test with `reducedMotion: 'reduce'` confirms `0ms` transition on `[B]` toggle with zero animation frames.
- [ ] **Deterministic Stacking Check:** Fixture 1's multi-layer collision line renders `✕ +1` (`L3 > L4`), dynamically updates to `⊘` when Layer 3 filter is toggled off, and restores `✕ +1` when re-enabled.
- [ ] **Live In-Browser AST Repair Check:** Clicking `Run Live In-Browser AST Repair` on Fixture 1 invokes `fluoro-scan.worker.ts`, transforms the AST, re-scans live, clears `⊘` fluorescence, and decrements the Layer 4 counter without reloading or using canned results.
- [ ] **Mode B Guardrail Check:** Mocking a 40-file PR verifies deterministic 25-file truncation banner; mocking a hung worker verifies 15s `worker.terminate()` recovery; mocking GitHub `429` verifies clean Mode A fallback.
- [ ] **Live Production `/health` Check:** `curl -sf https://<live-url>/health | jq .status` returns `"ok"` with `inferenceCostUsd: 0`.
