# FluoroDiff — Verification, Demo Production, Devpost Submission & Phased Milestone Plan

> **Owner:** Verification, Demo, Submission & Milestone Lead  
> **Target Track:** **Costume Contest** (`$5,000` Category · Targeting 1st Place Overall `$30,000`)  
> **Target Bonus Stack:** **Best Kiro Crew App** (`$1,000` via separate same-account repo `fluorodiff-crew-exorcist`) · **Best Demo** (`$1,000`) · **Bonus Blog Prize** (`2,000` Kiro credits) · **Social Blitz Prize** (`3-mo Kiro Pro+`) · conditional **Best Startup** (`$10,000`) / **Best Ghost of Kiroween Past** (`$2,000`) / **Best Student: Costume Contest** (`$1,500` + `1-Yr Kiro Pro Max`)  
> **Hard Submission Lock:** **December 4, 2026 at 2:00 PM PT** (5:00 PM EST) · **Live App Uptime Mandate:** Through **January 29, 2027 at 1:00 PM PT**

---

## 1. Complete Test & Calibration Matrix

FluoroDiff's credibility rests on being a **deterministic, zero-LLM forensic engine** that catches green-CI AI PR slop without hallucinating. Every layer, Kiro hook, browser surface, and Crew gate is verified across five distinct testing tiers.

### 1.1 Master Verification Matrix

| Tier | Tooling / Framework | Scope & Targets | Run Cadence | Pass Gate |
| :--- | :--- | :--- | :--- | :--- |
| **1. Unit & Integration** | `vitest` (`v8` coverage) | All 4 analysis layers, AST rules, taint traversal, priority stacker, JSON report schema, CLI exit codes, hook tamper guards, symlink/secret-pattern checks, Mode B proxy caps | Every commit & PR (`pnpm test:unit`) | 100% pass; `>=90%` branch coverage on `packages/core` |
| **2. Property-Based Testing (PBT)** | `fast-check` + `vitest` | 5 core engine mathematical invariants + committed real shrunk counterexample regression suite | Every commit & PR (`pnpm test:pbt`) | 100% pass (`numRuns: 200` in CI, `1000` in nightly/release); `docs/pbt-counterexamples.md` populated |
| **3. Offline Mutation Calibration** | `@stryker-mutator/core` + `@stryker-mutator/vitest-runner` | Non-circular calibration of **Layer 2 (`▲` Unasserted Coverage)** against real surviving mutants across a labeled benchmark corpus | Offline during M1 & before M5 freeze (`pnpm calibrate:layer2`) | Precision `>=0.90`, Recall `>=0.85` separating illusion/weak tests from genuine assertions & 1-hop assertion helpers |
| **4. E2E & Accessibility (WCAG AAA)** | `playwright` + `@axe-core/playwright` | Desktop (`1440×900`) & Mobile (`390×844`) Workbench: `[B]` toggle, `prefers-reduced-motion`, WCAG AAA `>=7:1` contrast, 3 Mode A fixtures, live in-browser AST repair, JSON import, Mode B scan & fallback | Pre-merge & post-deploy (`pnpm test:e2e`) | 0 Playwright failures, 0 Axe critical/serious violations, measured contrast `>=7.0:1` across all 4 fluorescent layers |
| **5. Kiro Crew & Browser Review** | Kiro Crew Conductor + Docker (`--network=none`) + Playwright smoke | Companion repo `fluorodiff-crew-exorcist`: PR patrol → single-pass file-only repair → `--network=none` `accept_eval` → review branch → Workbench render of Crew `FluoroReport.json` | M4 exit & M5 pre-submission freeze | Clean `accept_eval` exit `0`, zero network egress in eval container, zero console errors in browser review |

---

### 1.2 Unit & Integration Test Breakdown (`pnpm test:unit`)

1. **Layer 1 (`◆` Out-of-Scope Bloat):**
   - Exact path match against `.kiro/specs/` declared file/module boundaries.
   - Permitted **1-hop import** expansion (files directly imported by an in-scope file do not false-positive; 2-hop transitive edits outside spec *do* flag).
   - Audited human **MCP Elicitation Form Mode** waiver records suppress Layer 1 findings only when `waiver.filePath`, `waiver.commitSha`/hunk hash, and `waiver.approver` validate against the signed/logged schema.
2. **Layer 2 (`▲` Unasserted Coverage / Illusion Tests):**
   - Vitest v8 LCOV parser maps covered executable lines to covering test blocks.
   - Flags zero-assertion execution paths and excessive mock-ratio illusion tests.
   - **1-Hop Helper-Call Assertion Tracing** (Grand Debate Fix 3): calls to `assert*` / `verify*` / `expect*` helper functions defined in the test file or 1-hop test-util module resolve their inner assertions (eliminating false positives on `assertValidOrder(res)`).
   - **Weak-Assertion Detection** (Grand Debate Fix 3): flags lone `expect(x).toBeDefined()` / `expect(x).toBeTruthy()` with zero accompanying value, equality, or state assertion.
3. **Layer 3 (`✕` Unsafe Data Flow):**
   - Single-pass TypeScript Compiler API bounded interprocedural taint (`maxDepth = 3`) from untrusted sources (`req.body`, `req.query`, `req.params`, MCP tool inputs, external fetch payloads) to dangerous sinks (`eval`, `new Function`, `child_process.exec*`, `dangerouslySetInnerHTML`, raw SQL template interpolation, unvalidated `fs.*` path joins).
   - Sanitizer barrier allowlist (`zod` `.parse()`/`.safeParse()`, `DOMPurify.sanitize()`, parameterized SQL builders) terminates taint cleanly.
   - **Mode B Syntactic + Intra-PR Symbol-Table Fallback** (Grand Debate Fix 1): verifies graceful operation when `node_modules` is absent without crashing or degrading all expressions to false positives.
   - Linear `Source → Transform → Sink` autopsy strip payload serialization (exact file, line, column, symbol hops).
4. **Layer 4 (`⊘` Silent Failure & Bypass):**
   - All 6 TypeScript AST rules: (`FD-L4-01`) swallowed/empty/comment-only `catch {}` blocks, (`FD-L4-02`) swallowed promise rejections (`.catch(() => {})`), (`FD-L4-03`) test suite bypasses (`.skip` / `.only` / `.todo` / `xit` / `xdescribe`), (`FD-L4-04`) TypeScript suppressions (`@ts-ignore` / `@ts-nocheck` / unjustified `@ts-expect-error`), (`FD-L4-05`) linter suppressions (`eslint-disable` / `biome-ignore` / `oxlint-disable`), and (`FD-L4-06`) **Unsafe Type Escape** in non-test files (`as any`, `as unknown as T`, chained non-null assertions `a!.b!`).
5. **Deterministic Priority Stacking & Live Browser AST Repair:**
   - When multiple layers hit the same line, deterministic priority order (`Layer 3 ✕ > Layer 4 ⊘ > Layer 2 ▲ > Layer 1 ◆`) selects primary gutter glyph while preserving secondary layer badges in the line inspector.
   - Live in-browser AST repair transforms (Layer 4 swallowed `catch {}` rethrow/structured error logging and `@ts-ignore` removal) produce valid, parseable TypeScript that clears the targeted Layer 4 finding on immediate re-scan.
6. **Kiro Hooks & Security Guardrails:**
   - `PreToolUse` hook rejects any write/edit targeting `/.kiro/` or `.kiro/specs/` from unauthorized agent turns.
   - `SubagentStop` hook returns non-zero bounce feedback when any unwaived Layer 1–4 defect remains in the diff.
   - `fluorodiff-exorcist` pre-flight check rejects symlinks escaping repo root, enforces in-memory snapshot diff allowlist, and blocks secret patterns (`AKIA...`, `ghp_...`, `sk-...`, private keys).
7. **Mode B Proxy & Worker Guardrails:**
   - Enforces hard caps: `<=25` changed TS/JS files, `15s` worker timeout, `128MB` memory limit, stale-while-revalidate edge cache hit, and graceful fallback payload on GitHub `403`/`429` rate limits.

---

### 1.3 Five `fast-check` Property-Based Tests & Real Counterexample Workflow

#### The 5 Core Engine Invariants (`packages/core/test/pbt.invariants.test.ts`)

| # | Property Name | Generator (`fc.Arbitrary`) | Mathematical Invariant Asserted |
| :-: | :--- | :--- | :--- |
| **PBT-1** | **Determinism & Permutation Invariance** | `fc.array(arbTsFile, { minLength: 1, maxLength: 8 })` + `fc.shuffledSubarray` of `files` keys, `specsDirFiles` keys, and diff blocks | For any input `I` and any permutation `π(I)`: `JSON.stringify(analyze(I)) === JSON.stringify(analyze(π(I)))` (excluding `durationMs`) and `report.reportHash` is byte-identical. |
| **PBT-2** | **Diff-Scope Locality & Empty-Diff Zeroing** | `arbSyntheticRepo` (`1..6` files, `1..40` lines/file) paired with `arbUnifiedDiff` (`0..15` added lines) | (a) If `diffText.trim() === ""`, then `report.findings.length === 0` and `report.lineStacks.length === 0`. (b) For every finding `f`, `f.file` exists in `input.files` and `1 <= f.line <= f.endLine <= lineCount(f.file)`. |
| **PBT-3** | **Priority Stacking Totality & Monotonicity** | `arbMultiLayerLineCollision` triggering arbitrary non-empty subsets `S ⊆ {L1, L2, L3, L4}` on the same `(file, line)` | For every `LineStackEntry` at `(file, line)`: `primaryLayer === argmin_{L ∈ S} PRIORITY[L]` (`L3: 1 < L4: 2 < L2: 3 < L1: 4`), `primaryGlyph === LAYER_META[primaryLayer].glyph`, and `allFindingIds` contains `primaryFindingId` with no duplicates. |
| **PBT-4** | **Bounded Taint Termination & Sanitizer Soundness** | `arbCallGraph` (`2..8` functions including **cycles / mutual recursion**, depth `1..6`, optional allowlisted sanitizer `zod.parse` / `DOMPurify.sanitize`) | (a) Analyzer always terminates (`<500ms`/run, zero stack overflow on cycles). (b) Every emitted `taintTrace` is strictly acyclic, starts with `source`, ends with `sink`, has `2 <= hops.length <= 5`, and `max(hop.depth) <= 3`. (c) Injecting an allowlisted sanitizer on all paths from source to sink strictly eliminates the `FD-L3-*` finding. |
| **PBT-5** | **Schema Round-Trip & Waiver Isolation** | `arbFullRepoAnalyzeInput` + `arbScopeWaiverRecord` matching a subset of out-of-scope files | (a) `FluoroReportSchema.parse(JSON.parse(JSON.stringify(report)))` succeeds with deep equality. (b) Adding a valid `ScopeWaiverRecord` strictly reduces or preserves non-waived `summary.byLayer.L1`, NEVER reduces `summary.byLayer.{L2,L3,L4}`, and NEVER clears `policyAlert.tampered`. |

#### Documented Real Counterexample Workflow (Devpost PBT Probe Proof)
Judges specifically ask for **bugs caught by PBT beyond unit tests**. Follow this exact workflow during M1 (never fabricate a counterexample):
1. Write PBT-1 through PBT-5 in `packages/core/test/pbt.invariants.test.ts` against the initial M1 engine implementation and run `pnpm test:pbt -- --num-runs=1000`.
2. When `fast-check` discovers a genuine failure (typical real edge cases: e.g., 2-function mutual recursion `f(x) -> g(x) -> f(x)` exceeding depth-3 visited-set tracking, `try/catch` variable shadowing where `const x = zod.parse(x)` leaves the outer tainted binding active, or CRLF/LF line-offset drift breaking priority-stack coordinates), **immediately preserve the exact failure output**:
   - `seed` and `path` emitted by `fast-check`
   - Minimal shrunk counterexample input
   - Failing assertion diff
3. Commit the shrunk counterexample as a permanent unit regression test in `packages/core/test/pbt.regressions.test.ts` (pinned with `{ seed, path }`) and record the before/after root-cause fix in `docs/pbt-counterexamples.md`.
4. Cite the exact `seed`, shrunk input, and commit hash verbatim in the Devpost **Property-Based Testing** write-up probe and Blog Post.

---

### 1.4 StrykerJS Offline Mutation Calibration for Layer 2 (`pnpm calibrate:layer2`)

To prove Layer 2 (`▲` Unasserted Coverage / Illusion Tests) is **non-circular** and not just a brittle regex heuristic:
- **Calibration Corpus (`benchmarks/layer2-calibration/`):** 20 self-contained TypeScript modules paired with 4 labeled test archetypes:
  1. *Genuine assertions* (5 suites: strong behavioral `expect(result).toEqual(...)` assertions).
  2. *Zero-assertion illusion tests* (5 suites: invoke code for 100% LCOV line coverage with no assertions).
  3. *Weak-assertion illusion tests* (5 suites: `expect(res).toBeDefined()` / `toBeTruthy()` only).
  4. *1-hop helper assertions* (5 suites: delegate real checks to `assertValidOrder(res)` / `verifyInvoice(res)`).
- **Offline Calibration Run:**
  1. Run StrykerJS (`@stryker-mutator/core` + `@stryker-mutator/vitest-runner`) offline on the corpus to obtain ground-truth **Mutation Score** and **Surviving Mutant Rate** per file.
  2. Run FluoroDiff Layer 2 static LCOV + AST analysis on the exact same corpus.
  3. Generate `benchmarks/layer2-calibration/calibration-report.json` comparing Layer 2 flags against StrykerJS surviving-mutant ground truth (target: **Precision ≥ 90%**, **Recall ≥ 85%**, **0 false positives** on the 1-hop helper archetype).
- **Explicit Architectural Boundary:** StrykerJS runs **offline only** to calibrate Layer 2's thresholds and rules—never inside the PR hot path, preserving sub-second CLI scans and `$0` hosted inference/compute cost.

---

### 1.5 Playwright E2E, Responsive & WCAG AAA Contrast Suite (`pnpm test:e2e`)

Run against the production build (`vite preview` locally and the live deployed URL in M5) on both **Desktop (`1440×900`)** and **Mobile (`390×844`)**:

1. **Sunlit → Ultraviolet Darkroom (`[B]`) & Reduced Motion:**
   - Loads in clean Sunlit light mode on Fixture 1 (green-CI PR).
   - Pressing `B` (or clicking the UV Darkroom toggle) switches `data-theme="uv"`, desaturates base syntax/git chrome to cool monochrome, and reveals all 4 fluorescent layers.
   - Emulating `reducedMotion: 'reduce'` (`page.emulateMedia({ reducedMotion: 'reduce' })`) verifies zero animation duration/transition jitter (`transition-duration: 0s`).
2. **WCAG AAA Contrast (`>=7:1`) & Non-Color Glyph Verification:**
   - Runs `@axe-core/playwright` (`['wcag2a', 'wcag2aa', 'wcag2aaa']`) in both Sunlit and UV Darkroom modes with 0 critical/serious violations.
   - Programmatically computes WCAG 2.1 relative luminance contrast ratios from `getComputedStyle()` for every fluorescent layer badge/gutter/highlight token against its rendered background and asserts **`contrastRatio >= 7.0`**.
   - Asserts all 4 geometric gutter glyphs (`◆`, `▲`, `✕`, `⊘`) are present in the DOM with descriptive `aria-label`s so colorblind users never rely on color alone.
3. **Mode A Interactive Flows:**
   - Switches across all **3 curated zero-login fixtures**.
   - Clicks **Repair Live in Browser** on a Layer 4 defect (`catch {}` or `@ts-ignore`), waits for the browser worker re-scan, and asserts the finding count decrements and fluorescence clears in real time.
   - Plays the **hash-verified Kiro CLI repair replay** and verifies the displayed SHA-256 verification badge.
   - Uploads a sample `FluoroReport.json` via drag-and-drop **Import Local FluoroReport JSON** and verifies findings render accurately.
   - Navigates the linear **`Source → Transform → Sink` autopsy strip** via keyboard (`Tab` / `Enter` / arrow keys) and verifies focus jumps to each source/transform/sink line.
4. **Mode B Public PR Scan & Resilience:**
   - Submits a mocked public GitHub PR URL and verifies explicit **layer-availability badges** (*Layers 3–4 Live*, *Layer 1 Active/Not Detected*, *Layer 2 Requires Local LCOV*).
   - Simulates a `429` rate-limit / `>25` files response and verifies the graceful fallback banner and 1-click switch to Mode A fixtures without crashing.

---

### 1.6 Kiro Crew Browser & Unattended Gate Review

Executed in M4 and re-verified in M5 against `fluorodiff-crew-exorcist`:
1. Trigger Conductor Mode patrol on a seeded test PR containing Layer 1–4 defects.
2. Verify `fluorodiff-exorcist` executes a single-pass file-only repair (zero shell tool invocations in trace log).
3. Run the pinned `Dockerfile.eval` container with `--network=none` and verify `/opt/crew/evals/accept-eval.ts` passes (`exit 0`) with zero external network egress and zero secrets mounted.
4. Verify the Crew publishes fixes only to a dedicated review branch (never force-pushing `main`).
5. Load the Crew-generated `FluoroReport.json` into the live FluoroDiff Web Workbench via Kiro Crew browser review and confirm zero console errors and accurate before/after diff rendering.

---

## 2. Tight `<2:45` Public YouTube Demo Storyboard

> **Target Runtime:** **2:38** (hard ceiling **2:45** — safely under the 3:00 Devpost/YouTube cutoff; judges are not required to watch past 3:00).  
> **Strategic Goal:** Win **Sameer Ali (`coding.kitty`)** and **Floor Mesters** in the first 15 seconds, prove real live execution (both Mode A browser AST repair and Mode B public PR scan), and show crisp `/.kiro` + Kiro Crew proof **without** falling into boring 8-surface checklist fatigue.

### 2.1 Timecoded Storyboard

| Time | Segment | On-Screen Visuals | Voiceover / Narrative Beat | Judge Signal |
| :--- | :--- | :--- | :--- | :--- |
| **0:00 – 0:15** | **1. The `[B]` Blacklight Hook** | Open directly on FluoroDiff in **Sunlit mode** showing a clean TypeScript PR with a bright green `✓ All 42 CI checks passed` badge. Cursor hovers, then presses **`[B]`**. Smooth transition desaturates base code to cool monochrome as 4 hidden AI defect classes **fluoresce** at WCAG AAA contrast with geometric gutter glyphs (`◆ ▲ ✕ ⊘`). | *"Every AI-authored PR looks clean when CI is green. Watch what happens when we switch off the lights."* *(Click `[B]`)* *"FluoroDiff is a deterministic 4-layer forensic darkroom for TypeScript PRs—zero LLM hallucinations, zero GPU cost."* | **Sameer Ali** (0:05 viral hook) · **Floor Mesters** (theme = usability) |
| **0:15 – 0:42** | **2. The 4 Forensic Layers** | Quick hover/click across the 4 glowing defects on the same PR: (1) `◆` out-of-scope edit flagged against `.kiro/specs/`, (2) `▲` 100%-covered line with a lone `toBeDefined()` illusion test, (3) `✕` untrusted MCP/HTTP input flowing into `exec()` rendered as a linear **`Source → Transform → Sink`** autopsy strip, (4) `⊘` swallowed `catch {}` block. | *"One TypeScript Compiler API pass exposes four things green CI misses: out-of-scope bloat against your Kiro specs, illusion tests that never assert behavior, interprocedural taint from source to sink, and swallowed errors."* | **Massimo**, **Asad**, **Jason** (real late-2026 pain + compiler rigor) |
| **0:42 – 1:12** | **3. Live In-Browser Repair (Mode A)** | Click **`Repair Live in Browser`** on the `⊘` swallowed `catch {}` block. Browser worker patches the AST in place, re-scans live, and the `⊘` fluorescence **extinguishes in real time**. Briefly toggle the hash-verified Kiro CLI repair replay + flash the `Import Local FluoroReport JSON` dropzone. | *"Hit Repair Live in Browser—our AST worker patches the swallowed catch, re-scans immediately, and the glow disappears. For full multi-file fixes, replay hash-verified Kiro CLI repairs or drop in any local FluoroReport JSON."* | **Sameer**, **Geethanjali** (real live action, zero canned-only criticism) |
| **1:12 – 1:48** | **4. Live Public GitHub PR Scan (Mode B)** | Click **Mode B: Scan Public PR**, paste a real public GitHub PR URL, click Scan. Edge-cached isolated worker completes in `<3s`. Point out the **explicit layer-availability badges** (*Layers 3–4 Live · Layer 1 if `.kiro/specs/` exists · Layer 2 via local LCOV*) and toggle `[B]` on real findings. | *"Works on any public GitHub PR right now—no login, no untrusted code execution. Mode B runs our isolated worker statically and tells you transparently which layers are active."* | **Geethanjali**, **Sergio**, **Devil's Advocate Fix 1** (honest, live, zero-login) |
| **1:48 – 2:25** | **5. Concise `/.kiro` & Kiro Crew Proof** | Three tight 12-second cuts (no 8-item checklist droning):<br>1. **Kiro IDE/CLI:** `.kiro/specs/` + `.kiro/workflows/fluorodiff-pr-gate.yaml` + `SubagentStop` hook bouncing an AI defect.<br>2. **MCP Elicitation:** Form-mode human approval granting an audited Layer 1 scope waiver.<br>3. **Kiro Crew (`fluorodiff-crew-exorcist`):** Conductor patrol → file-only `fluorodiff-exorcist` repair → `--network=none` `accept_eval` green check → clean review branch. | *"Under the hood, Kiro isn't just how we built FluoroDiff—it's the runtime. Specs drive Layer 1, hooks bounce bad subagent edits, MCP Elicitation logs human scope waivers, and our companion Kiro Crew app patrols PRs and verifies fixes inside a network-isolated eval container."* | **Zezhen Xu**, **Dustin Ellis**, **Vivek Velso**, **Massimo** (causal Kiro depth without fatigue) |
| **2:25 – 2:38** | **6. Clean End-Card** | Split screen: Ultraviolet Darkroom UI on left; clean card on right with Live URL, GitHub repos (`fluorodiff` + `fluorodiff-crew-exorcist`), MIT License badge, and *"Try Mode A or paste any public PR in Mode B — zero login."* | *"FluoroDiff: turn off the lights before you hit merge. Try it live—zero login, 100% open source."* | **Best Demo ($1,000)** crisp closer |

### 2.2 Production & Rules Hygiene Checklist
- **Resolution & Legibility:** Capture at `1920×1080` (`60fps`), browser zoomed to `125%` so gutter glyphs (`◆ ▲ ✕ ⊘`) and code diffs remain razor-sharp even in Devpost's embedded player.
- **Audio & Copyright (Rules §4):** Clean studio-quality voiceover (no background music, or strictly verified CC0/royalty-free ambient bed with zero Content ID risk). Zero unauthorized third-party trademarks or copyrighted clips.
- **YouTube Settings:** Uploaded to **YouTube**, set to **Public** (not Unlisted or Private), English closed captions (`.srt`) uploaded, and runtime verified **`<= 2:45`**.
- **Anti-Fatigue Discipline:** Do **not** read through all 8 Kiro features one by one on video. Keep the video 100% story-driven and let the Devpost write-up + architecture diagram carry the complete 8-probe inventory.

---

## 3. Devpost Submission Package

### 3.1 Form Metadata & Prize Targeting

| Devpost Field | Value / Selection |
| :--- | :--- |
| **Project Name** | `FluoroDiff` |
| **Tagline** | *Deterministic 4-layer forensic PR reviewer & ultraviolet darkroom workbench for AI-authored TypeScript.* |
| **Primary Category (1 only)** | **Costume Contest** (`$5,000` Category · Automatically eligible for `$30k/$20k/$10k` Overall) |
| **Main Public GitHub Repo** | `https://github.com/<account>/fluorodiff` (MIT License visible in GitHub About; `/.kiro` committed at root) |
| **Working Application URL** | `https://fluorodiff.<domain>` (Zero-login Mode A + Mode B; guaranteed `$0` uptime through Jan 29, 2027) |
| **Demo Video URL** | Public YouTube URL (`<2:45`) |
| **Bonus: Best Kiro Crew App** | Opt-in + link separate public GitHub repo `https://github.com/<account>/fluorodiff-crew-exorcist` (**same GitHub account**) + Crew write-up |
| **Bonus: Best Demo** | Automatic (no extra form step; awarded to top Presentation score in top 10% overall) |
| **Bonus: Blog Prize** | Link public third-party blog post mentioning **Kiroween 2026** |
| **Bonus: Social Blitz Prize** | Link public X/LinkedIn post starting with `#KiroweenHackathon26` at character 0 |
| **Conditional Bonuses** | Opt in **only if eligible**: Best Startup (`$10k` — founder + LinkedIn + startup site), Best Ghost of Kiroween Past (`$2k` — registered in Kiroween 2025), Best Student: Costume Contest (`$1.5k` + 1-Yr Pro Max — all members verified students) |

---

### 3.2 Kiro Usage Write-Up Outline (All 8 Official Devpost Probes + Honest Boundaries)

Structure the Devpost **How We Used Kiro** section with exact headings matching all 8 official Devpost probes so Stage One automated/human reviewers and Stage Two judges can verify every criterion in seconds:

1. **Kiro IDE, CLI, Web & Crew (Surfaces Used & How They Differed):**
   - **Kiro IDE:** Authored `.kiro/specs/` requirements/design/tasks, steering docs, and the React/Vite Ultraviolet Darkroom UI with live on-save WCAG/schema validation hooks.
   - **Kiro CLI:** Executed headless deterministic workflows (`.kiro/workflows/fluorodiff-pr-gate.yaml`), V3 `PreToolUse`/`SubagentStop` hooks, and custom `fluorodiff-exorcist` repair runs.
   - **Kiro Crew (`fluorodiff-crew-exorcist`):** Operated autonomous Conductor Mode PR patrol and unattended single-pass repair verified by a `--network=none` `accept_eval` Docker gate.
   - **Kiro Web:** Used for rapid spec review and cross-surface PR triage against the live deployed Workbench.
2. **Spec-Driven Development (vs. Vibe Coding):**
   - `.kiro/specs/` isn't just build-time documentation—it is a **live runtime input** to Layer 1 (`◆` Out-of-Scope Bloat) and Layer 3 (`✕` Taint Contracts).
   - Executable `.kiro/workflows/fluorodiff-pr-gate.yaml` DAG orchestrates: fresh-context 4-layer scan → MCP Elicitation scope-waiver check → file-only `fluorodiff-exorcist` repair → `--network=none` `accept_eval` verify gate.
   - Contrast vs. vibe coding: vibe coding generates green-CI PRs with silent scope drift and weak tests; spec-driven development turned our own spec contracts into deterministic compiler gates.
3. **Steering Docs:**
   - Committed `.kiro/steering/` guides enforcing: (a) single-pass TypeScript Compiler API discipline (zero ad-hoc regex parsers), (b) WCAG AAA `>=7:1` color token & geometric glyph invariants, and (c) strict MIT/Apache-2.0 dependency hygiene.
4. **Agent Hooks:**
   - **IDE On-Save Hook:** Validates `FluoroReport` Zod schema and WCAG AAA contrast token invariants whenever UI or schema files change.
   - **CLI V3 `PreToolUse` Hook:** Blocks any agent attempt to tamper with `/.kiro/` specs, hooks, or steering files.
   - **CLI V3 `SubagentStop` Hook:** Runs `fluorodiff scan` automatically when a subagent finishes and bounces defect-bearing diffs back with exact line/layer diagnostics before a human ever sees the PR.
5. **Custom Agents:**
   - **`fluorodiff-exorcist`:** Strictly **file-only (zero shell access)** custom repair agent guarded by a repo-wide pre-flight symlink check, in-memory snapshot diff allowlist, and secret-pattern scanner—preventing prompt-injected PRs from escalating to shell execution.
6. **MCP (Model Context Protocol):**
   - Agent Plugins 1.0.0 MCP server exposing `scan_pr_fluorescence` and `elicit_scope_waiver`.
   - Leverages **Nov 24 MCP Elicitation Form Mode** so when Layer 1 flags an out-of-scope file, a human reviewer can approve or reject a scoped waiver in structured form UI, generating an auditable waiver trail.
7. **Property-Based Testing (PBT):**
   - 5 `fast-check` invariants in `packages/core/test/pbt.invariants.test.ts` (Determinism & Permutation Invariance, Diff-Scope Locality & Empty-Diff Zeroing, Priority Stacking Totality & Monotonicity, Bounded Taint Termination & Sanitizer Soundness, Schema Round-Trip & Waiver Isolation).
   - Include the **exact real shrunk counterexample** captured during M1 (`seed`, `path`, minimal input, root cause, and committed regression test in `packages/core/test/pbt.regressions.test.ts` + `docs/pbt-counterexamples.md`).
8. **Kiro Powers:**
   - Packaged as an installable **FluoroDiff Kiro Power** bundling the MCP server, steering rules, and CLI hooks so any TypeScript team can adopt 4-layer forensic PR review in one step.
9. **Honest Boundaries (Engineering Transparency):**
   - *Mode B Static Boundary:* Pasting arbitrary public GitHub PRs executes zero untrusted code; therefore Mode B runs Layers 3–4 (plus Layer 1 if `.kiro/specs/` exists) and explicitly badges Layer 2 as requiring local Vitest LCOV (`Import Local FluoroReport JSON`).
   - *Taint Precision Boundary:* Layer 3 uses bounded interprocedural compiler taint (`depth <= 3`) with a curated sanitizer allowlist (`zod`, `DOMPurify`, parameterized SQL builders) and intra-PR symbol-table fallback when `node_modules` is absent.
   - *Mode A Repair Boundary:* Live in-browser AST repair executes and re-scans deterministic Layer 4 fixes directly in the browser worker; full multi-file agentic repairs are demonstrated via hash-verified Kiro CLI replays on the web and live via local Kiro CLI / Kiro Crew.
   - *Offline Mutation Calibration:* StrykerJS is used strictly offline to calibrate Layer 2's assertion/mock heuristics against real surviving mutants, keeping PR scans fast and `$0` compute.

---

### 3.3 Companion Kiro Crew App Write-Up (`fluorodiff-crew-exorcist`)

Dedicated summary for the **Best Kiro Crew App ($1,000)** submission field:
- **Repository:** `https://github.com/<account>/fluorodiff-crew-exorcist` (public, MIT License in GitHub About, same GitHub account as `fluorodiff`).
- **100% Kiro-Native Harness:** Built and executed exclusively with Kiro Crew (zero Claude Code or external agent harness).
- **Architecture:**
  1. **Conductor Mode PR Patrol:** Watches open PRs and runs the shared deterministic 4-layer TypeScript Compiler API engine.
  2. **Isolated Single-Pass Repair:** Invokes file-only `fluorodiff-exorcist` (zero shell access, symlink + snapshot allowlist + secret scan) inside pinned `Dockerfile.worker`.
  3. **Secret-Free `--network=none` `accept_eval` Gate:** Runs pinned `Dockerfile.eval` (`tsx` + baked `/opt/crew/evals/accept-eval.ts`) with `--network=none` and zero mounted secrets to verify all 4 layers pass before publishing a clean commit onto a dedicated review branch.

---

### 3.4 Bonus Blog Post Plan (*Kiroween 2026* — 2,000 Kiro Credits)

- **Platform:** Public third-party blog (Dev.to or Hashnode), published during the Submission Period (before Dec 4, 2026 2:00 PM PT).
- **Mandatory Compliance Line (in intro):** Explicitly state: *"This post was written as part of the **Kiroween 2026** hackathon."*
- **Title:** *"Turning Off the Lights on Green-CI AI Slop: Building FluoroDiff with Kiro Specs, MCP Elicitation & Kiro Crew"*
- **Outline (~900–1,200 words):**
  1. Why green CI no longer means safe code in late-2026 AI-authored PRs (embed the `[B]` Sunlit → UV Darkroom before/after screenshot).
  2. Turning `.kiro/specs/` from passive docs into a live Layer 1 compiler gate + `.kiro/workflows/fluorodiff-pr-gate.yaml`.
  3. Calibrating Layer 2 illusion tests with offline StrykerJS + the exact real bug `fast-check` caught in our engine.
  4. Unattended safety with Kiro Crew (`fluorodiff-crew-exorcist`): zero-shell repair + `--network=none` `accept_eval` + Nov 24 MCP Elicitation waivers.
  5. Live Workbench link + MIT open-source repos.

---

### 3.5 Social Blitz Plan (`#KiroweenHackathon26` — 3-Month Kiro Pro+)

- **Platform:** X (Twitter) or LinkedIn, posted from a public profile **matching the Devpost submission name/identity**.
- **Mandatory Opening Rule:** Must start at **character 0** with `#KiroweenHackathon26`.
- **Visual Asset:** Crisp 10-second looping MP4/GIF showing a sunlit green-CI PR snapping into the Ultraviolet Darkroom (`[B]`) and a live in-browser repair extinguishing a glowing `⊘` defect.
- **Draft Copy (Authentic, Human, Non-AI Voice):**
  > `#KiroweenHackathon26` My favorite shift while building FluoroDiff with Kiro was realizing `.kiro/specs/` didn't have to sit idle after code generation—we wired our spec files directly into our TypeScript Compiler API pass as a live runtime scope gate, backed by `SubagentStop` hooks and MCP Elicitation human waivers.
  >
  > Green CI hides a lot of AI PR slop (unasserted illusion tests, silent `catch {}` blocks, sneaky taint flows). Press `[B]` to switch off the lights and see what fluoresces.
  >
  > Live demo (zero login): `<URL>` | Open source (MIT): `<GitHub URL>`

---

### 3.6 Full 12-Point Disqualification & Compliance QA Checklist

Every single item below is a **hard stop-ship gate** verified before clicking Submit on Devpost:

| # | Compliance Gate | Exact Requirement (Official Rules / FAQs) | Verification Check | Status |
| :-: | :--- | :--- | :--- | :---: |
| **1** | **Kiro Credits Cutoff** | Request 4,000 free credits by **Dec 1, 2026 12:00 PM PT** (Didit ID name must match Devpost profile **exactly**); redeem code by **Dec 4, 2026**. | Confirm receipt/redemption in `app.kiro.dev/account/usage` (or active Kiro plan). | `[ ]` |
| **2** | **New Projects Only** | Created strictly between **Oct 30, 2026 9:00 AM PT** and **Dec 4, 2026 2:00 PM PT** (no Kiroween 2025 reuse). | `git log --reverse --format="%ai %s" \| head -n 5` shows initial commit post-Oct 30, 2026. | `[ ]` |
| **3** | **Public GitHub Repo Only** | Main repo hosted on **GitHub** (not GitLab/Bitbucket) and set to **Public**. | `curl -I https://github.com/<account>/fluorodiff` returns `200 OK` in incognito. | `[ ]` |
| **4** | **Separate Same-Account Crew Repo** | `fluorodiff-crew-exorcist` is a separate **public GitHub repo** under the **exact same GitHub account**. | Verify owner handle matches main repo identically; public incognito `200 OK`. | `[ ]` |
| **5** | **`/.kiro` Committed at Root** | `/.kiro` directory exists at repo root and is **NOT** in `.gitignore` (specs, hooks, steering, workflows visible). | `git ls-files .kiro` lists specs, steering, hooks, and `workflows/fluorodiff-pr-gate.yaml`; `grep -n "\.kiro" .gitignore` returns nothing. | `[ ]` |
| **6** | **MIT License in GitHub About** | Standard `LICENSE` (MIT) at root of **both** repos, detected and displayed in GitHub's **About** sidebar; 100% MIT/Apache-2.0 deps (zero GPL/LGPL). | Visually confirm `MIT license` badge in GitHub About on both repos + run license checker (`pnpm licenses:check`). | `[ ]` |
| **7** | **Zero Secrets Anywhere** | Zero API keys, tokens, or credentials in `mcp.json`, `.kiro/`, client bundle, Dockerfiles, or git history. | Run secret scanner (`gitleaks detect --source .`) across both repos; confirm `mcp.json` uses env-var placeholders only. | `[ ]` |
| **8** | **100% Kiro-Native Crew Harness** | Zero non-Kiro agent harnesses (e.g., Claude Code) inside Kiro Crew. | Inspect `fluorodiff-crew-exorcist` configs/Dockerfiles confirming Kiro-only execution. | `[ ]` |
| **9** | **Live App Uptime (`$0` Cost)** | Working URL free & accessible with **zero login** through **Jan 29, 2027 1:00 PM PT**; `/health` returns `200 OK`; `$0` LLM/GPU inference. | Test Mode A + Mode B in incognito browser; confirm `/health` check and Mode B rate-limit fallback. | `[ ]` |
| **10** | **Public YouTube Video `<3:00`** | Uploaded to **YouTube**, set to **Public**, runtime **`<2:45`**, English audio + captions, zero copyrighted music/trademarks. | Open YouTube URL in incognito; verify duration `<2:45`, public visibility, and clean playback. | `[ ]` |
| **11** | **Eligibility & Language** | All materials in **English**; team size **≤3**; no excluded country/territory or AWS/Devpost/Judge conflict of interest. | Confirm all team members' Devpost profiles, roles, and English README/write-up. | `[ ]` |
| **12** | **Pre-Deadline Submission Lock** | Draft saved early; final Devpost submission completed **before Dec 4, 2026 2:00 PM PT** (no post-deadline edits). | Submit at least 2 hours early; verify confirmation email and rendered Devpost project page. | `[ ]` |

---

## 4. Phased Milestone Build Sequence (M0 → M5)

Execution follows strict **exit-criteria-gated milestones** rather than arbitrary day counts. Do not advance to the next milestone until every exit criterion of the current milestone passes.

```mermaid
flowchart LR
    M0["M0: Scaffolding & Specs"] --> M1["M1: 4-Layer Engine, PBTs & Calibration"]
    M1 --> M2["M2: Kiro Hooks, MCP & Workflow DAG"]
    M1 --> M3["M3: Web Workbench Mode A & B"]
    M2 --> M4["M4: Kiro Crew Companion Repo"]
    M3 --> M5["M5: QA, Deploy, Demo & Submit"]
    M4 --> M5
```

### M0 — Repository Scaffolding, Specs & Compliance Foundation
- **Scope:**
  - Initialize monorepo `fluorodiff` (pnpm workspaces: `packages/core`, `packages/cli`, `packages/mcp`, `packages/fixtures`, `apps/web`) with root `LICENSE` (MIT) and strict `.gitignore` (explicitly excluding `/.kiro` from ignore rules).
  - Author foundational `.kiro/specs/` (requirements, design, tasks, scope & taint contracts) and `.kiro/steering/` (TypeScript Compiler API rules, WCAG AAA tokens, MIT/Apache-2.0 dependency policy).
  - Request 4,000 free Kiro credits (if not already redeemed, strictly before **Dec 1, 2026 12:00 PM PT**).
- **Exit Criteria:**
  - `git ls-files .kiro` shows committed specs and steering docs.
  - `pnpm install && pnpm typecheck && pnpm lint` pass green on clean workspace.
  - MIT `LICENSE` detected in GitHub About on public `fluorodiff` repo.

### M1 — Core 4-Layer Engine, 5 PBTs & StrykerJS Calibration
- **Scope:**
  - Implement shared single-pass TypeScript Compiler API engine (`packages/core`) covering Layers 1–4, deterministic priority stacking, `Source → Transform → Sink` autopsy payloads, Mode B syntactic/intra-PR symbol-table taint fallback, Layer 2 1-hop helper tracing + weak-assertion detection, and deterministic Layer 4 live AST repair transforms.
  - Implement CLI (`packages/cli`) emitting canonical `FluoroReport.json` + terminal summary.
  - Implement unit tests, all 5 `fast-check` PBTs (`packages/core/test/pbt.invariants.test.ts`), capture and document at least one real shrunk counterexample (`packages/core/test/pbt.regressions.test.ts` + `docs/pbt-counterexamples.md`), and run offline StrykerJS calibration on `benchmarks/layer2-calibration/`.
- **Exit Criteria:**
  - `pnpm test:unit` passes with `>=90%` branch coverage on `packages/core`.
  - `pnpm test:pbt` passes 100% (`numRuns: 200+`) and `docs/pbt-counterexamples.md` records a real shrunk counterexample + committed regression test in `packages/core/test/pbt.regressions.test.ts`.
  - `pnpm calibrate:layer2` produces `calibration-report.json` with Precision `>=0.90`, Recall `>=0.85`, and 0 false positives on 1-hop assertion helpers.

### M2 — Kiro Native Surfaces (Hooks, Custom Agent, MCP Elicitation Power & Workflow DAG)
- **Scope:**
  - Implement IDE on-save schema/WCAG hook and Kiro CLI V3 `PreToolUse` (`.kiro/` tamper block) + `SubagentStop` (defect bounce) hooks.
  - Implement file-only `fluorodiff-exorcist` custom agent with pre-flight symlink check, in-memory snapshot diff allowlist, and secret-pattern scanner.
  - Implement Agent Plugins 1.0.0 MCP server (`packages/mcp`) exposing `scan_pr_fluorescence` and `elicit_scope_waiver` (Nov 24 MCP Elicitation Form Mode) with zero hardcoded secrets in `mcp.json`, plus Kiro Power packaging.
  - Commit executable `.kiro/workflows/fluorodiff-pr-gate.yaml` multi-step DAG.
- **Exit Criteria:**
  - Automated hook tests prove `PreToolUse` blocks `.kiro/` edits and `SubagentStop` bounces defect-bearing diffs.
  - `elicit_scope_waiver` round-trip test verifies Form Mode waiver suppresses Layer 1 with an auditable record.
  - `.kiro/workflows/fluorodiff-pr-gate.yaml` runs end-to-end via Kiro CLI headless mode; `gitleaks detect` reports 0 secrets.

### M3 — Web Workbench (Sunlit/UV Darkroom `[B]`, Mode A & Mode B)
- **Scope:**
  - Build React/Vite Ultraviolet Darkroom UI (`apps/web`) with `[B]` toggle, cool-monochrome base desaturation, WCAG AAA `>=7:1` fluorescent tokens, `prefers-reduced-motion` support, geometric gutter glyphs (`◆ ▲ ✕ ⊘`), deterministic priority stacker, and keyboard-accessible `Source → Transform → Sink` autopsy strip.
  - **Mode A:** Ship 3 zero-login curated fixtures, hash-verified Kiro CLI repair replays, **live in-browser AST repair** (real-time worker patch + re-scan), and drag-and-drop `Import Local FluoroReport JSON`.
  - **Mode B:** Ship edge-cached authenticated GitHub PR proxy (`<=25` TS/JS files, `15s` timeout, `128MB` memory cap, graceful rate-limit fallback) + isolated worker-thread static scan + explicit layer-availability badges.
- **Exit Criteria:**
  - `pnpm test:e2e` passes 100% on Desktop (`1440×900`) and Mobile (`390×844`).
  - Automated Axe + computed-luminance checks verify WCAG AAA **`>=7.0:1`** contrast across all 4 fluorescent layers and 0 critical/serious accessibility violations.
  - Live in-browser AST repair clears fluorescence in real time; Mode B successfully scans a real public GitHub PR and degrades gracefully under mocked `429` rate-limit.

### M4 — Companion Kiro Crew Repo (`fluorodiff-crew-exorcist`)
- **Scope:**
  - Initialize separate public GitHub repo `fluorodiff-crew-exorcist` under the **exact same GitHub account** with MIT `LICENSE` visible in GitHub About.
  - Implement Conductor Mode PR patrol, single-pass file-only repair (`Dockerfile.worker`), pinned secret-free `--network=none` `accept_eval` gate (`Dockerfile.eval` with baked `/opt/crew/evals/accept-eval.ts`), and dedicated review-branch publishing (100% Kiro-native harness).
- **Exit Criteria:**
  - End-to-end Crew patrol run repairs a seeded PR, passes `--network=none` `accept_eval` (`exit 0`, zero network egress, zero secrets), and publishes a review branch.
  - Crew-generated `FluoroReport.json` loads cleanly in the FluoroDiff Web Workbench during Kiro Crew browser review with 0 console errors.
  - `gitleaks detect` and license check pass cleanly on `fluorodiff-crew-exorcist`.

### M5 — Full QA Verification, Production Deploy, `<2:45` Demo & Devpost Submission
- **Scope:**
  - Deploy Web Workbench + Mode B edge proxy to zero-cost production host with `/health` endpoint verified for unattended uptime through **Jan 29, 2027**.
  - Re-run full Playwright E2E + WCAG AAA suite against the live production URL.
  - Record, edit, caption, and publish the **`<2:45` public YouTube demo video** following the Section 2 storyboard.
  - Publish the **Kiroween 2026** Blog Post and `#KiroweenHackathon26` Social Blitz post (with 10s `[B]` reveal GIF/MP4).
  - Complete the Devpost form (Costume Contest + Best Kiro Crew App + Blog + Social + applicable conditional bonuses), verify all 12 items in Section 3.6, and submit prior to **Dec 4, 2026 at 2:00 PM PT**.
- **Exit Criteria:**
  - All 12 items in the Disqualification & Compliance QA Checklist (Section 3.6) are `[x]` verified in an incognito browser session.
  - Live URL, both GitHub repos, public YouTube video (`<2:45`), Blog URL, and `#KiroweenHackathon26` Social URL all return `200 OK` publicly.
  - Devpost submission confirmation received before deadline lock.
