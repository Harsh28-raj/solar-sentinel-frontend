# 8. Voice (ElevenLabs)

Two voice features, both using ElevenLabs text-to-speech:

1. **Spoken briefing**: the "Space Weather Briefing" card on `/dashboard` has a **Listen** button.
2. **Spoken storm alarm**: a global "Voice alerts" toggle (bottom-right on every page). When the storm class changes, for example `Nominal` → `G4-G5`, the app speaks an alert. To demo it, turn alerts on, open **MagStorm Shield**, and switch to **Simulation**.

## How it works

```
Browser ──GET /api/voice?action=…──► voice proxy ──► MagStorm /infrastructure/impact (text source)
                                          └────────► ElevenLabs TTS (MP3)
```

- Proxy logic: `server/voiceHandler.js`. It runs as Vite middleware in `npm run dev` / `npm run preview` (`vite.config.js`) and as a Vercel function in production (`api/voice.js`).
- The magstorm API has no `/briefing` endpoint, so the briefing text is built in the proxy from `/api/v1/infrastructure/impact`.
- The text is always built on the server, either from live data or from a fixed alert table, so the endpoint can't be used as a general TTS proxy.
- **Caching:** a briefing's text and audio are reused for 15 minutes unless the storm class changes. Alert audio is cached for each storm class. The cache is in memory, per server instance.

| Route | Returns |
|---|---|
| `/api/voice?action=status` | `{ enabled }` |
| `/api/voice?action=briefing&mode=live\|simulation&format=json` | Briefing text (no ElevenLabs call) |
| `/api/voice?action=briefing&mode=live\|simulation` | MP3 |
| `/api/voice?action=alert&level=<storm_class>` | MP3 |

## Setup

| Variable (server-side only) | Default |
|---|---|
| `ELEVENLABS_API_KEY` | required for audio. Without it, the card still shows text and audio routes return 503 |
| `ELEVENLABS_VOICE_ID` | `JBFqnCBsd6RMkjVDRZzb` |
| `ELEVENLABS_MODEL_ID` | `eleven_flash_v2_5` |
| `MAGSTORM_API_URL` | `https://solar-sentinel-v2.onrender.com` |

- **Local:** put `ELEVENLABS_API_KEY=…` in `.env.local` (git-ignored), then run `npm run dev`.
- **Vercel:** add it under Project → Settings → Environment Variables, then redeploy.
- **Never** use a `VITE_` prefix. That would put the key in the browser bundle.
- Optional frontend variable: `VITE_VOICE_API_URL`, only needed if the proxy runs on a different origin.
