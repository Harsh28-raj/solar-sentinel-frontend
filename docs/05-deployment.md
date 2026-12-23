# 5. Deployment

The frontend is deployed on **Vercel** from the `main` branch. Every push to `main` triggers a production deploy, and pull requests get preview deploys.

## Vercel project settings

| Setting | Value |
|---|---|
| Framework preset | Vite |
| Build command | `npm run build` |
| Output directory | `dist` |
| Install command | `npm ci` (default) |
| Node.js version | 20.x or newer |

`vercel.json` adds the SPA rewrite (every path except `/api/*` → `index.html`). `api/chat.js` and `api/voice.js` are picked up automatically as serverless functions.

## Environment variables

Set these under Project → Settings → Environment Variables, for Production and Preview:

| Name | Value | Secret? |
|---|---|---|
| `VITE_FLARE_API_URL` | `https://solar-sentinel-backend.onrender.com` | no |
| `VITE_MAGSTORM_API_URL` | `https://solar-sentinel-backend-1.onrender.com` | no |
| `VITE_SATELLITE_API_URL` | `https://solar-sentinel-backend-2.onrender.com` | no |
| `MAGSTORM_API_URL` | `https://solar-sentinel-backend-1.onrender.com` | no |
| `ELEVENLABS_API_KEY` | your ElevenLabs key | **yes** |

- `VITE_*` values are compiled into the JavaScript bundle. **Redeploy** after changing them.
- `ELEVENLABS_API_KEY` must **never** have a `VITE_` prefix, or it would be readable by anyone in the browser.
- The three `VITE_*` values match the defaults in `src/config/api.js`, so the site still works if they're missing.

## Release checklist

1. `npm run lint` and `npm run build` pass locally.
2. Merge to `main` and wait for the Vercel deploy (~1–2 min).
3. Wake the backends: open each API's `/health`.
4. Smoke test on the live URL:

| Check | Expected |
|---|---|
| Dashboard | Real Kp and wind speed (not 2.5 / 450), no "offline" banner |
| Solar System → Predict Live | AI estimate + "NOAA Measured" card; the same result on a repeat click within 15 min |
| HelioStar → search "ISS" | Altitude ≈ 410–430 km |
| MagStorm | "NOMINAL MONITORING" on a calm day; **SIM** shows G4-G5 with the northern grid red |
| Refresh on `/magstorm` | Page loads (no 404) |
| `/api/voice?action=status` | `{"enabled": true}` |

## Rollback

Vercel → Deployments → pick the last good deployment → **Promote to Production**. Rollback is instant and needs no rebuild.

## Changing backend URLs

If the backend moves (new Render services, custom domain):

1. Update the four URL variables in Vercel.
2. Update the defaults in `src/config/api.js`, `server/voiceHandler.js` and `.env.example` so local development matches.
3. Redeploy.
