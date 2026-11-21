# 1. Overview

## What SolarSentinel is

A space-weather early-warning dashboard. The pitch: detect solar activity (flares, storms) early and show what it means for **satellites**, **India's power grids**, and **aviation routes**, with a 3D globe and live maps.

It has two halves:

- **Frontend** (`frontend/`): a React + Vite single-page app with 3D scenes (Three.js), maps (Leaflet), and charts (Chart.js). Deployed on Vercel at <https://solar-senital.vercel.app/>.
- **Backend** (`backend/`): four small FastAPI services. Three are deployed on Render's free tier and one (the real CNN) isn't deployed yet.

## What's real and what's simulated

Read this before you demo or describe the project to anyone.

| Feature | Real data in | What's actually computed |
|---|---|---|
| X-ray flux / flare class (satellite risk API) | ✅ NOAA GOES X-ray flux (feed URL fixed 2026-10-21; it was returning 404) | Flare class from real flux thresholds |
| Satellite list | ✅ CelesTrak TLEs (refreshed every 2 h, bundled snapshot as fallback) | ~1000 real satellites: well-known ones plus an even sample of each orbit class |
| Satellite position, orbit class, age | ✅ | SGP4 propagation at request time; orbit from orbital elements; age from launch year |
| Satellite risk score | ⚠️ Heuristic | Orbit regime + live X-ray class + live Kp + auroral-zone / SAA pass + age, with a `risk_factors` breakdown. Not validated against real anomaly data |
| Solar wind speed, Bz + Kp index (MagStorm) | ✅ NOAA SWPC, refreshed every 60 s | Real values (feed URL + Kp parser fixed 2026-10-21; before that they were stuck at defaults) |
| Aurora on the Globe Risk page | ✅ NOAA OVATION forecast, every 5 min | Real forecast |
| Dashboard briefing + Solar Wind / Kp / Flare cards | ✅ Live NOAA values | Rule-based status; summary written by AI if `ANTHROPIC_API_KEY` is set |
| Sidebar "Live data" panel | ✅ Each backend's `/health` | Real freshness of every source |
| Grid heatmap (14 Indian grid nodes) | ⚠️ | One of **3 hard-coded tables**, picked by Kp (<5, 5–7, ≥7) |
| Aviation alerts | ⚠️ | Hard-coded text, picked by Kp |
| Storm ETA | ⚠️ | `1,500,000 km ÷ wind speed` = L1→Earth travel time (~1 h). No CME-arrival forecast |
| AI flare prediction — live | ✅ Latest SOHO EIT 195 image | Trained CNN estimates log X-ray flux → flare class. No accuracy benchmark yet |
| AI flare prediction — image upload | ✅ | Same CNN on the uploaded image |
| Flare location on the Sun | ✅ | Brightest region on the disc (OpenCV), only for M/X results. `confidence_score` is null (the regressor has no calibrated confidence) |
| Top bar on every page, Home page, Grid Risk page, Dashboard alerts | ❌ | Static demo values from `frontend/src/utils/dummyData.js` |

Closing these gaps is the main work in [the roadmap](06-known-issues-roadmap.md).

## Glossary

| Term | Meaning |
|---|---|
| **X-ray flux** | Solar X-ray brightness measured by NOAA's GOES satellites, in W/m². Flare classes: A < B (1e-7) < C (1e-6) < M (1e-5) < X (1e-4) |
| **Kp index** | 0–9 scale of global geomagnetic disturbance. ≥5 counts as a storm (G1), 9 is extreme (G5) |
| **Solar wind speed** | Plasma speed measured at the L1 point, usually 300–800 km/s |
| **L1** | A point about 1.5 million km sunward of Earth where monitoring satellites sit |
| **CME** | Coronal mass ejection: a plasma cloud from the Sun that can cause storms 1–3 days later |
| **GIC** | Geomagnetically induced currents. Storm-driven currents in power lines that can damage transformers |
| **SOHO EIT 195** | Live extreme-UV image of the Sun from NASA/ESA's SOHO spacecraft |
| **LEO / GEO** | Low Earth orbit (~400–1200 km) / geostationary orbit (35,786 km) |
| **HelioScar** | The UI name for the satellite-risk feature |
| **MagStorm Shield** | The UI name for the geomagnetic-storm, grid, and aviation feature |

## People

- **Harsh Raj** ([@Harsh28-raj](https://github.com/Harsh28-raj)): author, ML and backend.
