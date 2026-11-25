import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { createVoiceHandler } from './server/voiceHandler.js'

const API_BASE = process.env.VITE_MAGSTORM_API_URL || 'https://solar-sentinel-backend-1.onrender.com'

// Serves /api/voice (ElevenLabs proxy) in `npm run dev` and `npm run preview`.
// In production the same handler runs as the Vercel function in api/voice.js.
function voiceApiPlugin(env) {
  const handleVoice = createVoiceHandler(env)
  const middleware = async (req, res, next) => {
    if (!req.url || !req.url.startsWith('/api/voice')) return next()
    try {
      const result = await handleVoice(req.method, req.url)
      res.statusCode = result.status
      for (const [key, value] of Object.entries(result.headers)) res.setHeader(key, value)
      res.end(req.method === 'HEAD' ? undefined : result.body)
    } catch (err) {
      next(err)
    }
  }
  return {
    name: 'solar-sentinel-voice-api',
    configureServer(server) {
      server.middlewares.use(middleware)
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware)
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Load ALL env vars (incl. non-VITE_ ones like ELEVENLABS_API_KEY) for server-side use only.
  // Only VITE_* vars are ever exposed to the browser bundle.
  const env = { ...process.env, ...loadEnv(mode, process.cwd(), '') }

  return {
    plugins: [
      voiceApiPlugin(env),
      react({
        babel: {
          presets: ['@babel/preset-react'],
        },
      }),
    ],
    server: {
      proxy: {
        '/api': {
          target: API_BASE,
          changeOrigin: true,
          secure: true,
        },
      },
    },
  }
})
