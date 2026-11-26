// Client for the SolarSentinel assistant (/api/chat, served by Vercel or the Vite dev server).
// Same-origin by default; set VITE_CHAT_API_URL only if the function runs elsewhere.
const CHAT_API_BASE = (import.meta.env.VITE_CHAT_API_URL || '').replace(/\/$/, '')

export async function fetchChatStatus(signal) {
  const res = await fetch(`${CHAT_API_BASE}/api/chat`, { signal })
  if (!res.ok) return { enabled: false, suggestions: [] }
  return res.json()
}

/**
 * @param {string} message
 * @param {{role: 'user'|'assistant', content: string}[]} history
 */
export async function sendChatMessage(message, history, signal) {
  const res = await fetch(`${CHAT_API_BASE}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, history }),
    signal,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `Assistant error (HTTP ${res.status})`)
  return data
}
