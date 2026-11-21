# 2. Architecture

## Big picture

```mermaid
flowchart LR
    subgraph Browser["Frontend — React/Vite (Vercel)"]
        UI[Pages + 3D scenes]
    end

    subgraph Render["Backends — FastAPI (Render free tier)"]
        S1["satellite-risk-api<br/>solar-sentinel-1"]
        S2["magstorm-api<br/>solar-sentinel-v2"]
        S3["flare-ai-api<br/>solar-sentinel-v3"]
    end

    CNN["flare-cnn-engine<br/>(real PyTorch CNN — not deployed)"]

    subgraph Public["Public data sources (no keys)"]
        GOES[NOAA GOES X-ray flux]
        SWPC[NOAA SWPC plasma + Kp]
        CT[CelesTrak TLE list]
        SOHO[NASA SOHO EIT 195 image]
    end

    UI -->|/api/helio-risk, /api/search| S1
    UI -->|/api/v1/infrastructure/impact| S2
    UI -->|/api/v1/ai/predict-live, /flare-prediction, /health| S3

    S1 --> GOES
    S1 --> CT
    S2 -->|polls every 60 s| SWPC
    S3 -->|fetched, then ignored| SOHO
    CNN -.->|should replace S3's fake logic| S3
```

## Services

| Folder | Deployed at | Entry | Purpose |
|---|---|---|---|
| `frontend/` | <https://solar-senital.vercel.app/> | `src/main.jsx` | Dashboard UI |
| `backend/satellite-risk-api/` | <https://solar-sentinel-1.onrender.com> | `main.py` (+ `fetcher.py`, `processor.py`) | Satellite list with risk scores, search |
| `backend/magstorm-api/` | <https://solar-sentinel-v2.onrender.com> | `main.py` | Kp/solar wind → storm class, grid heatmap, aviation alerts |
| `backend/flare-ai-api/` | <https://solar-sentinel-v3.onrender.com> | `main.py` | Flare "prediction" endpoints used by the UI (currently simulated) |
| `backend/flare-cnn-engine/` | — | `main.py` + `solar_sentinel_cnn.pth` | Real CNN inference: image → log X-ray flux |

Each service has Swagger docs at `<url>/docs`.

> **Note:** the folder names are new (reorganized 2026-10-21). On GitHub these were separate repos: `solar-senital`, `solar-sentinel`, `solar-sentinel-v2` (MagStorm lived in `Api 2/megastrom.py`), and `solar-sentinel-v3`. The Render mapping for v2 is inferred from the frontend's calls. Confirm it in the Render dashboard.

## Which page talks to which service

| Route | Page | satellite-risk | magstorm | flare-ai | Static demo data |
|---|---|:-:|:-:|:-:|:-:|
| `/` | Home | | | | ✅ |
| `/dashboard` | Operations Dashboard | ✅ | ✅ briefing | ✅ | ✅ alerts |
| `/satellites` | HelioScar — Satellite Risk | ✅ | | | |
| `/solar-system` | Solar System View | | | ✅ | |
| `/globe-risk` | Globe Risk View | ✅ | ✅ aurora | | |
| `/magstorm` | MagStorm Shield | | ✅ | | |
| `/grid-heatmap` | Grid Heatmap | | ✅ | | |
| `/analytics` | Earth Threat Center | ✅ | ✅ | ✅ | |
| `/grid-risk` | Old grid map (not in sidebar) | | | | ✅ |

The top bar on every page shows static demo values.

## Design decisions worth knowing

- **No database.** Everything is computed per request or kept in process memory (the MagStorm cache, the satellite list). A restart loses it, which is fine for now.
- **No auth, open CORS (`*`).** All endpoints are public and read-only.
- **Render free tier sleeps.** The first request after ~15 min idle takes 30–60 s per service. The Earth Threat Center page waits on all three.
- **Shared frontend state** lives in two React contexts:
  - `SolarPredictionContext` holds the latest AI prediction. A prediction run on the Dashboard also drives the Sun visuals on `/solar-system`.
  - `MagStormContext` holds `live` / `simulation` mode. Toggling it on `/magstorm` also affects `/grid-heatmap`.
