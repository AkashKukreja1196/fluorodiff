# FluoroDiff — Kiroween 2026 Devpost Submission Packet

> **Copy-paste-ready submission guide for Devpost.** Every metric, URL, Kiro surface, and command below has been independently verified live across all three public MIT repositories, GitHub Pages, `kiro-cli 3.5.0`, `kirocrew 0.13.1`, and the rendered `<2m` launch film.

---

## 1. Devpost Form Fields (Copy & Paste)

| Devpost Field | Exact Value to Paste |
| --- | --- |
| **Project Title** | `FluoroDiff` |
| **Tagline** *(57 / 60 chars max)* | `Expose what green CI hides in AI-authored TypeScript PRs.` |
| **Primary Category / Track** | **Costume Contest** *(+ Overall Grand Prize eligibility)* |
| **Bonus Prize Tracks** | **Best Kiro Crew App ($1,000)** *(powered by `AkashKukreja1196/fluorodiff-crew-exorcist`)* |
| **Built With (Tags)** | `Kiro`, `Kiro CLI`, `Kiro Crew`, `TypeScript`, `React`, `Vite`, `Web Workers`, `MCP`, `Vitest`, `GitHub Pages` |

---

## 2. Exact URLs & Media Assets to Attach

| Devpost Asset Slot | Exact URL / Local File | Notes |
| --- | --- | --- |
| **Try It Out / Live Demo URL *(Recommended)*** | `https://akashkukreja1196.github.io/fluorodiff/?pr=https://github.com/AkashKukreja1196/fluorodiff-demo-target/pull/1` | 1-click judge demo: auto-loads real green-CI PR #1 in Sunlit mode so pressing `[B]` reveals hidden L1/L3/L4 defects immediately |
| **Live Deployed Web App (Root URL)** | `https://akashkukreja1196.github.io/fluorodiff/` | GitHub Pages production deployment (HTTP 200 verified) |
| **Primary Public GitHub Repository** | `https://github.com/AkashKukreja1196/fluorodiff` | MIT licensed, `.kiro/` committed (`0` `.gitignore` exclusions), `81/81` tests passing |
| **Companion Kiro Crew Repository** | `https://github.com/AkashKukreja1196/fluorodiff-crew-exorcist` | MIT licensed, Best Kiro Crew App ($1K) submission, `24/24` tests passing |
| **Live Green-CI Demo Target PR** | `https://github.com/AkashKukreja1196/fluorodiff-demo-target/pull/1` | Public MIT PR with green GitHub Actions Vitest CI (`2/2` tests, 100% coverage on `refund.ts`) containing real L1–L4 defects |
| **Demo Video (Upload to YouTube — Public or Unlisted)** | `/Users/akash/Desktop/fluorodiff-launch-video/output/fluorodiff-launch-full.mp4` | **`1m 54s`** (`114.07s`, strictly under Devpost's `3:00` cap), `1920×1080`, `30fps`, `h264/aac`, `21 MB`, 100% mute-legible captions + Gemini TTS + Lyria score |
| **Optional 5s Social Teaser Clip** | `/Users/akash/Desktop/fluorodiff-launch-video/output/fluorodiff-opener-5s.mp4` | `4.80s`, `1920×1080`, `30fps`, `1.1 MB` — ideal for X/LinkedIn launch posts |

---

## 3. Copy-Paste Devpost Story Sections

### Inspiration

AI coding agents have broken the oldest assumption in software engineering: **that a green CI check means a pull request is safe to merge.**

When an agent is asked to "make the tests pass" or "fix the checkout webhook," it can satisfy every automated check while silently introducing catastrophic defects:
- Swallowing exceptions in empty `catch {}` blocks or silencing compiler errors with `@ts-ignore` / `.skip`
- Passing unsanitized user input straight into `execSync` or SQL sinks while mocked unit tests pass
- Writing "illusion tests" that achieve **100% line coverage** with zero meaningful behavioral assertions
- Drifting outside the ticket's spec boundary and modifying unrelated legacy configuration files

Most code-review tools pile *another* probabilistic LLM prompt on top of LLM-written code — adding latency, cost, and hallucinated false positives. We wanted the opposite: **a deterministic forensic blacklight** that costs `$0` in inference during scanning, proves every defect directly from the TypeScript AST, and turns a blindingly ordinary green-CI diff into an unmistakable **Ultraviolet Darkroom** with a single keypress (`[B]`).

---

### What it does

**FluoroDiff** is a deterministic 4-layer forensic PR reviewer and ultraviolet darkroom workbench for TypeScript and JavaScript pull requests:

1. **One-Keystroke Sunlit → Ultraviolet Darkroom (`[B]`):**
   In **Sunlit** mode, a green-CI pull request looks completely normal. Press **`[B]`** and the optical lamp switches on: base syntax desaturates to cool monochrome (`#B4BCCB` on `#07080D`, `10.48:1` WCAG 2.2 AAA), making four hidden AI defect classes fluoresce with deterministic priority stacking (`L3 > L4 > L2 > L1`) and non-color geometric gutter glyphs:
   - **`✕` Layer 3 — Unsafe Data Flow (`#FF8AD4`):** Diff-scoped bounded interprocedural TypeScript Compiler API taint analysis (`depth ≤ 3`) rendered as a keyboard-navigable linear `Source → Transform → Sink` autopsy strip.
   - **`⊘` Layer 4 — Silent Failure & Bypass (`#FFD166`):** 6 AST rules catching empty `catch {}`, `.skip`/`.only`, `@ts-ignore`/`@ts-nocheck`, disabled lint rules, and unsafe type escapes — paired with **live in-browser TypeScript AST repair** (`FD-L4-01`, `FD-L4-03`, `FD-L4-04`) that patches and re-scans code deterministically right in the browser.
   - **`▲` Layer 2 — Unasserted Coverage / Illusion Tests (`#5CE1E6`):** Vitest v8 LCOV + AST assertion/mock density + 1-hop helper tracing & weak-assertion detection (`toBeDefined()` / `toBeTruthy()`), available via local Mode A CLI and overlaid directly onto live PR diffs when `FluoroReport.json` is imported.
   - **`◆` Layer 1 — Out-of-Scope Bloat (`#B8FF57`):** Detects edits outside `.kiro/specs/fluorodiff-contract.json` scope boundaries (with 1-hop import awareness) and enforces SHA-256 hash-chained human scope waivers.

2. **Zero-Mock, Zero-Login Live PR Scanning (Mode B) + Full Local Forensics (Mode A):**
   Paste any public GitHub PR URL — or open our **1-click judge demo** pointing at our real green-CI PR [AkashKukreja1196/fluorodiff-demo-target#1](https://github.com/AkashKukreja1196/fluorodiff-demo-target/pull/1) — and FluoroDiff's browser Web Worker runs the real TypeScript Compiler API directly in your browser (detecting `L1:1, L3:1, L4:2` in milliseconds and clearing `2/2` L4 findings via live AST repair). Mode B transparently badges Layer 2 as local-only because browser mode cannot execute repository test suites.

3. **Unattended Kiro Crew Exorcist Patrol (`fluorodiff-crew-exorcist`):**
   Our companion Kiro Crew repository watches green-CI PRs in Conductor Mode, dispatches a file-only zero-shell `fluorodiff-exorcist` agent for at most one repair pass per commit SHA, verifies the resulting patch with a deterministic TypeScript Compiler API AST/lexer offline evaluator designed for `--network=none --read-only` isolation, and publishes passing fixes strictly to an isolated review branch (`fluorodiff/exorcise-pr-<PR_NUM>-<SHORT_SHA>`).

---

### How we built it

FluoroDiff is engineered as a TypeScript `pnpm` monorepo (`@fluorodiff/core`, `@fluorodiff/cli`, `@fluorodiff/mcp`, `@fluorodiff/web`) plus two public companion repositories (`fluorodiff-crew-exorcist` and `fluorodiff-demo-target`), integrating **every Kiro surface end-to-end**:

- **Kiro Specs (`.kiro/specs/`):** Two-phase Spec-Driven Development in `.kiro/specs/fluorodiff-engine/` (`requirements.md`, `design.md`, `tasks.md`), plus `.kiro/specs/fluorodiff-contract.json` (the live Layer 1 boundary contract) and `.kiro/specs/waivers.jsonl` (SHA-256 hash-chained human waiver log).
- **Kiro Steering (`.kiro/steering/`):** Four file-matched steering documents (`anti-spec-gaming.md`, `compiler-taint-precision.md`, `design-system.md`, `kiro-surface-hygiene.md`) governing taint precision, WCAG 2.2 AAA tokens (`33/33` verified pairs `>= 7.0:1`), and `.kiro/` cleanliness.
- **Kiro Hooks (`.kiro/hooks/`):** IDE on-save schema validation (`on-save-schema-validate.kiro.hook`), CLI hooks (`cli-hooks.json`), a `PreToolUse` tamper guard (`pre-tool-tamper-guard.mjs` exiting `2` whenever an agent attempts to edit `.kiro/` contracts or waivers), and a `SubagentStop` forensic bounce hook (`subagent-stop-bounce.mjs`) that runs the real scanner before allowing completion.
- **Kiro Custom Agent (`.kiro/agents/fluorodiff-exorcist.json`):** A least-privilege, zero-shell repair agent restricted exclusively to `fs_read` and `fs_write` with protected paths denied — validated with `kiro-cli agent validate` and executed live via `kiro-cli chat --agent fluorodiff-exorcist`.
- **Kiro MCP Power & Stdio Server (`.kiro/powers/fluorodiff/` + `.kiro/settings/mcp.json` + `@fluorodiff/mcp`):** Registers `scan_pr_fluorescence` and `elicit_scope_waiver` over JSON-RPC stdio (`2024-11-05`), verified live via `kiro-cli mcp status --name fluorodiff` and `kiro-cli chat --require-mcp-startup --trust-tools=@fluorodiff/scan_pr_fluorescence`.
- **Declarative Kiro Workflows (`.kiro/workflows/fluorodiff-pr-gate.yaml` & `crew-pr-patrol.yaml`):** 5-stage fresh-context PR gate specifications orchestrating preflight integrity, single-pass scanning, waiver hash-chain verification, single-pass repair, and post-repair verification.
- **Kiro Crew Companion App (`AkashKukreja1196/fluorodiff-crew-exorcist`):** Verified with `kirocrew 0.13.1` (`kirocrew doctor`), featuring a runnable CLI (`patrol --dry-run`, `eval`), a TypeScript Compiler API AST/lexer offline acceptance evaluator (`ts.createSourceFile` + `ts.createScanner`), `git diff HEAD` secret scanning, and hardened `Dockerfile.worker` / `Dockerfile.eval` container specs.
- **Zero-`node:*` Browser Architecture:** `@fluorodiff/core/browser` exposes the exact same TypeScript Compiler API engine and AST repairer with zero Node.js built-in runtime imports, running inside a dedicated Vite Web Worker and deployed statically on GitHub Pages.

---

### Challenges we ran into

- **Running the real TypeScript Compiler API in a zero-backend browser Web Worker:** Keeping `@fluorodiff/core/browser` completely free of `node:*` runtime imports while sharing identical Layer 1/3/4 rules and live AST repair logic with the Node.js CLI required a strict virtual `CompilerHost` boundary and bundle-level verification (`0` `node:*` imports in `packages/core/dist/` and `apps/web/dist/`).
- **Preventing agents from gaming the reviewer itself:** An AI agent fixing PR defects could theoretically weaken `.kiro/specs/fluorodiff-contract.json`, add fake waivers, or bypass tests. We solved this with defense-in-depth: a `PreToolUse` tamper guard hook, SHA-256 hash-chained waivers requiring human MCP Elicitation, a zero-shell `fluorodiff-exorcist` agent with denied protected paths, and an offline AST acceptance evaluator that fails closed if `.kiro/` is touched.
- **Balancing high-contrast fluorescent drama with true accessibility:** Neon-on-black themes routinely fail readability. We engineered and verified **33/33 WCAG 2.2 AAA (`>= 7.0:1`)** contrast pairs across all three elevation tiers in both Sunlit and Ultraviolet modes, paired every color with a distinct geometric gutter glyph (`✕ ⊘ ▲ ◆`), and honored `prefers-reduced-motion: reduce` with `0ms` instant optical cuts.
- **Zero-mock GitHub Pages deployment without an API server:** To guarantee 100% uptime on static GitHub Pages without relying on serverless proxies, we implemented a direct `api.github.com` + `raw.githubusercontent.com` fetcher with 5-minute `sessionStorage` caching and an optional in-memory GitHub PAT disclosure for rate-limit headroom.

---

### Accomplishments we're proud of

- **107/107 Automated Tests Passing Across All 3 Public MIT Repos:** `81/81` in `fluorodiff` (including `5` `fast-check` property-based invariants in `@fluorodiff/core`, `37/37` web tests, `13/13` CLI tests, `4/4` MCP tests), `24/24` in `fluorodiff-crew-exorcist`, and `2/2` green GitHub Actions Vitest tests in `fluorodiff-demo-target`.
- **100% Real, Zero-Mock End-to-End Proof:** Our real public green-CI PR (`AkashKukreja1196/fluorodiff-demo-target#1`) passes GitHub Actions with 100% Vitest line coverage on `src/checkout/refund.ts`, yet FluoroDiff scans it in **`27ms`**, exposes real defects across all 4 layers (CLI) and `L1:1, L3:1, L4:2` live in the browser, and clears **`2/2` L4** defects instantly with live TypeScript AST repair.
- **Verified Live Kiro End-to-End Execution:** Confirmed live authenticated `kiro-cli 3.5.0` invoking our local `@fluorodiff/mcp` server (`scan_pr_fluorescence`), discovering and executing our file-only `fluorodiff-exorcist` agent, enforcing `.kiro/hooks/` tamper guards, and passing `kirocrew doctor` (`kirocrew 0.13.1`).
- **33/33 WCAG 2.2 AAA Optical Darkroom UX:** A zero-clutter Sunlit → `[B]` Ultraviolet workbench with `J`/`K`/`Esc` keyboard navigation, linear `TaintAutopsyStrip`, and honest Mode A/B capability badges.

---

### What we learned

- **Deterministic AST verification is the missing counterweight to probabilistic AI coding.** You don't need a second LLM call to catch swallowed errors, tainted sinks, assertion-free tests, or out-of-scope edits — the TypeScript Compiler API already knows the exact AST and data flow in milliseconds at `$0` inference cost.
- **Real `.kiro/` governance turns agent guardrails into executable infrastructure.** Combining Specs, Steering, Hooks, Custom Agents, MCP Powers, and Kiro Crew creates a closed-loop review system where human scope approval is cryptographically auditable and agents are physically prevented from tampering with their own rules.
- **Transparency beats magic in developer tools.** Clearly showing Mode A vs. Mode B capabilities (including honestly badging Layer 2 as local-only in the browser) builds far more trust with engineers than hiding limitations behind fake demos.

---

### What's next

- **Full Cross-File Program Graph in Mode B:** Fetch imported dependency closure beyond changed PR files for deeper browser-side interprocedural taint resolution.
- **GitHub Action & SARIF Export:** Publish a drop-in GitHub Action emitting native GitHub Code Scanning SARIF alongside `FluoroReport` v1.0.0 JSON so teams can gate PRs in one YAML step.
- **Multi-Language AST Adapters:** Extend the 4-layer deterministic forensic model and Ultraviolet Darkroom workbench to Python (`ast`/Pyright) and Go (`go/ast`).
- **Live Hosted Kiro Crew Webhook Runner:** Deploy `fluorodiff-crew-exorcist` behind a GitHub App webhook so every green-CI PR automatically receives an audited, offline-verified `fluorodiff/exorcise-pr-*` stacked repair branch.

---

## 4. Final Pre-Click Devpost Submission Checklist

Complete these final verification items right before clicking **Submit** on Devpost:

- [ ] **YouTube Video Uploaded:** Upload `/Users/akash/Desktop/fluorodiff-launch-video/output/fluorodiff-launch-full.mp4` (`1m 54s`, `< 3:00` cap) to YouTube as **Public** or **Unlisted**, verify audio + captions playback (and mute legibility), and paste the YouTube URL into Devpost.
- [ ] **Incognito Live Demo Smoke Test:** Open `https://akashkukreja1196.github.io/fluorodiff/?pr=https://github.com/AkashKukreja1196/fluorodiff-demo-target/pull/1` in a fresh Incognito window → confirm real PR #1 auto-loads in Sunlit mode → press `[B]` to trigger the Ultraviolet Darkroom reveal → click **Live AST Repair** on `FD-L4-01` / `FD-L4-04` and verify `2/2` L4 findings clear.
- [ ] **All 3 GitHub Repos Public + MIT Licensed:**
  - `https://github.com/AkashKukreja1196/fluorodiff` (Public, MIT `LICENSE`, `.kiro/` committed)
  - `https://github.com/AkashKukreja1196/fluorodiff-crew-exorcist` (Public, MIT `LICENSE`, `.kiro/` committed)
  - `https://github.com/AkashKukreja1196/fluorodiff-demo-target` (Public, MIT `LICENSE`, PR #1 `OPEN` with green CI)
- [ ] **Both Prize Tracks Selected:** Confirm **Costume Contest** + **Best Kiro Crew App ($1,000)** are checked and both `fluorodiff` and `fluorodiff-crew-exorcist` URLs are linked in the submission.
- [ ] **Uptime Commitment:** GitHub Pages (`https://akashkukreja1196.github.io/fluorodiff/`) remains continuously live with zero backend dependencies through **January 29, 2027**.
