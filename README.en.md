[Lee esta página en español](README.md)

# career-hub

A web app to write your career once and choose what to show for each job.

![From one profile come versions for each job, a list of changes for LinkedIn and a data file for other programs.](docs/images/one-profile.en.svg)

## The idea in one minute

You finish a project and want it in your resume and on LinkedIn. You have several documents, each with slightly different dates and texts. You do not know which one is current.

With career-hub you do it like this:

1. **✏️ Note.** You write the project in a single app.
2. **🎯 Choose.** You mark what each job version shows.
3. **📤 Publish.** The app compares with the last time.
4. **📋 Copy.** You get the texts that changed, to paste them on LinkedIn.

## Words you will find

| Word | What it means |
| --- | --- |
| Profile | Your experience, projects, studies, certifications and skills. |
| Database | The place where the app keeps the profile. |
| Publish | Save a closed version of the profile to use outside the app. |
| Terminal | The window where you type orders. |

## Quick start

You need [`uv`](https://docs.astral.sh/uv/), which installs Python 3.12, and [Node.js](https://nodejs.org/) 20 or later. Type this in a terminal, inside the project folder:

```bash
uv sync --directory backend --python 3.12 --extra dev
npm --prefix frontend install
uv run --directory backend alembic upgrade head
uv run --directory backend python scripts/seed.py
uv run --directory backend uvicorn app.main:app --host 127.0.0.1 --port 8000
```

The fourth order loads sample data and answers:

```text
Seed completado de forma idempotente: {'experiences': 3, 'achievements': 8, 'projects': 2, 'education': 1, 'certifications': 2, 'skills': 12, 'views': 2}
```

The last one keeps the program running. Open a second terminal:

```bash
npm --prefix frontend run dev
```

Then open `http://localhost:5173` in the browser. Without setting up GitHub, publishing only writes the files on your computer. The app is in Spanish.

## One step further: what happens inside

![You edit in the app, the profile is kept in a database and when you publish it arrives at career-orchestrator.](docs/images/how-it-works.en.svg)

When you publish, the profile goes to the private repository `career-orchestrator`, which takes it to other programs. The app can also show the openings that `job-hunter` gathers and the resumes that `cv-generator` builds, if you give it access. It can be published on the internet to use it on the phone, with access only for your Google account.

## Go deeper

| If you want to | Read |
| --- | --- |
| Install, configure and see the architecture | [Reference](docs/reference.md) |
| Use it on the phone | [Put it on the internet](docs/cloud-setup.md) |
| Understand the code | [How it works](docs/how-it-works.md) |
| Know how it looks and behaves | [Design](DESIGN.md) |

## Contributing

The project follows [SVN11X/standards](https://github.com/SVN11X/standards). Before you change something, read [the rules](AGENTS.md).

## License

The project uses the [MIT](LICENSE) license, which allows using and changing it.
