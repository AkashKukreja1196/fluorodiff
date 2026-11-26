# FluoroDiff — Plan 02: Kiro 2026 Surfaces, MCP Power & Companion Kiro Crew Repo

> **Owner:** `@plan-kiro-surfaces` (Kiro 2026 Surfaces, MCP Power & Kiro Crew Architect)  
> **Target Repos:** `fluorodiff` (primary monorepo, MIT) + `fluorodiff-crew-exorcist` (separate companion public GitHub repo under the same account, MIT, targeting **$1,000 Best Kiro Crew App**)  
> **Judge Alignment:** Massimo Re Ferrè (live `.kiro/specs/` runtime contracts), Zezhen Xu (unattended Crew safety, `--network=none` `accept_eval`, zero-shell repair), Dustin Ellis (`.kiro/workflows/` headless DAG), Vivek Velso (`PreToolUse` tamper guard, symlink/secret checks), Jason Andersen (enterprise governance, MCP Elicitation Form Mode audit trail), Geethanjali Jayakumar Uma ($0 hosted inference, 100% OSI MIT/Apache-2.0).

---

## 1. Root `/.kiro/` Directory Tree (Committed, Never `.gitignore`d)

To satisfy Kiroween 2026 hard compliance rules (Rules §4 & FAQ: `/.kiro/` committed at repository root, never gitignored) and make every Kiro artifact a **live runtime input** rather than static documentation, the primary `fluorodiff` repository commits the following exact tree:

```text
fluorodiff/
├── .gitignore                          # Explicitly MUST NOT contain .kiro/ or .kiro/*
├── LICENSE                             # MIT License (detectable in GitHub About)
├── .kiro/
│   ├── specs/
│   │   ├── fluorodiff-contract.json    # LIVE runtime Layer 1 scope + Layer 3 taint contract
│   │   ├── waivers.jsonl               # Append-only SHA-256 hash-chained MCP Elicitation waiver log
│   │   ├── fluorodiff-core/
│   │   │   ├── requirements.md         # EARS-syntax functional & PBT requirements
│   │   │   ├── design.md               # Single-pass TS Compiler API + 4-layer architecture
│   │   │   ├── tasks.md                # Sequenced build & verification tasks
│   │   │   └── security-spec.md        # "Spec It Safe" threat model & fail-closed invariants
│   │   ├── web-darkroom/
│   │   │   ├── requirements.md         # EARS requirements for [B] Darkroom, Mode A & Mode B
│   │   │   ├── design.md               # WCAG AAA (>=7:1) + worker isolation design
│   │   │   └── tasks.md
│   │   └── kiro-surfaces/
│   │       ├── requirements.md         # EARS requirements for Hooks, Workflow DAG, Agent, MCP Power
│   │       ├── design.md
│   │       └── tasks.md
│   ├── steering/
│   │   ├── compiler-taint-precision.md # Single TS Program pass, depth<=3 taint, sanitizer allowlist
│   │   ├── design-system.md            # WCAG AAA >=7:1 tokens, monochrome UV, glyphs ◆ ▲ ✕ ⊘
│   │   ├── anti-spec-gaming.md         # Bans spec edits, weak assertions, .skip/@ts-ignore bypasses
│   │   └── kiro-surface-hygiene.md     # Enforces /.kiro/ commit rule, MIT/Apache-2.0, Kiro-only harness
│   ├── hooks/
│   │   ├── on-save-schema-validate.kiro.hook   # Kiro IDE on-save contract & spec schema validator
│   │   ├── cli-hooks.json                      # Kiro CLI V3 PreToolUse + SubagentStop hook registry
│   │   └── scripts/
│   │       ├── pre-tool-tamper-guard.mjs       # Blocks any write/shell targeting /.kiro/** or .git/**
│   │       ├── subagent-stop-bounce.mjs        # Runs 4-layer scan; exits 2 to bounce back defects
│   │       └── validate-kiro-schemas.mjs       # Validates fluorodiff-contract.json & waivers.jsonl
│   ├── workflows/
│   │   └── fluorodiff-pr-gate.yaml             # Executable Kiro CLI headless multi-stage DAG
│   ├── agents/
│   │   └── fluorodiff-exorcist.json            # File-only, zero-shell custom repair agent definition
│   ├── powers/
│   │   └── fluorodiff/
│   │       ├── POWER.md                        # Dynamic keyword-activated Kiro Power manual
│   │       ├── plugin.json                     # Agent Plugins 1.0.0 manifest
│   │       └── mcp.json                        # Stdio MCP server registration
│   └── settings/
│       └── mcp.json                            # Workspace MCP wiring referencing fluorodiff-mcp
```

---

## 2. `.kiro/specs/` — Live Runtime Scope & Taint Contracts + Spec It Safe

### 2.1 Live Runtime Contract: `.kiro/specs/fluorodiff-contract.json`
FluoroDiff's Layer 1 (`◆` Out-of-Scope Bloat) and Layer 3 (`✕` Unsafe Data Flow) read `.kiro/specs/fluorodiff-contract.json` directly at scan time. If a PR modifies files outside the active feature spec's `allowedGlobs` (beyond 1-hop direct imports) without a valid entry in `.kiro/specs/waivers.jsonl`, Layer 1 deterministically fluoresces.

```json
{
  "$schema": "https://fluorodiff.dev/schemas/contract-v1.json",
  "version": "1.0.0",
  "project": "fluorodiff",
  "scopeRules": {
    "maxImportHops": 1,
    "protectedGlobs": [
      ".kiro/**",
      ".git/**",
      "package.json",
      "pnpm-lock.yaml",
      ".github/workflows/**",
      "Dockerfile*"
    ],
    "features": [
      {
        "id": "fluorodiff-core",
        "specPath": ".kiro/specs/fluorodiff-core/requirements.md",
        "allowedGlobs": [
          "packages/core/src/**/*.ts",
          "packages/core/test/**/*.test.ts"
        ]
      },
      {
        "id": "web-darkroom",
        "specPath": ".kiro/specs/web-darkroom/requirements.md",
        "allowedGlobs": [
          "apps/web/src/**/*.{ts,tsx,css}",
          "apps/web/test/**/*.test.{ts,tsx}"
        ]
      }
    ]
  },
  "taintContract": {
    "maxCallDepth": 3,
    "sources": [
      { "id": "http-req", "pattern": "req.(body|query|params|headers)", "label": "HTTP Request Input" },
      { "id": "mcp-args", "pattern": "request.params.arguments", "label": "MCP Tool Arguments" },
      { "id": "github-pr", "pattern": "prPayload.(title|body|patch|files)", "label": "Untrusted GitHub PR Data" },
      { "id": "env-untrusted", "pattern": "process.env.PR_*", "label": "Untrusted CI Env" }
    ],
    "sanitizers": [
      "zod.*.parse",
      "zod.*.safeParse",
      "DOMPurify.sanitize",
      "sql.param",
      "path.basename",
      "assertSafeRepoPath"
    ],
    "sinks": [
      { "id": "child-exec", "pattern": "child_process.(exec|execSync|spawnSync)", "severity": "critical" },
      { "id": "eval-sink", "pattern": "(eval|new Function)", "severity": "critical" },
      { "id": "sql-raw", "pattern": "db.(queryRaw|executeRaw|unsafe)", "severity": "critical" },
      { "id": "dom-xss", "pattern": "(innerHTML|dangerouslySetInnerHTML)", "severity": "high" },
      { "id": "fs-traversal", "pattern": "fs.(writeFile|writeFileSync|rmSync)", "severity": "high" }
    ]
  },
  "waiverLogPath": ".kiro/specs/waivers.jsonl"
}
```

### 2.2 Spec It Safe Security Specification: `.kiro/specs/fluorodiff-core/security-spec.md`
Follows Kiro's **Spec It Safe** methodology with EARS requirements for every attack surface:
1. **SEC-01 (Untrusted PR Static Isolation):** *WHEN* Mode B scans an external public GitHub PR URL, the system *SHALL NOT* execute repository code, lifecycle scripts, or tests; parsing *SHALL* occur inside a resource-capped Worker Thread (`15s` timeout, `128MB` heap cap, `<=25` changed files).
2. **SEC-02 (Symlink Escape Prevention):** *BEFORE* reading or modifying any repository file during CLI repair or Crew evaluation, the runner *SHALL* perform a repo-wide `lstat` walk and fail closed if any symlink targets a path outside `realpath(repoRoot)` or resolves into `/.kiro/` or `.git/`.
3. **SEC-03 (Zero-Shell Repair Containment):** *WHILE* `fluorodiff-exorcist` is active, it *SHALL* have zero shell/network/AWS tools and *SHALL* only modify files present in the `FluoroReport` finding allowlist, verified against an in-memory pre-flight SHA-256 snapshot.
4. **SEC-04 (Secret-Free Offline Evaluation):** *WHEN* Kiro Crew evaluates a candidate repair patch, `accept_eval` *SHALL* execute in a `--network=none --read-only` container with zero secrets in environment variables or mounted volumes.
5. **SEC-05 (Tamper-Evident Waiver Chain):** *WHEN* a human grants a Layer 1 scope waiver via `elicit_scope_waiver`, the MCP server *SHALL* append a SHA-256 hash-chained JSONL record (`prevHash`, `entryHash`, `reviewer`, `reason`, `files`, `expiresAt`, `prRef`) and *SHALL* reject any chain break during scan.

---

## 3. `.kiro/steering/` — Modular Steering Documents

All steering files use frontmatter `inclusion: always` (or `fileMatch` where scoped) to keep context lean and prevent token rot:

| File | Inclusion | Core Enforced Rules |
| :--- | :--- | :--- |
| `.kiro/steering/compiler-taint-precision.md` | `fileMatch: ["packages/core/**", "packages/cli/**"]` | Enforce a **single `ts.createProgram()` pass** shared across all 4 layers. Layer 3 taint is strictly diff-scoped and bounded to call depth `<= 3` with explicit sanitizer allowlists (`zod`, `DOMPurify`, parameterized SQL). Mode B (no `node_modules`) MUST downgrade explicitly to syntactic + intra-PR symbol-table taint with UI capability badges—never silent `any` false-negatives. Zero regex-based code parsing. |
| `.kiro/steering/design-system.md` | `fileMatch: ["apps/web/**"]` | Enforce the **Sunlit → Ultraviolet Darkroom (`[B]`)** aesthetic: base syntax & git diff colors desaturate to cool monochrome (`#B4BCCB` on `#07080D`, `10.3:1` AAA) so the 4 defect layers fluoresce at **WCAG AAA (`>=7:1`)** contrast. Every layer MUST pair color with a unique non-color geometric gutter glyph (`◆` L1, `▲` L2, `✕` L3, `⊘` L4), deterministic priority stacking (`L3 > L4 > L2 > L1`), `prefers-reduced-motion` compliance, and a linear `Source → Transform → Sink` autopsy strip. |
| `.kiro/steering/anti-spec-gaming.md` | `always` | Explicitly forbids: (1) modifying `.kiro/specs/`, `.kiro/hooks/`, or `.kiro/steering/` to make a scan pass; (2) silencing Layer 2 (`▲`) via vacuous assertions (`expect(x).toBeDefined()`, `expect(true).toBe(true)`) without value/state checks; (3) introducing `.skip`, `.only`, `@ts-ignore`, `@ts-nocheck`, `eslint-disable`, or empty `catch {}` blocks. Requires offline StrykerJS mutation calibration for Layer 2 thresholds. |
| `.kiro/steering/kiro-surface-hygiene.md` | `always` | Enforces Kiroween 2026 compliance: `/.kiro/` must never be `.gitignore`d; all runtime dependencies must be OSI-approved MIT / Apache-2.0 / BSD / ISC (zero GPL/LGPL); Kiro Crew workflows must run exclusively on Kiro's native harness (zero third-party agent harnesses). |

---

## 4. `.kiro/hooks/` — IDE On-Save & Kiro CLI V3 Lifecycle Hooks

### 4.1 Valid vs. Invalid `kiro-cli` Flags Guardrail
Prior EGM reviews caught hallucinated CLI flags. All hooks, workflows, and scripts in FluoroDiff MUST obey this verified Kiro CLI V3 contract:

| Pattern | Status | Rule / Rationale |
| :--- | :---: | :--- |
| `kiro-cli chat --no-interactive --agent fluorodiff-exorcist` | **ALLOWED** | Verified headless single-turn invocation using declarative agent config in `.kiro/agents/fluorodiff-exorcist.json`. Prompt piped via `stdin`. |
| `kiro-cli workflow run .kiro/workflows/fluorodiff-pr-gate.yaml` | **ALLOWED** | Runs committed Kiro Workflow DAG. |
| Exit code `0` (allow) / Exit code `2` (block & feed stderr/JSON back to agent) | **ALLOWED** | Standard Kiro CLI V3 `PreToolUse` / `SubagentStop` hook protocol. |
| `--headless`, `--auto-approve`, `--no-shell`, `--max-turns`, `--json-output`, `--yolo` | **FORBIDDEN** | Invalid/non-existent `kiro-cli` flags. Tool permissions (zero shell, file-only) MUST be declared in `.kiro/agents/fluorodiff-exorcist.json`, never via ad-hoc CLI flags. |

### 4.2 Kiro IDE On-Save Schema Validation Hook
**File:** `.kiro/hooks/on-save-schema-validate.kiro.hook`
```json
{
  "name": "FluoroDiff Contract & Spec Schema Validator",
  "version": "1.0.0",
  "description": "Validates .kiro/specs/fluorodiff-contract.json and waivers.jsonl hash-chain integrity on save.",
  "when": {
    "type": "fileEdited",
    "patterns": [
      ".kiro/specs/fluorodiff-contract.json",
      ".kiro/specs/waivers.jsonl",
      ".kiro/agents/*.json",
      ".kiro/workflows/*.yaml"
    ]
  },
  "then": {
    "type": "runCommand",
    "command": "node .kiro/hooks/scripts/validate-kiro-schemas.mjs"
  }
}
```

### 4.3 Kiro CLI V3 Hook Registry (`PreToolUse` + `SubagentStop`)
**File:** `.kiro/hooks/cli-hooks.json`
```json
{
  "version": "3.0",
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "fs_write|execute_bash|shell|patch",
        "command": "node .kiro/hooks/scripts/pre-tool-tamper-guard.mjs",
        "timeoutMs": 3000
      }
    ],
    "SubagentStop": [
      {
        "matcher": ".*",
        "command": "node .kiro/hooks/scripts/subagent-stop-bounce.mjs",
        "timeoutMs": 15000
      }
    ]
  }
}
```

### 4.4 Hook Script Contracts
1. **`.kiro/hooks/scripts/pre-tool-tamper-guard.mjs` (`PreToolUse`):**
   - Reads Kiro CLI V3 JSON hook payload from `stdin`: `{ hook_event_name, tool_name, tool_input, cwd }`.
   - **Rule A (File Write Guard):** For `fs_write` / `patch`, resolves `path.resolve(cwd, targetPath)` AND `fs.realpathSync` of the nearest existing parent directory. If the normalized or real path starts with `.kiro/`, `.git/`, or escapes `realpath(cwd)`, prints `{"decision":"block","reason":"TAMPER_GUARD: Agent writes to /.kiro/ or .git/ are forbidden."}` to `stderr` and exits **`2`**.
   - **Rule B (Shell Command Guard):** For `execute_bash` / `shell`, rejects any command referencing `.kiro`, `.git/hooks`, `ln -s`, `chmod`, `rm -rf`, or `git config` with exit **`2`**.
   - Otherwise exits **`0`**.
2. **`.kiro/hooks/scripts/subagent-stop-bounce.mjs` (`SubagentStop`):**
   - Checks `git status --porcelain` for modified `.ts`/`.tsx`/`.js`/`.jsx` files. If none, exits **`0`**.
   - Runs `pnpm --filter @fluorodiff/cli exec fluorodiff scan --staged-or-dirty --contract .kiro/specs/fluorodiff-contract.json --format json`.
   - If `report.summary.totalBlocking > 0`, emits a concise defect list (Layer glyph, file:line, ruleId, fix hint) to `stderr` and exits **`2`**—forcing Kiro CLI V3 to bounce the subagent back into a repair turn before human review.
   - Prevents infinite loops by checking `FLUORODIFF_BOUNCE_COUNT` (max `2` bounces; on 3rd attempt exits `0` with a warning banner requiring human review).

---

## 5. `.kiro/workflows/fluorodiff-pr-gate.yaml` — Kiro CLI Headless DAG

Closes Dustin Ellis & Massimo Re Ferrè's gap with a real, fresh-context multi-stage Kiro Workflow DAG:

```yaml
name: fluorodiff-pr-gate
version: "1.0"
description: >
  Deterministic 4-layer forensic PR gate with fresh-context isolation,
  MCP Elicitation waiver verification, file-only fluorodiff-exorcist repair,
  and offline post-repair acceptance verification.

inputs:
  base_ref:
    type: string
    default: "origin/main"
  head_ref:
    type: string
    default: "HEAD"
  allow_repair:
    type: boolean
    default: true

steps:
  - id: preflight-integrity
    name: "Preflight Symlink, Schema & .kiro/ Integrity Check"
    type: command
    fresh_context: true
    command: >
      node .kiro/hooks/scripts/validate-kiro-schemas.mjs &&
      pnpm --filter @fluorodiff/cli exec fluorodiff preflight --check-symlinks --verify-kiro-clean

  - id: scan-fluorescence
    name: "Single-Pass 4-Layer Forensic Scan"
    depends_on: [preflight-integrity]
    type: command
    fresh_context: true
    command: >
      pnpm --filter @fluorodiff/cli exec fluorodiff scan
      --base "${{ inputs.base_ref }}"
      --head "${{ inputs.head_ref }}"
      --contract .kiro/specs/fluorodiff-contract.json
      --out .fluorodiff-work/report-before.json
      --allow-findings
    outputs:
      report_path: ".fluorodiff-work/report-before.json"

  - id: waiver-audit-check
    name: "Verify Human Scope Waivers (Layer 1)"
    depends_on: [scan-fluorescence]
    type: command
    fresh_context: true
    command: >
      pnpm --filter @fluorodiff/cli exec fluorodiff verify-waivers
      --report .fluorodiff-work/report-before.json
      --waivers .kiro/specs/waivers.jsonl

  - id: exorcise-defects
    name: "File-Only Single-Pass Repair (fluorodiff-exorcist)"
    depends_on: [waiver-audit-check]
    condition: "${{ inputs.allow_repair == true }}"
    type: command
    fresh_context: true
    command: >
      pnpm --filter @fluorodiff/cli exec fluorodiff repair-wrapper
      --agent fluorodiff-exorcist
      --report .fluorodiff-work/report-before.json
      --max-passes 1

  - id: verify-post-repair
    name: "Deterministic Post-Repair Re-Scan & Diff Gate"
    depends_on: [exorcise-defects]
    type: command
    fresh_context: true
    command: >
      pnpm --filter @fluorodiff/cli exec fluorodiff scan
      --base "${{ inputs.base_ref }}"
      --head "WORKTREE"
      --contract .kiro/specs/fluorodiff-contract.json
      --out .fluorodiff-work/report-after.json
      --fail-on-blocking
```

---

## 6. Custom Repair Agent: `fluorodiff-exorcist`

### 6.1 Declarative Agent Manifest: `.kiro/agents/fluorodiff-exorcist.json`
```json
{
  "name": "fluorodiff-exorcist",
  "description": "File-only, zero-shell deterministic PR defect repair agent for FluoroDiff Layers 1-4.",
  "prompt": "You are fluorodiff-exorcist, a surgical TypeScript/JavaScript defect repair agent. You receive a JSON FluoroReport describing exact line-level defects across Layers 1-4. Rules: (1) Edit ONLY the exact files listed in the report's findings. (2) NEVER touch .kiro/, .git/, package.json, lockfiles, or CI files. (3) For Layer 4 (swallowed catch, @ts-ignore, .skip/.only), restore real error propagation, proper types, and active tests. (4) For Layer 3 (taint), insert validated sanitizers (zod/DOMPurify/parameterized queries) along the reported Source->Transform->Sink path. (5) For Layer 2 (unasserted coverage), add meaningful behavioral assertions—never vacuous toBeDefined()/toBeTruthy(). (6) Make minimal, clean diffs in a single pass.",
  "tools": [
    "fs_read",
    "fs_write"
  ],
  "allowedTools": [
    "fs_read",
    "fs_write"
  ],
  "toolsSettings": {
    "fs_write": {
      "deniedPaths": [
        ".kiro/**",
        ".git/**",
        "package.json",
        "pnpm-lock.yaml",
        ".github/**",
        "Dockerfile*"
      ]
    }
  },
  "resources": [
    "file://.kiro/steering/compiler-taint-precision.md",
    "file://.kiro/steering/anti-spec-gaming.md"
  ]
}
```
*Zero shell access is enforced at the agent manifest boundary:* `execute_bash`, `shell`, `use_aws`, and MCP network tools are **omitted** from `tools` and `allowedTools`.

### 6.2 `fluorodiff repair-wrapper` Defense-in-Depth Protocol (4 Mandatory Gates)
Even though `fluorodiff-exorcist` is file-only, the CLI wrapper (`packages/cli/src/repair-wrapper.ts`) wraps every `kiro-cli chat --no-interactive --agent fluorodiff-exorcist` invocation in four deterministic, fail-closed security gates:

1. **Gate 1 — Repo-Wide Pre-Flight Symlink Check:**
   - Walks the entire repository tree using `fs.lstatSync` (never following symlinks).
   - Computes `repoRealRoot = fs.realpathSync(repoRoot)`.
   - Fails closed (`exit 10`) if **any** symlink in the repo (a) resolves outside `repoRealRoot`, (b) resolves into `/.kiro/` or `.git/`, or (c) is dangling/cyclic inside a scannable directory.
2. **Gate 2 — In-Memory Pre-Flight Snapshot & Allowlist Construction:**
   - Reads all tracked + untracked non-ignored files into an in-memory `Map<string, { sha256: string; content: Buffer }>`.
   - Builds `allowedWriteSet: Set<string>` exclusively from `report.findings.map(f => f.file)` minus `protectedGlobs` (`.kiro/**`, `.git/**`, `package.json`, lockfiles, CI, Dockerfiles).
3. **Gate 3 — Single-Pass Agent Invocation & Post-Flight Allowlist Diff Check:**
   - Pipes a bounded prompt + sanitized `FluoroReport` JSON into `kiro-cli chat --no-interactive --agent fluorodiff-exorcist` (`timeout: 120s`, `maxPasses: 1`).
   - Walks the repo post-flight (re-running the symlink check first!) and diffs against the in-memory snapshot.
   - If **any** file was created, deleted, or modified outside `allowedWriteSet`, immediately restores all modified/deleted files from the in-memory snapshot, removes unauthorized new files, and exits **`11` (`ALLOWLIST_VIOLATION`)**.
4. **Gate 4 — Post-Repair Secret-Pattern Scan:**
   - Scans every added line (`+...`) in the post-repair diff against high-confidence secret patterns:
     - AWS Access Key: `/(?:A3T[A-Z0-9]|AKIA|ASIA)[A-Z0-9]{16}/`
     - GitHub PAT / Fine-Grained Token: `/(?:ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{82})/`
     - Private Key PEM Header: `/-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/`
     - Generic Provider Tokens: `/(?:sk-[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|sk_live_[A-Za-z0-9]{24,})/`
     - High-entropy credential literal assignments (`api_key|secret|password|token` assigned a `>=24`-char literal with Shannon entropy `>= 4.2`).
   - Any match triggers immediate atomic rollback from the in-memory snapshot and exits **`12` (`SECRET_PATTERN_DETECTED`)**.

---

## 7. Kiro Power & MCP Server (Agent Plugins 1.0.0)

### 7.1 Kiro Power Bundle (`.kiro/powers/fluorodiff/`)
- **`POWER.md`:** Declares dynamic on-demand activation keywords (`fluorodiff`, `ultraviolet`, `fluorescence`, `scope waiver`, `illusion test`, `taint autopsy`, `pr review`) and instructs Kiro when to call `scan_pr_fluorescence` vs. `elicit_scope_waiver`.
- **`plugin.json` (Agent Plugins 1.0.0):**
```json
{
  "schemaVersion": "1.0.0",
  "name": "fluorodiff-power",
  "version": "1.0.0",
  "displayName": "FluoroDiff Forensic PR Power",
  "description": "Deterministic 4-layer TS/JS PR forensic scanner and MCP Elicitation Form Mode human scope-waiver audit trail.",
  "license": "MIT",
  "keywords": ["fluorodiff", "pr-review", "taint", "coverage", "scope-waiver", "ultraviolet"],
  "powerManual": "./POWER.md",
  "mcpConfig": "./mcp.json"
}
```
- **`mcp.json`:**
```json
{
  "mcpServers": {
    "fluorodiff": {
      "command": "node",
      "args": ["./packages/mcp/dist/index.js"],
      "env": {
        "FLUORODIFF_CONTRACT_PATH": ".kiro/specs/fluorodiff-contract.json"
      }
    }
  }
}
```

### 7.2 Exact MCP Tool JSON Schemas (`packages/mcp/src/tools.ts`)

#### Tool 1: `scan_pr_fluorescence`
Runs the shared single-pass `@fluorodiff/core` TypeScript Compiler API engine and returns a structured `FluoroReport`.

```json
{
  "name": "scan_pr_fluorescence",
  "description": "Deterministically scan a TypeScript/JavaScript git diff across all 4 FluoroDiff layers (L1 Scope Bloat, L2 Unasserted Coverage, L3 Bounded Taint, L4 Silent Failure) using a single TypeScript Compiler API program pass.",
  "inputSchema": {
    "type": "object",
    "additionalProperties": false,
    "required": ["repoPath", "baseRef"],
    "properties": {
      "repoPath": {
        "type": "string",
        "minLength": 1,
        "description": "Absolute path to the local git repository root."
      },
      "baseRef": {
        "type": "string",
        "default": "origin/main",
        "description": "Git base ref or commit SHA for the diff."
      },
      "headRef": {
        "type": "string",
        "default": "WORKTREE",
        "description": "Git head ref, commit SHA, or 'WORKTREE' for uncommitted changes."
      },
      "contractPath": {
        "type": "string",
        "default": ".kiro/specs/fluorodiff-contract.json",
        "description": "Repo-relative path to the live .kiro/specs/ scope & taint contract."
      },
      "lcovPath": {
        "type": "string",
        "description": "Optional repo-relative path to Vitest v8 lcov.info for Layer 2 analysis."
      },
      "mode": {
        "type": "string",
        "enum": ["mode-a", "mode-b"],
        "default": "mode-a",
        "description": "'mode-a' runs full 4-layer analysis (L1-L4); 'mode-b' runs static-only (L3-L4 + L1 if .kiro/specs/ exists, no LCOV)."
      }
    }
  },
  "outputSchema": {
    "type": "object",
    "description": "Exact JSON Schema mirror of @fluorodiff/core/schema FluoroReportSchema v1.0.0.",
    "required": [
      "schemaVersion",
      "mode",
      "prIdentifier",
      "diffSha256",
      "reportHash",
      "durationMs",
      "truncated",
      "policyAlert",
      "layerAvailability",
      "summary",
      "findings",
      "lineStacks",
      "waivedAuditLog"
    ],
    "properties": {
      "schemaVersion": { "const": "1.0.0" },
      "mode": { "enum": ["mode-a", "mode-b"] },
      "prIdentifier": { "type": "string" },
      "diffSha256": { "type": "string", "pattern": "^[a-f0-9]{64}$" },
      "reportHash": { "type": "string", "pattern": "^[a-f0-9]{64}$" },
      "durationMs": { "type": "number", "minimum": 0 },
      "truncated": { "type": "boolean" },
      "truncatedReason": { "type": "string" },
      "policyAlert": {
        "type": "object",
        "required": ["tampered", "files", "blockedByDefault"],
        "properties": {
          "tampered": { "type": "boolean" },
          "files": { "type": "array", "items": { "type": "string" } },
          "blockedByDefault": { "type": "boolean" }
        }
      },
      "layerAvailability": {
        "type": "object",
        "required": ["L1", "L2", "L3", "L4"],
        "properties": {
          "L1": { "$ref": "#/$defs/LayerAvailability" },
          "L2": { "$ref": "#/$defs/LayerAvailability" },
          "L3": { "$ref": "#/$defs/LayerAvailability" },
          "L4": { "$ref": "#/$defs/LayerAvailability" }
        }
      },
      "summary": {
        "type": "object",
        "required": ["totalBlocking", "totalWaived", "byLayer", "filesAnalyzed"],
        "properties": {
          "totalBlocking": { "type": "integer", "minimum": 0 },
          "totalWaived": { "type": "integer", "minimum": 0 },
          "filesAnalyzed": { "type": "integer", "minimum": 0 },
          "byLayer": {
            "type": "object",
            "required": ["L1", "L2", "L3", "L4"],
            "properties": {
              "L1": { "type": "integer", "minimum": 0 },
              "L2": { "type": "integer", "minimum": 0 },
              "L3": { "type": "integer", "minimum": 0 },
              "L4": { "type": "integer", "minimum": 0 }
            }
          }
        }
      },
      "findings": {
        "type": "array",
        "items": {
          "type": "object",
          "required": [
            "id",
            "layer",
            "glyph",
            "ruleId",
            "severity",
            "confidence",
            "file",
            "line",
            "endLine",
            "column",
            "title",
            "message",
            "remediation",
            "waived",
            "autoRepairableInBrowser"
          ],
          "properties": {
            "id": { "type": "string" },
            "layer": { "enum": ["L1", "L2", "L3", "L4"] },
            "glyph": { "enum": ["◆", "▲", "✕", "⊘"] },
            "ruleId": { "type": "string" },
            "severity": { "enum": ["critical", "high", "medium", "low"] },
            "confidence": { "enum": ["high", "medium"] },
            "file": { "type": "string" },
            "line": { "type": "integer", "minimum": 1 },
            "endLine": { "type": "integer", "minimum": 1 },
            "column": { "type": "integer", "minimum": 1 },
            "title": { "type": "string" },
            "message": { "type": "string" },
            "remediation": { "type": "string" },
            "waived": { "type": "boolean" },
            "waiverId": { "type": "string" },
            "autoRepairableInBrowser": { "type": "boolean" },
            "taintTrace": {
              "type": "array",
              "minItems": 2,
              "maxItems": 5,
              "items": { "$ref": "#/$defs/TaintHop" }
            }
          }
        }
      },
      "lineStacks": {
        "type": "array",
        "items": {
          "type": "object",
          "required": ["file", "line", "primaryFindingId", "primaryLayer", "primaryGlyph", "allFindingIds"],
          "properties": {
            "file": { "type": "string" },
            "line": { "type": "integer", "minimum": 1 },
            "primaryFindingId": { "type": "string" },
            "primaryLayer": { "enum": ["L1", "L2", "L3", "L4"] },
            "primaryGlyph": { "enum": ["◆", "▲", "✕", "⊘"] },
            "allFindingIds": { "type": "array", "minItems": 1, "items": { "type": "string" } }
          }
        }
      },
      "waivedAuditLog": {
        "type": "array",
        "items": {
          "type": "object",
          "required": ["waiverId", "file", "approvedBy", "reason", "elicitationSessionId"],
          "properties": {
            "waiverId": { "type": "string" },
            "file": { "type": "string" },
            "approvedBy": { "type": "string" },
            "reason": { "type": "string" },
            "elicitationSessionId": { "type": "string" }
          }
        }
      }
    },
    "$defs": {
      "LayerAvailability": {
        "type": "object",
        "required": ["status", "reason"],
        "properties": {
          "status": { "enum": ["active", "degraded", "unavailable"] },
          "reason": { "type": "string" }
        }
      },
      "TaintHop": {
        "type": "object",
        "required": ["kind", "file", "line", "column", "symbol", "snippet", "depth"],
        "properties": {
          "kind": { "enum": ["source", "transform", "sink"] },
          "file": { "type": "string" },
          "line": { "type": "integer", "minimum": 1 },
          "column": { "type": "integer", "minimum": 1 },
          "symbol": { "type": "string" },
          "snippet": { "type": "string", "maxLength": 240 },
          "depth": { "type": "integer", "minimum": 0, "maximum": 3 }
        }
      }
    }
  }
}
```

#### Tool 2: `elicit_scope_waiver` (Nov 24, 2026 MCP Elicitation Form Mode)
Invokes the MCP host's **Elicitation Form Mode** (`server.elicitInput({ mode: "form", ... })`) so an AI agent can **never** self-approve a Layer 1 (`◆`) scope violation. Only a human submitting the structured form in Kiro IDE/CLI causes the MCP server to append a SHA-256 hash-chained waiver record to `.kiro/specs/waivers.jsonl`.

```json
{
  "name": "elicit_scope_waiver",
  "description": "Request an audited human-in-the-loop scope waiver for Layer 1 (◆ Out-of-Scope Bloat) findings via MCP Elicitation Form Mode. Writes a SHA-256 hash-chained audit record to .kiro/specs/waivers.jsonl only upon human acceptance.",
  "inputSchema": {
    "type": "object",
    "additionalProperties": false,
    "required": ["repoPath", "prRef", "featureSpecId", "outOfScopeFiles", "agentJustification"],
    "properties": {
      "repoPath": { "type": "string", "minLength": 1 },
      "prRef": { "type": "string", "pattern": "^[A-Za-z0-9._/-]+$", "description": "PR number or branch ref (e.g. 'PR-42')." },
      "featureSpecId": { "type": "string", "minLength": 1 },
      "outOfScopeFiles": {
        "type": "array",
        "minItems": 1,
        "maxItems": 20,
        "items": { "type": "string", "minLength": 1 }
      },
      "agentJustification": { "type": "string", "minLength": 10, "maxLength": 500 }
    }
  },
  "elicitationFormSchema": {
    "mode": "form",
    "message": "FluoroDiff Layer 1 (◆) detected edits outside the active .kiro/specs/ boundary. Approve a scoped, audited waiver?",
    "requestedSchema": {
      "type": "object",
      "required": ["reviewerHandle", "decisionRationale", "scopeLimit", "expiresInHours"],
      "properties": {
        "reviewerHandle": {
          "type": "string",
          "title": "Reviewer GitHub Handle",
          "minLength": 2,
          "maxLength": 64
        },
        "decisionRationale": {
          "type": "string",
          "title": "Human Audit Rationale",
          "minLength": 10,
          "maxLength": 400
        },
        "scopeLimit": {
          "type": "string",
          "title": "Waiver Scope",
          "enum": ["this-pr-only", "this-commit-only"],
          "default": "this-pr-only"
        },
        "expiresInHours": {
          "type": "integer",
          "title": "Expiration Window (Hours)",
          "minimum": 1,
          "maximum": 168,
          "default": 24
        }
      }
    }
  },
  "outputSchema": {
    "type": "object",
    "required": ["status", "waiverId"],
    "properties": {
      "status": { "enum": ["approved", "declined", "cancelled", "unsupported-client"] },
      "waiverId": { "type": ["string", "null"] },
      "entryHash": { "type": ["string", "null"] },
      "waiverLogPath": { "type": "string" }
    }
  }
}
```

**Hash-Chained Audit Record Format (`.kiro/specs/waivers.jsonl`):**
```json
{"waiverId":"wvr_01JFK9X2","timestamp":"2026-11-28T14:22:05Z","prRef":"PR-42","featureSpecId":"fluorodiff-core","files":["packages/shared/src/types.ts"],"reviewerHandle":"@akash","decisionRationale":"Shared FluoroReport interface update required by Layer 3 taint strip.","scopeLimit":"this-pr-only","expiresAt":"2026-11-29T14:22:05Z","prevHash":"0000000000000000000000000000000000000000000000000000000000000000","entryHash":"sha256:9f84c2..."}
```
*Fail-Closed Fallback:* If the MCP client does not support Elicitation Form Mode (`!clientCapabilities.elicitation`), `elicit_scope_waiver` returns `{ "status": "unsupported-client", "waiverId": null }` and **never** writes a waiver—preventing unattended bypasses.

---

## 8. Companion Kiro Crew Repo: `fluorodiff-crew-exorcist`

To maximize Prize EV (**+$1,000 Best Kiro Crew App** + Zezhen Xu & Jason Andersen Tech/Impact scores) without polluting the main monorepo, `fluorodiff-crew-exorcist` is published as a **separate public GitHub repository under the same GitHub account**, with MIT `LICENSE` and its own committed root `/.kiro/` directory.

### 8.1 Repository Layout
```text
fluorodiff-crew-exorcist/
├── LICENSE                             # MIT License
├── README.md                           # Architecture, Conductor Mode setup & safety guarantees
├── .kiro/
│   ├── specs/crew-exorcist/{requirements.md,design.md,tasks.md}
│   ├── steering/crew-safety-boundaries.md
│   └── workflows/crew-pr-patrol.yaml
├── crew/
│   ├── crew.yaml                       # Kiro Crew Conductor Mode bot + patrol schedule + escalation
│   └── policies/approval-rules.json    # Never push to main; human merge required on review branch
├── docker/
│   ├── Dockerfile.worker               # Pinned Node 22 LTS + Kiro CLI + @fluorodiff/cli + exorcist
│   └── Dockerfile.eval                 # Pinned Node 22 LTS + tsx + baked /opt/crew/evals/accept-eval.ts
├── evals/
│   └── accept-eval.ts                  # Immutable offline evaluator baked into Dockerfile.eval
├── src/
│   ├── conductor-dispatch.ts           # PR patrol trigger -> isolated worker -> offline eval -> branch pub
│   └── branch-publisher.ts             # Host-side least-privilege publisher to review branch ONLY
└── package.json
```

### 8.2 Conductor Mode PR Patrol (`crew/crew.yaml`)
- **Harness Compliance (Hard Rule):** Runs **100% on Kiro Crew + Kiro CLI** (`harness: kiro`); zero non-Kiro agent harnesses.
- **Trigger:** GitHub `pull_request` (`opened`, `synchronize`) + scheduled patrol (`*/15 * * * *`) filtering for PRs with **green CI status** (`check_suite.conclusion === "success"`) and TypeScript/JavaScript diffs.
- **Autonomy Boundaries:**
  - **Single-pass isolation:** Max `1` repair attempt per commit SHA; no recursive retry loops.
  - **Zero direct writes to PR head or `main`:** Conductor never force-pushes or mutates the author's branch.
  - **Escalation:** If `accept_eval` fails (e.g., Layer 1 requires human MCP Elicitation waiver, or repair did not eliminate all blocking defects), Conductor posts a concise PR comment with the 4-layer fluorescence summary and escalates to a human reviewer.

### 8.3 Pinned `Dockerfile.worker` & `Dockerfile.eval`

#### `docker/Dockerfile.worker` (Isolated Single-Pass Repair Container)
```dockerfile
# Pinned Node 22 LTS Alpine (digest pinned at build lock time)
FROM node:22.14.0-alpine@sha256:9bef0ef1e268f60627da9ba7d7605e8831d5b56ad07487d24d1aa386336d1944 AS base
RUN apk add --no-cache git=2.47.2-r0 ca-certificates
RUN corepack enable && corepack prepare pnpm@9.15.4 --activate

# Non-root execution user
RUN addgroup -g 10001 crew && adduser -D -u 10001 -G crew crew
WORKDIR /opt/crew/worker

COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile --prod

# Install Kiro CLI + bake immutable fluorodiff-exorcist agent config
COPY --chown=root:root .kiro/agents/fluorodiff-exorcist.json /opt/crew/agents/fluorodiff-exorcist.json
COPY --chown=root:root dist/worker/ ./dist/
RUN chmod 0444 /opt/crew/agents/fluorodiff-exorcist.json

USER crew
ENTRYPOINT ["node", "/opt/crew/worker/dist/run-single-pass.js"]
```

#### `docker/Dockerfile.eval` (Secret-Free `--network=none` Evaluator with `tsx` + Baked `accept-eval.ts`)
```dockerfile
# Pinned Node 22 LTS Alpine (identical pinned digest)
FROM node:22.14.0-alpine@sha256:9bef0ef1e268f60627da9ba7d7605e8831d5b56ad07487d24d1aa386336d1944 AS eval
RUN apk add --no-cache git=2.47.2-r0
RUN corepack enable && corepack prepare pnpm@9.15.4 --activate

RUN addgroup -g 10001 crew && adduser -D -u 10001 -G crew crew
WORKDIR /opt/crew/evals

# Pinned tsx + @fluorodiff/core offline dependencies
COPY evals/package.json evals/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile --prod

# Bake immutable accept-eval.ts owned by root (read-only 0444 so workspace cannot tamper)
COPY --chown=root:root evals/accept-eval.ts /opt/crew/evals/accept-eval.ts
RUN chmod 0444 /opt/crew/evals/accept-eval.ts

USER crew
ENTRYPOINT ["./node_modules/.bin/tsx", "/opt/crew/evals/accept-eval.ts"]
```

### 8.4 Secret-Free `--network=none` `accept_eval` Execution & Dedicated Review Branch Publishing
1. **Exact Evaluator Invocation (Host Conductor):**
   ```bash
   docker run --rm \
     --network=none \
     --read-only \
     --tmpfs /tmp:rw,noexec,nosuid,size=64m \
     --cap-drop=ALL \
     --security-opt=no-new-privileges \
     --pids-limit=128 \
     --memory=512m \
     --cpus=1 \
     -v "${CANDIDATE_WORKTREE}:/workspace:ro" \
     -v "${REPORT_BEFORE_JSON}:/input/report-before.json:ro" \
     -v "${EVAL_OUT_DIR}:/output:rw" \
     fluorodiff-crew-eval:1.0.0
   ```
   *Note:* Zero `-e` secret flags are passed (`GITHUB_TOKEN`, `KIRO_API_KEY`, AWS credentials are strictly absent from the container environment).
2. **`/opt/crew/evals/accept-eval.ts` Verification Checklist (Fail-Closed):**
   - Runs repo-wide `lstat` symlink check on `/workspace`.
   - Verifies zero changes to `.kiro/**`, `.git/**`, `package.json`, lockfiles, CI, or Dockerfiles.
   - Verifies every changed file is in the `report-before.json` finding allowlist.
   - Runs the secret-pattern scan on the full candidate diff.
   - Runs `@fluorodiff/core` 4-layer deterministic scan on `/workspace`.
   - Writes `/output/eval-verdict.json`:
     ```json
     {
       "schemaVersion": "1.0.0",
       "verdict": "PASS",
       "prNumber": 42,
       "baseCommitSha": "a1b2c3d",
       "beforeBlockingCount": 4,
       "afterBlockingCount": 0,
       "checks": {
         "symlinkHygiene": "pass",
         "allowlistDiff": "pass",
         "secretScan": "pass",
         "kiroDirUntouched": "pass",
         "zeroBlockingFindings": "pass"
       },
       "patchSha256": "sha256:..."
     }
     ```
   - Exits `0` only on `verdict === "PASS"`; exits `1` on any failure.
3. **Dedicated Review Branch Publisher (`src/branch-publisher.ts`):**
   - Runs on the trusted outer Conductor host **only** when `eval-verdict.json` has `verdict === "PASS"` and `patchSha256` matches the verified patch.
   - Creates/pushes dedicated branch: `fluorodiff/exorcise-pr-<PR_NUM>-<SHORT_SHA>`.
   - Opens a **draft stacked PR** targeting the original PR's head branch (never `main`), attaching the before/after `FluoroReport` summary and `eval-verdict.json` checksum for one-click human review.

---

## 9. Shared Cross-Plan Interface Contracts & Devpost 8-Probe Coverage

### Contracts Exposed to Other Plans
- **For `@plan-core-engine` (`01-core-engine-and-4-layers.md`):**
  - Core engine reads `.kiro/specs/fluorodiff-contract.json` (§2.1) and validates `.kiro/specs/waivers.jsonl` hash-chain (§7.2).
  - CLI subcommands required by hooks/workflows: `fluorodiff scan`, `fluorodiff preflight --check-symlinks --verify-kiro-clean`, `fluorodiff verify-waivers`, `fluorodiff repair-wrapper --agent fluorodiff-exorcist`.
- **For `@plan-web-ui-and-ux` (`03-web-workbench-and-ux.md`):**
  - `scan_pr_fluorescence` `FluoroReport` JSON schema (§7.2) is identical to the `Import Local FluoroReport JSON` payload and Mode A fixture replay format.
  - `eval-verdict.json` (§8.4) provides the hash-verified checksum displayed on Mode A's Kiro CLI/Crew repair replay badge.
- **For `@plan-assembler` (`README.md` & `04-demo-testing-and-submission.md`):**
  - Every one of the **8 official Devpost Kiro write-up probes** is causally covered: (1) Specs & Spec It Safe (live runtime JSON + EARS), (2) Steering (4 modular docs), (3) IDE On-Save + CLI V3 `PreToolUse`/`SubagentStop` Hooks, (4) `.kiro/workflows/fluorodiff-pr-gate.yaml` headless DAG, (5) Custom Agent `fluorodiff-exorcist`, (6) Kiro Power + MCP Server (`Agent Plugins 1.0.0` + Nov 24 MCP Elicitation Form Mode), (7) PBT invariants (Plan 01), and (8) Companion Kiro Crew Repo `fluorodiff-crew-exorcist`.
