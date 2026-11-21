# 3. Local Setup

## Prerequisites

| Tool | Version | Why |
|---|---|---|
| Node.js | 18+ (20/22 LTS recommended) | Frontend |
| Python | **3.10 or 3.11** | Backends. `flare-cnn-engine` pins `torch==2.2.1`, which has no wheels for Python 3.12+ |
| Git LFS | any | Only needed for real model weights from GitHub (see below) |

On Windows, if your default `python` is newer, use the launcher: `py -3.11 -m venv .venv`.

## Environment variables

**Everything runs without any.** Every data source (NOAA, NASA SOHO, CelesTrak) is public. All variables below are optional.

**Backend (`magstorm-api`):**

| Variable | Effect when set |
|---|---|
| `ANTHROPIC_API_KEY` | The Dashboard briefing's summary is written by Claude (`claude-opus-5-5`). Without it, a rule-based template summary is used, which is still built from live data. The briefing is cached for an hour, so this costs about one short AI call per hour. Set it as a secret in Render, never in the frontend |

**Frontend (new code reads these; see `src/utils/spaceWeatherApi.js`):**

| Variable | Default |
|---|---|
| `VITE_SATELLITE_API_URL` | `https://solar-sentinel-1.onrender.com` |
| `VITE_MAGSTORM_API_URL` | `https://solar-sentinel-v2.onrender.com` |
| `VITE_FLARE_API_URL` | `https://solar-sentinel-v3.onrender.com` |

Older code still uses `VITE_API_BASE_URL`. Know this before you set it:

- `src/utils/helioApi.js` uses it for the **satellite-risk** API (default `solar-sentinel-1`).
- `vite.config.js` uses it for a dev proxy aimed at **magstorm** (default `solar-sentinel-v2`). Nothing actually uses that proxy.
- The other API URLs are hard-coded in `solarPredictionApi.js`, `AnalyticsPage.jsx`, `MagStormDashboardPage.jsx`, and `GridRiskMapPage.jsx`.

So by default the local frontend talks to the **deployed Render backends**. For the status bar, aurora, and briefing, set the `VITE_*_API_URL` variables in `frontend/.env.local`. For older pages, edit the hard-coded URL in the file you're working on. Moving those to `spaceWeatherApi.js` is on the [roadmap](06-known-issues-roadmap.md).

## Run the frontend

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
npm run build      # production build into dist/
npm run lint
```

## Run a backend

Each service is self-contained. Use a separate venv per service, because their dependencies differ (torch is huge).

```bash
cd backend/magstorm-api          # or satellite-risk-api / flare-ai-api / flare-cnn-engine
python -m venv .venv
.venv\Scripts\activate           # Windows   (macOS/Linux: source .venv/bin/activate)
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

Then open <http://localhost:8000/docs> for Swagger.

To run several services at once, give each its own port (8000, 8001, 8002…).

### Model weights

- `backend/flare-cnn-engine/solar_sentinel_cnn.pth` is the **real 34 MB weights file**.
- `backend/flare-ai-api/solar_sentinel_cnn.pth` is a 133-byte **Git LFS pointer**, not the weights. Run `git lfs pull` in a clone of that repo to get the real file. The current `flare-ai-api` code doesn't load it anyway.

## Quick smoke test

```bash
curl http://localhost:8000/health                                   # flare-ai-api / flare-cnn-engine
curl "http://localhost:8000/api/v1/infrastructure/impact?mode=simulation"   # magstorm-api
curl http://localhost:8000/api/helio-risk                           # satellite-risk-api
curl -F "file=@sun.jpg" http://localhost:8000/api/v1/ai/flare-prediction   # flare upload
```

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| Frontend shows a network error for ~1 minute, then works | Render cold start. Wait, or hit `/health` first to wake it |
| `pip install` fails on torch | Wrong Python version. Use 3.10/3.11 |
| CNN engine prints "weights not found" | Run it from inside `backend/flare-cnn-engine/` (path is relative) |
| Browser CORS error calling `flare-cnn-engine` | That service has no CORS middleware yet |
| Earth textures missing on Home page | Home loads textures from GitHub at runtime and needs internet |
