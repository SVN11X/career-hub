# Design direction

<!-- Written from the owner's chosen visual reference (https://vibemedia.pl/?ref=minimal.gallery) and SVN11X/standards accessibility rules. -->

## Identity

`career-hub` is a local-first Single Source of Truth (SSOT) workspace for managing a professional career profile, curating role-specific CV views, checking quality alerts, and synchronizing deterministic JSON contracts and LinkedIn updates. It should feel like a quiet editorial studio tool, not a crowded admin form.

## Audience

The repository owner, running `career-hub` as a single-process local app window on Windows desktop browsers (and checking responsive views down to 320 px) when updating achievements, preparing tailored CVs, or reviewing diffs before publishing.

## Expression

`sober`. Generous whitespace, strong typographic hierarchy, tactile pill chips, and progressive disclosure (forms live in slide-over drawers rather than stacking above lists).

## Personality

- Feels like: editorial, airy, decisive.
- Must not feel like: text-heavy, bureaucratic, noisy.

## Palette

Inspired by `https://vibemedia.pl/` (clean monochrome stone/obsidian with warm sand chips and restrained vermilion accent), calibrated to meet WCAG 2.2 AA contrast (at least 4.5:1 for normal text and 3:1 for large text and controls) in both light and dark modes:

- Light mode: crisp off-white canvas (`--paper: #f7f7f5`), pure white elevated cards (`--surface: #ffffff`), soft neutral chip/subtle fill (`--surface-subtle: #eeede8`), deep obsidian ink (`--ink: #111112`), quiet muted metadata (`--muted: #5a5c5a`), hairline dividers (`--line: #deded9`).
- Accent: disciplined warm vermilion (`--accent: #c93f00`, `--accent-deep: #9f3100`, `--on-accent: #ffffff` in light mode; `--accent: #ff7a45`, `--accent-deep: #e8612c`, `--on-accent: #140904` in dark mode), paired with primary obsidian action buttons (`--cta-bg: #111112`, `--cta-ink: #f7f7f5` in light; `--cta-bg: #f1f1ee`, `--cta-ink: #0e0e0f` in dark).
- Dark mode: deep obsidian canvas (`--paper: #0e0e0f`), dark surface (`--surface: #151517`), subtle chip fill (`--surface-subtle: #1e1f22`), soft off-white ink (`--ink: #f1f1ee`), muted grey (`--muted: #9a9d9a`), subtle dividers (`--line: #2a2b2e`).
- Semantic status colors only where status carries meaning: `--good`, `--warn`, `--bad` with high-contrast tinted surfaces.

## Typography

- Primary UI family: `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` with tight heading tracking (`-0.025em`) and clear weight contrast between titles and muted metadata.
- Monospace family: `ui-monospace, SFMono-Regular, Menlo, Consolas, monospace` for dates, slugs, SHA-256 hashes, commit SHAs, and JSON/Markdown inspection.

## Motion

`subtle` (matches `motion: subtle` in `.standard.yml`). Crisp `150ms` to `250ms` transitions (`cubic-bezier(0.2, 0, 0, 1)`) for drawer entry, pill selection, and button feedback. All transitions collapse to `0.01ms` under `prefers-reduced-motion: reduce`.

## Tokens

Defined in `frontend/src/index.css`:

- Spacing: `--space-1: 0.25rem`, `--space-2: 0.5rem`, `--space-3: 1rem`, `--space-4: 1.5rem`, `--space-5: 2.5rem`
- Type scale: `--text-xs: 0.75rem`, `--text-s: 0.875rem`, `--text-m: 1rem`, `--text-l: clamp(1.25rem, 1rem + 1vw, 1.5rem)`, `--text-xl: clamp(1.6rem, 1.2rem + 1.8vw, 2.25rem)`
- Radii: `--radius-s: 0.5rem`, `--radius-m: 1rem`, `--radius-full: 999px`
- Motion: `--duration-fast: 150ms`, `--duration-base: 250ms`, `--ease-out: cubic-bezier(0.2, 0, 0, 1)`
- Touch targets: `--target-min: 2.75rem` (44 px) for primary buttons, tabs, and inputs.
- Colors: `--paper`, `--surface`, `--surface-subtle`, `--ink`, `--muted`, `--line`, `--cta-bg`, `--cta-ink`, `--accent`, `--accent-deep`, `--on-accent`, `--good`, `--good-bg`, `--warn`, `--warn-bg`, `--bad`, `--bad-bg`, `--code-bg`, `--code-ink`.

## First visit

The top header stays minimal: compact brand mark, pill navigation links, and theme toggle. Perfil shows the name, one row with its six sections, and one section at a time. Each screen opens with a short, scannable heading, concise metric/count chips, and clean cards. Forms remain hidden inside a slide-over drawer until the user clicks "Agregar" or "Editar".

## States

- **Loading:** The still shape of the list that will appear, under a line that says what is loading. The owner asked for it on 2026-12-26, with the filter chips and the detailed confirmation.
- **Empty:** Single short line with one clear button to add the first record.
- **Error:** High-contrast `--bad` alert showing the exact API message and a dismiss control.
- **Success:** Compact dismissible `--good` confirmation toast.

## Audience evidence

- Stated preference (owner): previous admin layout felt too text-heavy ("muy textoso"). Prefer scannable editorial rhythm inspired by `vibemedia.pl`.
- Stated preference (owner): run as a single-process local web app opened in a dedicated app window (Option A, no terminals).
- Fact: Windows 11 desktop user with local SQLite and Edge/Chrome installed.

## References

- **Marcin Borowski (`https://vibemedia.pl/?ref=minimal.gallery`)**: chosen by the owner for its clean editorial whitespace, bold minimal typography, calm obsidian/stone monochrome palette with subtle pill chips, and restrained warm accent without cluttered text walls.

## Examples

- **Right:** Scannable experience list showing role, company, date pill, and short bullet metrics, opening a focused slide-over drawer only when adding or editing.
- **Right (chosen by the owner on 2026-12-24):** Perfil as tabs, one section at a time. The other version was one long page with a side index. Tabs keep less text in sight, which answers the "muy textoso" note above.
- **Wrong:** Stacking a 10-field creation form permanently above every list view.

## Dials

- ENERGY: low (2/10)
- RHYTHM: airy editorial cards, max 1040 px content width
- MOTION: subtle (150-250 ms feedback only, zero ambient loops)
