# 0012. Show the CVs that cv-generator published

- Status: accepted. 0015 supersedes how the files are read.
- Date: 2026-12-24
- Proposed by: Claude Code
- Accepted by: owner, in the Claude Code session of 2026-12-24 ("si" to the CV generados tab)

## Context

cv-generator makes one CV for each view after every publication. To see them, the owner had to open GitHub. The files are already public on its GitHub Pages site, with a `manifest.json` that lists them.

## Decision

- Vista previa gets a second tab, CV generados. The phone menu already has six items, so it is not a new menu item.
- The browser reads the public manifest and files directly. GitHub Pages allows it from any site.
- career-hub stores no copy and makes no PDF. The non-goal in `docs/goals.md` stands.
- Only the current CVs are shown.

## Alternatives considered

- A link to the GitHub Pages site. This is the simplest option, but it cannot say that the CVs are older than the last publication, and it leaves the app.
- Reading GitHub Releases through the backend. It also holds earlier versions, but it adds a route and GitHub's request limits, and it has no page images.

## Consequences

- The tab depends on the fields that `scripts/build_pages_site.py` of cv-generator writes: `generated_at`, and for each CV `view_slug`, `display_name`, `page_count`, `sha256`, `ats_passed`, `pdf`, `latex` and `pngs`.
- Opening the tab tells GitHub the address of the device, as visiting the public site does.
- Without signal the tab shows an error with a retry button.
- CVs tailored to one opening stay on the computer and do not appear.
- To undo it, remove the tab and `frontend/src/pages/GeneratedCvs.tsx`. No data changes.
