# 0001. Frontend performance budget

Date: 2026-12-20
Status: Accepted

## Context

The `SVN11X/standards` web profile requires a documented performance budget in `docs/decisions/` keeping the critical path (HTML, CSS, JavaScript, and above-the-fold fonts) under 170 KB compressed, with interactive startup under 5 s on a mid-range mobile device over slow 3G.

## Decision

We set and enforce the following production build budget for `frontend/dist/`:

- Total critical path compressed (gzip): **<= 120 KB** (hard standard ceiling: 170 KB).
- External web fonts: **0 KB** (use system sans-serif and system monospace stacks).
- Production bundle baseline (measured via `vite build`):
  - `index.html`: 0.32 KB gzip
  - CSS bundle: ~4.5 KB gzip
  - JS bundle: ~82 KB gzip
  - **Total critical path:** ~87 KB gzip (well below 170 KB).
- Third-party runtime scripts: **0** (no analytics, trackers, or external embeds).

## Consequences

- Adding heavy UI component libraries, chart suites, or external font packages requires measuring the gzipped bundle delta first and keeping total critical path under 170 KB.
- Native HTML controls, CSS custom properties, and Tailwind utility purging keep runtime weight minimal.
