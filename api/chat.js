// Vercel serverless function: /api/chat
// SolarSentinel assistant (Groq). GROQ_API_KEY stays server-side.
// Set GROQ_API_KEY in Vercel → Project → Settings → Environment Variables (never with a VITE_ prefix).
import { createChatHandler, readRequestBody, clientIp } from '../server/chatHandler.js'

const handleChat = createChatHandler(process.env)

export default async function handler(req, res) {
  let body
  try {
    body = req.method === 'POST' ? await readRequestBody(req) : undefined
  } catch (err) {
    res.statusCode = err.status || 400
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ error: err.message }))
    return
  }
  const result = await handleChat({ method: req.method, body, ip: clientIp(req) })
  res.statusCode = result.status
  for (const [key, value] of Object.entries(result.headers)) res.setHeader(key, value)
  res.end(result.body)
}
