// Client for the ElevenLabs voice proxy (server/voiceHandler.js).
// Same-origin by default (/api/voice). Set VITE_VOICE_API_URL only if the proxy
// is hosted somewhere else.
const VOICE_API_BASE = (import.meta.env.VITE_VOICE_API_URL || '').replace(/\/$/, '')

function voiceUrl(params) {
  const qs = new URLSearchParams(params).toString()
  return `${VOICE_API_BASE}/api/voice?${qs}`
}

export function briefingAudioUrl(mode = 'live') {
  return voiceUrl({ action: 'briefing', mode })
}

// kind: 'storm' (storm_class) or 'flare' (AI risk level: LOW/MEDIUM/HIGH/CRITICAL)
export function alertAudioUrl(level, kind = 'storm') {
  return voiceUrl({ action: 'alert', level: String(level || ''), kind })
}

async function readError(res) {
  try {
    const body = await res.json()
    return body?.error || `Request failed (${res.status})`
  } catch {
    return `Request failed (${res.status})`
  }
}

export async function fetchBriefingText(mode = 'live', signal) {
  const res = await fetch(voiceUrl({ action: 'briefing', mode, format: 'json' }), { signal })
  if (!res.ok) throw new Error(await readError(res))
  const type = res.headers.get('content-type') || ''
  if (!type.includes('application/json')) {
    throw new Error('Voice API not found. Run with `npm run dev`, or deploy api/voice.js.')
  }
  return res.json()
}

// Fetch an MP3 and return an object URL. Throws with the server's error message.
export async function fetchAudioObjectUrl(url, signal) {
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(await readError(res))
  const type = res.headers.get('content-type') || ''
  if (!type.includes('audio')) {
    throw new Error('Voice API not found. Run with `npm run dev`, or deploy api/voice.js.')
  }
  const blob = await res.blob()
  return URL.createObjectURL(blob)
}
