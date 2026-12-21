# 0007. Wording suggestions from a local model

- Status: accepted
- Date: 2026-12-21
- Proposed by: Claude Code
- Accepted by: owner, in the Claude Code session of 2026-12-21 ("haz tu lo pendiente")

## Context

The owner approved the work in the Claude Code session of 2026-12-21 (item 9 of the improvement list). Achievement bullets are the part of a CV that is hardest to word well. Similar tools (Resume Matcher, TailorCV) ask a language model for help. career-hub holds the owner's full career history and its goals say the data stays on this machine, so a hosted model is not an option. The owner already runs Ollama locally.

## Decision

- Add an optional button in the achievement drawer that asks a local Ollama model for one clearer bullet. It uses the existing `httpx` dependency, so no new dependency is added.
- Local only. `OLLAMA_BASE_URL` must have a loopback host (`localhost`, `127.0.0.1` or `::1`). Any other host is refused before a request is sent, so a wrong setting cannot send personal data away.
- Number guard. The model must not add facts, and a number is the easiest fact to check without a second model. The answer is discarded when it has a number that is not in the action text, metric or impact summary. Decimal commas and points count as the same number.
- Nothing is saved by the suggestion. "Usar sugerencia" fills only the action text field and the owner still presses Guardar.
- Defaults: `OLLAMA_BASE_URL=http://127.0.0.1:11434` and `OLLAMA_MODEL=qwen3.5:4b`, a model already installed on the owner's machine. Requests use `stream: false`, `temperature: 0`, a fixed seed, `think: false` and a 120 second timeout, so the same input gives the same answer when the model allows it.

## Alternatives considered

- A hosted model API. Rejected: career data would leave the machine.
- Writing the suggestion into the database directly. Rejected: it breaks the no silent data loss priority.
- No guard, trusting the prompt. Rejected: a 4B model can still add a number.
- Checking names and claims as well as numbers. Not done: it needs language understanding and would add false alarms. The owner reads every suggestion before using it.

## Consequences

The feature works only while Ollama runs, and each failure says what to do next. The number guard can discard a good answer that rounds a number, and the owner can ask again or edit by hand. To undo it, remove the router, the service and the component. No data changes.
