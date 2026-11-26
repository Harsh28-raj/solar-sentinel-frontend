import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { fetchReplay } from '../utils/replayApi'

/**
 * Storm Replay: plays an archived storm hour by hour. While active, the frame's
 * values replace live telemetry across the app (Topbar, Home, Dashboard, MagStorm,
 * Grid Heatmap). Every page shows a REPLAY banner so it's never confused with live data.
 */
const ReplayContext = createContext(null)

export const REPLAY_SPEEDS = [1, 2, 4, 8] // archived hours per second

export function ReplayProvider({ children }) {
  const [event, setEvent] = useState(null)
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(2)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const abortRef = useRef(null)

  const total = event?.frames?.length ?? 0

  const start = useCallback(async (eventId) => {
    abortRef.current?.abort()
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setLoading(true)
    setError('')
    try {
      const data = await fetchReplay(eventId, ctrl.signal)
      setEvent(data)
      setIndex(0)
      setPlaying(true)
    } catch (err) {
      if (err.name !== 'AbortError') setError(err.message || 'Replay failed to load.')
    } finally {
      setLoading(false)
    }
  }, [])

  const stop = useCallback(() => {
    abortRef.current?.abort()
    setPlaying(false)
    setEvent(null)
    setIndex(0)
  }, [])

  const seek = useCallback((i) => setIndex(Math.max(0, Math.min(total - 1, i))), [total])

  const togglePlay = useCallback(() => {
    setIndex((i) => (i >= total - 1 ? 0 : i)) // restart from the beginning if at the end
    setPlaying((p) => !p)
  }, [total])

  // Playback clock
  useEffect(() => {
    if (!playing || total === 0) return undefined
    const id = setInterval(() => {
      setIndex((i) => {
        if (i >= total - 1) {
          setPlaying(false)
          return i
        }
        return i + 1
      })
    }, 1000 / speed)
    return () => clearInterval(id)
  }, [playing, speed, total])

  useEffect(() => () => abortRef.current?.abort(), [])

  const frame = event?.frames?.[index] ?? null

  // Same shape as GET /api/v1/infrastructure/impact so pages can use it unchanged.
  const impact = useMemo(() => {
    if (!frame) return null
    return {
      timestamp: frame.t,
      pipeline_status: 'REPLAY',
      simulation_active: false,
      replay: true,
      live_telemetry: {
        speed: frame.speed_km_s != null ? `${frame.speed_km_s} km/s` : 'No L1 data',
        kp_index: frame.kp ?? 0,
      },
      storm_metadata: frame.storm_metadata,
      grid_heatmap_triggers: frame.grid_heatmap_triggers,
      automated_actions: frame.automated_actions,
      aviation_alerts: frame.aviation_alerts,
    }
  }, [frame])

  const currentMilestone = useMemo(() => {
    if (!event || !frame) return null
    const past = event.milestones.filter((m) => m.t <= frame.t)
    return past.length ? past[past.length - 1] : null
  }, [event, frame])

  const value = {
    active: Boolean(event),
    event,
    frame,
    impact,
    index,
    total,
    playing,
    speed,
    loading,
    error,
    currentMilestone,
    start,
    stop,
    seek,
    togglePlay,
    setSpeed,
  }

  return <ReplayContext.Provider value={value}>{children}</ReplayContext.Provider>
}

export function useReplay() {
  const ctx = useContext(ReplayContext)
  if (!ctx) throw new Error('useReplay must be used inside <ReplayProvider>')
  return ctx
}
