# 0002. Shared profile link keys

- Status: accepted. Decision 0007 of career-orchestrator supersedes the GitHub profile README column: that page no longer shows links. The keys and the CV header stay.
- Date: 2026-12-21
- Proposed by: Claude Code
- Accepted by: owner, in the Claude Code session of 2026-12-21 ("solo las que recomiendes")

## Context

`identity.links` in `ProfileContractV1` is a free map from a key to a URL. career-hub offered four fixed fields (`github`, `linkedin`, `portfolio`, `other`), and each consumer guessed what other keys meant. The owner's Microsoft Learn transcript sat under `other`, so cv-generator put it in the CV header as the website, and the GitHub README showed raw key names for anything it did not know.

## Decision

career-hub writes these keys, and career-orchestrator and cv-generator read them the same way:

| Key | career-hub field | CV header (cv-generator) | GitHub profile README (career-orchestrator) |
|---|---|---|---|
| `linkedin` | LinkedIn | LinkedIn | First line, "Perfil de LinkedIn" |
| `github` | GitHub | GitHub | Left out, it is the GitHub profile itself |
| `portfolio` | Portafolio | Website | "Sitio web personal" |
| `microsoft_learn` | Microsoft Learn | Not shown | "Perfil de Microsoft Learn" |
| `kaggle` | Kaggle | Not shown | "Perfil de Kaggle" |
| `huggingface` | Hugging Face | Not shown | "Perfil de Hugging Face" |
| `orcid` | ORCID | ORCID | "Perfil de ORCID" |
| `google_scholar` | Google Scholar | Google Scholar, user id from `?user=` | "Perfil de Google Scholar" |
| `other` | Otro enlace | Website only when there is no `portfolio` | Named by its host |

The CV header only shows networks RenderCV supports and one website. Keys that RenderCV cannot show stay out of the header instead of taking the website slot.

## Alternatives considered

- Keep four fields and let the owner type keys by hand. Simplest, but every consumer would keep guessing and a typo would hide a link.
- Add every network RenderCV supports. Most of them do not help a data and AI engineer find work, and an inactive profile hurts more than it helps.

## Consequences

- Adding a network means one row here and one change in each of the three repositories. The contract does not change, because `links` stays a free map.
- career-hub keeps any key it does not show in the form, so older data is never dropped on save.
- To undo, remove the keys from the form. Stored URLs stay in the profile until the owner clears them.
