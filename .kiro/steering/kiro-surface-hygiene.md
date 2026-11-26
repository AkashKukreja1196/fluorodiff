---
inclusion: always
---

# Steering: Kiroween 2026 Surface Hygiene & Licensing

1. **Committed Root `/.kiro/`:** The repository root `/.kiro/` directory MUST remain committed in git and MUST NEVER be added to `.gitignore`.
2. **100% OSI-Approved Permissive Dependencies:** All runtime and development dependencies MUST use MIT, Apache-2.0, BSD, or ISC licenses. Zero GPL, LGPL, or AGPL dependencies are permitted.
3. **Pinned TypeScript 5.9.x & Verified Packages:** Keep `typescript` pinned to `5.9.3` (JS Compiler API for identical Node + Web Worker execution). Never install non-existent `@types/parse-diff` (`parse-diff@0.14.0` ships bundled types).
4. **Verified Kiro CLI V3 Invocation Contract:**
   - Allowed: `kiro-cli chat --no-interactive --agent fluorodiff-exorcist` and `kiro-cli workflow run .kiro/workflows/fluorodiff-pr-gate.yaml`.
   - Forbidden: hallucinated flags (`--headless`, `--auto-approve`, `--no-shell`, `--max-turns`, `--json-output`, `--yolo`). Tool restrictions MUST be declared in `.kiro/agents/*.json`.
5. **Kiro-Native Harness Only:** All automated repair workflows and Kiro Crew patrol pipelines MUST run exclusively on Kiro's native harness (zero third-party agent harnesses).
6. **Zero Hardcoded Secrets:** Never commit API keys, GitHub PATs, AWS keys, private key PEM blocks, or bearer tokens into `.kiro/`, MCP configs, fixtures, or source code.
