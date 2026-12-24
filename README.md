# career-hub

Aplicación web **local-first** que actúa como **Single Source of Truth (SSOT)** para tu perfil profesional, permitiendo curar vistas de CV por rol objetivo, generar bloques listos para actualizar LinkedIn (`linkedin_sync.md`) y publicar un contrato JSON determinista (`data/profile.json`, schema `1.0.0`) hacia tu repositorio orquestador (`career-orchestrator`) mediante un commit atómico en la GitHub Git Data API o en modo local **Dry-Run**.

## Arquitectura

```text
career-hub/
  backend/
    app/
      main.py                  # Entrypoint FastAPI, CORS local y registro de routers
      config.py                # Settings con pydantic-settings (.env)
      db.py                    # Motor SQLite, PRAGMA foreign_keys=ON y sesiones
      models/                  # 11 tablas SQLModel + helpers de borrado en cascada
      contracts/profile_v1.py  # Contrato Pydantic v2 estricto (schema_version="1.0.0")
      api/                     # Routers REST (profile, experiences, projects, education, certifications, skills, views, sync)
      services/
        exporter.py            # SQLite -> ProfileContractV1 -> JSON determinista + SHA-256
        diff_engine.py         # Comparación vs último snapshot + linkedin_sync.md
        github_sync.py         # Commit atómico (Git Data API) y modo Dry-Run
    migrations/                # Alembic + migración inicial 0001_initial_schema
    scripts/seed.py            # Datos realistas de ejemplo (idempotente)
    tests/                     # Suite pytest (exporter, diff, CRUD + cascadas, github_sync)
    pyproject.toml
  frontend/
    src/
      api/                     # Cliente HTTP tipado y tipos sincronizados
      components/              # Badge, Modal, SkillTagInput, Toast
      pages/                   # ProfileEditor, ViewBuilder, PreviewPane, SyncCenter
  .env.example
  Makefile
```

## Requisitos Previos

- **Python 3.12+** y [`uv`](https://docs.astral.sh/uv/) (o `pip` con entorno virtual)
- **Node.js 20+** y `npm`
- *(Opcional)* `make` para ejecutar los atajos del `Makefile`

## Instalación y Puesta en Marcha Local

### 1. Configurar variables de entorno

Copia `.env.example` a `.env` en la raíz del repositorio:

```bash
cp .env.example .env
```

En Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

### 2. Instalar dependencias (Backend y Frontend)

Con `make`:

```bash
make install
```

O manualmente:

```bash
# Backend con uv (recomendado)
uv sync --directory backend --python 3.12 --extra dev

# Alternativa backend con pip
cd backend
python -m venv .venv
# Linux/macOS: source .venv/bin/activate
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
pip install -e ".[dev]"
cd ..

# Frontend
npm --prefix frontend install
```

### 3. Ejecutar migraciones SQLite y cargar datos de ejemplo

```bash
make migrate
make seed
```

O manualmente desde `backend/`:

```bash
uv run --directory backend alembic upgrade head
uv run --directory backend python scripts/seed.py
```

La base de datos local se crea en `backend/data/career.db` (excluida en `.gitignore`). El script `seed.py` es **idempotente**: puedes ejecutarlo varias veces sin duplicar registros.

### 4. Levantar los servidores de desarrollo

En una terminal (Backend en `http://127.0.0.1:8000`, Swagger en `/docs`):

```bash
make dev-back
```

En otra terminal (Frontend en `http://localhost:5173`):

```bash
make dev-front
```

### 5. Ejecutar pruebas y validaciones

```bash
make test          # pytest en backend/tests/
make lint          # ruff check en backend
make build-front   # tsc -b && vite build en frontend/
```

## Variables de Entorno (`.env`)

| Variable | Obligatoria | Valor por defecto | Descripción |
| --- | --- | --- | --- |
| `DATABASE_URL` | No | `sqlite:///data/career.db` | URL SQLite relativa a `backend/` o absoluta, o la dirección `postgresql://` de tu perfil en la nube. |
| `EXPORTS_DIR` | No | `exports` | Carpeta local relativa a `backend/` donde escribe el modo Dry-Run (`backend/exports/`). |
| `CORS_ORIGINS` | No | `["http://localhost:5173","http://127.0.0.1:5173"]` | Lista JSON de orígenes permitidos por FastAPI. |
| `GITHUB_TOKEN` | Solo modo `github` | *(vacío)* | Fine-Grained Personal Access Token de GitHub. |
| `ORCHESTRATOR_REPO` | Solo modo `github` | `owner/career-orchestrator` | Repositorio destino en formato `owner/repo`. |
| `ORCHESTRATOR_BRANCH` | No | `main` | Rama destino donde se crea el commit atómico. |
| `GITHUB_API_BASE` | No | `https://api.github.com` | Base URL de la API REST de GitHub. |
| `JOB_HUNTER_DATABASE_URL` | Solo pantalla Ofertas | *(vacío)* | Dirección PostgreSQL de `job-hunter` (el mismo valor de su secreto `DATABASE_URL`). Contiene una contraseña: guárdala solo en `.env`. No la pongas en `DATABASE_URL`, que es la base de tu perfil. |
| `HOSTED`, `PUBLIC_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ALLOWED_EMAIL`, `SESSION_SECRET` | Solo en el servidor de internet | `HOSTED=false` | Acceso con Google para una sola cuenta. |
| `VITE_API_BASE_URL` | No | `http://127.0.0.1:8000` | URL base consumida por el frontend (también soporta proxy `/api` en Vite). |

## Usarla en el celular

career-hub se puede publicar en internet, con acceso solo para tu cuenta de Google, e instalar en el celular como aplicación. Los pasos están en [`docs/cloud-setup.md`](docs/cloud-setup.md).

## Cómo generar un Fine-Grained PAT de GitHub con permisos mínimos

Para publicar directamente en tu repositorio orquestador (`data/profile.json` y `outputs/linkedin_sync.md` en un único commit atómico) sin exponer otros repositorios:

1. Abre **GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens**.
2. Haz clic en **Generate new token**.
3. Configura:
   - **Token name:** `career-hub-local-sync`
   - **Expiration:** 90 días (recomendado rotar periódicamente)
   - **Repository access:** selecciona **Only select repositories** y elige exclusivamente tu repositorio `career-orchestrator`.
4. En **Repository permissions**, otorga únicamente:
   - **Contents:** `Read and write` *(necesario para leer `git/ref`, crear blobs/trees/commits y actualizar la referencia de la rama)*.
   - **Metadata:** `Read-only` *(seleccionado automáticamente por GitHub)*.
   - Deja todos los demás permisos en **No access**.
5. Haz clic en **Generate token**, copia el token generado (`github_pat_...`) y pégalo en tu archivo `.env` local:

```env
GITHUB_TOKEN=github_pat_xxxxxxxxxxxxxxxxxxxxxxxxx
ORCHESTRATOR_REPO=tu-usuario/career-orchestrator
ORCHESTRATOR_BRANCH=main
```

> **Modo Dry-Run sin credenciales:** si dejas `GITHUB_TOKEN` vacío, puedes usar el botón **Exportar en este equipo** (Dry-Run) en la pantalla Publicar. Escribirá `backend/exports/data/profile.json` y `backend/exports/outputs/linkedin_sync.md` y guardará el snapshot con `mode="dry_run"` para calcular diffs reales en futuras ediciones.

## Contrato Determinista y Flujo de Sincronización

- **Determinismo:** `exporter.py` ordena experiencias (actual primero, fechas descendentes, `id` ascendente), logros (`priority_weight` descendente, `id` ascendente), proyectos, educación, certificaciones, skills y vistas de forma estricta. Serializa con `sort_keys=True` e indentación de 2 espacios.
- **Detección real de cambios:** el hash `SHA-256` se calcula excluyendo `generated_at`. Volver a exportar sin cambios de contenido produce el mismo hash y evita commits vacíos o ruido en Git.
- **Commit atómico GitHub:** `github_sync.py` ejecuta la secuencia `GET ref -> GET commit -> POST blobs -> POST tree -> POST commit -> PATCH ref` para subir `data/profile.json` y `outputs/linkedin_sync.md` en un único commit sin modificar tu árbol de trabajo local.
