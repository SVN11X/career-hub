# The hosted career-hub: one container with the API and the built frontend.
# See docs/cloud-setup.md. It holds no data and no secrets.
FROM node:22-slim AS frontend
WORKDIR /build
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim
COPY --from=ghcr.io/astral-sh/uv:0.13 /uv /usr/local/bin/uv
WORKDIR /srv/backend
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project
COPY backend/app ./app
COPY --from=frontend /build/dist /srv/frontend/dist
RUN useradd --no-create-home app
USER app
ENV HOSTED=true PORT=8080 PYTHONDONTWRITEBYTECODE=1
CMD [".venv/bin/python", "-c", "import os, uvicorn; uvicorn.run('app.main:app', host='0.0.0.0', port=int(os.environ['PORT']))"]
