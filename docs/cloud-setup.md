# Put career-hub on the internet

One container on Render serves the API and the app. The profile lives in PostgreSQL on Neon. The computer and the phone use that same database. Decision: `docs/decisions/0011-hosted-app-and-phone.md`.

The owner creates the accounts, the secrets and the first deployment. After that, Render publishes each change of `main` (`docs/decisions/0016-automatic-deploy.md`).

## 1. Move the profile to Neon

1. Close career-hub (`make stop-app`).
2. In Neon, create a database only for the profile, so it never shares tables with job-hunter.
3. In `.env`, set `DATABASE_URL` to its address.
4. Copy the data. The local file is only read, and the command compares every row before it saves.

```powershell
uv run --directory backend python scripts/copy_database.py to-cloud
```

To go back, set `DATABASE_URL=sqlite:///data/career.db` again. Changes made in the cloud meanwhile are not in that file.

## 2. Create the Google login

It needs no billing account. The address of the app is `https://career-hub-svn11x.onrender.com`, from the name in `scripts/render.yaml`.

1. In [Google Auth Platform](https://console.cloud.google.com/auth/overview), choose External and leave it in Testing. Add your own email as a test user.
2. In Clients, create one of type Web application, with this redirect address: `https://career-hub-svn11x.onrender.com/auth/callback`
3. Keep the client id and the client secret for the next step.

## 3. Publish it on Render

1. Sign in at [Render](https://dashboard.render.com) with GitHub and give it access to this repository only.
2. Choose New, Blueprint, and pick career-hub. In Blueprint Path write `scripts/render.yaml`.
3. Fill in the values it asks for:

| Name | Value |
|---|---|
| `DATABASE_URL` | The same one as in `.env` |
| `JOB_HUNTER_DATABASE_URL` | Neon address of job-hunter |
| `CV_READ_TOKEN` | See The token for the CVs |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | From step 2 |
| `ALLOWED_EMAIL` | The Google account that may enter |

`SESSION_SECRET` is created by Render, and the public address is read from Render too.

### The token for the CVs

CV generados reads the private cv-generator repository. Without this token the rest of the app works.

1. In GitHub, open Settings, Developer settings, Personal access tokens, Fine-grained tokens, Generate new token.
2. Choose Only select repositories and pick cv-generator only.
3. In Permissions, Repository permissions, set Contents to Read-only.
4. Copy the token to `CV_READ_TOKEN` in Render, under Environment, and in `.env` on the computer.

When it expires, the tab says that GitHub rejected it. Repeat these steps.

## 4. Check it

1. Open the address in a private window. It must show the login and no data.
2. Open `/api/profile` there. It must answer "Inicia sesión para continuar."
3. Sign in. If Google says `redirect_uri_mismatch`, Render gave the service another address. Copy it from the dashboard to the redirect address of step 2.

The free plan sleeps after 15 minutes without use and takes about one minute to wake up. Render publishes a new version when a commit of `main` passes every GitHub check. If a check fails, the previous version keeps running. Manual Deploy in the dashboard publishes without waiting.

This setting is in `scripts/render.yaml`. Render applies a change of that file by itself unless Auto Sync is off in the settings of the Blueprint. In that case, use Manual sync there.

## 5. Install it on the phone

- Android, in Chrome: menu, Add to home screen, Install.
- iPhone, in Safari: Share, Add to Home Screen.

## Keep it running

- Backup: `uv run --directory backend python scripts/copy_database.py backup` writes `backend/data/career.cloud-<date>.db`, which Git ignores.
- When a pull request changes `backend/migrations/`, run `make migrate` from its branch on the computer before merging it, because the merge publishes the new version. With `DATABASE_URL` pointing to Neon it updates the cloud database.
- To close every session, for example after losing the phone, change `SESSION_SECRET` in Render, which restarts the app.
- `GITHUB_TOKEN` is not on the server, so publishing to GitHub works from the computer.
