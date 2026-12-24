# Scripts

Developer and local launcher scripts for `career-hub`.

- `launch_app.py`: Starts the single-process local FastAPI server (serving the built frontend from `frontend/dist/`) in the background and opens Edge/Chrome in clean `--app` window mode.
- `career-hub.vbs`: Windows double-click wrapper around `launch_app.py` that runs completely without opening any console window.
- `stop_app.py`: Stops the background server started by `launch_app.py`.
- `render.yaml`: Setup of the hosted app on Render, without any secret (`docs/cloud-setup.md`).

## Naming

Use `snake_case` for Python scripts and `kebab-case` for platform launchers. Keep runtime application code inside `backend/app/` or `frontend/src/`.
