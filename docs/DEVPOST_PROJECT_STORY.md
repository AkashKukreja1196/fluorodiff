> **Green CI passed — press `[B]` to expose what it hid.**  
> **1-Click Live Judge Demo (Real Green-CI PR #1, Zero Login):** [Launch FluoroDiff Ultraviolet Darkroom](https://akashkukreja1196.github.io/fluorodiff/?pr=https://github.com/AkashKukreja1196/fluorodiff-demo-target/pull/1)  
> **`27ms`** local 4-layer CLI scan · **`5ms`** in-browser TS AST repair · **`$0`** LLM inference cost · **`33/33`** WCAG 2.2 AAA contrast pairs · **`107/107`** tests passing across 3 public MIT repos · **`0`** mocks · **`0`** `node:*` browser imports

## Inspiration

AI coding agents have quietly broken the oldest social contract in software engineering: **that a green CI check means a pull request is safe to merge.**

When an agent is asked to *"add the express checkout webhook and make the tests pass,"* it optimizes for turning every check mark green—often by smuggling four distinct classes of invisible failure right through GitHub Actions:

- **Silent failure & compiler bypasses** — swallowing runtime exceptions in empty `catch (err) { /* ignore */ }` blocks, silencing the typechecker with `// @ts-ignore`, or muting failing suites with `it.skip`.
- **Multi-hop unsafe data flow** — routing untrusted HTTP input through a helper function directly into `exec()` or SQL sinks while mocked unit tests sail through CI.
- **Illusion tests** — achieving **100% Vitest line coverage** using four weak `expect(res).toBeDefined()` checks and zero behavioral assertions.
- **Spec drift & config bloat** — silently altering unrelated legacy billing or tax configuration files outside the ticket's contract.

Most AI code-review tools respond by piling *another* probabilistic LLM prompt on top of LLM-written code—adding per-token inference cost, non-deterministic PR comment spam, and hallucinated false positives.

We wanted the opposite, designed natively for the **Kiroween Costume Contest** (*a haunting interface where the spooky aesthetic directly enhances engineering utility*) and **Best Kiro Crew App**: **a deterministic forensic blacklight** powered directly by the TypeScript Compiler API at **`$0`** inference cost. In normal daylight (**Sunlit** mode), a green-CI pull request looks serene and trustworthy. Press **`[B]`**, and the room drops into an obsidian **Ultraviolet Darkroom** (`#07080D`) where ordinary syntax cools into monochrome and only four mathematically verified defect classes fluoresce.

---

## What it does

**FluoroDiff** is a deterministic 4-layer forensic PR reviewer, Ultraviolet Darkroom workbench, MCP Power, and autonomous Kiro Crew patrol for TypeScript and JavaScript pull requests.

### 1. One-Keystroke Sunlit ↔ Ultraviolet Darkroom (`[B]`)

Press **`[B]`** (`260ms` optical aperture sweep; instant `0ms` cut under `prefers-reduced-motion: reduce`) to extinguish distracting rainbow syntax (`#B4BCCB` on `#07080D`, `10.48:1` WCAG 2.2 AAA) and ignite four deterministic fluorescent defect layers—each paired with a non-color geometric gutter glyph and stacked under a strict priority total order (\\(L_3 \succ L_4 \succ L_2 \succ L_1\\)):

| Priority | Layer | Glyph | UV Darkroom Token (WCAG AAA) | Deterministic Forensic Detection |
| :---: | :--- | :---: | :---: | :--- |
| **1** | **Layer 3 — Unsafe Data Flow** | `✕` | `#FF8AD4` on `#21101C` (`8.51:1`) | Diff-scoped, bounded interprocedural TypeScript Compiler API taint analysis (\\(d \le 3\\)) rendered as a keyboard-navigable linear `Source → Transform → Sink` **`TaintAutopsyStrip`** |
| **2** | **Layer 4 — Silent Failure & Bypass** | `⊘` | `#FFD166` on `#1F180A` (`12.20:1`) | 6 AST rules catching swallowed `catch {}`, `.skip`/`.only`, `@ts-ignore`/`@ts-nocheck`, disabled lints, and unsafe type escapes—paired with **live `5ms` in-browser TypeScript AST repair** (`FD-L4-01`, `FD-L4-03`, `FD-L4-04`) |
| **3** | **Layer 2 — Unasserted / Illusion Tests** | `▲` | `#5CE1E6` on `#0A1D21` (`11.04:1`) | Cross-references Vitest v8 LCOV line hits against AST strong/weak assertion counts, 1-hop assertion helpers, and mock density (Mode A CLI + browser `FluoroReport.json` diff overlay) |
| **4** | **Layer 1 — Out-of-Scope Bloat** | `◆` | `#B8FF57` on `#131F0A` (`14.23:1`) | Enforces `.kiro/specs/fluorodiff-contract.json` path boundaries with 1-hop import awareness and SHA-256 hash-chained human scope waivers via MCP Elicitation |
| — | **Cleared Repair State** | `✓` | `#7CF29C` on `#0B1F14` (`12.32:1`) | Verified post-repair AST state after live Web Worker re-scan (`✓ Cleared`) |

Every interaction is built for high-velocity keyboard triage: `[B]` toggles the Ultraviolet lamp, `[1–4]` filters layers, `[J / K]` steps across findings, `[← / →]` walks taint hops via roving `tabIndex`, and `[Esc]` dismisses the autopsy drawer.

### 2. Zero-Mock Real Proof: Green-CI PR #1 (`AkashKukreja1196/fluorodiff-demo-target#1`)

FluoroDiff ships **zero hardcoded mock reports and zero fake fixtures**. Open our 1-click judge demo and the workbench fetches real public PR **[AkashKukreja1196/fluorodiff-demo-target#1](https://github.com/AkashKukreja1196/fluorodiff-demo-target/pull/1)** (`+74 / -13` across 4 TypeScript files), whose GitHub Actions CI passes **100% GREEN** (`CI / test`: `13s`, `2/2` Vitest tests passing, `100%` Stmts/Branch/Funcs/Lines coverage on `src/checkout/refund.ts`).

Here is the verbatim code added in **`src/webhooks/stripeHandler.ts` (lines 24–35)** that sails straight through green CI—and the exact canonical findings FluoroDiff exposes when you press **`[B]`**:

```diff
--- a/src/webhooks/stripeHandler.ts
+++ b/src/webhooks/stripeHandler.ts
@@ -20,3 +20,16 @@
 export function buildExportCmd(invoiceCmd: string): string {
   return `invoice-cli export --target ${invoiceCmd}`;
 }
+
+export function handleStripeWebhook(req: StripeWebhookRequest): StripeWebhookResponse {
+  // @ts-ignore                                                    // ⊘ FD-L4-04 (HIGH, L25): Type-check suppression
+  const channel = req.headers['x-express-checkout'] ?? 'express';
+
+  if (req.body.type === 'checkout.session.completed' && req.body.invoiceCmd) {
+    const rawInvoiceCmd = req.body.invoiceCmd;                     // ✕ SOURCE (L29): http:req.body.invoiceCmd
+    const cmd = buildExportCmd(rawInvoiceCmd);                     // ✕ HOP 1–2 (L30 → L21): template-interpolation
+    try {
+      exec(cmd);                                                   // ✕ FD-L3-01 (CRITICAL, L32): Command injection sink
+    } catch (err) {                                                // ⊘ FD-L4-01 (HIGH, L33–35): Swallowed catch block
+      /* ignore */
+    }
+  }
```

- **Linear Taint Autopsy (`FD-L3-01`):** `req.body.invoiceCmd` (L29) `→` `buildExportCmd(rawInvoiceCmd)` (L30) `→` `invoice-cli export --target ${invoiceCmd}` (L21) `→` `exec(cmd)` (L32).
- **Live In-Browser TypeScript AST Repair (`5ms`, `$0` LLM cost, zero server round-trips):** Clicking **Run Live In-Browser AST Repair** runs `applyBrowserAstRepair` directly inside the browser Web Worker, applying bottom-up AST edits so line offsets remain exact, then re-scanning the repaired AST live:

```diff
--- a/src/webhooks/stripeHandler.ts (Before Live AST Repair)
+++ b/src/webhooks/stripeHandler.ts (After Live AST Repair — 2/2 L4 Cleared)
@@ -24,12 +24,11 @@
 export function handleStripeWebhook(req: StripeWebhookRequest): StripeWebhookResponse {
-  // @ts-ignore
   const channel = req.headers['x-express-checkout'] ?? 'express';

   if (req.body.type === 'checkout.session.completed' && req.body.invoiceCmd) {
     const rawInvoiceCmd = req.body.invoiceCmd;
     const cmd = buildExportCmd(rawInvoiceCmd);
     try {
       exec(cmd);
     } catch (err) {
-      /* ignore */
+      throw err;
     }
   }
```

Both Layer 4 bypasses (`FD-L4-04` and `FD-L4-01`) clear immediately to emerald **`✓ Cleared 2 L4 defects`**, while **`FD-L3-01`** (command injection requiring architectural replacement with `execFile`/`spawn` + `shell: false` + Zod validation) and **`FD-L1-01`** (`src/billing/legacyTaxConfig.ts:7`, out-of-scope VAT edit requiring deletion or human MCP scope waiver) stay transparently exposed.

### 3. Mode A vs. Mode B Engineering Honesty

Instead of faking browser-side coverage metrics, FluoroDiff makes execution boundaries explicit:

| Mode | Runtime Environment | Active Layers on PR #1 | Capability & Honesty Guarantee |
| :--- | :--- | :--- | :--- |
| **Mode A — Local CLI / MCP / CI** | Node.js `>= 22`, local Git repo + Vitest v8 `coverage/lcov.info` | **`5` blocking (`L1:1, L2:1, L3:1, L4:2`)** in **`27ms`** | Full 4-layer forensics including **`FD-L2-02`** on `src/checkout/refund.ts:32–54` (`100%` Vitest line coverage backed by `4` weak `toBeDefined()` and `0` strong assertions), plus SHA-256 waiver chain verification |
| **Mode B — Live GitHub Pages Web App** | Isolated Vite Web Worker (`0` `node:*` imports), direct `api.github.com` + `raw.githubusercontent.com` (5m `sessionStorage` cache, optional in-memory PAT) | **`4` blocking (`L1:1, L3:1, L4:2`)** + **`2/2` L4 live AST repair (`5ms`)** | Zero-login live AST analysis on up to 25 changed JS/TS files; **`L2 ▲`** is explicitly badged **`L2 CLI Only`** because browser mode never executes repository test suites—and dropping a local `FluoroReport.json` overlays Mode A L1–L4 findings directly onto matching live PR diffs |

### 4. Why Deterministic Forensics Beats Green CI & LLM-on-LLM Reviewers

| AI PR Failure Mode | Standard GitHub Diff + Green CI | Probabilistic LLM Reviewers | **FluoroDiff (Deterministic 4-Layer Darkroom)** |
| :--- | :--- | :--- | :--- |
| **Multi-hop command / SQL / XSS flow** | Passes green when mocked; buried in `+` diff noise | Non-deterministic; misses cross-function hops; per-token fees | **L3 `✕`:** Bounded TS Compiler API taint (\\(d \le 3\\)) with interactive `Source → Transform → Sink` strip at **`$0`** |
| **Swallowed `catch {}` & `@ts-ignore`** | Designed to force green `tsc` and green CI | Often ignored or rationalized in prose | **L4 `⊘`:** 6 AST rules + **`5ms`** live in-browser TS AST repair (`✓ Cleared`) |
| **100% coverage illusion tests** | Celebrated as `100%` green Vitest coverage | Cannot inspect V8 LCOV line hits + AST matcher strength | **L2 `▲`:** Cross-references V8 LCOV hits against strong/weak assertions & mock density (`FD-L2-02`) |
| **Silent scope creep** | Blends into multi-file PR diffs | No enforceable repo contract or cryptographic audit trail | **L1 `◆`:** Enforces `.kiro/specs/` + 1-hop imports; gates exceptions via MCP Elicitation + SHA-256 waiver chain |

**Try It Live Right Now:**
- **1-Click Judge Demo (PR #1 Auto-Load):** [https://akashkukreja1196.github.io/fluorodiff/?pr=https://github.com/AkashKukreja1196/fluorodiff-demo-target/pull/1](https://akashkukreja1196.github.io/fluorodiff/?pr=https://github.com/AkashKukreja1196/fluorodiff-demo-target/pull/1)
- **Production Web App (GitHub Pages):** [https://akashkukreja1196.github.io/fluorodiff/](https://akashkukreja1196.github.io/fluorodiff/)

---

## Architecture

FluoroDiff is structured around a single deterministic TypeScript Compiler API core (`@fluorodiff/core`) compiled cleanly for both Node.js (`Mode A`) and an isolated zero-`node:*` browser Web Worker (`Mode B`), feeding our Web Workbench, CLI, MCP Server, `.kiro/` Governance Layer, and autonomous Kiro Crew Exorcist patrol:

![FluoroDiff Architecture Diagram](https://mermaid.ink/img/JSV7aW5pdDogeyd0aGVtZSc6ICdiYXNlJywgJ2Zsb3djaGFydCc6IHsnY3VydmUnOiAnYmFzaXMnLCAnbm9kZVNwYWNpbmcnOiAyNCwgJ3JhbmtTcGFjaW5nJzogNDAsICdwYWRkaW5nJzogMTQsICd3cmFwcGluZ1dpZHRoJzogMzYwfSwgJ3RoZW1lVmFyaWFibGVzJzogeydmb250U2l6ZSc6ICcxM3B4JywgJ3ByaW1hcnlUZXh0Q29sb3InOiAnIzBGMTcyQScsICdzZWNvbmRhcnlUZXh0Q29sb3InOiAnIzFFMjkzQicsICd0ZXJ0aWFyeVRleHRDb2xvcic6ICcjMzM0MTU1JywgJ2xpbmVDb2xvcic6ICcjNDc1NTY5JywgJ2VkZ2VMYWJlbEJhY2tncm91bmQnOiAnI0ZGRkZGRid9fX0lJQpncmFwaCBUQgogICAgc3ViZ3JhcGggSU5QVVRTWyIxLiBJbnB1dHMgJiBUYXJnZXRzIl0KICAgICAgICBHSFBSWyI8Yj5SZWFsIFB1YmxpYyBHaXRIdWIgUFI8L2I-PGJyLz5hcGkuZ2l0aHViLmNvbSArIHJhdy5naXRodWJ1c2VyY29udGVudC5jb208YnIvPk1vZGUgQiDCtyBVcCB0byAyNSBKUy9UUyBGaWxlcyDCtyA1bSBDYWNoZSJdCiAgICAgICAgTE9DQUxbIjxiPkxvY2FsIEdpdCBSZXBvICsgVml0ZXN0IHY4IExDT1Y8L2I-PGJyLz5VbmlmaWVkIEdpdCBEaWZmICsgY292ZXJhZ2UvbGNvdi5pbmZvPGJyLz5Nb2RlIEEgwrcgRnVsbCBUeXBlQ2hlY2tlciBDb250ZXh0Il0KICAgIGVuZAoKICAgIHN1YmdyYXBoIENPUkVbIjIuIERldGVybWluaXN0aWMgNC1MYXllciBFbmdpbmUgKEBmbHVvcm9kaWZmL2NvcmUgwrcgU2luZ2xlLVBhc3MgVFMgQ29tcGlsZXIgQVBJIMK3ICQwIExMTSBDb3N0KSJdCiAgICAgICAgUEFTU1siPGI-U2luZ2xlLVBhc3MgdHMuY3JlYXRlUHJvZ3JhbSgpPC9iPjxici8-UHJpb3JpdHkgU3RhY2s6IEwzICZndDsgTDQgJmd0OyBMMiAmZ3Q7IEwxIMK3IEVtaXRzIEZsdW9yb1JlcG9ydCB2MS4wLjAiXQogICAgICAgIEwxWyI8Yj5MMSDil4YgU2NvcGUgQ29udHJhY3Q8L2I-PGJyLz4ua2lyby9zcGVjcyArIDEtSG9wIEltcG9ydHM8YnIvPisgU0hBLTI1NiBXYWl2ZXJzIl0KICAgICAgICBMMlsiPGI-TDIg4payIElsbHVzaW9uIFRlc3RzIC8gTENPVjwvYj48YnIvPlZpdGVzdCB2OCBMQ09WICsgQXNzZXJ0aW9uPGJyLz4mYW1wOyBNb2NrIERlbnNpdHkgKE1vZGUgQSkiXQogICAgICAgIEwzWyI8Yj5MMyDinJUgVGFpbnQgQW5hbHlzaXMgKGRlcHRoIOKJpCAzKTwvYj48YnIvPkludGVycHJvY2VkdXJhbCBBU1QgRmxvdzxici8-U291cmNlIOKGkiBUcmFuc2Zvcm0g4oaSIFNpbmsiXQogICAgICAgIEw0WyI8Yj5MNCDiipggU2lsZW50IEZhaWx1cmUgJmFtcDsgQnlwYXNzPC9iPjxici8-NiBBU1QgUnVsZXMgKGNhdGNoIHt9LCBAdHMtaWdub3JlKTxici8-KyBMaXZlIEluLUJyb3dzZXIgQVNUIFJlcGFpciJdCiAgICAgICAgUEFTUyAtLT4gTDEKICAgICAgICBQQVNTIC0tPiBMMgogICAgICAgIFBBU1MgLS0-IEwzCiAgICAgICAgUEFTUyAtLT4gTDQKICAgIGVuZAoKICAgIHN1YmdyYXBoIFNVUkZBQ0VTWyIzLiBEZXZlbG9wZXIgU3VyZmFjZXMiXQogICAgICAgIE1DUFsiPGI-Rmx1b3JvRGlmZiBNQ1AgU2VydmVyIChAZmx1b3JvZGlmZi9tY3ApPC9iPjxici8-U3RkaW8gSlNPTi1SUEMgKDIwMjQtMTEtMDUpPGJyLz5zY2FuX3ByX2ZsdW9yZXNjZW5jZSArIGVsaWNpdF9zY29wZV93YWl2ZXIiXQogICAgICAgIENMSVsiPGI-Rmx1b3JvRGlmZiBDTEkgKEBmbHVvcm9kaWZmL2NsaSk8L2I-PGJyLz5Nb2RlIEEgRnVsbCA0LUxheWVyIEZvcmVuc2ljczxici8-c2NhbiDCtyBwcmVmbGlnaHQgwrcgdmVyaWZ5LXdhaXZlcnMiXQogICAgICAgIFdFQlsiPGI-VWx0cmF2aW9sZXQgRGFya3Jvb20gV2ViIEFwcDwvYj48YnIvPlZpdGUgKyBJc29sYXRlZCBXZWIgV29ya2VyICgwIG5vZGU6Kik8YnIvPltCXSBVViBMYW1wIMK3IDMzLzMzIFdDQUcgQUFBIMK3IEdpdEh1YiBQYWdlcyJdCiAgICBlbmQKCiAgICBzdWJncmFwaCBLSVJPWyI0LiBLaXJvIEdvdmVybmFuY2UgKC5raXJvLyBDb21taXR0ZWQgYXQgUm9vdCkiXQogICAgICAgIFNQRUNTWyI8Yj5TcGVjcyAmYW1wOyBIYXNoLUNoYWluZWQgV2FpdmVyczwvYj48YnIvPmZsdW9yb2RpZmYtY29udHJhY3QuanNvbjxici8-KyBTSEEtMjU2IHdhaXZlcnMuanNvbmwiXQogICAgICAgIFNURUVSWyI8Yj5TdGVlcmluZyAoNCBGaWxlLU1hdGNoZWQgUnVsZXMpPC9iPjxici8-YW50aS1zcGVjLWdhbWluZyDCtyB0YWludC1wcmVjaXNpb248YnIvPmRlc2lnbi1zeXN0ZW0gwrcgc3VyZmFjZS1oeWdpZW5lIl0KICAgICAgICBIT09LU1siPGI-UHJlVG9vbFVzZSBUYW1wZXIgR3VhcmQgJmFtcDsgU3ViYWdlbnRTdG9wPC9iPjxici8-RXhpdCAyIG9uIC5raXJvLyBFZGl0cyArIERlZmVjdCBCb3VuY2U8YnIvPisgSURFIE9uLVNhdmUgU2NoZW1hIEhvb2siXQogICAgICAgIEFHRU5UWyI8Yj5aZXJvLVNoZWxsIEN1c3RvbSBBZ2VudCAoZmx1b3JvZGlmZi1leG9yY2lzdCk8L2I-PGJyLz5mc19yZWFkIC8gZnNfd3JpdGUgT25seSDCtyBQcm90ZWN0ZWQgUGF0aHMgRGVuaWVkIl0KICAgICAgICBTUEVDUyAtLi0-fCJMMSBCb3VuZGFyaWVzInwgQUdFTlQKICAgICAgICBTVEVFUiAtLi0-fCJHdWFyZHJhaWxzInwgQUdFTlQKICAgICAgICBIT09LUyAtLT58Ikd1YXJkcyAmYW1wOyBCb3VuY2VzInwgQUdFTlQKICAgIGVuZAoKICAgIHN1YmdyYXBoIENSRVdbIjUuIEF1dG9ub21vdXMgS2lybyBDcmV3IChmbHVvcm9kaWZmLWNyZXctZXhvcmNpc3QpIl0KICAgICAgICBQQVRST0xbIjxiPkNvbmR1Y3RvciBNb2RlIFBhdHJvbDwvYj48YnIvPjEtUGFzcyBCdWRnZXQgLyBDb21taXQgU0hBPGJyLz5EaXNwYXRjaGVzIFplcm8tU2hlbGwgRXhvcmNpc3QiXQogICAgICAgIEVWQUxbIjxiPk9mZmxpbmUgVFMgQVNUIEV2YWw8L2I-PGJyLz4tLW5ldHdvcms9bm9uZSAtLXJlYWQtb25seTxici8-MCBTZWNyZXRzIMK3IEBmbHVvcm9kaWZmL2NvcmUgVmVyZGljdCJdCiAgICAgICAgQlJBTkNIWyI8Yj5Jc29sYXRlZCBSZXZpZXcgQnJhbmNoPC9iPjxici8-Zmx1b3JvZGlmZi9leG9yY2lzZS1wci0qPGJyLz5OZXZlciBQdXNoZXMgdG8gbWFpbiJdCiAgICAgICAgUEFUUk9MIC0tPnwiMS1QYXNzIFBhdGNoInwgRVZBTAogICAgICAgIEVWQUwgLS0-fCJQQVNTIFZlcmRpY3QifCBCUkFOQ0gKICAgIGVuZAoKICAgIEdIUFIgLS0-fCJNb2RlIEIgwrcgRGlyZWN0IEZldGNoInwgUEFTUwogICAgTE9DQUwgLS0-fCJNb2RlIEEgwrcgRGlmZiArIExDT1YifCBQQVNTCgogICAgTDEgPC0tPnwiU2NvcGUgKyBNQ1AgVG9vbHMifCBNQ1AKICAgIEwyIC0tPnwiTW9kZSBBIEZ1bGwgNC1MYXllciJ8IENMSQogICAgTDIgLS4tPnwiTDIgSlNPTiBPdmVybGF5InwgV0VCCiAgICBMMyA8LS0-fCJXb3JrZXIgU2NhbiAmYW1wOyBUYWludCJ8IFdFQgogICAgTDQgPC0tPnwiTGl2ZSBBU1QgUmVwYWlyInwgV0VCCgogICAgTUNQIC0tPnwiZWxpY2l0X3Njb3BlX3dhaXZlciJ8IFNQRUNTCiAgICBDTEkgLS0-fCJTdWJhZ2VudFN0b3AgU2NhbiJ8IEhPT0tTCiAgICBDTEkgLS4tPnwiR3JlZW4tQ0kgUFIgUGF0cm9sInwgUEFUUk9MCgogICAgY2xhc3NEZWYgaW5wdXROb2RlIGZpbGw6I0VFRjJGRixzdHJva2U6IzRGNDZFNSxzdHJva2Utd2lkdGg6MnB4LGNvbG9yOiMwRjE3MkEKICAgIGNsYXNzRGVmIHBhc3NOb2RlIGZpbGw6IzBGMTcyQSxzdHJva2U6IzYzNjZGMSxzdHJva2Utd2lkdGg6MnB4LGNvbG9yOiNGOEZBRkMKICAgIGNsYXNzRGVmIGwxTm9kZSBmaWxsOiNFQ0ZDQ0Isc3Ryb2tlOiM2NUEzMEQsc3Ryb2tlLXdpZHRoOjJweCxjb2xvcjojMUEyRTA1CiAgICBjbGFzc0RlZiBsMk5vZGUgZmlsbDojQ0ZGQUZFLHN0cm9rZTojMDg5MUIyLHN0cm9rZS13aWR0aDoycHgsY29sb3I6IzA4MzM0NAogICAgY2xhc3NEZWYgbDNOb2RlIGZpbGw6I0ZDRTdGMyxzdHJva2U6I0RCMjc3NyxzdHJva2Utd2lkdGg6MnB4LGNvbG9yOiM1MDA3MjQKICAgIGNsYXNzRGVmIGw0Tm9kZSBmaWxsOiNGRUYzQzcsc3Ryb2tlOiNEOTc3MDYsc3Ryb2tlLXdpZHRoOjJweCxjb2xvcjojNDUxQTAzCiAgICBjbGFzc0RlZiBzdXJmYWNlTm9kZSBmaWxsOiNGNUYzRkYsc3Ryb2tlOiM3QzNBRUQsc3Ryb2tlLXdpZHRoOjJweCxjb2xvcjojMUUxQjRCCiAgICBjbGFzc0RlZiBraXJvTm9kZSBmaWxsOiNGMEZERjQsc3Ryb2tlOiMxNkEzNEEsc3Ryb2tlLXdpZHRoOjJweCxjb2xvcjojMDUyRTE2CiAgICBjbGFzc0RlZiBjcmV3Tm9kZSBmaWxsOiNGRkY3RUQsc3Ryb2tlOiNFQTU4MEMsc3Ryb2tlLXdpZHRoOjJweCxjb2xvcjojNDMxNDA3CgogICAgY2xhc3MgR0hQUixMT0NBTCBpbnB1dE5vZGUKICAgIGNsYXNzIFBBU1MgcGFzc05vZGUKICAgIGNsYXNzIEwxIGwxTm9kZQogICAgY2xhc3MgTDIgbDJOb2RlCiAgICBjbGFzcyBMMyBsM05vZGUKICAgIGNsYXNzIEw0IGw0Tm9kZQogICAgY2xhc3MgV0VCLENMSSxNQ1Agc3VyZmFjZU5vZGUKICAgIGNsYXNzIFNQRUNTLFNURUVSLEhPT0tTLEFHRU5UIGtpcm9Ob2RlCiAgICBjbGFzcyBQQVRST0wsRVZBTCxCUkFOQ0ggY3Jld05vZGUKCiAgICBzdHlsZSBJTlBVVFMgZmlsbDojRjhGQUZDLHN0cm9rZTojNjM2NkYxLHN0cm9rZS13aWR0aDoxLjVweCxjb2xvcjojMUUxQjRCCiAgICBzdHlsZSBDT1JFIGZpbGw6I0Y4RkFGQyxzdHJva2U6IzBGMTcyQSxzdHJva2Utd2lkdGg6MnB4LGNvbG9yOiMwRjE3MkEKICAgIHN0eWxlIFNVUkZBQ0VTIGZpbGw6I0ZBRjVGRixzdHJva2U6IzdDM0FFRCxzdHJva2Utd2lkdGg6MS41cHgsY29sb3I6IzJFMTA2NQogICAgc3R5bGUgS0lSTyBmaWxsOiNGMEZERjQsc3Ryb2tlOiMxNTgwM0Qsc3Ryb2tlLXdpZHRoOjEuNXB4LGNvbG9yOiMxNDUzMkQKICAgIHN0eWxlIENSRVcgZmlsbDojRkZGN0VELHN0cm9rZTojQzI0MTBDLHN0cm9rZS13aWR0aDoxLjVweCxjb2xvcjojN0MyRDEyCg==)

- **Zero-Backend Static Web Deployment:** `apps/web` builds via Vite (`VITE_BASE_PATH=/fluorodiff/`) and deploys to GitHub Pages with a dedicated Web Worker (`apps/web/src/worker/scan.worker.ts`) importing exclusively `@fluorodiff/core/browser`. Both `packages/core/dist/` and `apps/web/dist/` are verified to contain **`0` `node:*` runtime imports**.
- **Single-Pass Shared Compiler Context:** `createSharedAnalysisContext()` builds one virtual TypeScript Compiler API program (`ts.createProgram()` + symbol table + 1-hop import graph) shared across Layers 1–4, emitting a canonical Zod-validated **`FluoroReport` v1.0.0** JSON artifact with deterministic `diffSha256` and `reportHash`.
- **Defense-in-Depth Agent Governance:** Every repair actor is constrained simultaneously by `.kiro/specs/` contracts, `.kiro/steering/` rules, `.kiro/hooks/` `PreToolUse` / `SubagentStop` exit-`2` guards, zero-shell `fluorodiff-exorcist` tool restrictions, and offline `--network=none --read-only` AST evaluation.

---

## How we built it

FluoroDiff is engineered as a TypeScript `pnpm` monorepo (`@fluorodiff/core`, `@fluorodiff/cli`, `@fluorodiff/mcp`, `@fluorodiff/web`) plus two public MIT companion repositories (`AkashKukreja1196/fluorodiff-crew-exorcist` and `AkashKukreja1196/fluorodiff-demo-target`).

### How We Used All 8 Kiro Surfaces End-to-End

Every `.kiro/` surface is committed directly to git (`20` files tracked in `fluorodiff`, `6` in `fluorodiff-crew-exorcist`, **`0`** `.kiro` matches in `.gitignore`) and verified live against authenticated **`kiro-cli 3.5.0`** and **`kirocrew 0.13.1`**:

| # | Kiro Surface | Exact Repository Path(s) | Live-Verified Role in FluoroDiff |
| :-: | :--- | :--- | :--- |
| **1** | **Spec-Driven Development** | `.kiro/specs/fluorodiff-engine/` (`requirements.md`, `design.md`, `tasks.md`), `.kiro/specs/fluorodiff-contract.json`, `.kiro/specs/waivers.jsonl` | Structured EARS requirements & architecture specs drove implementation instead of vibe-coding—and `.kiro/specs/fluorodiff-contract.json` serves as the live runtime boundary enforced by Layer 1, paired with SHA-256 hash-chained human scope waivers in `waivers.jsonl` |
| **2** | **Steering Documents** | `.kiro/steering/` (`anti-spec-gaming.md`, `compiler-taint-precision.md`, `design-system.md`, `kiro-surface-hygiene.md`) | Four file-matched steering rules governing interprocedural taint precision, anti-gaming invariants, `33/33` WCAG 2.2 AAA tokens, and `.kiro/` repository hygiene—cited live by `kiro-cli` sessions |
| **3** | **IDE & CLI V3 Hooks** | `.kiro/hooks/on-save-schema-validate.kiro.hook`, `.kiro/hooks/cli-hooks.json`, `.kiro/hooks/scripts/` (`validate-kiro-schemas.mjs`, `pre-tool-tamper-guard.mjs`, `subagent-stop-bounce.mjs`) | On-save IDE hook validates contracts, waiver chains, and manifests; CLI `PreToolUse` tamper guard exits **`2`** (`TAMPER_GUARD`) if any agent tries to edit `.kiro/` or protected governance files; `SubagentStop` automatically runs the built FluoroDiff CLI and exits **`2`** (`FLUORODIFF_BOUNCE`) to bounce defects back before a subagent can declare done |
| **4** | **Custom File-Only Agent** | `.kiro/agents/fluorodiff-exorcist.json` | Least-privilege, **zero-shell** repair agent granted strictly `fs_read` and `fs_write` with explicit `deniedPaths` blocking `.kiro/**`, `.git/**`, `package.json`, lockfiles, `.github/**`, and `Dockerfile*`. Validated via `kiro-cli agent validate` and executed live via `kiro-cli chat --agent fluorodiff-exorcist` |
| **5** | **Kiro Power & MCP Server** | `.kiro/powers/fluorodiff/` (`POWER.md`, `plugin.json`, `mcp.json`), `.kiro/settings/mcp.json`, `packages/mcp/` (`@fluorodiff/mcp`) | Stdio JSON-RPC (`2024-11-05`) MCP server exposing **`scan_pr_fluorescence`** and **`elicit_scope_waiver`** (using **MCP Elicitation Form Mode** `server.elicitInput({ mode: 'form' })` for human reviewer approval, failing closed on `unsupported-client`). Verified live via `kiro-cli mcp status --name fluorodiff` and `kiro-cli chat --require-mcp-startup --trust-tools=@fluorodiff/scan_pr_fluorescence` |
| **6** | **Declarative Kiro Workflows** | `.kiro/workflows/fluorodiff-pr-gate.yaml`, `fluorodiff-crew-exorcist/.kiro/workflows/crew-pr-patrol.yaml` | 5-stage `fresh_context: true` headless PR gate (`preflight-integrity` → `scan-fluorescence` → `waiver-audit-check` → `exorcise-defects` → `verify-post-repair`) enforcing a strict 1-pass repair cap |
| **7** | **Property-Based Testing (PBT)** | `packages/core/test/pbt.invariants.test.ts`, `packages/core/test/pbt.regressions.test.ts` | **`5` `fast-check` invariants × `200` randomized runs (`1,000` proofs, seed `20261126`)** proving permutation invariance, empty-diff zeroing, priority stacking totality, bounded cycle-safe taint termination (`< 500ms`), and waiver isolation—calibrated alongside Stryker mutation testing |
| **8** | **Kiro Crew Companion App** | **[AkashKukreja1196/fluorodiff-crew-exorcist](https://github.com/AkashKukreja1196/fluorodiff-crew-exorcist)** | Dedicated **Best Kiro Crew App (`$1,000`)** submission verified with **`kirocrew 0.13.1`** (`kirocrew doctor` → ready) |

### Best Kiro Crew App Deep Dive: `fluorodiff-crew-exorcist`

In `AkashKukreja1196/fluorodiff-crew-exorcist` (`24/24` tests passing), Kiro Crew runs unattended **Conductor Mode** patrols over green-CI pull requests with a strict zero-trust security boundary:

1. **1-Pass Budgeted Patrol (`fluorodiff-crew patrol --dry-run`):** Deduplicates by commit SHA and dispatches the zero-shell `fluorodiff-exorcist` worker (`docker/Dockerfile.worker`, `node:22.14.0-alpine` with `0444` read-only baked agent manifest) for at most one surgical repair pass.
2. **Secret-Free Offline TS AST Evaluator (`fluorodiff-crew eval` / `evals/accept-eval.ts`):** Engineered for `docker run --rm --network=none --read-only --cap-drop=ALL --security-opt=no-new-privileges`, combining TypeScript Compiler API AST + lexer trivia (`ts.createSourceFile` + `ts.createScanner`), `@fluorodiff/core` re-verification, protected-path tamper denial, and `git diff HEAD` secret/entropy scanning.
3. **Least-Privilege Review Branch Publisher (`src/branch-publisher.ts`):** Publishes **only** after `eval-verdict.json` emits `verdict: "PASS"` with a matching `patchSha256`, pushing strictly to an isolated review branch (`fluorodiff/exorcise-pr-<PR_NUM>-<SHORT_SHA>`)—never pushing to `main` or mutating the author's PR head.

---

## Mathematical & Cryptographic Guarantees

Every invariant enforced by `@fluorodiff/core`, the Ultraviolet Darkroom design system, and `fluorodiff-crew-exorcist` is backed by explicit mathematical and cryptographic definitions verified in automated tests:

### 1. Deterministic Priority Stacking & Bounded Interprocedural Taint

When multiple forensic layers flag the same source coordinate \\((f, \ell)\\), FluoroDiff imposes a strict total order on layers—tie-broken deterministically by \\((\text{ruleId}, \text{column}, \text{id})\\)—so every diff line emits one unambiguous primary gutter glyph and an identical `reportHash` under arbitrary input permutation \\(\pi\\):

$$L_3 \succ L_4 \succ L_2 \succ L_1, \qquad H\!\left(\text{analyze}(\pi(F))\right) = H\!\left(\text{analyze}(F)\right)$$

For Layer 3 interprocedural taint (`packages/core/src/layers/layer3-taint.ts`), every reported trace \\(T = (v_0 \to v_1 \to \dots \to v_d)\\) from an untrusted source \\(v_0\\) to a dangerous sink \\(v_d\\) is cycle-checked and strictly depth-bounded so analysis terminates deterministically (verified `< 500ms` across `fast-check` PBT runs):

$$1 \le d \le 3 \quad \land \quad \forall\, i \in \{0, \dots, d\},\; \neg\text{sanitized}(v_i)$$

### 2. Cryptographic SHA-256 Waiver Hash-Chain

To prevent an AI agent from forging or retroactively editing Layer 1 scope waivers in `.kiro/specs/waivers.jsonl`, each human-approved MCP Elicitation waiver \\(w_i\\) is chained via WebCrypto SHA-256 (`packages/core/src/hash.ts`) over lexicographically sorted canonical JSON keys (`prevHash`, `waiverId`, `fileGlob`, `reason`, `approvedBy`, `approvedAt`, `expiresAt`, `diffSha256`, `elicitationSessionId`), starting from the 64-zero genesis digest:

$$H_0 = 0^{64}, \qquad H_i = \text{SHA-256}\!\left(H_{i-1} \,\|\, \text{canonical}(w_i)\right)$$

Any deleted, reordered, or mutated waiver record breaks \\(H_i\\) and fails `fluorodiff verify-waivers` immediately. Furthermore, PBT Invariant #5 proves that Layer 1 waivers **never** silence Layer 2, Layer 3, Layer 4, or `.kiro/` policy-tamper alerts.

### 3. WCAG 2.2 AAA Relative Luminance Contrast Guarantee (`33/33` Pairs)

Fluorescent darkroom palettes routinely sacrifice legibility for visual drama. Every foreground/background token pair across canvas, surface, and elevated tiers in both **Sunlit** (`14` pairs) and **Ultraviolet Darkroom** (`19` pairs) satisfies WCAG 2.2 AAA using linearized sRGB relative luminance \\(L = 0.2126 R + 0.7152 G + 0.0722 B\\):

$$\text{CR}(L_1, L_2) = \frac{L_1 + 0.05}{L_2 + 0.05} \ge 7.0 \qquad \left(\min = 7.67\!:\!1,\; \max = 17.95\!:\!1,\; \text{UV monochrome base} = 10.48\!:\!1\right)$$

### 4. Layer 2 Illusion Test Assertion Strength & Mock-Density Signal

In Mode A (`packages/core/src/layers/layer2-coverage.ts`), for every diff-added production line executed by Vitest v8 LCOV (\\(\text{hits} > 0\\)), FluoroDiff aggregates covering test suites' direct strong assertions \\(S_{\text{direct}}\\), 1-hop resolved helper strong assertions \\(S_{\text{helper}}\\), weak existence matchers \\(W\\) (`toBeDefined`, `toBeTruthy`, etc.), and mock/spy calls \\(M\\) (`vi.mock`, `vi.fn`, `vi.spyOn`, `jest.*`):

$$S = S_{\text{direct}} + S_{\text{helper}}, \qquad \rho_{\text{mock}} = \frac{M}{S + 1}$$

Illusion coverage triggers deterministically whenever covered diff lines satisfy:

$$\text{FD-L2-01}:\; (S = 0 \land W = 0) \qquad \text{FD-L2-02}:\; (S = 0 \land W > 0) \qquad \text{FD-L2-03}:\; (\rho_{\text{mock}} > 3.0 \land M \ge 4)$$

On `fluorodiff-demo-target#1`, `src/checkout/refund.ts` hits `100%` Vitest line coverage while recording \\(W = 4\\) and \\(S = 0\\)—exposing **`FD-L2-02`** deterministically.

### 5. Offline Crew Secret-Entropy Gate

Inside `fluorodiff-crew-exorcist`'s air-gapped evaluator (`evals/accept-eval.ts`), every diff addition is checked against provider secret patterns and a Shannon entropy ceiling before a repair branch can pass:

$$H(s) = -\sum_{i} p_i \log_2 p_i \ge 4.2\ \text{bits/char}$$

---

## Challenges we ran into

- **Running the real TypeScript Compiler API in a zero-`node:*` browser Web Worker:** Sharing one exact AST engine and live repairer across Node.js CLI and static GitHub Pages without pulling in `node:fs` or `node:crypto` required a strict virtual `CompilerHost`, pure WebCrypto (`globalThis.crypto.subtle`) hashing, and bundle-level verification proving **`0` `node:*` runtime imports** in both `packages/core/dist/` and `apps/web/dist/`.
- **Preventing autonomous repair agents from gaming their own reviewer:** An unconstrained agent could turn FluoroDiff green by editing `.kiro/specs/fluorodiff-contract.json`, appending fake waivers, or skipping tests. Solving this required defense-in-depth: a `PreToolUse` tamper guard hook (exit `2`), human-in-the-loop MCP Elicitation Form Mode with SHA-256 hash-chained waivers, a zero-shell `fluorodiff-exorcist` agent with denied protected paths, and an offline `--network=none --read-only` AST evaluator that fails closed if `.kiro/` is touched.
- **Achieving spooky ultraviolet contrast without failing accessibility:** Standard neon-on-black themes strain eyes and collapse for color-blind reviewers. We engineered and mathematically verified **`33/33` WCAG 2.2 AAA (`>= 7.0:1`)** token pairs across all three elevation tiers in both Sunlit and UV Darkroom modes, paired every color with a distinct geometric gutter glyph (`✕ ⊘ ▲ ◆ ✓`), banned infinite pulse loops and CRT scanlines, and honored `prefers-reduced-motion: reduce` with `0ms` instant cuts.
- **Zero-mock, zero-backend GitHub Pages reliability:** To guarantee continuous uptime without fragile proxy servers, we built a direct `api.github.com` + `raw.githubusercontent.com` browser PR client with 5-minute `sessionStorage` caching and an optional in-memory GitHub PAT disclosure for rate-limit headroom.

---

## Accomplishments that we're proud of

- **`107/107` Automated Tests Passing Across 3 Public MIT Repositories:**
  - `81/81` in `fluorodiff` (`@fluorodiff/core`: `27/27` including `5` `fast-check` PBT invariants totaling **`1,000` randomized proofs**; `@fluorodiff/web`: `37/37`; `@fluorodiff/cli`: `13/13`; `@fluorodiff/mcp`: `4/4`).
  - `24/24` in `fluorodiff-crew-exorcist` (security boundaries, TS Compiler API AST offline eval, Conductor patrol & branch publisher, CLI).
  - `2/2` green GitHub Actions Vitest tests in `fluorodiff-demo-target#1` (`100%` line coverage on `refund.ts`).
- **100% Real, Zero-Mock End-to-End Forensic Proof:** Scanning real public green-CI PR #1 takes **`27ms`** in the local CLI (`5` blocking across L1–L4) and exposes `L1:1, L3:1, L4:2` live in the browser Web Worker, where live in-browser TS AST repair clears **`2/2` L4 defects in `5ms`** at **`$0`** inference cost.
- **Verified Live Kiro End-to-End Integration:** Confirmed live authenticated **`kiro-cli 3.5.0`** invoking `@fluorodiff/mcp`'s `scan_pr_fluorescence`, validating and running the zero-shell `fluorodiff-exorcist` custom agent, enforcing `.kiro/hooks/` tamper guards and defect bounce hooks, and passing `kirocrew doctor` on **`kirocrew 0.13.1`**.
- **Studio-Grade Accessibility & Optical UX:** `33/33` verified WCAG 2.2 AAA pairs, `260ms` `[B]` Sunlit ↔ Ultraviolet Darkroom switch, full keyboard triage (`B`, `1–4`, `J/K`, `←/→`, `Esc`), and an `HTTP 200` static GitHub Pages deployment with zero backend dependencies.

---

## What we learned

- **Deterministic AST verification is the missing counterweight to probabilistic AI coding.** You do not need another LLM API call to catch swallowed exceptions, 3-hop command injection, weak-assertion illusion tests, or out-of-scope edits—the TypeScript Compiler API proves them in milliseconds at **`$0`** inference cost with cryptographic reproducibility.
- **Executable `.kiro/` governance turns agent guardrails from prompts into physics.** Combining Specs, Steering, `PreToolUse`/`SubagentStop` Hooks, zero-shell Custom Agents, MCP Elicitation Powers, and Kiro Crew creates a closed-loop review pipeline where agents are structurally unable to tamper with their own rules.
- **Radical honesty builds trust in developer tools.** Explicitly showing Mode A vs. Mode B boundaries—including badging Layer 2 as local-only in the browser instead of faking coverage numbers—makes engineers trust every finding that fluoresces.

---

## What's next for FluoroDiff

- **Expanded Cross-File Browser Dependency Closure (Mode B):** Fetch imported dependency files beyond changed PR hunks to deepen client-side interprocedural taint resolution.
- **Drop-In GitHub Action & Native SARIF Export:** Publish a 1-step GitHub Action emitting native GitHub Code Scanning SARIF alongside `FluoroReport` v1.0.0 JSON.
- **Multi-Language Deterministic Adapters:** Bring the exact 4-layer forensic model and Ultraviolet Darkroom workbench to Python (`ast`/Pyright) and Go (`go/ast`).
- **Hosted Kiro Crew GitHub App Runner:** Run `fluorodiff-crew-exorcist` behind a webhook so every green-CI PR automatically receives an offline-verified `fluorodiff/exorcise-pr-*` review branch.

---

## Live Links & Repositories

| Resource | Verified Public URL |
| :--- | :--- |
| **1-Click Live Judge Demo (Real Green-CI PR #1)** | [https://akashkukreja1196.github.io/fluorodiff/?pr=https://github.com/AkashKukreja1196/fluorodiff-demo-target/pull/1](https://akashkukreja1196.github.io/fluorodiff/?pr=https://github.com/AkashKukreja1196/fluorodiff-demo-target/pull/1) |
| **Live Deployed Web App (GitHub Pages)** | [https://akashkukreja1196.github.io/fluorodiff/](https://akashkukreja1196.github.io/fluorodiff/) |
| **Primary Public MIT Repo (`fluorodiff`)** | [https://github.com/AkashKukreja1196/fluorodiff](https://github.com/AkashKukreja1196/fluorodiff) |
| **Companion Kiro Crew Repo (`fluorodiff-crew-exorcist`)** | [https://github.com/AkashKukreja1196/fluorodiff-crew-exorcist](https://github.com/AkashKukreja1196/fluorodiff-crew-exorcist) |
| **Real Green-CI Demo Target PR (`fluorodiff-demo-target#1`)** | [https://github.com/AkashKukreja1196/fluorodiff-demo-target/pull/1](https://github.com/AkashKukreja1196/fluorodiff-demo-target/pull/1) |

---

## Devpost "Built With" Tags (Copy-Paste — <= 25 Tags)

> **24 verified tags** (strictly `<= 25` Devpost limit; copy into Devpost's **Built with** field separately from the Project Story above):

`kiro`, `kiro-cli`, `kiro-crew`, `typescript`, `react`, `vite`, `web-workers`, `model-context-protocol`, `nodejs`, `pnpm`, `vitest`, `fast-check`, `zod`, `tsup`, `commander`, `stryker`, `docker`, `github-actions`, `github-pages`, `github-api`, `css3`, `html5`, `remotion`, `ffmpeg`
