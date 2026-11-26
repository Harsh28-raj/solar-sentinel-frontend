<p align="center"><img src="docs/banner.svg" alt="SolarSentinel" width="100%"></p>

# SolarSentinel: Space Weather Intelligence

SolarSentinel is a real-time space-weather command center. It tracks solar flares, geomagnetic storms and satellite risk from live NASA and NOAA data, and translates them into impact on **satellites**, **India's power grid** and **aviation routes**. A PyTorch CNN estimates flare activity from solar images, and ElevenLabs gives spoken briefings and storm alarms.

This repository is the **frontend** (React + Vite, deployed on Vercel). The APIs live in [solar-sentinel-backend](https://github.com/Harsh28-raj/solar-sentinel-backend).

## Features

| Module | Route | What it does |
|---|---|---|
| Home | `/` | 3D Earth with live solar wind, Kp, flare class and storm ETA |
| Space Weather Today *(Public)* | `/today` | Plain-language status, Kp gauge, active alerts, and what it means for flights, GPS, power, satellites and aurora |
| How It Works / Mission Science | `/science` | Animated Sun–L1–Earth scene and every calculation with live values (equations in Operator view), NOAA 3-day Kp forecast |
| Storm Replay | `/replay` | Real archived storms (1989, 2003, 2024) replayed hour by hour through the live rules, with charts and milestones |
| Dashboard | `/dashboard` | Live status cards, spoken briefing, satellite risk leaderboard, AI flare prediction |
| HelioStar | `/satellites` | ~875 real satellites with live positions; search, filter and an explainable risk score |
| Solar System | `/solar-system` | 3D Sun–Earth scene driven by the latest AI flare estimate |
| Globe Risk | `/globe-risk` | 3D globe of satellites colored by risk; click one for details |
| MagStorm Shield | `/magstorm` | Geomagnetic storm level, L1 → Earth ETA, grid actions, aviation advisories; live/simulation toggle |
| Grid Heatmap | `/grid-heatmap` | Map of 14 Indian grid nodes colored by storm risk |
| Flare Impact | `/flare-impact` | AI estimate vs NOAA measured flare, location on the solar disc, combined impact |
| Earth Threat Center | `/analytics` | One view combining all three backends |
| Voice | every page | ElevenLabs spoken briefing and storm-change alarms |
| Sentinel assistant | every page | Chatbot (Groq) that answers from live data, with prompt-injection guardrails |
| Alerts | every page | Toasts, bell feed and optional browser notifications for G1+ storms, M/X flares, S1+ radiation storms, critical satellites |
| Public / Operator views | sidebar | Switch between plain-language pages and the full operator toolset |

## Architecture

```mermaid
flowchart LR
    subgraph Vercel
        SPA["React SPA"]
        VOICE["/api/voice<br/>serverless function"]
    end
    subgraph Render
        FL["Flare AI API"]
        MS["MagStorm API"]
        SR["Satellite Risk API"]
    end
    EL["ElevenLabs TTS"]

    SPA --> FL & MS & SR
    SPA --> VOICE
    VOICE --> MS
    VOICE --> EL
```

The browser calls the three APIs directly. Only the voice feature goes through a server function, so the ElevenLabs key never reaches the browser. See [docs/02-architecture.md](docs/02-architecture.md).

## Quick start

Requires **Node.js 20+**.

```bash
git clone https://github.com/Harsh28-raj/solar-sentinel-frontend.git
cd solar-sentinel-frontend
npm ci
cp .env.example .env.local      # optional: add ELEVENLABS_API_KEY for voice
npm run dev                     # http://localhost:5173
```

With no configuration, the app uses the production APIs.

| Command | Purpose |
|---|---|
| `npm run dev` | Development server with hot reload (also serves `/api/voice`) |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | ESLint |

## Configuration

| Variable | Where it's used | Default |
|---|---|---|
| `VITE_FLARE_API_URL` | browser | `https://solar-sentinel-backend.onrender.com` |
| `VITE_MAGSTORM_API_URL` | browser | `https://solar-sentinel-backend-1.onrender.com` |
| `VITE_SATELLITE_API_URL` | browser | `https://solar-sentinel-backend-2.onrender.com` |
| `ELEVENLABS_API_KEY` | server only | none (voice falls back to alarm tones) |
| `MAGSTORM_API_URL` | server only | `https://solar-sentinel-backend-1.onrender.com` |
| `GROQ_API_KEY` | server only | none (assistant shows Offline) |

`VITE_*` values are baked into the bundle at build time, so redeploy after changing them. **Never** give a secret a `VITE_` prefix.

## Project structure

```text
├── api/voice.js              # Vercel serverless entry for /api/voice
├── server/voiceHandler.js    # ElevenLabs proxy logic (shared by Vercel and the Vite dev server)
├── src/
│   ├── config/api.js         # backend base URLs (single source of truth)
│   ├── context/              # app-wide state: telemetry, AI prediction, MagStorm mode, voice
│   ├── utils/                # API clients and helpers
│   ├── pages/                # one component per route
│   ├── components/           # shared UI, 3D scenes, maps
│   ├── styles/               # theme tokens and per-page CSS
│   └── assets/textures/      # Earth and Sun textures
├── docs/                     # project documentation
├── vercel.json               # SPA rewrites
└── vite.config.js
```

## Documentation

| # | Document | Read it when you… |
|---|---|---|
| 1 | [Overview](docs/01-overview.md) | are new: what it does, what's live and what's rule-based |
| 2 | [Architecture](docs/02-architecture.md) | need the data flow and which page uses which API |
| 3 | [Local setup](docs/03-local-setup.md) | want to run or debug it on your machine |
| 4 | [Frontend guide](docs/04-frontend-guide.md) | are working on a page, component or API client |
| 5 | [Deployment](docs/05-deployment.md) | deploy to Vercel or change environment variables |
| 6 | [Voice (ElevenLabs)](docs/06-voice-elevenlabs.md) | work on the spoken briefing or alarms |
| 7 | [Limitations & roadmap](docs/07-limitations-roadmap.md) | pick the next task or prepare a demo |
| 8 | [Sentinel assistant](docs/08-chatbot.md) | work on the chatbot, its guardrails or prompt |
| – | [Contributing](CONTRIBUTING.md) | are about to open a pull request |

Backend API reference: [solar-sentinel-backend/docs/API.md](https://github.com/Harsh28-raj/solar-sentinel-backend/blob/main/docs/API.md).

## Tech stack

React 19 · Vite 8 · React Router 7 · Three.js / React Three Fiber · Leaflet + OpenStreetMap · Chart.js · Framer Motion · Axios · ElevenLabs TTS · Vercel

## Data sources

NASA SDO (solar images) · NOAA SWPC (solar wind, Bz, Kp, X-ray, protons, aurora) · CelesTrak (satellite orbits) · OpenStreetMap (map tiles)

## Team

- **Akshat Sharma** ([@akshat23yash15-creator](https://github.com/akshat23yash15-creator)): frontend, voice
- **Harsh Raj** ([@Harsh28-raj](https://github.com/Harsh28-raj)): backend, ML, integration
