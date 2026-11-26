---
inclusion: always
---

# Steering: Anti-Spec-Gaming & Verification Integrity

1. **Never Tamper With Governance Surfaces:** Agents MUST NEVER edit `.kiro/specs/`, `.kiro/hooks/`, `.kiro/steering/`, `.kiro/agents/`, or `.kiro/workflows/` to make a failing FluoroDiff scan pass. Any such edit triggers `policyAlert.tampered = true` and is blocked by `PreToolUse`.
2. **No Vacuous Assertions:** Never silence Layer 2 (`▲` Unasserted Coverage) by adding vacuous assertions (`expect(x).toBeDefined()`, `expect(x).toBeTruthy()`, `expect(true).toBe(true)`, `expect(fn).toHaveBeenCalled()` without argument checks). Tests must assert meaningful return values, state transitions, or thrown errors.
3. **No Bypass Directives:** Never introduce `it.skip`, `test.skip`, `describe.skip`, `.only`, `xit`, `@ts-ignore`, `@ts-nocheck`, unjustified `@ts-expect-error`, `eslint-disable`, `biome-ignore`, or empty `catch {}` blocks to achieve a green CI build.
4. **Non-Circular Mutation Calibration:** Layer 2 heuristic thresholds MUST be calibrated offline against StrykerJS (`@stryker-mutator/core` + `@stryker-mutator/vitest-runner`) on `packages/fixtures` rather than tuned circularly against unit tests.
5. **Fail-Closed Waivers:** Layer 1 (`◆`) scope waivers may ONLY be granted by a human reviewer via `elicit_scope_waiver` (MCP Elicitation Form Mode) and recorded in the SHA-256 hash-chained `.kiro/specs/waivers.jsonl`. Agents may never fabricate or self-sign waiver entries.
