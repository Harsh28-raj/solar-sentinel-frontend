# 7. Contributing & Deployment

## Repository layout

This folder is organized as one project (`frontend/`, `backend/<service>/`, `docs/`). Historically each part was its own GitHub repo, each deployed separately. Until the team decides to move to a single monorepo, **each `backend/<service>/` folder and `frontend/` should stay self-contained**: its own `requirements.txt` / `package.json`, its own `.gitignore`, and an entry point at the folder root (`main.py` / `index.html`).

## Workflow

1. Pull the latest code and branch off the default branch: `feature/<short-name>` or `fix/<short-name>`.
2. Keep changes to one service per PR where possible.
3. Before opening a PR:
   - Frontend: `npm run lint` and `npm run build` pass.
   - Backend: the service starts with `uvicorn main:app` and `/docs` loads.
   - If you changed an endpoint's request or response, update [04-backend-apis.md](04-backend-apis.md) **and** the frontend client in `utils/` in the same PR.
4. Describe what's real and what's simulated in your change. Don't mark simulated data as live.

## Conventions

- **Python:** FastAPI + Pydantic response models; type hints; no bare `except:` (catch specific errors and log them).
- **Frontend:** functional components + hooks. API calls go in `src/utils/*Api.js`. Normalize payloads before they reach components. Use CSS variables from `styles/theme.css`.
- **Naming:** files and folders in kebab-case, React components in PascalCase. No spaces in file names.
- **Secrets:** none today. If you add one, read it from an environment variable, add a placeholder to an `.env.example`, and never commit the real value.
- **Large files:** model weights go through Git LFS (`*.pth` is already tracked in `flare-ai-api/.gitattributes`).

## Deployment

### Backends — Render

| Service | Render URL | Root directory | Build | Start |
|---|---|---|---|---|
| satellite-risk-api | solar-sentinel-1.onrender.com | service folder | `pip install -r requirements.txt` | `uvicorn main:app --host 0.0.0.0 --port $PORT` |
| magstorm-api | solar-sentinel-v2.onrender.com | service folder | same | same |
| flare-ai-api | solar-sentinel-v3.onrender.com | service folder | same | same |

⚠️ After the 2026-10-21 reorg, `megastrom.py` became `magstorm-api/main.py`. If the Render service still uses `uvicorn megastrom:app` with root `Api 2`, update it **before** pushing the new layout.

Free tier: services sleep after ~15 min idle, and the first request takes 30–60 s.

### Frontend — Vercel

- Project root: `frontend/`. Build: `npm run build`. Output: `dist/`.
- Because it's an SPA, deep links like `/magstorm` need a rewrite to `index.html`. If refreshing a sub-page gives a 404, add a `vercel.json` with `{"rewrites":[{"source":"/(.*)","destination":"/"}]}`.

## Keeping these docs alive

- Changed how something works? Update the matching page in the same PR.
- Fixed something on the [roadmap](06-known-issues-roadmap.md)? Remove it from the list.
- Changed the "real vs simulated" status? Update the table in [01-overview.md](01-overview.md).
