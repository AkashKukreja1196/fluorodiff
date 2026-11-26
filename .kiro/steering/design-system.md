---
inclusion: fileMatch
fileMatchPattern: "apps/web/**"
---

# Steering: Ultraviolet Darkroom (`[B]`) Design System

1. **Aesthetic & Theme Attribute:** Implement the **Sunlit → Ultraviolet Darkroom (`[B]`)** aesthetic controlled by `data-theme="sunlit"` and `data-theme="uv"`.
2. **WCAG AAA Base Contrast (`>= 7:1`):** In Ultraviolet mode (`data-theme="uv"`), desaturate base syntax and git diff colors to cool monochrome **`#B4BCCB` on `#07080D` (`10.3:1` WCAG AAA)** so the 4 fluorescent defect layers stand out unmistakably without visual noise.
3. **Non-Color Redundancy (Geometric Gutter Glyphs):** Every defect layer MUST pair its high-contrast fluorescent token (`>= 7:1` AAA on `#07080D`) with a unique non-color geometric gutter glyph:
   - **Layer 3 (`✕` Unsafe Data Flow):** Priority `1` (`--fluoro-l3-taint`)
   - **Layer 4 (`⊘` Silent Failure & Bypass):** Priority `2` (`--fluoro-l4-bypass`)
   - **Layer 2 (`▲` Unasserted Coverage):** Priority `3` (`--fluoro-l2-illusion`)
   - **Layer 1 (`◆` Out-of-Scope Bloat):** Priority `4` (`--fluoro-l1-scope`)
4. **Deterministic Priority Stacking:** When multiple findings share a `(file, line)`, render the primary glyph according to `L3 > L4 > L2 > L1` and expose all stacked findings in the inspection drawer (`lineStacks`).
5. **Linear Taint Autopsy Strip:** Render Layer 3 findings with a linear `TaintAutopsyStrip` (`Source → Transform (0..3) → Sink`) supporting keyboard and click-to-jump line navigation.
6. **Reduced Motion Compliance:** Under `@media (prefers-reduced-motion: reduce)`, collapse the blacklight sweep animation to an instant `0ms` state cut.
7. **Capability Badges:** Always display explicit 4-layer capability badges in Mode B (`L1` active/unavailable, `L2` unavailable, `L3` degraded, `L4` active) so users never mistake static-only scanning for full LCOV coverage analysis.
