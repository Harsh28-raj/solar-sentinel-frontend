# 6. Voice (ElevenLabs)

## Features

1. **Spoken briefing:** the *Space Weather Briefing* card on `/dashboard` has a **Listen** button that reads current conditions aloud.
2. **Storm alarms:** a global *Voice alerts* toggle (bottom-right on every page). When the storm class changes, for example `Nominal` → `G4-G5`, the app plays an alarm tone and speaks an alert.

**To demo it:** turn on Voice alerts, open **MagStorm Shield**, and switch to **SIM**.

## How it works

```text
Browser ── GET /api/voice?action=… ──► voice proxy ──► MagStorm /api/v1/infrastructure/impact  (text source)
                                            └────────► ElevenLabs text-to-speech            (MP3)
```

- The proxy logic is in `server/voiceHandler.js`. It runs as Vite middleware in `npm run dev` / `npm run preview` and as the Vercel function `api/voice.js` in production.
- **The text is always built on the server**, from live MagStorm data or a fixed alert table, so the endpoint can't be abused as a general text-to-speech proxy.
- **Caching:** a briefing's text and audio are reused for 15 minutes unless the storm class changes. Alert audio is cached per storm class. The cache is in memory, per server instance.
- **Fallback:** without a key, alarms use Web Audio tones (`utils/alarmSounds.js`) and the briefing shows text only.

## Endpoints

| Route | Returns |
|---|---|
| `/api/voice?action=status` | `{ "enabled": true \| false }` |
| `/api/voice?action=briefing&mode=live\|simulation&format=json` | Briefing text only (no ElevenLabs call) |
| `/api/voice?action=briefing&mode=live\|simulation` | `audio/mpeg` |
| `/api/voice?action=alert&level=<storm_class>` | `audio/mpeg` |

Audio routes return **503** with a message if the key is missing.

## Configuration (server-side only)

| Variable | Default |
|---|---|
| `ELEVENLABS_API_KEY` | none (required for speech) |
| `ELEVENLABS_VOICE_ID` | `JBFqnCBsd6RMkjVDRZzb` |
| `ELEVENLABS_MODEL_ID` | `eleven_flash_v2_5` |
| `MAGSTORM_API_URL` | `https://solar-sentinel-backend-1.onrender.com` |

- **Local:** put the key in `.env.local`, then restart `npm run dev`.
- **Vercel:** add it under Settings → Environment Variables, then redeploy.
- **Never** use a `VITE_` prefix for the key.

## Wording

The flare alerts say *"Our AI **estimates** M-class activity"*, not *"a flare is predicted"*, because the model is experimental. Keep that wording.
