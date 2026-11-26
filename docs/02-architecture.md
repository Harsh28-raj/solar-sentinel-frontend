# 2. Architecture

## System

```mermaid
flowchart LR
    subgraph Browser
        SPA["React SPA"]
    end
    subgraph Vercel
        STATIC["Static build (dist/)"]
        VOICE["api/voice.js → server/voiceHandler.js"]
    end
    subgraph Render["Render (solar-sentinel-backend)"]
        FL["Flare AI<br/>solar-sentinel-backend"]
        MS["MagStorm<br/>solar-sentinel-backend-1"]
        SR["Satellite Risk<br/>solar-sentinel-backend-2"]
    end
    EL["ElevenLabs"]

    STATIC --> SPA
    SPA -->|HTTPS + CORS| FL & MS & SR
    SPA -->|/api/voice same origin| VOICE
    VOICE --> MS
    VOICE --> EL
```

- The three APIs are public and CORS-enabled, so the browser calls them directly. Base URLs come from `src/config/api.js`.
- `/api/voice` runs on the server (a Vercel function in production, Vite middleware in development) because it holds the ElevenLabs key.
- There is no database and no login. All state is fetched live or held in React context.

## Backend endpoints used

| API | Endpoint | Client |
|---|---|---|
| Flare AI | `POST /api/v1/ai/predict-live` | `utils/solarPredictionApi.js` |
| | `POST /api/v1/ai/flare-prediction` | `utils/solarPredictionApi.js` |
| | `GET /health` | `utils/solarPredictionApi.js` |
| MagStorm | `GET /api/v1/infrastructure/impact?mode=` | `utils/solarPredictionApi.js`, MagStorm and Grid pages, voice proxy |
| Satellite Risk | `GET /api/helio-risk` | `utils/helioApi.js` |
| | `GET /api/search?name=` | `utils/helioApi.js` |

Full request and response reference: [backend docs/API.md](https://github.com/Harsh28-raj/solar-sentinel-backend/blob/main/docs/API.md).

## Page × data source

| Route | Flare AI | MagStorm | Satellite | Via |
|---|:-:|:-:|:-:|---|
| `/` Home | ● | ● | ● | `TelemetryContext` |
| `/dashboard` | ● | ● | ● | `TelemetryContext`, `SolarPredictionContext`, `helioApi` |
| `/satellites` | | | ● | `helioApi` |
| `/solar-system` | ● | | | `SolarPredictionContext` |
| `/globe-risk` | | | ● | `helioApi` |
| `/magstorm` | | ● | | direct, polls every 30 s |
| `/grid-heatmap` | | ● | | direct, polls every 30 s |
| `/flare-impact` | ● | ● | ● | `solarPredictionApi`, `helioApi` |
| `/analytics` | ● | ● | ● | direct, auto-refresh |
| `/today` | | ● | ● | `TelemetryContext`, briefing, `AlertsContext` |
| `/science` | ● | ● | ● | `TelemetryContext`, briefing, NOAA Kp forecast + mag field (browser) |
| `/replay` | | ● | | `ReplayContext` → `/api/v1/replay/*` |

The top bar on every page reads live values from `TelemetryContext`.

## State management

| Context | Holds | Notes |
|---|---|---|
| `TelemetryContext` | Latest flare, MagStorm and satellite payloads, plus derived fields (wind, Kp, flare class, ETA) | Fetches all three on mount and every 60 s. A failure in one API doesn't block the others |
| `SolarPredictionContext` | The current AI prediction, its source (live or upload), backend health | "Predict Live" caches one result per 15-minute window in `localStorage`, matching SDO's image cadence |
| `MagStormContext` | `live` or `simulation` mode | Shared by MagStorm, Grid Heatmap and the voice alarm |
| `VoiceContext` | Voice on/off, playback state | See [06-voice-elevenlabs.md](06-voice-elevenlabs.md) |
| `ReplayContext` | Active Storm Replay, current frame, playback | While active, its frame replaces live data in `TelemetryContext`, MagStorm and Grid Heatmap; a REPLAY banner shows on every page |
| `AlertsContext` | Alert feed, toasts, preferences | Raises one alert per condition and level from live data or the replay frame |
| `ViewModeContext` | `public` or `operator` | Chooses sidebar links and how much detail pages show; stored in the browser |

## Resilience

- **Cold starts:** Render's free plan sleeps idle services, so the first call can take up to 60 s. Pages show loading states, and `TelemetryContext` reports which API is offline.
- **Speed:** each API updates the UI as soon as it answers; the last good readings are cached in the browser for an instant first paint; page code is prefetched when the browser is idle; textures are WebP.
- **Partial failure:** every page renders with whatever APIs answered. Errors are shown, not hidden behind fake values.
- **Deep links:** `vercel.json` rewrites every non-`/api/` path to `index.html`, so refreshing `/magstorm` works.
