# FluoroDiff — Kiroween 2026 Checkpoint & Handoff

> **Checkpoint Date:** November 30, 2026 (21:33 IST)  
> **Hackathon:** Kiroween 2026 (`Costume Contest` track + `$1,000` Best Kiro Crew App + `$1,000` Best Demo + Overall `$30K/$20K/$10K`)  
> **Status:** All automated engineering, P0/P1 submission fixes, and real-only refactoring **100% COMPLETE & VERIFIED (`90/90` tests passing)**. Only 3 manual launch steps remain (`FIX-08`, `FIX-09`, `FIX-10`).

---

## 1. Hard Deadlines

| Milestone | Exact Deadline | Status |
| --- | --- | :---: |
| **4,000 Free Kiro Credits Request (Didit ID check)** | **Tue, Dec 1, 2026 @ 12:00 PM PT** | **URGENT — DO FIRST (`FIX-08`)** |
| **Final Devpost Submission & Credit Code Redemption** | **Fri, Dec 4, 2026 @ 2:00 PM PT / 5:00 PM EST** | Pending (`FIX-09`, `FIX-10`) |
| **Live URL Free Uptime Window** | **Through Fri, Jan 29, 2027 @ 1:00 PM PT** | Ready to deploy (`FIX-09`) |

---

## 2. Repository Map (All Pushed & Synced on GitHub)

| Repo | Local Path | GitHub URL | Branch / Head | Verified Tests |
| --- | --- | --- | --- | :---: |
| **Main App (`fluorodiff`)** | `/Users/akash/Desktop/fluorodiff` | https://github.com/AkashKukreja1196/fluorodiff | `main` @ `a553d54` *(+ this handoff)* | **64/64 PASS** |
| **Companion Kiro Crew App (`fluorodiff-crew-exorcist`)** | `/Users/akash/Desktop/fluorodiff-crew-exorcist` | https://github.com/AkashKukreja1196/fluorodiff-crew-exorcist | `main` @ `1aaefa0` | **24/24 PASS** |
| **Real Public Demo Target (`fluorodiff-demo-target`)** | `/Users/akash/Desktop/fluorodiff-demo-target` | https://github.com/AkashKukreja1196/fluorodiff-demo-target/pull/1 | PR #1 @ `861bcd0` | **2/2 CI GREEN** |
| **Research & Strategy Compendium (`kiroween-hackathon`)** | `/Users/akash/Desktop/kiroween-hackathon` | https://github.com/AkashKukreja1196/kiroween-hackathon | `main` | Research archive |

---

## 3. What Is Built, Verified & Ready

- **100% Real Implementation (Zero Mock / Seed Data):**
  - `packages/fixtures/` and `CliReplayVerifier.tsx` were completely deleted (`0` fixture/mock references anywhere).
  - `.kiro/specs/waivers.jsonl` is cleanly empty (no dummy seed rows).
- **Core Engine (`packages/core` — `27/27` tests, 5 `fast-check` PBTs @ 200 runs each):**
  - Single-pass TypeScript Compiler API (`@fluorodiff/core` Node + `@fluorodiff/core/browser` with `0 node:*` imports).
  - All 4 layers: **L3 `✕`** bounded interprocedural taint (`JSON.parse` propagation + `try`/`catch`/loop propagation + `contract.customSinks` + `process.env.*` scoping), **L4 `⊘`** 6 AST silent-failure/bypass rules + live in-browser AST repair (`FD-L4-01`, `FD-L4-03`, `FD-L4-04`), **L2 `▲`** LCOV + AST assertion/mock density + 1-hop helper tracing + weak-assertion detection, **L1 `◆`** `.kiro/specs/fluorodiff-contract.json` Zod-validated scope guard + SHA-256 hash-chained waivers.
  - `ctx.deadlineMs` enforced across engine & layers.
- **CLI & MCP (`packages/cli` `13/13`, `packages/mcp` `4/4`):**
  - `node packages/cli/dist/index.js scan --json` (both `--json` and `--format json` supported), `preflight`, `verify-waivers --report`, `hook-pre-tool`, `hook-subagent-stop`, fail-closed `repair-wrapper`.
  - MCP Server (`packages/mcp/dist/index.js`) live-verified over stdio (`scan_pr_fluorescence` + Nov 24 MCP Elicitation Form Mode `elicit_scope_waiver`).
- **Root `/.kiro/` (20 files, tracked & NOT gitignored):**
  - `node .kiro/hooks/scripts/validate-kiro-schemas.mjs` **PASS**, `grep -n "\.kiro" .gitignore` = **0 matches**.
  - `.kiro/workflows/fluorodiff-pr-gate.yaml` fixed to invoke `node packages/cli/dist/index.js` directly.
- **Web Workbench (`apps/web` — `20/20` tests, `0 node:*` imports in `dist/`):**
  - **Sunlit → Ultraviolet Darkroom (`[B]` toggle)** with WCAG AAA (`≥7:1`) monochrome tokens (`#B4BCCB` on `#07080D`, `10.3:1`) and geometric gutter glyphs (`✕ ⊘ ▲ ◆`).
  - Supports `?pr=<url>` auto-load + 1-click **"Scan Real Green-CI PR #1 (`fluorodiff-demo-target`)"** chip, stays in **Sunlit** mode on load so **`[B]`** delivers the reveal.
  - Interactive **Imported `FluoroReport.json` Findings Inspector** for full 4-layer local CLI reports.
  - Live `/api/health` and `/api/github/pr` mounted in Vite dev/preview, Cloudflare Pages (`functions/api/`), and Vercel Edge (`api/`).
- **Companion Kiro Crew Repo (`fluorodiff-crew-exorcist` — `24/24` tests):**
  - Runnable CLI (`node dist/cli.js patrol|eval`), TypeScript Compiler API AST-backed `evals/accept-eval.ts` (`git diff HEAD`), pinned `docker/Dockerfile.worker` & `docker/Dockerfile.eval`.
- **Real Green-CI Demo Target (`AkashKukreja1196/fluorodiff-demo-target#1`):**
  - Real open PR #1 with green GitHub Actions CI (`2/2`, 13s) triggering all 4 FluoroDiff layers (`L1: 1`, `L2: 1`, `L3: 1`, `L4: 2`).

---

## 4. Local Environment & Commands

- **Installed Tools:** Node `v26.13.0`, `pnpm@12.23.0`, `kiro 1.4.86`, `kiro-cli 3.5.0`, `kirocrew 0.13.1`, OrbStack (`Docker 29.8.2`), `terraform 1.17.2`, `aws 2.42.2`, `vercel 65.16.0`, `gh 2.103.3` (logged in as `AkashKukreja1196`), `egm` plugin v0.1.1.
- **Verify Everything Locally:**
  ```bash
  cd /Users/akash/Desktop/fluorodiff
  pnpm -r build && pnpm -r test && node .kiro/hooks/scripts/validate-kiro-schemas.mjs
  cd /Users/akash/Desktop/fluorodiff-crew-exorcist && pnpm typecheck && pnpm test && pnpm build
  ```
- **Run Local Web Preview (with Real PR #1 Auto-Loaded):**
  ```bash
  cd /Users/akash/Desktop/fluorodiff && pnpm --filter @fluorodiff/web dev
  # Open: http://localhost:5173/?pr=https://github.com/AkashKukreja1196/fluorodiff-demo-target/pull/1
  ```

---

## 5. Remaining Manual Launch Checklist (`FIX-08` – `FIX-10`)

Full tracking ledger: [`docs/SUBMISSION_LEDGER.md`](./docs/SUBMISSION_LEDGER.md) · Full audit & demo script: [`docs/PRE_SUBMISSION_AUDIT_AND_FIX_PLAN.md`](./docs/PRE_SUBMISSION_AUDIT_AND_FIX_PLAN.md)

- [ ] **`FIX-08` (URGENT — before Dec 1, 2026 12:00 PM PT):** Submit the **4,000 Free Kiro Builder Credits** form (`https://forms.gle/ykuadfNyNdWdbJfH9`) + Didit ID verification (ensure Devpost profile name matches government ID exactly). Redeem code by Dec 4.
- [ ] **`FIX-09` (Deploy Live URL — must stay up through Jan 29, 2027):**
  1. Create a fine-grained read-only GitHub PAT (`GITHUB_READONLY_TOKEN` — public repos read-only, 5,000 req/hr).
  2. Deploy `apps/web` to **Cloudflare Pages** (recommended so `caches.default` activates; Build command: `pnpm --filter @fluorodiff/core build && pnpm --filter @fluorodiff/web build`, Output dir: `apps/web/dist`) with `GITHUB_READONLY_TOKEN` set as an encrypted secret.
  3. Verify `GET https://<prod>/api/health` returns `"authenticated": true` and 2nd `GET https://<prod>/api/github/pr?url=https://github.com/AkashKukreja1196/fluorodiff-demo-target/pull/1` returns `x-fluorodiff-cache: HIT`.
  4. Set repo variable `FLUORODIFF_LIVE_URL=https://<prod>` in GitHub Settings so `.github/workflows/uptime-ping.yml` monitors `/api/health` every 6 hours.
  5. Add the live URL (`https://<prod>/?pr=https://github.com/AkashKukreja1196/fluorodiff-demo-target/pull/1`) to `README.md` and Devpost.
- [ ] **`FIX-10` (Demo Video & Final Submission — before Dec 4, 2026 2:00 PM PT):**
  1. Record the **`2:38` (`<2:45`)** 1080p60 public YouTube demo following [`docs/PRE_SUBMISSION_AUDIT_AND_FIX_PLAN.md`](./docs/PRE_SUBMISSION_AUDIT_AND_FIX_PLAN.md) §3 (0:00–0:15 Sunlit → `[B]` UV reveal on real PR #1 → live AST repair → CLI + LCOV Layer 2 JSON drop → MCP Elicitation + hooks → Companion Crew repo) + upload `.srt` captions.
  2. Publish third-party **Blog Post** explicitly mentioning **Kiroween 2026** (2,000 Kiro credits bonus) + public **Social Post** starting with **`#KiroweenHackathon26`** at character 0 (3-mo Kiro Pro+ bonus).
  3. Run Incognito browser smoke test of the live URL, then finalize submission on `https://kiroween.devpost.com/` (**Costume Contest** + **Best Kiro Crew App** linking `AkashKukreja1196/fluorodiff-crew-exorcist`) at least 6 hours before **Dec 4, 2:00 PM PT**.

---

## 6. Quick Resume Prompt for a New Session

> Read `/Users/akash/Desktop/fluorodiff/HANDOFF.md` and `/Users/akash/Desktop/fluorodiff/docs/SUBMISSION_LEDGER.md`. All automated engineering fixes (`FIX-01`–`FIX-07`, 90/90 tests) are complete and pushed. Help me complete the remaining launch steps (`FIX-08` Kiro credits, `FIX-09` Cloudflare Pages deployment with `GITHUB_READONLY_TOKEN`, and `FIX-10` YouTube demo + Devpost submission).
