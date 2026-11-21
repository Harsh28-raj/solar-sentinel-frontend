// Vercel serverless function: /api/voice
// Proxies ElevenLabs text-to-speech so ELEVENLABS_API_KEY stays server-side.
// Set ELEVENLABS_API_KEY in Vercel → Project → Settings → Environment Variables.
import { createVoiceHandler } from '../server/voiceHandler.js'

const handleVoice = createVoiceHandler(process.env)

export default async function handler(req, res) {
  const result = await handleVoice(req.method, req.url)
  res.statusCode = result.status
  for (const [key, value] of Object.entries(result.headers)) res.setHeader(key, value)
  res.end(req.method === 'HEAD' ? undefined : result.body)
}
