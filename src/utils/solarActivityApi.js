import { useEffect, useState } from 'react'
import { FLARE_API_URL } from '../config/api'

const REFRESH_MS = 10 * 60 * 1000

export async function fetchSolarActivity(signal) {
  const res = await fetch(`${FLARE_API_URL}/api/v1/solar/activity`, { signal })
  if (!res.ok) throw new Error(`Solar activity unavailable (HTTP ${res.status})`)
  return res.json()
}

/** Active regions on the live NASA SDO sunspot image + NOAA flare data, refreshed every 10 min. */
export function useSolarActivity() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const ctrl = new AbortController()
    const load = () =>
      fetchSolarActivity(ctrl.signal)
        .then((d) => {
          setData(d)
          setError('')
        })
        .catch((e) => e.name !== 'AbortError' && setError(e.message))
    load()
    const id = setInterval(load, REFRESH_MS)
    return () => {
      ctrl.abort()
      clearInterval(id)
    }
  }, [])

  return { data, error }
}

/** Highest NOAA flare probability of a region, for colouring markers. */
export function regionLevel(region) {
  const p = region?.probability || {}
  const f = region?.flares_today || {}
  if ((p.X ?? 0) >= 5 || (f.X ?? 0) > 0) return 'critical'
  if ((p.M ?? 0) >= 20 || (f.M ?? 0) > 0) return 'warning'
  if ((p.C ?? 0) >= 40 || (f.C ?? 0) > 0) return 'active'
  return 'quiet'
}

export const REGION_COLORS = { critical: '#ef4444', warning: '#f59e0b', active: '#eab308', quiet: '#60a5fa' }
