# 0015. Read the generated CVs from a private repository

- Status: accepted. Supersedes how 0012 reads the files. The tab itself stays.
- Date: 2026-12-25
- Proposed by: Claude Code
- Accepted by: owner, in the Claude Code session of 2026-12-25

## Context

The CV generados tab read a public site. The owner wants the CVs to be private, so cv-generator is now a private repository without a site.

## Decision

- The backend reads the `latest` release of cv-generator with `CV_READ_TOKEN`, a token that can only read that repository. `GET /api/cvs` lists the CVs and `GET /api/cvs/files/{asset_id}/{name}` returns one file.
- Both routes are closed without the owner's session, like the rest of the API.
- The token never reaches the browser, and GitHub's storage does not receive it either.
- career-hub stores no copy. The phone does not keep the files for use without signal.

## Alternatives considered

- Use the token that publishes to career-orchestrator. It can write, and showing a CV needs only reading.
- Copy the PDF files to the database. It adds a second copy that can fall behind.

## Consequences

- The owner creates the token and renews it when it expires. Without it the tab says what is missing.
- Each file takes one more step through the server, so it opens slower than from the public site.
- A failure of GitHub is answered with 502 and never with 401, which would close the owner's session.
- To undo it, revert this change. The public site would also have to come back.
