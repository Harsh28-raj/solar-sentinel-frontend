# 3. Local Setup

## Prerequisites

| Tool | Version |
|---|---|
| Node.js | 20 LTS or newer |
| npm | the version bundled with Node |
| Python 3.12 | only if you also run the backend locally |

## Run

```bash
npm ci                      # exact versions from package-lock.json
cp .env.example .env.local  # optional
npm run dev                 # http://localhost:5173
```

By default the app talks to the **production** APIs on Render. Nothing else is needed.

## Environment variables

`.env.local` is git-ignored. See `.env.example` for the full list.

| Variable | Scope | Purpose |
|---|---|---|
| `VITE_FLARE_API_URL` | browser | Flare AI base URL |
| `VITE_MAGSTORM_API_URL` | browser | MagStorm base URL |
| `VITE_SATELLITE_API_URL` | browser | Satellite Risk base URL |
| `ELEVENLABS_API_KEY` | server | Enables spoken audio. Without it, voice falls back to alarm tones |
| `MAGSTORM_API_URL` | server | MagStorm URL used by the voice proxy |
| `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL_ID` | server | Optional voice and model overrides |
| `VITE_VOICE_API_URL` | browser | Only if the voice proxy runs on a different origin |

Restart `npm run dev` after editing `.env.local`.

## Using a local backend

Start the backend services on separate ports (see the [backend README](https://github.com/Harsh28-raj/solar-sentinel-backend#-quick-start)), then point the frontend at them in `.env.local`:

```bash
VITE_FLARE_API_URL=http://localhost:8000
VITE_MAGSTORM_API_URL=http://localhost:8001
VITE_SATELLITE_API_URL=http://localhost:8002
MAGSTORM_API_URL=http://localhost:8001
```

## Checks before pushing

```bash
npm run lint
npm run build
```

`npm run build` warns that some chunks are over 500 kB (Three.js). This is expected.

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| "API offline" or network errors for ~1 min, then OK | Render cold start. Wait, or open each API's `/health` first |
| Voice plays tones instead of speech | `ELEVENLABS_API_KEY` missing. Check `/api/voice?action=status` |
| A changed `VITE_*` value has no effect | It's read at startup or build time. Restart dev or redeploy |
| `npm ci` fails: lockfile out of sync | Someone edited `package.json` without updating the lockfile. Run `npm install` and commit `package-lock.json` |
| Predict Live always returns the same result | By design: one result per 15-minute window. Clear `solarSentinel.livePrediction.v2` in localStorage to force a new one |
| Blank 3D scene | WebGL disabled or the GPU is blocklisted in the browser |
