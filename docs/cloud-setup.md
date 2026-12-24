# Put career-hub on the internet

One container on Cloud Run serves the API and the app. The profile lives in PostgreSQL on Neon. The computer and the phone use that same database. Decision: `docs/decisions/0011-hosted-app-and-phone.md`.

Nothing here runs by itself. The owner creates the accounts, the secrets and the deployment.

## 1. Move the profile to Neon

1. Close career-hub (`make stop-app`).
2. In the Neon project of job-hunter, create a second database named `career`. Use a separate one, so the two projects never share tables.
3. In `.env`, set `DATABASE_URL` to the address of `career`.
4. Copy the data. The local file is only read, and the command compares every row before it saves.

```powershell
uv run --directory backend python scripts/copy_database.py to-cloud
```

To go back, set `DATABASE_URL=sqlite:///data/career.db` again. Changes made in the cloud meanwhile are not in that file.

## 2. Create the Google login

The address of the service is known before it exists: `https://career-hub-PROJECT_NUMBER.REGION.run.app`.

1. In Google Cloud, open Google Auth Platform, choose External and leave it in Testing. Add your own email as a test user.
2. Create an OAuth client of type Web application, with the redirect address `https://career-hub-PROJECT_NUMBER.REGION.run.app/auth/callback`.

## 3. Create the secrets

In Secret Manager, create these four from the web console, so they never pass through the terminal history:

| Secret | Value |
|---|---|
| `career-hub-database-url` | Address of the `career` database |
| `career-hub-openings-url` | `DATABASE_URL` of job-hunter |
| `career-hub-google-secret` | Secret of the OAuth client |
| `career-hub-session-secret` | A random text of 32 characters or more |

## 4. Deploy

Run it in the repository folder, with your own values. Pick the region closest to the Neon database.

```powershell
gcloud iam service-accounts create career-hub-app
foreach ($s in "database-url","openings-url","google-secret","session-secret") { gcloud secrets add-iam-policy-binding "career-hub-$s" --member "serviceAccount:career-hub-app@PROJECT_ID.iam.gserviceaccount.com" --role roles/secretmanager.secretAccessor }
gcloud run deploy career-hub --source . --region REGION --service-account "career-hub-app@PROJECT_ID.iam.gserviceaccount.com" --allow-unauthenticated --max-instances 1 --memory 512Mi --set-env-vars "PUBLIC_URL=https://career-hub-PROJECT_NUMBER.REGION.run.app,GOOGLE_CLIENT_ID=CLIENT_ID,ALLOWED_EMAIL=YOUR_EMAIL" --set-secrets "DATABASE_URL=career-hub-database-url:latest,JOB_HUNTER_DATABASE_URL=career-hub-openings-url:latest,GOOGLE_CLIENT_SECRET=career-hub-google-secret:latest,SESSION_SECRET=career-hub-session-secret:latest"
```

`--allow-unauthenticated` lets the browser reach the login page. The app itself refuses every request for data without a session, and it does not start when a login setting is missing.

Then check that `https://.../api/profile` answers 401 in a private window, and sign in.

## 5. Install it on the phone

- Android, in Chrome: menu, Add to home screen, Install.
- iPhone, in Safari: Share, Add to Home Screen.

## Keep it running

- Backup: `uv run --directory backend python scripts/copy_database.py backup` writes `backend/data/career.cloud-<date>.db`, which Git ignores.
- After a change in `backend/migrations/`, run `make migrate` on the computer before deploying. With `DATABASE_URL` pointing to Neon it updates the cloud database.
- To close every session, for example after losing the phone, add a new version of `career-hub-session-secret` and deploy again.
- `GITHUB_TOKEN` is not on the server, so publishing to GitHub works from the computer.
