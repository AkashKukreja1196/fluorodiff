---
inclusion: fileMatch
fileMatchPattern: "apps/web/**"
---

# Steering: Ultraviolet Darkroom (`[B]`) Design System

1. **Aesthetic & Theme Attribute:** Implement the **Sunlit → Ultraviolet Darkroom (`[B]`)** aesthetic controlled by `data-theme="sunlit"` (`--bg-canvas: #fcfcfd`, `--bg-surface: #f4f6f9`, `--bg-elevated: #ebf0f5`, `color-scheme: light`) and `data-theme="uv"` (`--bg-canvas: #07080d`, `--bg-surface: #0d1018`, `--bg-elevated: #141926`, `color-scheme: dark`).
2. **WCAG 2.2 AAA Contrast (`>= 7.0:1`) & Typography:** Every foreground/background pair across canvas, surface, and elevated tiers MUST meet WCAG 2.2 AAA (`>= 7.0:1`):
   - **Sunlit:** `--text-primary: #14171d` (`15.65–17.50:1`), `--text-code-mono: #1b1f27` (`16.10:1`), `--text-muted: #434b59` (`7.67–8.57:1`), `--focus-ring: #044496` (`8.06–9.01:1`), `--status-clean-fg: #0d5524` on `#e6fbe9` (`8.26:1`).
   - **Ultraviolet Darkroom (`data-theme="uv"`):** Desaturate base syntax and git diff colors to cool monochrome `--text-code-mono` (`#b4bccb`) on `--bg-canvas` (`#07080d`) (`10.48:1`), `--text-primary: #e4e8f1` (`14.30–16.30:1`), `--text-muted: #a4afc4` (`7.94–9.06:1`), `--focus-ring: #9ecbff` (`10.39–11.85:1`), `--status-clean-fg: #7cf29c` on `#0b1f14` (`12.32:1`).
   - **Font Stack:** `--font-display` (`Space Grotesk` for display/brand only), `--font-ui` (`Inter` with `cv01`/`ss03` for workbench chrome), `--font-code` (`JetBrains Mono` with `tabular-nums` for diffs/paths/keycaps).
3. **Non-Color Redundancy (Geometric Gutter Glyphs):** Every defect layer MUST pair its high-contrast fluorescent token (`>= 7.0:1` AAA, defined in `apps/web/src/styles/tokens.css`) with a unique non-color geometric gutter glyph:
   - **Layer 3 (`✕` Unsafe Data Flow):** Priority `1` (`--layer-3-fg: #ff8ad4` on `--layer-3-bg: #21101c`, `8.51:1`)
   - **Layer 4 (`⊘` Silent Failure & Bypass):** Priority `2` (`--layer-4-fg: #ffd166` on `--layer-4-bg: #1f180a`, `12.20:1`)
   - **Layer 2 (`▲` Unasserted Coverage):** Priority `3` (`--layer-2-fg: #5ce1e6` on `--layer-2-bg: #0a1d21`, `11.04:1`)
   - **Layer 1 (`◆` Out-of-Scope Bloat):** Priority `4` (`--layer-1-fg: #b8ff57` on `--layer-1-bg: #131f0a`, `14.23:1`)
4. **Deterministic Priority Stacking:** When multiple findings share a `(file, line)`, render the primary glyph according to `L3 > L4 > L2 > L1` and expose all stacked findings in the inspection drawer (`lineStacks`).
5. **Linear Taint Autopsy Strip:** Render Layer 3 findings with a linear `TaintAutopsyStrip` (`Source → Transform (0..3) → Sink`) supporting roving `tabIndex` keyboard and click-to-jump line navigation.
6. **Optical Blacklight Motion & Reduced Motion Compliance:** Use `--ease-optical: cubic-bezier(0.23, 1, 0.32, 1)` with `--motion-lamp-ms: 260ms`, `--motion-surface-ms: 200ms`, `--motion-beacon-ms: 180ms` (`+60ms` optical lag), and zero infinite animations. Under `@media (prefers-reduced-motion: reduce)`, collapse all motion tokens to `0ms` with instant state cuts.
7. **Capability Badges:** Always display explicit 4-layer capability badges in Mode B (`L1` active/unavailable, `L2` unavailable, `L3` degraded, `L4` active) so users never mistake static-only scanning for full LCOV coverage analysis.
