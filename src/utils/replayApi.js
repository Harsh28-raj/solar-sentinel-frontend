import { MAGSTORM_API_URL } from '../config/api'

export async function fetchReplayEvents(signal) {
  const res = await fetch(`${MAGSTORM_API_URL}/api/v1/replay/events`, { signal })
  if (!res.ok) throw new Error(`Replay catalogue unavailable (HTTP ${res.status})`)
  return (await res.json()).events
}

export async function fetchReplay(eventId, signal) {
  const res = await fetch(`${MAGSTORM_API_URL}/api/v1/replay/${encodeURIComponent(eventId)}`, { signal })
  if (!res.ok) throw new Error(`Replay unavailable (HTTP ${res.status})`)
  return res.json()
}

/** NOAA severity colour for a scale value 0-5 (G, R or S). */
export function scaleColor(scale) {
  if (scale == null) return 'var(--color-subtle-foreground)'
  if (scale >= 3) return '#ef4444'
  if (scale >= 1) return '#f59e0b'
  return '#22c55e'
}

export function formatReplayTime(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  return `${d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })} · ${d
    .toISOString()
    .slice(11, 16)} UTC`
}
