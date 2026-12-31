[Read this page in English](README.en.md)

# career-hub

Una aplicación web para escribir tu trayectoria una sola vez y elegir qué mostrar para cada puesto.

![De un solo perfil salen versiones para cada puesto, una lista de cambios para LinkedIn y un archivo de datos para otros programas.](docs/images/one-profile.es.svg)

## La idea en un minuto

Terminas un proyecto y quieres que aparezca en tu currículum y en LinkedIn. Tienes varios documentos, cada uno con fechas y textos algo distintos. No sabes cuál está al día.

Con career-hub lo haces así:

1. **✏️ Anota.** Escribes el proyecto en una sola aplicación.
2. **🎯 Elige.** Marcas qué se muestra en la versión de cada puesto.
3. **📤 Publica.** La aplicación compara con la vez anterior.
4. **📋 Copia.** Recibes los textos que cambiaron para pegarlos en LinkedIn.

## Palabras que vas a encontrar

| Palabra | Qué significa |
| --- | --- |
| Perfil | Tu experiencia, proyectos, estudios, certificaciones y habilidades. |
| Base de datos | El lugar donde la aplicación guarda el perfil. |
| Publicar | Guardar una versión cerrada del perfil para usarla fuera de la aplicación. |
| Terminal | La ventana donde se dan órdenes escritas. |

## Inicio rápido

Necesitas [`uv`](https://docs.astral.sh/uv/), que instala Python 3.12, y [Node.js](https://nodejs.org/) 20 o superior. Escribe en una terminal, dentro de la carpeta del proyecto:

```bash
uv sync --directory backend --python 3.12 --extra dev
npm --prefix frontend install
uv run --directory backend alembic upgrade head
uv run --directory backend python scripts/seed.py
uv run --directory backend uvicorn app.main:app --host 127.0.0.1 --port 8000
```

La cuarta orden carga datos de ejemplo y responde:

```text
Seed completado de forma idempotente: {'experiences': 3, 'achievements': 8, 'projects': 2, 'education': 1, 'certifications': 2, 'skills': 12, 'views': 2}
```

La última deja el programa funcionando. Abre una segunda terminal:

```bash
npm --prefix frontend run dev
```

Después abre `http://localhost:5173` en el navegador. Sin configurar GitHub, publicar solo escribe los archivos en tu computador.

## Un paso más: qué pasa por dentro

![Editas en la aplicación, el perfil se guarda en una base de datos y al publicar llega a career-orchestrator.](docs/images/how-it-works.es.svg)

Al publicar, el perfil va al repositorio privado `career-orchestrator`, que lo lleva a otros programas. La aplicación también puede mostrar las ofertas que junta `job-hunter` y los currículums que crea `cv-generator`, si le das acceso. Se puede publicar en internet para usarla en el celular, con acceso solo para tu cuenta de Google.

## Para profundizar

Estos documentos están en inglés.

| Si quieres | Lee |
| --- | --- |
| Instalar, configurar y ver la arquitectura | [Referencia](docs/reference.md) |
| Usarla en el celular | [Puesta en internet](docs/cloud-setup.md) |
| Entender el código | [Cómo funciona](docs/how-it-works.md) |
| Saber cómo se ve y se comporta | [Diseño](DESIGN.md) |

## Contribuir

El proyecto sigue [SVN11X/standards](https://github.com/SVN11X/standards). Antes de cambiar algo, lee [las reglas](AGENTS.md).

## Licencia

El proyecto usa la licencia [MIT](LICENSE), que permite usarlo y modificarlo.
