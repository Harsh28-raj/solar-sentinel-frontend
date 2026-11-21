# 6. Known Issues & Roadmap

Ordered by impact. Pick from the top unless you've agreed otherwise with the team.

## P0 — Accuracy of claims

| # | Issue | Where | Fix |
|---|---|---|---|
| ~~1~~ | ~~AI prediction is simulated~~ Fixed 2026-11-20: `flare-ai-api` runs the real CNN on the SOHO image / upload | `backend/flare-ai-api/main.py` | Benchmark the CNN against GOES flux on held-out images and publish the number |
| ~~2~~ | ~~Fixed confidence, random localization~~ Fixed 2026-11-20: confidence is null, localization = brightest disc region | same | — |
| ~~3~~ | ~~Satellite data random~~ Fixed 2026-11-20: real TLEs + SGP4, heuristic risk with `risk_factors` | `backend/satellite-risk-api/` | Refresh `tle_snapshot.txt` now and then |
| ~~4~~ | ~~README "15–30 hours"~~ Fixed 2026-11-20: README rewritten to match the code | `README.md` | Optional: real CME-arrival estimate (NASA DONKI) |
| 5 | Top bar shows static demo numbers on every page, next to different live numbers | `components/Topbar.jsx` | Feed it from magstorm live telemetry, or remove the pills |

## P1 — Correctness & consistency

| # | Issue | Where |
|---|---|---|
| 6 | Risk thresholds disagree: backend CRITICAL > 75 / WARNING > 45, frontend high ≥ 70 / medium ≥ 50. Also 4-3-3 vs 3-3-4 "top 10" picks | `processor.py`, `utils/risk.js`, `helioApi.js` |
| 7 | API URLs hard-coded in 5 files (new code uses `utils/spaceWeatherApi.js` + `VITE_*_API_URL`; migrate the rest there); `VITE_API_BASE_URL` used by two places with different defaults; Vite `/api` proxy unused | frontend `utils/`, pages, `vite.config.js` |
| 10 | Earth Threat Center creates new `AbortController`s on each refresh tick and never aborts them, so state can update after unmount | `pages/AnalyticsPage.jsx` |
| 11 | `flare-cnn-engine` has no CORS middleware | `backend/flare-cnn-engine/main.py` |

## P2 — Cleanup

- Remove `console.log` debugging in `MagStormDashboardPage.jsx`.
- Decide whether `/grid-risk` (old page, not in the sidebar) should be deleted.
- Home `EarthScene` loads textures from GitHub; switch it to `assets/textures/earth/`.
- Split the 1000+ line files (`AnalyticsPage`, `MagStormDashboardPage`, `MagStormLoader`) and move inline styles to CSS.
- Replace deprecated `@app.on_event("startup")` with a lifespan handler, and `datetime.utcnow()` with `datetime.now(timezone.utc)`.
- `allow_origins=["*"]` together with `allow_credentials=True` is invalid for browsers. Drop credentials.
- Pin dependency versions in every `requirements.txt`. `satellite-risk-api/Procfile` is empty, so either fill it or delete it.
- Frontend README still says "no external APIs" and "procedural Earth, no textures". Both are outdated.
- Review `archive/` (unused images, old venv, duplicates) and delete it.
- Typos: `HelioScar` in the sidebar, the `solar-senital` repo name.

## P3 — Nice to have

- Tests: at least one smoke test per backend endpoint, plus a frontend build check in CI.
- Wake all Render services from a landing page (ping `/health`) to hide cold starts.
- Real proton flux instead of the constant `0.1`.
