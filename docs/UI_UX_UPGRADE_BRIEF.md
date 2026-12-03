# FluoroDiff — Production UI/UX Upgrade Brief

> **Target:** `/Users/akash/Desktop/fluorodiff/apps/web/` (100% live GitHub PR + Web Worker scanner; zero mock/seed data)
> **Prepared for:** `@ui-craftsman`, `@review-ux-a11y`, `@review-wiring-qa`
> **Judging Bar:** Kiroween 2026 — **Floor Mesters (Design 20%)** & **Sameer Ali (Presentation 20%)**
> **Canonical Constraint:** Must remain synced with `.kiro/steering/design-system.md` (`Sunlit` ↔ `Ultraviolet Darkroom [B]`, WCAG 2.2 AAA `>= 7.0:1`, deterministic stacking `L3 > L4 > L2 > L1`, non-color geometric glyphs `✕ ⊘ ▲ ◆`, `0ms` reduced motion).

---

## 1. Research Synthesis: Firecrawl UI/UX Skills & Design Systems

This brief synthesizes live Firecrawl research across the top frontend design agent skills and developer-workbench design systems together with our locally installed skills (`frontend-design`, `ui-ux-pro-max`, `motion-design`, `web-design-guidelines`).

### 1.1 External Sources Scouted via Firecrawl

| Source | Key Principles Adopted for FluoroDiff |
|---|---|
| **Vercel `DESIGN.md`** (`educlopez/design-bites`) | **Sunlit Mode benchmark:** Achromatic engineering precision (`#FCFCFD → #F4F6F9 → #EBF0F5 → #14171D`), 4px spacing scale, color strictly reserved for signal/focus, **double-ring focus pattern** (`0 0 0 2px var(--bg-canvas), 0 0 0 4px var(--focus-ring)`), zero decorative gradients or drop-shadow bloat. |
| **Linear `DESIGN.md`** (`educlopez/design-bites`) | **Darkroom architecture benchmark:** Darkness as native canvas with single-digit luminance elevation steps (`#07080D → #0D1018 → #141926`), whisper-quiet translucent hairline borders (`rgba(255,255,255,0.08)`), Inter OpenType optical sharpness (`cv01`, `ss03`), calm information density where every pixel of contrast is earned. |
| **Emil Kowalski (`emil-design-eng` & `review-animations`)** | Motion frequency law: **never animate 100×/day keyboard hops (`J`/`K`)**; keep UI transitions under `300ms` with custom ease-out **`cubic-bezier(0.23, 1, 0.32, 1)`**; press feedback `scale(0.97)` on `:active` (never disabled); gate hover styles behind `@media (hover: hover) and (pointer: fine)`. |
| **Paul Bakaus (`impeccable`) & Together AI (`hallmark`)** | **Operate Mode** discipline: ambition shows as precision and restraint, not decoration. Surface ladder (`whitespace → hairline → tinted well → card`; never border + heavy shadow together; never nested cards). Ban ALL-CAPS eyebrow kickers above every heading, pulsing status dots, gradient text, and purple-blue AI washes. Style native browser chrome (`::selection`, scrollbars, `color-scheme`, `theme-color`). |
| **Jakub Krehel (`better-typography/colors/layout`)** | Tint neutrals subtly toward the anchor cool-slate hue (avoid dead pure `#000`/`#FFF` surfaces); pair at most 2–3 deliberate weights; `text-wrap: balance` on headings / `pretty` on prose; `tabular-nums` on counts/line numbers; `100dvh` + `width: 100%` + `min-width: 0` + `scroll-padding-top` for sticky headers; concentric border radii (`outer = inner + padding`). |
| **Vercel `web-design-guidelines` & `ui-ux-pro-max` (Density 8/10)** | WCAG 2.2 AAA Focus Appearance & **Focus Not Obscured** (`scroll-padding-top`), `overscroll-behavior: contain` on scrollable panes/modals, explicit `transition-property` (never `transition: all`), `spellCheck={false}` + `autoComplete="off"` on PR URL & PAT fields, `…` ellipsis, `translate="no"` on code tokens/rule IDs. |
| **LottieFiles `motion-design` & Anthropic `frontend-design`** | **Spend boldness in ONE signature orchestrated moment** — the `[B]` Sunlit → Ultraviolet Darkroom optical lamp switch — using Three Motion Layers (Primary canvas shift, Secondary fluorescent beacon ignition, Calm settled ambient) while keeping everything around it razor-quiet. |

---

## 2. Audit of Current FluoroDiff Web UI Gaps (`apps/web/`)

Exact defects identified in the existing codebase that `@ui-craftsman` must clean up:

1. **Duplicate CSS block collisions in `apps/web/src/styles/darkroom.css`:** Lines `221–383` and lines `385–549` define `.btn-uv-prompt`, `.btn-primary-demo`, `.sunlit-reveal-banner`, and `.imported-inspector` / `.inspector-*` **twice**. The second block silently overwrites `.btn-primary-demo` (stripping its high-contrast dark fill!) and `.sunlit-reveal-banner`. **Fix:** Delete the duplicate block completely and consolidate into one clean, scoped stylesheet.
2. **Zero loaded web fonts & missing theme metadata in `apps/web/index.html`:** `tokens.css` references `'JetBrains Mono'` and `'Inter'`, but `index.html` has no `<link rel="preconnect">` or Google Fonts stylesheet, and no `<meta name="theme-color">` synced to theme.
3. **Muted text fails WCAG AAA (`< 7.0:1`) on `--bg-elevated` in both themes:**
   - Current Sunlit `--text-muted: #525a65` on `--bg-elevated: #eef1f5` = **`6.08:1` (FAILS AAA)**.
   - Current UV `--text-muted: #97a2b6` on `--bg-elevated: #151926` = **`6.78:1` (FAILS AAA)**.
   - Current `html` lacks `color-scheme: light` / `color-scheme: dark`, causing jarring bright native scrollbars in Ultraviolet Darkroom.
4. **Viewport & scroll traps:** `.workbench-root` uses `100vh` / `100vw` (causes scrollbar/clipping issues; switch to `100dvh` / `100%`); `.diff-viewport` lacks `scroll-padding-top: 44px` (sticky `.diff-file-header` can obscure focused diff lines during keyboard navigation); scrollable panes and modal lack `overscroll-behavior: contain`.
5. **Cluttered `LayerCapabilityStrip`:** Four long literal strings (`✕ L3: LIVE · Intra-PR Syntactic + Sanitizer Allowlist`, etc.) overflow horizontally at `1280px` and `1440px`.
6. **Raw CRT scanline gimmick on `[B]` switch:** `.uv-atmosphere-layer` currently uses `repeating-linear-gradient` 2px scanlines + a harsh `clip-path` vertical curtain (`uv-sweep-in`), reading like retro terminal cosplay rather than a precision forensic UV optical lamp.
7. **Unpolished Empty-State Hero (`App.tsx:384-428`):** Uses inline styles inside a generic `.drawer-card` with three visually equal buttons and no visual primer on the 4 forensic layers or integrated JSON drop target.
8. **Plain `TaintAutopsyStrip` connectors:** Uses ASCII `──▶` between plain buttons without clear visual hierarchy distinguishing `SOURCE`, `HOP`, and `SINK`.
9. **Missing power-user keyboard shortcuts & modal a11y:** `J`/`K` (next/previous finding) and `Esc` (close modal / clear finding selection / dismiss toast) are not wired in `App.tsx`, and `ImportReportModal` has no `Escape` key handler or focus management.
10. **Redundant single-tab header & missing PAT UI in `AutopsyDrawer`:** Renders a `role="tablist"` with only 1 tab (`Autopsy & Live Repair`), mixes inline styles, and needs a clean, unobtrusive disclosure slot for `@connections-auditor`'s optional in-memory GitHub PAT.

---

## 3. Typography, Spacing, Elevation & WCAG AAA Token Specification

### 3.1 `index.html` — Font Loading & Theme Meta

Add preconnect links and load **Space Grotesk** (display/brand only: `600, 700`), **Inter** (UI workbench chrome: `400, 500, 600, 700`), and **JetBrains Mono** (code diffs, line numbers, rule IDs, keycaps: `400, 500, 600, 700`) with `display=swap`, plus `<meta name="theme-color" content="#FCFCFD" />` (dynamically updated to `#07080D` when `theme === 'uv'` in `App.tsx`).

```html
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link
  href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&family=Space+Grotesk:wght@600;700&display=swap"
  rel="stylesheet"
/>
<meta name="theme-color" content="#fcfcfd" />
```

### 3.2 Typographic Roles & Discipline

| Role | Font Family | Size / Line-Height | Weight | Tracking & OpenType | Usage |
|---|---|---|---|---|---|
| **Display / Hero H1** | `--font-display` (`'Space Grotesk', 'Inter', sans-serif`) | `28px / 1.15` | `700` | `-0.03em`, `text-wrap: balance` | Empty-state hero headline only |
| **Brand Wordmark** | `--font-display` | `14.5px / 1.0` | `700` | `-0.02em` | Top bar `FluoroDiff` mark |
| **Section / Card Title** | `--font-ui` (`'Inter', system-ui, sans-serif`) | `13.5px / 1.3` | `600` | `-0.01em`, `font-feature-settings: "cv01", "ss03"` | Drawer headings, modal title |
| **UI Control / Body** | `--font-ui` | `13px / 1.45` | `400` / `500` | `0`, `text-wrap: pretty` | Buttons, descriptions, banners |
| **Compact Meta / Pill** | `--font-ui` | `12px / 1.25` | `500` / `600` | `0`, `tabular-nums` | Layer pills, counts, metadata |
| **Diff Code & Line Nos** | `--font-code` (`'JetBrains Mono', ui-monospace, monospace`) | `13px / 21px` | `400` | `font-variant-ligatures: none; font-variant-numeric: tabular-nums` | Diff lines, line numbers (`translate="no"`) |
| **Rule IDs / Paths / Keycaps** | `--font-code` | `11.5px / 1.3` | `500` / `600` | `tabular-nums` | `FD-L3-01`, `src/auth.ts:42`, `[B]` |

**Rule:** Never use monospace as decoration for marketing paragraphs or generic prose; keep it strictly for code, file paths, rule IDs, telemetry, and keyboard keycaps.

### 3.3 Spacing Scale, Elevation Ladder & Concentric Radii

- **Base unit:** `4px` (`--space-1: 4px`, `--space-2: 8px`, `--space-3: 12px`, `--space-4: 16px`, `--space-5: 20px`, `--space-6: 24px`, `--space-8: 32px`).
- **Layout dimensions:**
  - Top Forensic Bar: `52px` height (crisp, tight Linear/Vercel density)
  - Layer Capability Strip: `40px` height (single non-wrapping row at `>= 1280px`)
  - Left File Tree Rail: `232px` desktop (`40px` collapsed)
  - Right Autopsy Drawer: `408px` desktop (`360px` at `<= 1280px`)
- **Surface Elevation Ladder (no nested cards; border OR subtle shadow, never heavy shadow + thick border):**
  - Level 0 (Canvas): `--bg-canvas` — primary diff viewport & code surface
  - Level 1 (Chrome / Rail): `--bg-surface` — top bar, layer strip, file rail, autopsy drawer
  - Level 2 (Elevated Well / Active): `--bg-elevated` — sticky file header, hovered/active rows, recessed pills, code wells
  - Level 3 (Overlay / Modal): `--bg-surface` + `1px solid var(--border-strong)` + restrained layered shadow
- **Concentric Radii:** Outer cards/modals `10px`, inner wells/inputs/buttons `6px` (`10px - 4px` visual harmony), compact badges/keycaps `4px`, pill toggles `999px`.

### 3.4 Complete Verified WCAG 2.2 AAA (`>= 7.0:1`) Token Table (`tokens.css`)

Every foreground/background pair below was mathematically verified for WCAG 2.2 AAA (`>= 7.0:1`) across **all three surface levels** (`canvas`, `surface`, `elevated`):

#### Sunlit Mode (`:root, [data-theme='sunlit']` — `color-scheme: light`)

| Token | Value | Verified Contrast Proof | Role |
|---|---|---|---|
| `--bg-canvas` | `#fcfcfd` | — | Crisp optical paper-white diff canvas (not harsh `#fff`) |
| `--bg-surface` | `#f4f6f9` | — | Cool-slate workbench chrome (bars, rails, drawer) |
| `--bg-elevated` | `#ebf0f5` | — | Sticky file header, active selections, wells |
| `--border-subtle` | `#d5dde6` | — | Hairline structural separators |
| `--border-strong` | `#b8c4d2` | — | Interactive input/button borders |
| `--text-primary` | `#14171d` | `17.50:1` canvas · `16.58:1` surface · `15.65:1` elevated | Primary headings, UI labels |
| `--text-code-mono` | `#1b1f27` | `16.10:1` canvas | Diff code text in Sunlit view |
| `--text-muted` | `#434b59` | **`8.57:1` canvas · `8.12:1` surface · `7.67:1` elevated** | Secondary text, line numbers, captions (fixes old `6.08:1` AAA failure!) |
| `--diff-add-bg` / `--diff-add-fg` | `#e6fbe9` / `#0d5524` | `8.26:1` | Genuine serene GitHub-grade added diff lines |
| `--diff-del-bg` / `--diff-del-fg` | `#ffebe9` / `#7d0a1e` | `9.47:1` | Genuine serene deleted diff lines |
| `--status-clean-bg` / `--status-clean-fg` | `#e6fbe9` / `#0d5524` | `8.26:1` | Verified clean / repaired emerald state |
| `--focus-ring` | `#044496` | **`9.01:1` canvas · `8.54:1` surface · `8.06:1` elevated** | Double-ring keyboard focus indicator & active accent |
| `--cta-primary-bg` / `--cta-primary-fg` | `#14171d` / `#ffffff` | `17.95:1` | Dominant primary CTA (e.g., Scan Real PR #1) |
| `--uv-prompt-bg` / `--uv-prompt-fg` | `#1d2433` / `#ffffff` | `15.53:1` | High-contrast `[B]` Turn Off Lights prompt in Sunlit mode |
| `--layer-{1..4}-fg` / `--layer-{1..4}-bg` | `#14171d` / `transparent` | — | **Intentionally concealed in Sunlit** so `[B]` reveal lands cleanly |

#### Ultraviolet Darkroom (`[data-theme='uv']` — `color-scheme: dark`)

| Token | Value | Verified Contrast Proof | Role |
|---|---|---|---|
| `--bg-canvas` | `#07080d` | — | Deep obsidian-indigo darkroom canvas (preserves steering contract) |
| `--bg-surface` | `#0d1018` | — | Single-digit luminance step for workbench chrome (Linear craft) |
| `--bg-elevated` | `#141926` | — | Active items, sticky header, code wells |
| `--border-subtle` | `rgba(214, 224, 245, 0.10)` (fallback `#202636`) | — | Moonlight hairline dividers |
| `--border-strong` | `rgba(214, 224, 245, 0.20)` (fallback `#313a50`) | — | Interactive controls, modal border |
| `--text-primary` | `#e4e8f1` | `16.30:1` canvas · `15.49:1` surface · `14.30:1` elevated | Primary headings, flagged diff code |
| `--text-code-mono` | `#b4bccb` | **`10.48:1` canvas · `9.96:1` surface** | Cool-desaturated monochrome base code (canonical steering token) |
| `--text-muted` | `#a4afc4` | **`9.06:1` canvas · `8.61:1` surface · `7.94:1` elevated** | Secondary text, line numbers, metadata (fixes old `6.78:1` AAA failure!) |
| `--diff-add-bg` / `--diff-add-fg` | `#0e141f` / `#a3b0c5` | `8.41:1` | Desaturated cool monochrome added lines |
| `--diff-del-bg` / `--diff-del-fg` | `#11121b` / `#a3b0c5` | `8.50:1` | Desaturated cool monochrome deleted lines |
| `--layer-3-fg` / `--layer-3-bg` | `#ff8ad4` / `#21101c` | **`8.51:1`** (`9.37:1` canvas; `#e4e8f1` on bg `14.81:1`) | **L3 `✕` Unsafe Data Flow** (Priority 1 — UV Magenta) |
| `--layer-4-fg` / `--layer-4-bg` | `#ffd166` / `#1f180a` | **`12.20:1`** (`13.88:1` canvas; `#e4e8f1` on bg `14.34:1`) | **L4 `⊘` Silent Failure & Bypass** (Priority 2 — UV Amber) |
| `--layer-2-fg` / `--layer-2-bg` | `#5ce1e6` / `#0a1d21` | **`11.04:1`** (`12.74:1` canvas; `#e4e8f1` on bg `14.13:1`) | **L2 `▲` Unasserted Coverage** (Priority 3 — UV Cyan) |
| `--layer-1-fg` / `--layer-1-bg` | `#b8ff57` / `#131f0a` | **`14.23:1`** (`16.65:1` canvas; `#e4e8f1` on bg `13.93:1`) | **L1 `◆` Out-of-Scope Bloat** (Priority 4 — UV Lime) |
| `--status-clean-fg` / `--status-clean-bg` | `#7cf29c` / `#0b1f14` | **`12.32:1`** | Emerald cleared / verified AST repair state |
| `--taint-strip-bg` | `#120c15` | `#e4e8f1` `15.71:1` · `#ff8ad4` `9.03:1` · `#a4afc4` `8.73:1` | Dedicated darkroom surface for `TaintAutopsyStrip` |
| `--focus-ring` | `#9ecbff` | **`11.85:1` canvas · `11.26:1` surface · `10.39:1` elevated** | High-contrast double-ring focus indicator |

### 3.5 Browser Chrome Polish Tokens (`darkroom.css`)

- **Double-ring keyboard focus:**
  ```css
  :focus-visible {
    outline: none;
    box-shadow: 0 0 0 2px var(--bg-canvas), 0 0 0 4px var(--focus-ring);
  }
  ```
  *(Plus a `2px solid var(--focus-ring)` fallback inside `@media (forced-colors: active)` for Windows High Contrast mode.)*
- **Custom text selection:** `::selection` uses `rgba(4, 68, 150, 0.16)` in Sunlit and `rgba(158, 203, 255, 0.24)` in UV.
- **Custom subtle scrollbars:** `scrollbar-width: thin; scrollbar-color: var(--border-strong) transparent;` + clean 8px WebKit thumb with transparent track.

---

## 4. Signature `[B]` Blacklight Lamp Transition Choreography

The `[B]` toggle is **the single orchestrated hero motion** of FluoroDiff. Everything else in the workbench stays crisp and fast (`<= 140ms` or instant for `J`/`K`).

### 4.1 Timing Budget (`<= 300ms` total; `0ms` under `prefers-reduced-motion`)

Define motion tokens in `tokens.css`:
```css
--ease-optical: cubic-bezier(0.23, 1, 0.32, 1); /* Emil Kowalski crisp ease-out */
--motion-lamp-ms: 260ms;                        /* Total blacklight optical shift */
--motion-surface-ms: 200ms;                     /* Canvas/chrome luminance drop */
--motion-beacon-ms: 180ms;                      /* Fluorescent glyph ignition */
--motion-beacon-delay-ms: 60ms;                 /* Optical lag after room dims */
--motion-press-ms: 120ms;                       /* Tactile button feedback */
```

### 4.2 Three Motion Layers (Sunlit → Ultraviolet Darkroom)

1. **Primary Layer — Optical Room Dim & UV Aperture (`0ms → 260ms`):**
   - Replace the old CRT scanlines + harsh `clip-path` curtain on `.uv-atmosphere-layer` with a **clean optical UV aperture**:
     - Top-center soft radial blacklight wash: `radial-gradient(ellipse 70% 28% at 50% -4%, rgba(124, 92, 255, 0.13), rgba(92, 225, 230, 0.03) 45%, transparent 72%)`
     - Whisper-fine 24px architectural micro-grid masked to the top 220px only (`rgba(180, 188, 203, 0.028)`), fading cleanly to transparent — **zero scanlines**, **zero contrast degradation over code**.
   - Animate ONLY compositor properties (`opacity: 0 → 1` and `transform: scaleY(0.96) → scaleY(1)` with `transform-origin: top center`, `260ms var(--ease-optical)`).
   - Transition root/surface `background-color` and `border-color` explicitly (`200ms var(--ease-optical)` — **never `transition: all`**).

2. **Secondary Layer — Fluorescent Beacon & Row Rail Ignition (`60ms → 240ms`):**
   - Unflagged code rows cool-desaturate smoothly to `--text-code-mono` (`#b4bccb`).
   - Flagged rows reveal their `3px` fluorescent left rail (`--layer-*-fg`) and low-glare tinted wash (`--layer-*-bg`).
   - Gutter geometric beacons (`✕ ⊘ ▲ ◆`) ignite with `opacity: 0 → 1` and `transform: scale(0.9) → scale(1)` (`180ms var(--ease-optical) 60ms`), accented by a razor-subtle optical luminance `filter: drop-shadow(0 0 6px currentColor)` on the glyph itself (never a muddy box-shadow card halo).

3. **Ambient Layer — Disciplined Stillness (`> 260ms`):**
   - Once settled, **zero continuous animations** (no pulsing dots, no breathing glow loops, no floating particles). A forensic instrument holds steady while an engineer reads code.

4. **Strict `prefers-reduced-motion: reduce` Compliance:**
   - Inside `@media (prefers-reduced-motion: reduce)`, set `--motion-lamp-ms: 0ms`, `--motion-surface-ms: 0ms`, `--motion-beacon-ms: 0ms`, `--motion-beacon-delay-ms: 0ms`, `--motion-press-ms: 0ms` AND `transition: none !important; animation: none !important; scroll-behavior: auto !important;`. The `[B]` switch becomes an instant, crisp `0ms` state cut.

---

## 5. Component-by-Component Production Upgrade Blueprint

### 5.1 `TopForensicBar.tsx` (Height `52px`)

- **Left Cluster:**
  - **Brand Mark:** Geometric prism/aperture 14×14 inline SVG mark (`aria-hidden="true"`, clean stroke in Sunlit → illuminated `--layer-3-fg` filament in UV) + `FluoroDiff` in `--font-display` (`700`, `-0.02em`). No tagline or clutter.
  - **PR Scanner Form:** Integrated recessed input group (`max-width: 440px`, flexible `min-width: 220px`) with `type="url"`, `autoComplete="off"`, `spellCheck={false}`, `placeholder="https://github.com/owner/repo/pull/1…"` + compact `Scan PR` submit button that keeps its label width stable (`Scanning…`) while running.
- **Right Cluster (Clear Visual Hierarchy):**
  - **Signature `[B]` Blacklight Lamp Toggle (`role="switch"`, `aria-checked={isUv}`, `aria-keyshortcuts="b"`):**
    - Physical recessed keycap badge `<kbd className="kbd-badge">B</kbd>` + crisp lamp filament dot + state copy:
      - Sunlit (0 findings / idle): `Blacklight`
      - Sunlit (`blockingCount > 0`): High-contrast dark pill (`--uv-prompt-bg` / `--uv-prompt-fg`, **15.53:1**) reading **`Expose ${blockingCount} hidden defect${s}`** — immediately unmistakable to judges without any flashing or bouncing animation!
      - UV Darkroom active: Illuminated `--layer-3-bg` surface with `1px solid var(--layer-3-fg)` border reading **`Darkroom · ${blockingCount} exposed`** (`8.51:1`).
  - **Secondary Utility Action:** Ghost/hairline `Import JSON` button (lower visual weight than `[B]`).

### 5.2 `LayerCapabilityStrip.tsx` (Height `40px`)

- **Left — Interactive Layer Filter Pills (`[1]`–`[4]`):**
  - Compact rounded pills (`28px` height, `gap: 6px`) in canonical `L1`–`L4` order matching keyboard keys `1`–`4`:
    - Keycap `[1]` + geometric glyph (`◆`, `▲`, `✕`, `⊘`) + short crisp label (`Scope`, `Coverage`, `Taint`, `Bypass`) + `tabular-nums` count badge.
    - Active in Sunlit: neutral elevated fill (`--bg-elevated`), dark text; inactive (`aria-pressed="false"`): dashed border + `opacity: 0.48`.
    - Active in UV: fluorescent `--layer-*-bg` fill, `--layer-*-fg` glyph & border, crisp `>= 8.5:1` contrast.
- **Right — Concise Live Capability Indicators (Fixes Overflow!):**
  - Replace the 4 verbose sentences with compact, scannable telemetry pills (full explanation preserved in `title` and `aria-label`):
    - Mode `live-pr`:
      - `✕ L3 Syntactic` (live dot, `title={layerAvailability.L3.reason}`)
      - `⊘ L4 AST` (live dot, `title={layerAvailability.L4.reason}`)
      - `◆ L1 Specs` (`ACTIVE` or `NO SPECS`, `title={layerAvailability.L1.reason}`)
      - Interactive button `▲ L2 CLI Only ↗` (opens `ImportReportModal`, `title={layerAvailability.L2.reason}`)
    - Mode `imported-report`:
      - `Full 4-Layer CLI Report` · `L3 Typecheck ≤3` · `L2 Vitest LCOV`
  - All pills stay cleanly on **one line without horizontal scrollbars at `1280px` and `1440px`**.

### 5.3 `FileTreeRail.tsx` (Width `232px`, `40px` collapsed)

- **Header:** Natural sentence case or disciplined `11px` uppercase (`letter-spacing: 0.05em`, `font-weight: 600`) reading `Files (${files.length})` + collapse button (`aria-label={collapsed ? 'Expand file tree' : 'Collapse file tree'}`).
- **File Rows:**
  - `min-width: 0` on filename container; show directory muted (`src/`) and basename primary (`auth.ts`) or clean left-aligned ellipsis path with `title={filePath}`.
  - Selected file (`aria-current="true"`): subtle `2px` left accent rail (`--focus-ring` in Sunlit, primary layer fg in UV when UV is active) + `--bg-elevated` background.
  - Defect badge on right: concealed (`opacity: 0`) in Sunlit (preserving the hidden-defect reveal!) and blooming cleanly in UV (`✕ 2`, `⊘ 1`, `tabular-nums`, `>= 8.5:1`).
  - `overscroll-behavior: contain` on `.file-tree-list`.

### 5.4 `UnifiedDiffViewport.tsx` & Empty-State Hero

#### A. Clean Editorial Empty-State Hero (when no PR/report is loaded)

Replace the current plain inline-styled box in `App.tsx` with a dedicated `.empty-hero` layout (`max-width: 760px`, left-aligned architectural rhythm, `margin: 40px auto`, `padding: 0 28px`, zero marketing fluff, zero fake screenshots):

1. **Headline (`<h1>`, `28px`, `Space Grotesk`, `-0.03em`, `text-wrap: balance`):**
   > **Expose what green CI hides.**
   *(5 words — passes the Hallmark Swap Test; zero ALL-CAPS eyebrow kicker above it!)*
2. **Operational Lead (max 2 concise sentences, `13.5px`, `--text-muted`):**
   > Paste any public GitHub PR URL above or run a live scan on our real green-CI TypeScript PR. Everything executes deterministically in an isolated Web Worker—zero mocks, zero server uploads.
3. **Primary Action Row (One dominant filled CTA + one calm secondary button):**
   - **Primary (`btn-primary-demo`, filled `--cta-primary-bg`, `17.95:1`):** `⚡ Scan Real Green-CI PR #1 (fluorodiff-demo-target)` (shows `Scanning Real Green-CI PR #1…` while loading).
   - **Secondary (`btn`):** `Paste GitHub PR URL` (focuses `#pr-url-input`).
4. **4-Layer Forensic Spec Grid (2×2 architectural hairline grid — zero nested card shadows):**
   - Each cell pairs the exact non-color geometric glyph (`✕`, `⊘`, `▲`, `◆`), layer ID (`L3`, `L4`, `L2`, `L1`), plain name (`Unsafe Data Flow`, `Silent Failure & Bypass`, `Unasserted Coverage`, `Out-of-Scope Bloat`), and a 1-line deterministic capability tag (`Live Intra-PR Taint`, `Live 6-Rule TS AST + Repair`, `Local CLI Vitest LCOV`, `Live .kiro/specs/ Contract`).
   - Acts as both an instant onboarding map and a crisp judge visual anchor before a PR is even scanned.
5. **Integrated Client-Side JSON Drop Card:**
   - Clean dashed dropzone card right below the 2×2 grid (`Drop FluoroReport.json here or click to import locally — 0 bytes uploaded`) wired to open the file picker / `ImportReportModal`, with the single-line CLI command directly beneath:
     `node packages/cli/dist/index.js scan --json > fluororeport.json`
6. **Compact Keyboard Shortcut Footer Line:**
   - `[B] Blacklight` · `[1–4] Filter Layers` · `[J / K] Next / Prev Finding` · `[Esc] Clear`

#### B. Active Unified Diff Viewport

- **Sticky File Header (`.diff-file-header`):**
  - `height: 38px`, `position: sticky; top: 0; z-index: 10`, `backdrop-filter: blur(8px)` with high-opacity surface fallback so scrolling code never bleeds contrast.
  - Pair `.diff-viewport` with **`scroll-padding-top: 46px`** and **`overscroll-behavior: contain`** so sticky headers never cover focused rows or `jumpTarget` lines.
  - Right-side contextual hint: in Sunlit, show a clean inline action button `Turn Off Lights [B]` when defects exist in this file; in UV, show `Stacking: L3 ✕ > L4 ⊘ > L2 ▲ > L1 ◆`.
- **Gutter & Line Numbers:**
  - Dedicated `48px` fluorescent beacon gutter (`.cell-gutter`) + dual `44px` right-aligned line number columns (`.cell-lineno`, `tabular-nums`, muted AAA contrast, subtle hairline right separator separating line numbers from code).
  - **Gutter Beacon (`.gutter-btn`):**
    - Minimum `28×20px` crisp click target; non-color geometric glyph (`✕`, `⊘`, `▲`, `◆`) rendered at `13.5px` (`700`) with optional compact `+N` priority stack superscript pill (e.g., `✕ +1`) when multiple layers collide on one `(file, line)`.
    - In UV mode, selected row receives a crisp `inset 0 0 0 1px var(--focus-ring)` outline + subtle left accent reinforcement; cleared AST-repaired lines glow emerald (`✓` + `Cleared by Live AST Repair` pill).
  - **Code Cell (`.cell-code`):**
    - Add `translate="no"` on code lines so browser auto-translate never corrupts TypeScript syntax.
    - Subtle `+` / `-` diff marker character styled with muted opacity (`0.75`) for crisp scanability without breaking copy-paste.

### 5.5 Elevated `TaintAutopsyStrip.tsx` (`Source → Transform → Sink`)

Elevate from flat rectangular buttons + raw `──▶` characters into an unmistakable **forensic data-flow pipeline**:

- **Container (`.taint-strip`):**
  - In UV: `--taint-strip-bg` (`#120c15`) with `1px solid rgba(255, 138, 212, 0.42)` and a `3px` left accent bar (`--layer-3-fg`).
  - Header micro-bar: `✕ Taint Data-Flow Trace (${hops.length} hops)` on the left + keyboard hint `← / → hop · Enter jump` + engine badge (`Syntactic symbol` vs `Full Typecheck`) on the right.
- **Horizontal Pipeline (`role="list"`):**
  - Each hop card (`<button role="listitem">`) preserves exact **roving `tabIndex`** (`0` for `focusedIndex`, `-1` for others; `ArrowLeft`, `ArrowRight`, `Home`, `End` keys):
    - **Stage Role Styling:**
      - `SOURCE` (`hop.kind === 'source'`): crisp badge (`SOURCE`) + subtle neutral-cool left border (`--border-strong`).
      - `HOP 1..3` (transforms): elevated neutral badge (`HOP N`) + subtle dashed border treatment indicating propagation.
      - `SINK` (`hop.kind === 'sink'`): high-contrast `--layer-3-bg` / `--layer-3-fg` badge (`SINK`, `8.51:1`) + `2px` `--layer-3-fg` left accent bar so the eye lands immediately on the dangerous sink.
    - **Card Anatomy:** Stage badge + symbol name (`translate="no"`), clickable monospace location (`file:line:col`, `--text-muted`), and 1-line truncated code snippet (`JetBrains Mono`, `translate="no"`).
  - **Directional SVG Connectors (replacing `──▶`):**
    - Clean `20×16` inline SVG arrow (`aria-hidden="true"`, stroke `1.75px`, `color: var(--layer-3-fg)`) connecting each card horizontally, with `flex-shrink: 0`.
- **Remediation Callout Footer:**
  - Clean subtle divider above a high-contrast 1-line remediation directive (`Remediation: …`) using `--text-primary` on `--taint-strip-bg` (`15.71:1`).

### 5.6 `AutopsyDrawer.tsx` (Width `408px` desktop)

- **Clean Inspector Header (Replace redundant 1-tab bar):**
  - Left: `Forensic Autopsy` heading (`13px`, `600`).
  - Right: When findings exist, show a crisp `tabular-nums` position counter (`3 / 7`) paired with interactive prev/next chevron buttons (`K` / `J` keycap hints, `aria-label="Previous finding (K)"` / `"Next finding (J)"`).
- **Live In-Browser TS AST Repair Card (Hero Action in Drawer):**
  - Clear visual separation when `canRunLiveRepair && repairableFindings.length > 0`:
    - Header row: `Live TS AST Repair` + compact pill `$0 · Web Worker`.
    - Primary repair button (`.btn-repair`): high-contrast amber-on-obsidian in UV (`--layer-4-fg` `#ffd166` on `--layer-4-bg` `#1f180a`, `12.20:1`, `border-color: var(--layer-4-fg)`), crisp solid primary in Sunlit, `:active { transform: scale(0.98); }`.
    - When `liveRepair.active`: render an unmistakable **Emerald Cleared Banner** (`--status-clean-bg` / `--status-clean-fg`, `12.32:1`) showing `✓ Cleared ${count} L4 defect(s) · ${elapsedMs}ms` + concise `Reset Diff` button.
- **Optional In-Memory GitHub Token Slot (Wired to `@connections-auditor`'s state):**
  - Add a compact, unobtrusive collapsible `<details>` or toggleable panel (auto-expanded when `livePr.rateLimitedFallback` is true; otherwise tucked cleanly at the bottom of the drawer or next to rate-limit notice):
    - Label: `GitHub Read-Only Token (optional · memory-only)`
    - `<input type="password" autoComplete="off" spellCheck={false} placeholder="ghp_… (raises 60/hr limit; never saved)" />` + `Apply & Rescan` / `Clear` button.
    - Never persisted to `localStorage` or `sessionStorage`; explicit reassurance text (`Held in memory only; cleared on tab reload`).
- **Selected Finding Autopsy Card:**
  - Same-line priority stack switcher chips (when `sameLineFindings.length > 1`) with clear active state.
  - Finding title with geometric glyph (`✕ ⊘ ▲ ◆`), structured 2-column metadata grid (`Rule ID`, `Layer`, `Severity`, clickable `Jump to Line` pill), plain diagnostic message, inline `TaintAutopsyStrip` (for L3), crisp structured LCOV telemetry grid (for L2: `LCOV Hits`, `Strong Assertions`, `Weak`, `Helper-Resolved`, `Mock Ratio`), and dedicated `Remediation` well.
- **`All Findings` Queue:**
  - Compact scrollable list with `aria-current="true"` active highlight (auto-scrolled into view on `J`/`K`), showing glyph, rule ID, title, `file:line`, and `(WAIVED)` tag where applicable.
  - `overscroll-behavior: contain` on `.drawer-body`.

### 5.7 `ImportedFindingsInspector.tsx` & `ImportReportModal.tsx`

- **`ImportedFindingsInspector`:** Remove the duplicate CSS rules in `darkroom.css`; ensure file group headers have crisp `--bg-elevated` separation, fluorescent left borders in UV, and clickable finding rows that stay visually consistent with `UnifiedDiffViewport` and `AutopsyDrawer`.
- **`ImportReportModal`:**
  - Wire `Escape` key to close the modal (`onClose`) and restore focus to the triggering button when closed.
  - Add `overscroll-behavior: contain` on `.modal-panel`.
  - Keep modal entrance subtle (`opacity: 0 → 1`, `transform: scale(0.96) → scale(1)`, `160ms var(--ease-optical)`, `0ms` under `prefers-reduced-motion`).

---

## 6. Power-User Keyboard Shortcuts Specification

All global shortcuts MUST ignore events when focus is inside `INPUT`, `TEXTAREA`, `SELECT`, or `contentEditable`, and ignore modifier combos (`metaKey`, `ctrlKey`, `altKey`).

| Key | Action | Precedence / Behavior | Screen-Reader Announcement (`aria-live="polite"`) |
|---|---|---|---|
| **`B`** | Toggle **Sunlit** ↔ **Ultraviolet Darkroom** | Disabled while `ImportReportModal` is open | `"Ultraviolet Darkroom enabled. N forensic findings revealed across 4 layers."` / `"Sunlit diff mode enabled."` |
| **`1` – `4`** | Toggle Layers `L1` (`1`), `L2` (`2`), `L3` (`3`), `L4` (`4`) | Disabled while `ImportReportModal` is open | `"Layer L3 Unsafe Data Flow shown/hidden."` |
| **`J`** | **Next Finding** (wrap-around across active-layer findings) | Dispatches `@connections-auditor`'s `NEXT_FINDING` (or cycles visible `activeFindings`), selects file, scrolls diff row into view (`scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' })`), and auto-reveals UV if user is stepping through findings (or preserves current theme while highlighting selection — **keep theme intact** unless `[B]` is pressed so Sunlit reveal stays deliberate!) | `"Finding 2 of 7: FD-L3-01 in src/auth.ts line 42."` |
| **`K`** | **Previous Finding** (wrap-around) | Dispatches `PREV_FINDING` (reverse of `J`), syncs file + scroll jump | `"Finding 1 of 7: FD-L4-01 in src/handler.ts line 18."` |
| **`Esc`** | **Contextual Dismiss** | Strict precedence: (1) If `showImportModal` → close modal; (2) Else if `dropErrorToast` → dismiss toast; (3) Else if `selectedFindingId` → clear selection (`SELECT_FINDING` `null`) | `"Modal closed."` / `"Finding selection cleared."` |
| **`←` / `→` / `Home` / `End`** | Roving focus inside `TaintAutopsyStrip` | Scoped to `.taint-node-card` buttons; `Enter`/`Space` jumps to hop line | Native button focus label (`Jump to file:line:col`) |

---

## 7. Kiroween 2026 Anti-Slop Guardrails (Floor Mesters & Sameer Ali)

Judges **Floor Mesters (Design 20%)** and **Sameer Ali (Presentation 20%)** see hundreds of AI-generated hackathon submissions. Every item below is a hard gate before sign-off:

| Anti-Slop Failure Mode | Hard Guardrail for FluoroDiff |
|---|---|
| **Generic "AI Purple-Blue Neon" SaaS Slop** | Zero purple-to-cyan gradient buttons, zero gradient text headings, zero glowing card borders. Sunlit is achromatic Vercel/GitHub calm; UV Darkroom uses `#07080D` obsidian + `#B4BCCB` monochrome code so ONLY the 4 deterministic fluorescent layers (`#FF8AD4`, `#FFD166`, `#5CE1E6`, `#B8FF57`) carry color. |
| **Eyebrow Kickers & AI Marketing Copy** | Zero ALL-CAPS eyebrow labels above headings (`FORENSIC PLATFORM`, `POWERED BY AI`). Zero filler buzzwords (`seamless`, `supercharge`, `empower`, `unlock`). Headlines ≤ 7 words in plain active verbs. |
| **Pulsing Dots & Distracting Ambient Motion** | Zero infinite CSS animations (`pulse`, `bounce`, `glow` loops). Zero CRT scanlines. Spend 100% of our motion budget on the crisp `260ms` `[B]` Blacklight Lamp switch (`0ms` reduced motion). |
| **Card Soup & Border/Shadow Clashes** | Follow the Surface Ladder (`whitespace → hairline → elevated well → card`). Never nest cards inside cards. Never combine thick borders with wide blurred shadows. Deduplicate all CSS rules in `darkroom.css`. |
| **Horizontal Scrollbar Jank at `1280×800` / `1440×900`** | At `1280px` and `1440px` desktop demo widths, Top Bar and Layer Capability Strip MUST fit cleanly with zero horizontal clipping or awkward text wrapping. Use `min-width: 0` on all flex children. |
| **Mock / Fake Polish** | 100% real data only (`fluorodiff-demo-target#1`, any public GitHub PR, or user-dropped local `FluoroReport.json`). Never invent counters, fake avatars, fake traffic-light browser bars, or placeholder telemetry. |
| **0:00–0:15 Live Demo Theatrical Punch (Sameer Ali)** | (1) Empty state loads crisp & calm with **1 dominant primary button** (`Scan Real Green-CI PR #1`). (2) Click loads real PR #1 into **Sunlit Mode** — code looks genuinely green, clean, and trustworthy, while the top bar & banner present a razor-sharp high-contrast **`[B] Turn Off Lights — Expose N hidden defects`** prompt. (3) Pressing **`[B]`** snaps the room dark in `260ms`, desaturating base diff lines to cool monochrome while fluorescent `✕ ⊘ ▲ ◆` beacons + `TaintAutopsyStrip` ignite. (4) Clicking **⚡ Run Live In-Browser AST Repair** transforms the real TypeScript AST in the Web Worker and flips the repaired L4 line emerald (`✓ Cleared`). |

---

## 8. Pre-Handoff Verification Checklist for `@ui-craftsman` & `@review-ux-a11y`

- [ ] `index.html` loads `Space Grotesk`, `Inter`, and `JetBrains Mono` via `<link rel="preconnect">` + `display=swap` and sets `<meta name="theme-color">` synced to `sunlit` (`#fcfcfd`) / `uv` (`#07080d`).
- [ ] `tokens.css` implements all mathematically verified WCAG 2.2 AAA (`>= 7.0:1`) tokens across canvas, surface, and elevated levels for BOTH `sunlit` and `uv`, including `color-scheme: light` / `dark`.
- [ ] `darkroom.css` has **0 duplicate selector blocks**, **0 `transition: all`**, uses `100dvh` / `width: 100%`, `scroll-padding-top`, `overscroll-behavior: contain`, double-ring `:focus-visible`, `@media (hover: hover) and (pointer: fine)` hover gating, and `0ms` collapse under `@media (prefers-reduced-motion: reduce)`.
- [ ] `[B]` transition completes in `<= 300ms` (`260ms` target) with optical UV aperture wash (zero CRT scanlines, zero infinite loops).
- [ ] `TaintAutopsyStrip` uses inline SVG directional connectors (`aria-hidden="true"`), stage-differentiated `SOURCE` / `HOP` / `SINK` styling, `translate="no"` snippets, and working roving `tabIndex`.
- [ ] Keyboard shortcuts `[B]`, `1`–`4`, `J`/`K`, and `Esc` all work cleanly without firing inside form inputs, with `aria-live="polite"` announcements.
- [ ] Optional in-memory GitHub PAT input is cleanly wired to `@connections-auditor`'s state (`type="password"`, `autoComplete="off"`, zero persistence).
- [ ] `pnpm --filter @fluorodiff/web typecheck && VITE_BASE_PATH=/fluorodiff/ pnpm --filter @fluorodiff/web build && pnpm --filter @fluorodiff/web test` all pass with 0 errors.
