# 4. Frontend Guide

## Stack

| Library | Purpose |
|---|---|
| React 19, React Router 7 | UI and routing (pages lazy-loaded) |
| Vite 8 | Dev server and build |
| `three`, `@react-three/fiber`, `@react-three/drei`, `@react-three/postprocessing` | 3D Earth, Sun and satellites |
| `leaflet`, `react-leaflet` | Grid maps (OpenStreetMap tiles, no key) |
| `chart.js`, `react-chartjs-2` | Charts |
| `framer-motion` | Page transitions |
| `axios` | HTTP |
| `lucide-react` | Icons |

## Source layout

```text
src/
├── main.jsx                  # entry: BrowserRouter, global CSS
├── App.jsx                   # providers + routes
├── config/
│   └── api.js                # FLARE_API_URL, MAGSTORM_API_URL, SATELLITE_API_URL
├── context/
│   ├── TelemetryContext.jsx  # polls all three APIs every 60 s
│   ├── SolarPredictionContext.jsx
│   ├── MagStormContext.jsx   # live | simulation
│   └── VoiceContext.jsx
├── utils/
│   ├── solarPredictionApi.js # flare AI + MagStorm impact client, payload normalization
│   ├── helioApi.js           # satellite client, normalizeSatellite()
│   ├── voiceApi.js           # /api/voice client
│   ├── risk.js               # score → level → color
│   ├── alarmSounds.js        # Web Audio alarm tones (voice fallback)
│   └── motion.js             # animation presets
├── pages/                    # one component per route
├── components/
│   ├── Sidebar.jsx, Topbar.jsx, PageTransition.jsx
│   ├── AIPredictionPanel.jsx # Predict Live / upload, AI vs NOAA cards
│   ├── BriefingCard.jsx      # spoken briefing
│   ├── StormVoiceAlert.jsx   # global voice-alert toggle and alarms
│   ├── EarthScene.jsx, GlobeRiskScene.jsx, EarthWithSatellites.jsx, SolarSystemScene.jsx, Sun.jsx
│   ├── GridImpactMap.jsx, SolarDiskViewer.jsx, SatelliteDetails.jsx
│   └── Charts.jsx, RiskBadge.jsx, MagStormLoader.jsx
├── styles/                   # theme.css (tokens) + per-feature CSS
└── assets/textures/
    ├── earth/                # day, night, clouds, normal, specular
    └── sun/                  # surface, glow
```

## Data flow rules

1. **Base URLs come from `config/api.js` only.** Never hard-code a Render URL in a component.
2. **API calls live in `utils/*Api.js`** and return normalized objects. Pages don't parse raw backend JSON.
   - Satellites: always go through `normalizeSatellite()`. It returns `{ id, name, orbit, ageYears, riskScore, level, latitude, longitude, altitudeKm, … }`.
   - Flare predictions: `solarPredictionApi.js` maps `risk_level` (CRITICAL → HIGH for styling) and exposes `imageSource`, `imageTime`, `measuredFlareClass`, `measuredFlux` and `measuredTime`.
3. **Shared live data comes from context.** Use `useTelemetry()` rather than fetching the same endpoint again.
4. **Polling** uses `setInterval` + `AbortController`, and both are cleaned up in the effect's return.
5. **Honest display:** when an API fails, show the error or "Unavailable". Never fall back to invented numbers. Label the AI estimate *experimental*, and show NOAA's measured class next to it when available.

## Styling

- Design tokens (colors, glass, glow, `--risk-high/med/low`) are in `styles/theme.css`. Use variables, not raw hex.
- Three.js can't read CSS variables. Use `riskColorThree(level)` from `utils/risk.js` for materials.
- Common classes: `glass`, `neon-border`, `container`, `main`, `subtle`, `pill`.
- Prefer a CSS file in `styles/` over large inline style objects in new code.

## Adding a page

1. Create `src/pages/MyPage.jsx`, wrapped in `<PageTransition>` with `<Sidebar />` and `<Topbar title subtitle />` like the existing pages.
2. Add a `lazy()` import and a `<Route>` in `App.jsx`.
3. Add the link to `links` in `components/Sidebar.jsx`.
4. Put any new API client in `utils/`, using a base URL from `config/api.js`.

## Adding a backend field

1. The backend adds the field and documents it in its `docs/API.md` (fields are only ever added, so old clients keep working).
2. Map it in the matching `utils/*Api.js` normalizer.
3. Render it, with a sensible fallback when it's `null`.
