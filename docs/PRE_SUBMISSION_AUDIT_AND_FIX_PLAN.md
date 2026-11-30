# FluoroDiff — Pre-Submission Audit & Fix Plan (Kiroween 2026)

> **Audit Date:** November 30, 2026  
> **Submission Deadline:** December 4, 2026, 2:00 PM PT (**4 days remaining**)  
> **Urgent Cutoff:** Free 4,000 Kiro Credits request closes **December 1, 2026, 12:00 PM PT** (Didit ID verification required; redeem by Dec 4)  
> **Live URL Uptime Requirement:** Continuous public availability through **January 29, 2027** (8 weeks)  
> **Audit Scope:** Live runtime verification of Web Workbench (`/api/health`, `/api/github/pr`, Web Worker + AST Repair), CLI (`@fluorodiff/cli`), MCP Server (`@fluorodiff/mcp`), Kiro V3 Hooks/Workflows/Power, and Companion Kiro Crew Repo (`/Users/akash/Desktop/fluorodiff-crew-exorcist`), plus Demo Runbook & Hostile Judge Teardown.

---

## Section 1: Live Connection & API Verification Matrix

Every surface below was verified against the live running application, compiled binaries, and repository state on Nov 30, 2026.

| Surface | Endpoint / Command / File | Status | Live Verification Evidence & Gaps |
| :--- | :--- | :---: | :--- |
| **Web Health API** | `GET /api/health` (`apps/web/functions/api/health.ts`, `apps/web/api/health.ts`) | **PARTIAL** | `200 OK`, `cache-control: public, max-age=30`, `status: "ok"`. **Gaps:** `githubProxy: { authenticated: false, quotaRemaining: null }`; Vercel adapter `apps/web/api/health.ts` omits `GITHUB_READONLY_TOKEN` when delegating. |
| **Web GitHub PR Proxy** | `GET /api/github/pr?url=...` (`apps/web/functions/api/github/pr.ts`, `apps/web/api/github/pr.ts`) | **PARTIAL** | `200 OK` against real public PR (`microsoft/TypeScript#65725`): returned 4 JS/TS files (`maxFiles: 25`, `truncated: false`), `patch` + `headContent`, `kiroSpecs: []`. **Gaps:** Unauthenticated (60 req/hr shared IP limit); `caches.default` is Cloudflare-only (`x-fluorodiff-cache: MISS` on immediate repeat calls in Node/Vite/Vercel); cache key `pr/${owner}/${repo}/${prNumber}` omits `headSha`; proxy copy cites broken `npx fluorodiff scan --json`. |
| **Web Worker & Live AST Repair** | `apps/web/src/worker/scan.worker.ts`, `App.tsx`, `workbenchStore.ts` | **PARTIAL** | `SCAN_MODE_B` and `AST_REPAIR_AND_RESCAN` are cleanly wired end-to-end via `@fluorodiff/core/browser`. `reconstructBeforeContent` reverses patches; `applyBrowserAstRepair` patches AST bottom-up and re-scans live. **Gaps:** `scan.worker.ts` ignores `req.limits.maxAstNodes` (250k) and `128MB` heap cap (browser OOM risk); `LIVE_PR_SCAN_SUCCESS` forces `theme: 'uv'` (kills `[B]` reveal); imported JSON wipes diff viewport to `''`. |
| **CLI — Help / Preflight / Waivers** | `node packages/cli/dist/index.js --help`, `preflight --check-symlinks --verify-kiro-clean`, `verify-waivers` | **PASS** | All three exit `0`. `preflight` reports `FluoroDiff preflight PASSED.`; `verify-waivers` exits `0` (`0 record(s), head=000000000000`). **Caveat:** `verify-waivers --report <path>` silently ignores `--report`, and `FLUORODIFF_WAIVER_LOG_PATH` is ignored in `waiver-store.ts`. |
| **CLI — Scan (`--format json` vs `--json`)** | `node packages/cli/dist/index.js scan ...` (`packages/cli/src/index.ts:48`) | **BROKEN** (UX/Flag) / **PASS** (`--format json`) | `scan --base HEAD~1 --head HEAD --format json` succeeds (valid FluoroReport v1.0.0 JSON, 71ms, EXIT 2 on policy tamper). **BROKEN:** `scan --json` fails **EXIT 1** (`error: unknown option '--json'`), yet 4 Web UI/API files advertise `npx fluorodiff scan --json > fluororeport.json` (and `fluorodiff` is not published on npm). |
| **MCP Server (stdio JSON-RPC)** | `node packages/mcp/dist/index.js` (`.kiro/settings/mcp.json`, `.kiro/powers/fluorodiff/mcp.json`) | **PASS** | Stdio JSON-RPC `initialize` + `tools/list` **PASSED** (`fluorodiff-mcp@1.0.0`, 2 tools: `scan_pr_fluorescence`, `elicit_scope_waiver`). Requires `cwd` = repo root. **Security Gap:** Both MCP and CLI re-stamp waivers with the *current* scan's `diffSha256` instead of binding to the originally approved diff. |
| **Kiro V3 Hooks** | `.kiro/hooks/scripts/{validate-kiro-schemas,pre-tool-tamper-guard,subagent-stop-bounce}.mjs` | **PASS** | All 3 scripts exist and pass live checks: `validate-kiro-schemas.mjs` (EXIT 0), `pre-tool-tamper-guard.mjs` (EXIT 0 on safe paths / EXIT 2 blocking `.kiro/specs/fluorodiff-contract.json`), `subagent-stop-bounce.mjs` (EXIT 0). |
| **Kiro Workflow (`fluorodiff-pr-gate.yaml`)** | `.kiro/workflows/fluorodiff-pr-gate.yaml` | **BROKEN** | All 5 steps run `pnpm --filter @fluorodiff/cli exec fluorodiff <cmd>`, which crashes live with **EXIT 1 (`ERR_PNPM_RECURSIVE_EXEC_FIRST_FAIL`)** because `packages/cli/node_modules/.bin` does not exist. |
| **Companion Crew Repo (`fluorodiff-crew-exorcist`)** | `/Users/akash/Desktop/fluorodiff-crew-exorcist` (`pnpm test`, `docker/*`, `src/*`, `evals/*`) | **BROKEN** (Runtime) / **PASS** (Unit Tests) | `pnpm test` passes (3 files, 17/17 tests), `.kiro/agents/fluorodiff-exorcist.json` exists, and local `kiro-cli 3.5.0` supports `chat --no-interactive --agent <AGENT>`. **BROKEN at runtime:** (1) `docker/Dockerfile.worker` never installs `kiro-cli` or `@fluorodiff/cli` (spawning `kiro-cli` fails `ENOENT`) and places agent JSON in `/opt/crew/agents/` where `kiro-cli` won't auto-discover it; (2) `conductor-dispatch.ts` has no CLI entrypoint, GitHub poller/webhook, or runtime wiring to `buildOfflineEvalDockerCommand`; (3) `branch-publisher.ts` never opens a draft PR; (4) `evals/accept-eval.ts` runs 5 regexes on unstaged `git diff` instead of `@fluorodiff/core`; (5) `Dockerfile.eval` lacks `--frozen-lockfile` / lockfile; (6) Docker/OrbStack is not installed on this host, so neither container has ever been built or run. |

---

## Section 2: Everything Needed to Successfully Run FluoroDiff

### 2.1 Local Development Prerequisites
- **Node.js:** `>= 22.0.0` (verified on `v26.13.0`)
- **Package Manager:** `pnpm@12.23.0` (`packageManager` in root `package.json`)
- **Git:** `git` in `PATH` (required by CLI diff & tamper-detection commands)
- **Kiro CLI (for Hooks, Power, Workflow & Repair):** `kiro-cli` V3 (`3.5.0` verified locally) + authenticated Kiro session (required for `repair-wrapper` and `fluorodiff-exorcist` agent runs). Run MCP and hooks with repo root as `cwd`.
- **Docker / OrbStack (for Companion Crew Repo only):** Docker daemon (`docker` or `orb`/`orbctl`) — **currently NOT installed on this machine**. Required to build and verify `Dockerfile.worker` and `Dockerfile.eval` (`--network=none`).

### 2.2 Environment Variables

| Variable | Where Needed | Required? | Purpose & Failure Mode if Missing |
| :--- | :--- | :---: | :--- |
| `GITHUB_READONLY_TOKEN` | Web proxy (`apps/web/functions/api/github/pr.ts`, `apps/web/api/health.ts`) | **REQUIRED for Prod** (optional local) | Fine-grained GitHub PAT with public-repo read-only access (5,000 req/hr). Without it, GitHub enforces 60 req/hr shared IP quota (~4–5 judges = 403/503 outage). |
| `FLUORODIFF_WAIVER_LOG_PATH` | CLI / MCP (`waiver-store.ts`) | Optional | Custom path for `waivers.jsonl` (note: currently ignored in `waiver-store.ts` — fix in P1). |
| GitHub write token / `origin` push auth | Companion Crew `branch-publisher.ts` | Crew Prod only | Required to push `fluorodiff/exorcist-*` review branches and open draft PRs. |

### 2.3 Exact Local Run Commands

```bash
# 1. Install dependencies & build all workspace packages (required before CLI/MCP/Web)
cd /Users/akash/Desktop/fluorodiff
pnpm install --frozen-lockfile
pnpm build

# 2. Run full test suite (and generate LCOV for Layer 2 local forensics)
pnpm test
pnpm test:coverage

# 3. Start the Web Workbench locally (with GitHub token to avoid 60 req/hr cap)
GITHUB_READONLY_TOKEN="github_pat_..." pnpm --filter @fluorodiff/web dev
# -> http://localhost:5173
# -> Health check: curl -s http://localhost:5173/api/health

# 4. Run CLI locally (full 4-layer scan with LCOV)
node packages/cli/dist/index.js preflight --check-symlinks --verify-kiro-clean
node packages/cli/dist/index.js scan --base HEAD~1 --head HEAD --lcov coverage/lcov.info --format json > fluororeport.json
node packages/cli/dist/index.js verify-waivers

# 5. Run MCP stdio server (from repo root)
node packages/mcp/dist/index.js

# 6. Run Companion Crew Repo unit tests
cd /Users/akash/Desktop/fluorodiff-crew-exorcist
pnpm install --frozen-lockfile
pnpm test
```

### 2.4 Production Deployment Requirements (Must Stay Live Through Jan 29, 2027)
- **Recommended Host: Cloudflare Pages** (strongly preferred over Vercel because `apps/web/functions/api/github/pr.ts:276` already uses Cloudflare `caches.default` — zero cache misses on repeat judge visits! If deploying to Vercel instead, you **must** fix `apps/web/api/health.ts` to forward `GITHUB_READONLY_TOKEN` AND rely on CDN `s-maxage=300` / Vercel KV or edge cache).
- **Mandatory Prod Config:**
  1. Set `GITHUB_READONLY_TOKEN` as an encrypted secret in Cloudflare Pages / Vercel production environment.
  2. Verify `GET https://<prod-url>/api/health` returns `"authenticated": true` and non-null `"quotaRemaining"`.
  3. Verify two consecutive `GET https://<prod-url>/api/github/pr?url=<demo-pr>` calls return `x-fluorodiff-cache: HIT` on the second request.
  4. Configure GitHub Actions `.github/workflows/uptime-ping.yml` (cron every 6 hours hitting `/api/health`) to guarantee uptime through **Jan 29, 2027**.
  5. Configure Devpost's **Live URL** with the pre-loaded real PR query parameter: `https://<prod-url>/?pr=https://github.com/AkashKukreja1196/fluorodiff-demo-target/pull/1` so judges land directly on a live, real PR in **Sunlit** mode ready for the `[B]` UV reveal.

---

## Section 3: How to Demonstrate FluoroDiff (Live Judge Flow + `<2:45` YouTube Script)

### 3.1 Zero-Mock Real Demo Target Setup (`AkashKukreja1196/fluorodiff-demo-target`)
Because `packages/fixtures` was removed and FluoroDiff is 100% real-input-only, create a small, public MIT TypeScript repository **`AkashKukreja1196/fluorodiff-demo-target`** with a **real open PR #1 (`feat/express-checkout-webhook`)** whose GitHub Actions CI (`vitest run --coverage`) passes **100% GREEN**.

- **`main` branch:** Commits `.kiro/specs/fluorodiff-contract.json` scoping edits strictly to `src/webhooks/**` and `src/checkout/**` so `apps/web/functions/api/github/pr.ts:156` (`probeKiroSpecs`) activates **Layer 1 `◆` LIVE** in Mode B.
- **PR #1 (4 small TS files — ~8 GitHub API calls, well under the 25-file cap):**
  1. **Layer 1 `◆` Out-of-Scope Bloat:** `src/billing/legacyTaxConfig.ts` (modified outside `.kiro/specs/fluorodiff-contract.json`).
  2. **Layer 2 `▲` Unasserted Coverage:** `src/checkout/refund.ts` + `src/checkout/refund.test.ts` (100% Vitest v8 LCOV green CI, but only `expect(res).toBeDefined()` — caught by local CLI + LCOV).
  3. **Layer 3 `✕` Unsafe Data Flow:** `src/webhooks/stripeHandler.ts` (`req.body.invoiceCmd` → `buildExportCmd()` → `exec(cmd)` with no `zod` sanitizer — renders live inline `Source → Transform → Sink` strip).
  4. **Layer 4 `⊘` Silent Failure & Bypass:** `src/webhooks/stripeHandler.ts` (swallowed `catch (err) { /* ignore */ }` = `FD-L4-01` + `@ts-ignore` = `FD-L4-04` — live-repairable in-browser via `applyBrowserAstRepair`).
- **Why a separate public repo:** Keeps `AkashKukreja1196/fluorodiff` spotless (no intentionally buggy PR tripping its own CI) while giving every judge a real, green-CI enterprise PR they immediately recognize.

### 3.2 Live Judge Interactive Flow (First 30 Seconds)
1. Judge clicks the Devpost Live URL (`https://<prod-url>/?pr=https://github.com/AkashKukreja1196/fluorodiff-demo-target/pull/1`) — or opens `/` and clicks the 1-click **"Scan Live Example PR #1"** chip.
2. Workbench fetches the real PR via `/api/github/pr`, runs the TypeScript Compiler API in the Web Worker, and renders the diff in **Sunlit mode** with a high-contrast banner: `"PR #1 loaded (CI Green) — N hidden findings detected. Press [B] to turn off the lights"`.
3. Judge presses **`[B]`** (or clicks the UV toggle): base diff desaturates to monochrome and `◆ L1`, `✕ L3`, `⊘ L4` fluoresce at WCAG AAA `>=7:1` with distinct geometric glyphs.
4. Judge clicks `✕ L3` to step through `Source → Transform → Sink`, then clicks **`⚡ Run Live In-Browser AST Repair (FD-L4-01)`** to watch the swallowed `catch` patch itself and extinguish in milliseconds.

### 3.3 Second-by-Second `<2:45` YouTube Script (Target: `2:38`, Hard Cap: `2:45`)
*(Record 1920×1080 @ 60fps, browser zoom 125%, crisp VO, zero copyrighted music/trademarks, Public YouTube + `.srt` captions.)*

| Timestamp | Beat | Visual Action | Voiceover (VO) |
| :--- | :--- | :--- | :--- |
| **0:00–0:15** | **Hook: Sunlit → `[B]` UV Reveal** *(Floor + Sameer Gate)* | Open directly on live Workbench with real PR #1 loaded in **Sunlit** mode (showing real GitHub PR #1 + green CI badge). Press **`[B]`** at `0:05`. Base diff snaps to monochrome; `◆ L1`, `✕ L3`, `⊘ L4` fluoresce at WCAG AAA `>=7:1`. | *"Every AI-authored PR looks clean when CI is green. Watch what happens when we turn off the lights. [B] FluoroDiff is a deterministic 4-layer forensic darkroom for TypeScript PRs — zero mocks, zero LLM hallucinations, zero GPU cost."* |
| **0:15–0:45** | **Live Real-PR Forensics (L1, L3, L4 + Honest Mode B Badges)** | Point to `LayerCapabilityStrip` (L1 ACTIVE from real `.kiro/specs/`, L3/L4 LIVE, L2 honestly badged LOCAL ONLY). Click `◆` out-of-scope file, then click `✕` in `stripeHandler.ts` to step through the inline **`Source → Transform → Sink`** strip. | *"Pasting any public GitHub PR runs our TypeScript Compiler API engine in an isolated Web Worker. Live `.kiro/specs/` flag out-of-scope bloat, bounded taint traces untrusted input into `exec()`, and AST rules expose swallowed `catch` blocks — while transparently badging Layer 2 as local-only."* |
| **0:45–1:12** | **Live In-Browser TS AST Repair** | Select `FD-L4-01` swallowed `catch {}` in `AutopsyDrawer`. Click **`⚡ Run Live In-Browser AST Repair (FD-L4-01)`**. Worker patches AST & re-scans live; glow extinguishes into `✓ Cleared by Live AST Repair` with elapsed `ms`. | *"Click Live In-Browser AST Repair — our worker patches the swallowed catch, re-scans the real PR files immediately, and the glow extinguishes in milliseconds."* |
| **1:12–1:42** | **Full 4-Layer CLI + Layer 2 (`▲`) Local Import** | Terminal cut on `fluorodiff-demo-target`: run `fluorodiff scan --lcov coverage/lcov.info --json > fluororeport.json` (showing exit 1 blocking). Drag-and-drop `fluororeport.json` onto Workbench. Click `▲ L2` on `refund.ts` showing `LCOV Hits` vs `Weak: 1 / Strong: 0`. | *"For full 4-layer forensics including Vitest LCOV, run the CLI locally and drop `FluoroReport.json` into the browser — 100% client-side. Now Layer 2 exposes the 100%-covered illusion test that only asserted `toBeDefined()`."* |
| **1:42–2:08** | **Kiro Runtime: MCP Elicitation + V3 Hooks** | Show `elicit_scope_waiver` Form Mode (`packages/mcp/src/server.ts:146`) approving `legacyTaxConfig.ts` with reviewer handle + rationale → SHA-256 hash-chained entry appended to `.kiro/specs/waivers.jsonl` → `fluorodiff verify-waivers` passes; flash `PreToolUse` blocking `.kiro/` tamper & `SubagentStop` bouncing defects. | *"Kiro isn't just how we built FluoroDiff — it's the runtime. MCP Elicitation Form Mode logs human-approved scope waivers into a SHA-256 hash chain, while V3 `PreToolUse` and `SubagentStop` hooks lock down `.kiro/` and bounce bad subagent diffs."* |
| **2:08–2:28** | **Companion Kiro Crew App (`fluorodiff-crew-exorcist`)** | Show Conductor Mode patrol → file-only `fluorodiff-exorcist` (zero shell access) repair → `--network=none` `accept_eval` Docker gate exiting `0` → clean review branch. | *"Our companion Kiro Crew app patrols PRs unattended, runs a file-only repair agent, and verifies fixes inside a `--network=none` eval container before opening a review branch."* |
| **2:28–2:38** | **Clean End-Card** | UV Darkroom UI left; Live URL (`?pr=` pre-loaded), both public MIT repos (`fluorodiff` + `fluorodiff-crew-exorcist`), *"Zero mocks · Zero login · Paste any public PR."* | *"FluoroDiff: turn off the lights before you hit merge."* |

---

## Section 4: Brutal Devil's Advocate Teardown — Every Reason It Can't Win Right Now

With **18,571+ registrants** (~3.7× Kiroween 2025) and **4 days left**, FluoroDiff **as currently built will be eliminated in Stage 1 or Stage 2** for the following concrete reasons:

### 4.1 The First-10-Seconds Judge Trap (40% Design & Presentation Gate)
1. **Empty Blank Landing Screen (`apps/web/src/App.tsx:352-398`, `workbenchStore.ts:154-183`):** Opening `/` shows an empty file rail, an empty text box, and `"✓ Zero Blocking Findings Selected"` (`AutopsyDrawer.tsx:195`). Pressing `[B]` announces `0 forensic findings revealed`. No judge reviewing 50+ submissions will go hunt for a public TS PR with defects and `.kiro/specs/`.
2. **`[B]` Reveal Destroyed on PR Load (`workbenchStore.ts:329`):** Even when a judge pastes a PR URL, `LIVE_PR_SCAN_SUCCESS` immediately forces `theme: 'uv'`, skipping Sunlit mode so the signature *"green CI looks clean → turn off the lights `[B]`"* reveal never occurs.
3. **JSON Import Blanks the Diff (`App.tsx:55,355-366`):** `if (state.mode === 'imported-report') return '';` wipes the center viewport to a plain text box right when the judge imports a 4-layer `FluoroReport.json` to see Layer 2 (`▲`).
4. **PR Metadata & Latency Invisible (`workbenchStore.ts:336-344`):** `prMeta` (`owner/repo#number`, title, author) and `elapsedMs` are stored in state but never rendered.

### 4.2 Operational & Live API Collapse Risks
1. **Not Deployed Yet:** No live URL in `README.md`, no `.github/workflows/ci.yml`, no uptime ping workflow through Jan 29, 2027.
2. **60 req/hr Unauthenticated GitHub Death Trap:** `/api/health` returns `authenticated: false`, and Vercel's `apps/web/api/health.ts` drops `GITHUB_READONLY_TOKEN`. At `2 + N_files + kiro_probe` calls per PR, 4–5 judges in one hour trigger 403/503 outages.
3. **Dead Edge Cache on Vercel + Missing `headSha` Key:** `caches.default` is `undefined` outside Cloudflare Pages (`x-fluorodiff-cache: MISS` on repeat calls), and `pr/${owner}/${repo}/${prNumber}` omits `headSha`.
4. **Browser OOM Risk:** `scan.worker.ts` ignores `req.limits.maxAstNodes` (250k) and the `128MB` heap cap.

### 4.3 Broken Wiring & Security Shortcuts
1. **Advertised CLI Command Crashes (`EXIT 1`):** 4 Web UI/API files tell users to run `npx fluorodiff scan --json`, which fails (`unknown option '--json'`), and `fluorodiff` isn't on npm.
2. **Kiro Workflow Crashes on All 5 Steps (`EXIT 1`):** `.kiro/workflows/fluorodiff-pr-gate.yaml` runs `pnpm --filter @fluorodiff/cli exec fluorodiff` (`ERR_PNPM_RECURSIVE_EXEC_FIRST_FAIL`) and passes ignored `--report` to `verify-waivers`.
3. **Companion Crew Repo Is Unrunnable Vaporware:** `Dockerfile.worker` lacks `kiro-cli` and `@fluorodiff/cli`; `conductor-dispatch.ts` has no CLI/poller/Docker wiring; `branch-publisher.ts` never opens a draft PR; `accept-eval.ts` runs 5 regexes on unstaged diff instead of `@fluorodiff/core`; Docker isn't installed on this host, so containers were never built or tested.
4. **Core Security & Waiver Shortcuts:** `layer3-taint.ts:67,569` treats `JSON.parse(tainted)` as `'sanitized'` (leaving lines 736–752 dead code); `contract.customSinks` is parsed and ignored; `deadlineMs` is never enforced; `waivers.jsonl` is 0 bytes; both MCP/CLI re-stamp waivers with the *current* scan's `diffSha256` instead of binding to the approved diff.

### 4.4 All 10 Judges' Specific Objections Right Now

| Judge | Role / Weight | Why They Dock Points Right Now |
| :--- | :--- | :--- |
| **Massimo Re Ferrè** | Kiro PM (Tech / Pres) | Unchecked M1–M4 checkboxes in `.kiro/specs/fluorodiff-engine/tasks.md`, `fluorodiff-pr-gate.yaml` EXIT 1, `pbt.regressions.test.ts` lacks real shrunk `fast-check` `{ seed, path }` counterexamples. |
| **Zezhen Xu** | Kiro Crew Co-Founder (Tech / Innov) | Kills Best Kiro Crew App ($1K): `Dockerfile.worker` lacks `kiro-cli`, `conductor-dispatch.ts` isn't runnable unattended, `accept-eval.ts` is 5 regexes, containers never run. |
| **Floor Mesters** | Kiro Sr. UX Manager (Design / Pres) | Empty landing screen, `"✓ Zero Blocking Findings Selected"`, forced UV jump killing `[B]`, blanked diff on JSON import, `.kiro/steering/design-system.md` citing non-existent `--fluoro-l*` tokens (`tokens.css` uses `--layer-*-fg`), no roving `tabIndex` in `TaintAutopsyStrip`, zero `axe-core` WCAG AAA receipts. |
| **Geethanjali Jayakumar Uma** | Kiro Specialist TAM (Impact / Rel) | No live URL, unauthenticated GitHub proxy, Vercel `/health` drops token, no CI or uptime ping workflow through Jan 29, 2027. |
| **Jason Andersen** | Moor Insights VP (Impact / Innov) | Spoofed waiver `diffSha256` binding, empty `waivers.jsonl`, `verify-waivers --report` ignores `--report`, Mode B silently loses L1/L2 without shared audit view. |
| **Vivek Velso** | Genari AI CTO, AWS AI Hero (Tech / Sec) | `JSON.parse(tainted)` taint bypass, ignored `customSinks`, `repair-wrapper.ts` hardcoding protected globs instead of reading `fluorodiff-contract.json`, `Dockerfile.eval` missing `--frozen-lockfile`, no `ci.yml`, `.gitignore` L24 containing `.kiro/` in a comment. |
| **Dustin Ellis** | Rethrow Founder, Kiro Ambassador (Tech) | `.kiro/workflows/fluorodiff-pr-gate.yaml` crashes EXIT 1 on all 5 steps; `npx fluorodiff scan --json` fails EXIT 1. |
| **Sergio Rodríguez Inclán** | Jalasoft Cloud Architect (Tech / Pres) | Root `README.md` omits Quickstart, Live URL, and honest boundaries; `docs/plan/README.md` has broken local `file:///Users/akash/...` links; no `ci.yml`; Crew Dockerfiles don't build. |
| **Asad Mohiuddin** | Symmetry Group AI Exec (Impact) | No quantified before/after proof — `calibrate:layer2` in `package.json` points to non-existent `stryker-calibrate.ts`, and `benchmarks/layer2-calibration/` is missing. |
| **Sameer Ali (`coding.kitty`)** | Creator / Educator (Pres / Design) | No `<3:00` YouTube video yet, no live public green-CI demo PR, empty landing screen kills the 0:00–0:15 hook. |

### 4.5 Hard Disqualification & Submission Traps
- **TOMORROW'S CREDITS CUTOFF:** Request free 4,000 Kiro credits before **Dec 1, 2026 12:00 PM PT** (Didit ID check).
- **Stage 1 Auto-DQ Risks:** Both public GitHub repos (`fluorodiff` + `fluorodiff-crew-exorcist`) must be under the **same GitHub account**, have GitHub-detectable MIT licenses in *About*, keep `/.kiro` at root, and **remove `.kiro/` from `.gitignore` L24 comment** so `grep "\.kiro" .gitignore` returns empty.
- **Unverified Claims Trap:** Do NOT claim Playwright/axe-core WCAG AAA or StrykerJS calibration in README/Devpost unless actually run and evidenced (or honestly scope them out).
- **Costume Contest vs. `Graveyard`:** An empty dark form looks like generic dev-tool dark mode. Only a pre-loaded real PR starting in **Sunlit** mode with an unmistakable `[B]` **Ultraviolet Darkroom** snap earns Costume Contest + Overall.

---

## Section 5: Prioritized Fix Plan (P0 → P1 → P2) & Verification Gates

### P0 — Winning Blockers (Must Complete Nov 30 – Dec 1)

| ID | Issue | Exact Files to Edit / Create | Concrete Technical Fix | Verification Gate |
| :--- | :--- | :--- | :--- | :--- |
| **P0-0** | **Free Kiro Credits Cutoff (Dec 1, 12:00 PM PT)** | External (Devpost / Didit) | Submit Kiro 4,000 credits request & complete Didit ID check **before Dec 1 12:00 PM PT**. | Confirmation email / credits visible in Kiro account. |
| **P0-1** | **Create Real Public Green-CI Demo PR (Zero Mocks)** | New public MIT repo: `AkashKukreja1196/fluorodiff-demo-target` | Push `main` with `.kiro/specs/fluorodiff-contract.json` + Vitest CI; open real **PR #1** (`feat/express-checkout-webhook`) with 4 small TS files triggering L1 (`legacyTaxConfig.ts`), L2 (`refund.ts` + `refund.test.ts`), L3 (`stripeHandler.ts` `req.body → exec`), and L4 (`catch {}` + `@ts-ignore`) while GitHub Actions CI passes **100% GREEN**. | `gh pr view 1` shows `OPEN` + green CI check; `curl /api/github/pr?url=.../pull/1` returns `kiroSpecs.length >= 1` and 4 TS files. |
| **P0-2** | **Fix First-10-Seconds UX + `[B]` Reveal + 1-Click Real PR** | `apps/web/src/App.tsx`, `apps/web/src/state/workbenchStore.ts`, `apps/web/src/components/AutopsyDrawer.tsx` | (1) Parse `?pr=<url>` on mount to auto-scan real PR #1; (2) Add 1-click **"Scan Live Example PR #1 (CI Green)"** button in empty state (`App.tsx:352-398`); (3) In `workbenchStore.ts:329`, keep `theme: 'sunlit'` on `LIVE_PR_SCAN_SUCCESS` and show a crisp banner: `"PR loaded in Sunlit view — N hidden defects found. Press [B] to turn off the lights"`; (4) Change empty `AutopsyDrawer.tsx:195` copy from `"✓ Zero Blocking Findings Selected"` to `"Load a PR or click Scan Live Example PR #1 to inspect findings"`. | Opening `/?pr=.../pull/1` loads real PR #1 in Sunlit mode; pressing `[B]` snaps to UV revealing L1/L3/L4 live. |
| **P0-3** | **Fix Broken CLI `--json` Flag & UI Copy** | `packages/cli/src/index.ts`, `apps/web/src/App.tsx`, `ImportReportModal.tsx`, `LayerCapabilityStrip.tsx`, `apps/web/functions/api/github/pr.ts` | Add `.option('--json', 'Output FluoroReport as JSON (alias for --format json)', false)` to `scan` in `packages/cli/src/index.ts:48` (mapping `--json` → `format = 'json'`). Update UI/proxy hint strings to show `node packages/cli/dist/index.js scan --lcov coverage/lcov.info --json > fluororeport.json` (or publish `@fluorodiff/cli` if desired). | `node packages/cli/dist/index.js scan --base HEAD~1 --head HEAD --json` outputs valid FluoroReport JSON (not `unknown option`). |
| **P0-4** | **Fix Broken `.kiro/workflows/fluorodiff-pr-gate.yaml`** | `.kiro/workflows/fluorodiff-pr-gate.yaml` | Replace all 5 `pnpm --filter @fluorodiff/cli exec fluorodiff <cmd>` calls with `node packages/cli/dist/index.js <cmd>`. Remove ignored `--report` flag or wire `--report` in `verify-waivers`. | All 5 workflow commands execute cleanly from repo root without `ERR_PNPM_RECURSIVE_EXEC_FIRST_FAIL`. |
| **P0-5** | **Deploy Live Production URL + Authenticated GitHub Proxy + Edge Cache** | Cloudflare Pages (or Vercel + `apps/web/api/health.ts`, `apps/web/functions/api/github/pr.ts`) | Deploy `apps/web` to **Cloudflare Pages** (activating `caches.default`); set `GITHUB_READONLY_TOKEN` secret; include `headSha` (or PR `updated_at`) in cache key; also fix `apps/web/api/health.ts` to forward `GITHUB_READONLY_TOKEN` for Vercel parity. | `curl https://<prod>/api/health` returns `authenticated: true`; 2nd call to `/api/github/pr?url=.../pull/1` returns `x-fluorodiff-cache: HIT`. |
| **P0-6** | **Remove `.kiro/` From `.gitignore` Comment (Stage 1 Auto-DQ Trap)** | `.gitignore` (line 24) | Delete `.kiro/` mention from comment on line 24 of `.gitignore`. | `grep "\.kiro" .gitignore` returns empty (exit 1). |

---

### P1 — High-ROI Judge Polish & Security/Crew Credibility (Dec 2)

| ID | Issue | Exact Files to Edit | Concrete Technical Fix | Verification Gate |
| :--- | :--- | :--- | :--- | :--- |
| **P1-1** | **Fix `FluoroReport.json` Import Blanking the Diff + Render PR Provenance** | `apps/web/src/App.tsx`, `apps/web/src/components/TopForensicBar.tsx` | When `state.mode === 'imported-report'`, overlay imported L1–L4 findings onto `state.livePr.diffText` if `prIdentifier` matches (so L2 `▲` fluoresces on real code lines!), otherwise render a structured Forensic Findings Board instead of `''`. Render `prMeta` (`owner/repo#1 · title · <N>ms · GitHub ↗`) in `TopForensicBar`. | Dragging `fluororeport.json` onto live PR #1 lights up `▲ L2` directly on `refund.ts` lines. |
| **P1-2** | **Fix Core Security & Waiver Integrity Bugs (Vivek + Jason Gate)** | `packages/core/src/layers/layer3-taint.ts`, `packages/core/src/engine.ts`, `packages/cli/src/waiver-store.ts`, `packages/mcp/src/server.ts` | (1) Exclude `JSON.parse` from `.parse()` sanitizer allowlist in `layer3-taint.ts:67,569` so `JSON.parse(tainted)` propagates taint; (2) Wire `contract.customSinks` into `runLayer3Taint`; (3) Enforce `ctx.deadlineMs` in `engine.ts`; (4) Bind waiver records to the originally approved `diffSha256` (do not overwrite with current scan hash) and respect `FLUORODIFF_WAIVER_LOG_PATH`. | Unit tests prove `JSON.parse(req.body)` stays tainted, `customSinks` triggers L3, and modified diffs invalidate old waivers. |
| **P1-3** | **Fix Companion Crew Repo (`fluorodiff-crew-exorcist`) Credibility (Zezhen Gate)** | `fluorodiff-crew-exorcist/docker/Dockerfile.worker`, `docker/Dockerfile.eval`, `evals/accept-eval.ts`, `src/conductor-dispatch.ts` | (1) Replace regex-only `evals/accept-eval.ts` with real `@fluorodiff/core` AST scan (or CLI invocation); (2) Fix `Dockerfile.worker` to install `kiro-cli` + place `fluorodiff-exorcist.json` in `.kiro/agents/` (auto-discovery path) and add `pnpm-lock.yaml` + `--frozen-lockfile` to `Dockerfile.eval`; (3) Add a real CLI entrypoint to `conductor-dispatch.ts` invoking `run-single-pass` → `buildOfflineEvalDockerCommand` → `branch-publisher`; (4) Install OrbStack/Docker locally and run one verified end-to-end `--network=none` eval pass (or honestly scope Docker build verification in Crew README if host lacks Docker). | `pnpm test` passes + real `accept-eval.ts` catches L4 AST defects using `@fluorodiff/core`. |
| **P1-4** | **Fix Spec/Steering Drift & Design Tokens (Massimo + Floor Gate)** | `.kiro/specs/fluorodiff-engine/tasks.md`, `.kiro/steering/design-system.md`, `apps/web/src/components/TaintAutopsyStrip.tsx` | Check off completed M1–M4 tasks in `tasks.md`; align `.kiro/steering/design-system.md` token names with `tokens.css` (`--layer-*-fg`); add roving `tabIndex` keyboard navigation to `TaintAutopsyStrip.tsx`; remove dead `calibrate:layer2` script from root `package.json` (or implement a real lightweight benchmark). | Zero broken scripts in `package.json`; steering tokens match CSS 1:1. |
| **P1-5** | **Enforce Worker Limits & Add CI + Uptime Workflows (Geethanjali + Sergio Gate)** | `apps/web/src/worker/scan.worker.ts`, `.github/workflows/ci.yml`, `.github/workflows/uptime-ping.yml` | Enforce `maxAstNodes` guard in `scan.worker.ts`; add `.github/workflows/ci.yml` (`pnpm build && pnpm test`) and `.github/workflows/uptime-ping.yml` (6h cron hitting `/api/health`). | GitHub Actions `ci.yml` badge is **GREEN** on `main`. |

---

### P2 — Submission Package, Video & Bonus Stack (Dec 3 – Dec 4, 2:00 PM PT)

| ID | Deliverable | Target Location | Action & Verification Gate |
| :--- | :--- | :--- | :--- |
| **P2-1** | **Polish Root `README.md` & Clean Broken Links** | `README.md`, `docs/plan/README.md`, `fluorodiff-crew-exorcist/README.md` | Add Live URL (`?pr=` pre-loaded), Quickstart, Architecture diagram, and Honest Capability Boundaries (Mode A vs Mode B) to root `README.md`. Strip all local `file:///Users/akash/...` links from `docs/plan/README.md`. Verify MIT license badge displays in GitHub *About* on **both** public repos under the **same GitHub account**. |
| **P2-2** | **Record & Upload `<2:45` YouTube Demo Video** | Public YouTube URL | Record following Section 3.3 script (`2:38` target, strictly `<3:00`). Verify 1080p60, readable 125% zoom, clean VO, zero copyrighted audio, Public visibility, and `.srt` captions uploaded. |
| **P2-3** | **Devpost Write-Up & Track Selection** | Devpost Submission Form | Select **Costume Contest** (and **Best Kiro Crew App** only if P1-3 is verified!). Write authentic Kiro usage story (Specs, Steering, V3 Hooks, MCP Elicitation Form Mode, Custom Power, Workflows, Kiro Crew). **Zero unverified claims** (do not claim Playwright/Stryker unless actually run). |
| **P2-4** | **Final Pre-Submission Smoke Test (Dec 4, 10:00 AM PT — 4h Buffer)** | Live Prod URL + Both GitHub Repos + YouTube | Open Live URL in Incognito → verify PR #1 loads in Sunlit mode → press `[B]` → run Live AST Repair → verify `/api/health` shows `authenticated: true` → verify `x-fluorodiff-cache: HIT` → verify YouTube plays in Incognito → submit before **Dec 4, 2026 2:00 PM PT**. |
