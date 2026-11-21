# 5. Frontend Guide

React 19 + Vite 8, plain CSS (no Tailwind), React Router 7.

| Library | Used for |
|---|---|
| `three`, `@react-three/fiber`, `@react-three/drei`, `@react-three/postprocessing` | 3D Earth, Sun, satellites |
| `leaflet`, `react-leaflet` | Grid maps |
| `chart.js`, `react-chartjs-2` | Charts |
| `framer-motion` | Page transitions, animations |
| `axios` | HTTP |
| `lucide-react` | Icons |

## Folder map

```text
frontend/src/
├── main.jsx                 # mounts <App/> inside BrowserRouter; imports global CSS
├── App.jsx                  # routes (pages are lazy-loaded) + the two context providers
├── pages/                   # one file per route (see table below)
├── components/
│   ├── Sidebar.jsx          # left nav (edit `links` to add a page) + DataStatusPanel
│   ├── DataStatusPanel.jsx  # sidebar "Live data" freshness panel
│   ├── BriefingCard.jsx     # Dashboard space-weather briefing
│   ├── Topbar.jsx           # page header + status pills (⚠ static demo values)
│   ├── PageTransition.jsx   # framer-motion wrapper every page uses
│   ├── RiskBadge.jsx        # low/medium/high pill
│   ├── AIPredictionPanel.jsx# health check, live predict, image upload → SolarPredictionContext
│   ├── EarthScene.jsx       # Home globe (raw Three.js, textures from GitHub CDN)
│   ├── GlobeRiskScene.jsx   # Globe Risk 3D scene (local textures)
│   ├── SolarSystemScene.jsx # Sun + EarthWithSatellites
│   ├── Sun.jsx              # Sun visuals react to the AI prediction
│   ├── EarthWithSatellites.jsx
│   ├── SatelliteDetails.jsx # click-a-satellite side panel
│   ├── GridRiskMap.jsx      # Leaflet map for the old /grid-risk page
│   ├── Charts.jsx           # Chart.js registration + wrappers
│   └── MagStormLoader.jsx   # boot animation on /magstorm
├── context/
│   ├── SolarPredictionContext.jsx  # latest AI prediction + backend health
│   ├── MagStormContext.jsx         # 'live' | 'simulation' mode
│   └── DataStatusContext.jsx       # polls every backend's /health once a minute
├── utils/
│   ├── helioApi.js          # satellite-risk client + normalizeSatellite()
│   ├── spaceWeatherApi.js   # service URLs (VITE_*_API_URL), /health, aurora, briefing
│   ├── solarPredictionApi.js# flare-ai client
│   ├── risk.js              # score → level, level → color
│   ├── dummyData.js         # static demo data (Topbar, Home, Grid Risk, alerts)
│   └── motion.js            # animation presets
├── styles/                  # theme.css (design tokens), layout.css, per-page CSS
└── assets/textures/         # earth/ (day, night, clouds, normal, specular), sun/ (surface, glow)
```

## Pages

| Route | File | What it shows | Data |
|---|---|---|---|
| `/` | `HomePage.jsx` | Hero + interactive 3D Earth with orbiting satellites | `dummyData` |
| `/dashboard` | `DashboardPage.jsx` | Briefing, live wind/Kp/flare cards, satellite risk bars, AI prediction panel | magstorm, satellite-risk, flare-ai, demo alerts |
| `/satellites` | `SatelliteRiskPage.jsx` | Searchable/sortable risk table + chart (search debounced 260 ms) | satellite-risk |
| `/solar-system` | `SolarSystemPage.jsx` | Sun-centred 3D scene driven by the latest prediction | flare-ai (via context) |
| `/globe-risk` | `GlobeRiskPage.jsx` | 3D globe, 30 random satellites from the API, click to inspect, aurora overlay (toggle) | satellite-risk, magstorm |
| `/magstorm` | `MagStormDashboardPage.jsx` | Storm class, ETA countdown, actions, aviation; live/sim toggle; polls every 30 s | magstorm |
| `/grid-heatmap` | `GridRiskMapPage.jsx` | Leaflet map of the 14 Indian grid nodes; polls every 30 s | magstorm |
| `/analytics` | `AnalyticsPage.jsx` | "Earth Threat Center": combines all three backends, refreshes every 60 s | all three |
| `/grid-risk` | `GridRiskPage.jsx` | Older global map (not in sidebar) | `dummyData` |

Unknown routes redirect to `/`.

## Data flow patterns

- **Satellites:** API JSON → `normalizeSatellite()` in `helioApi.js`. It accepts many key spellings (`risk_score` / `riskScore` / `risk`…) and returns one consistent shape: `{ id, name, orbit, ageYears, riskScore, level, latitude, longitude, altitudeKm, … }`. Always go through it.
- **Risk level in the UI** comes from `risk.js`: score ≥ 70 → `high`, ≥ 50 → `medium`, else `low`. This **doesn't match** the backend's 75/45 thresholds. See [known issues](06-known-issues-roadmap.md).
- **AI prediction:** `AIPredictionPanel` → `SolarPredictionContext.runLivePrediction / runManualPrediction` → `solarPredictionApi.js`. The result is stored in context, so any page can read `useSolarPrediction().prediction`.
- **MagStorm mode:** `useMagStormMode()` returns `{ mode, setMode }`. Both MagStorm pages refetch when it changes.
- **Polling pages** use `setInterval` + `AbortController`, and clean up in the effect's return.

## Styling

- Design tokens (colors, glass, shadows, `--risk-high/med/low`, `--neonA/B/C`) are in `styles/theme.css`. Use the variables, not raw hex.
- Three.js can't read CSS variables. For 3D materials use `riskColorThree(level)` from `risk.js`.
- Common classes: `glass`, `neon-border`, `container`, `split`, `main`, `subtle`, `pill`.
- Many big pages use inline styles heavily. New code should prefer a CSS file in `styles/`.

## How to add a page

1. Create `src/pages/MyPage.jsx`. Wrap it in `<PageTransition>` and include `<Sidebar/>` + `<Topbar title=… subtitle=…/>` like the other pages.
2. Add a lazy import and a `<Route>` in `App.jsx`.
3. Add an entry to `links` in `components/Sidebar.jsx`.
4. Put API calls in a `utils/*Api.js` file, not inline in the page.
