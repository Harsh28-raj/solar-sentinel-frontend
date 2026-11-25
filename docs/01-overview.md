# 1. Overview

## Problem

Solar flares and geomagnetic storms disrupt satellites, GPS, HF radio and power grids. The raw data is public (NASA, NOAA), but it is spread across dozens of feeds and expressed in physics units such as W/m², Kp and pfu. Grid operators, airline dispatchers and satellite operators need it translated into "what does this mean for *my* asset, right now?"

## What SolarSentinel does

1. **Collects** live space-weather data: solar images, X-ray flux, solar wind, Kp, proton flux, aurora forecast and satellite orbits.
2. **Estimates** flare activity from the latest solar image with a CNN, and shows it next to NOAA's measured value.
3. **Translates** conditions into impact: per-satellite risk scores, grid alert levels for 14 Indian nodes, aviation route advisories and a plain-language briefing.
4. **Alerts** with ElevenLabs voice when the storm level changes.

## What's live, what's rule-based

Be precise about this in any demo or write-up.

| Feature | Status | Source / method |
|---|---|---|
| Solar wind speed, Bz, Kp | **Live** | NOAA SWPC, polled every 60 s |
| X-ray flux / measured flare class | **Live** | NOAA GOES 0.1–0.8 nm |
| Proton flux / S-scale | **Live** | NOAA GOES ≥10 MeV |
| Aurora forecast | **Live** | NOAA OVATION |
| Satellite positions | **Live computation** | SGP4 on real CelesTrak TLEs (snapshot, refreshed periodically) |
| Satellite risk score | **Heuristic** | Orbit + live flux + live Kp + position + age; each term is shown |
| Solar image | **Live** | NASA SDO AIA 94 Å, new image ~every 15 min |
| AI flare estimate | **Experimental** | CNN on the SDO image. Right on average, but not reliable for individual flares, so it is always shown with NOAA's measured class |
| Storm class | **Rule-based on live Kp** | NOAA G-scale |
| Storm ETA | **Computed** | 1,500,000 km ÷ solar wind speed (L1 → Earth). Not a CME forecast |
| Grid heatmap, aviation advisories | **Rule-based** | Fixed tables selected by Kp |
| Simulation mode | **Demo** | Forces Kp 9 / 1200 km/s to show storm behaviour |

## Glossary

| Term | Meaning |
|---|---|
| X-ray flux | Solar X-ray brightness from GOES, in W/m². Flare classes: B ≥ 1e-7, C ≥ 1e-6, M ≥ 1e-5, X ≥ 1e-4 |
| Kp | Global geomagnetic disturbance index, 0–9. Kp ≥ 5 is a storm (G1); Kp 9 is extreme (G5) |
| Bz | North–south component of the solar wind's magnetic field. Strongly negative Bz drives storms |
| L1 | Point 1.5 million km sunward of Earth where solar wind monitors sit |
| TLE / SGP4 | Two-line element orbit data / the standard model that predicts a satellite's position from it |
| SAA | South Atlantic Anomaly: a region of stronger radiation for low-orbit satellites |
| G / R / S scales | NOAA scales for geomagnetic storms, radio blackouts and radiation storms |
| HelioStar | UI name of the satellite risk module |
| MagStorm Shield | UI name of the storm, grid and aviation module |
