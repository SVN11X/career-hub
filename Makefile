.PHONY: install migrate seed dev-back dev-front app stop-app test build-front lint

UV ?= uv
NPM ?= npm

install:
	$(UV) sync --directory backend --python 3.12 --extra dev
	$(UV) run --directory backend python -c "import pathlib, site; p = pathlib.Path(site.getsitepackages()[-1]) / '00_isolate_venv.pth'; p.write_text('import os, sys; _pp = [os.path.normcase(os.path.abspath(p)) for p in os.environ.pop(\"PYTHONPATH\", \"\").split(os.pathsep) if p]; sys.path[:] = [p for p in sys.path if os.path.normcase(os.path.abspath(p)) not in _pp]\n', encoding='utf-8')"
	$(NPM) --prefix frontend install

migrate:
	$(UV) run --directory backend alembic upgrade head

seed:
	$(UV) run --directory backend python scripts/seed.py

dev-back:
	$(UV) run --directory backend uvicorn app.main:app --reload --host 127.0.0.1 --port 8000

dev-front:
	$(NPM) --prefix frontend run dev

app: build-front
	$(UV) run --directory backend python ../scripts/launch_app.py

stop-app:
	$(UV) run --directory backend python ../scripts/stop_app.py

test:
	$(UV) run --directory backend pytest -v
	$(NPM) --prefix frontend test

build-front:
	$(NPM) --prefix frontend run build

lint:
	$(UV) run --directory backend ruff check app scripts tests
	$(UV) run --directory backend ruff format --check .
