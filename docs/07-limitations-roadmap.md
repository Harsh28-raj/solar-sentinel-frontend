# 7. Limitations & Roadmap

## Known limitations

| Area | Limitation | Impact |
|---|---|---|
| AI flare model | Right on average (≈ 4× error) but doesn't track individual flares; it missed an M2.4 in validation | Shown as *experimental*, always next to NOAA's measured class |
| Forecasting | The system shows current conditions. "ETA" is L1 → Earth travel time (~1 h), not a CME forecast | Don't present it as a multi-day forecast |
| Grid & aviation | Fixed tables selected by Kp, not physical models of induced currents | Illustrative impact, labelled rule-based |
| Satellite risk | Heuristic weights, not fitted to real anomaly data | Each score shows its factors |
| TLE data | Render can't reach CelesTrak, so positions use a bundled snapshot | Accurate to a few km per day of snapshot age. Refresh weekly |
| Hosting | Render free plan sleeps after 15 min idle | First load after idle takes 30–60 s (use the keep-alive script around demos) |
| Bundle size | Three.js chunks are over 500 kB | Slower first load on mobile |
| Code health | Some pages are over 1,000 lines with heavy inline styles; 12 lint warnings (hooks) | Harder to maintain |

## Roadmap

### Done (Nov 2026)
- **Storm Replay** of three real historic storms through the same rules as live data.
- **NOAA 3-day Kp forecast** and observed week on the Mission Science page.
- **Public / Operator views**, in-page **alerts** with browser notifications, **Sentinel assistant** with guardrails.
- Speed: WebP textures, lazy 3D, per-source loading, cached snapshot, prefetching; backend caching (optional Redis) and gzip.

### Next
- Push notifications when the site is closed (service worker + push server).
- Voice narration of replay milestones.

### Later
- **AI track record:** store each live AI estimate with NOAA's measurement, and show running accuracy.
- **Alerts:** email or Telegram notifications when Kp ≥ 5 or a flare of M-class or above occurs.
- Retrain the CNN on SDO AIA 94/131 Å with time-aligned GOES labels, and report precision and recall per class.
- Automated weekly TLE snapshot refresh (scheduled CI job).

### Engineering
- Split the largest pages (`MagStormDashboardPage`, `AnalyticsPage`, `SolarFlareImpactPage`, `DashboardPage`) into components and move inline styles to CSS.
- Code-split Three.js scenes to cut the initial bundle.
- Add CI: lint + build on every pull request, plus a smoke test against the APIs.
- Unify frontend risk thresholds (`utils/risk.js`: 70/50) with the backend's (75/45).
