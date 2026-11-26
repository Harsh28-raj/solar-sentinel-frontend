import { MAGSTORM_API_URL } from '../config/api'

/** Rule-based plain-language briefing + inputs (Kp, X-ray class, scales, aurora boundary). */
export async function fetchBriefing(signal) {
  const res = await fetch(`${MAGSTORM_API_URL}/api/v1/briefing`, { signal })
  if (!res.ok) throw new Error(`Briefing unavailable (HTTP ${res.status})`)
  return res.json()
}

/** Ask the Sentinel chat panel to open, optionally sending a question. */
export function openSentinel(question) {
  window.dispatchEvent(new CustomEvent('ss:open-chat', { detail: { question } }))
}
