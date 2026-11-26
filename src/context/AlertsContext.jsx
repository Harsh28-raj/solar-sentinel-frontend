import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useTelemetry } from './TelemetryContext'
import { useReplay } from './ReplayContext'

/**
 * Space-weather alert engine.
 * Watches live telemetry (or the replayed frame) and raises an alert once per
 * condition + level, e.g. "Geomagnetic storm G2". Alerts show as in-page toasts
 * and, if the user allows it, as browser notifications. Works while the site is open.
 */
const AlertsContext = createContext(null)
const PREFS_KEY = 'solarSentinel.alertPrefs'
const MAX_FEED = 30

const DEFAULT_PREFS = { enabled: true, browser: false, geomagnetic: true, flare: true, radiation: true, satellites: true }

function readPrefs() {
  try {
    return { ...DEFAULT_PREFS, ...JSON.parse(window.localStorage.getItem(PREFS_KEY) || '{}') }
  } catch {
    return DEFAULT_PREFS
  }
}

function gScale(kp) {
  return kp == null ? 0 : Math.max(0, Math.min(5, Math.floor(kp) - 4))
}

function sScale(pfu) {
  if (pfu == null) return 0
  return pfu >= 1e5 ? 5 : pfu >= 1e4 ? 4 : pfu >= 1e3 ? 3 : pfu >= 100 ? 2 : pfu >= 10 ? 1 : 0
}

/** Turns the current readings into the set of active conditions. */
function evaluate({ kp, flareClass, protonPfu, criticalSats, replay }) {
  const out = []
  const g = gScale(kp)
  if (g >= 1) {
    out.push({
      id: `geo-G${g}`,
      category: 'geomagnetic',
      level: g >= 3 ? 'critical' : 'warning',
      title: `Geomagnetic storm G${g}`,
      body: `Kp ${Number(kp).toFixed(1)}. ${g >= 3 ? 'Power grids at high latitude and GPS accuracy may be affected; aurora visible far from the poles.' : 'Minor impacts on power grids and satellites possible; aurora at high latitudes.'}`,
    })
  }
  const letter = String(flareClass || '').charAt(0).toUpperCase()
  if (letter === 'M' || letter === 'X') {
    out.push({
      id: `flare-${letter}`,
      category: 'flare',
      level: letter === 'X' ? 'critical' : 'warning',
      title: `${letter}-class solar flare (${flareClass})`,
      body: letter === 'X' ? 'Strong flare: HF radio blackouts likely on the sunlit side of Earth.' : 'Moderate flare: brief HF radio fading possible on the sunlit side.',
    })
  }
  const s = sScale(protonPfu)
  if (s >= 1) {
    out.push({
      id: `rad-S${s}`,
      category: 'radiation',
      level: s >= 3 ? 'critical' : 'warning',
      title: `Solar radiation storm S${s}`,
      body: `${Math.round(protonPfu).toLocaleString()} pfu of ≥10 MeV protons. Polar flights and satellites face higher radiation.`,
    })
  }
  if (criticalSats > 0) {
    out.push({
      id: `sat-critical-${criticalSats >= 10 ? '10+' : criticalSats}`,
      category: 'satellites',
      level: 'warning',
      title: `${criticalSats} satellite${criticalSats > 1 ? 's' : ''} at CRITICAL risk`,
      body: 'Risk score above 75 from orbit, live space weather and position.',
    })
  }
  return out.map((a) => ({ ...a, id: replay ? `replay:${replay}:${a.id}` : a.id, replay: Boolean(replay) }))
}

export function AlertsProvider({ children }) {
  const { kpIndex, flareData, satData, allSatellites, loading } = useTelemetry()
  const r = useReplay()
  const [prefs, setPrefsState] = useState(readPrefs)
  const [feed, setFeed] = useState([]) // newest first
  const [toasts, setToasts] = useState([])
  const [unread, setUnread] = useState(0)
  const announced = useRef(new Set())

  const setPrefs = useCallback((patch) => {
    setPrefsState((p) => {
      const next = { ...p, ...patch }
      try {
        window.localStorage.setItem(PREFS_KEY, JSON.stringify(next))
      } catch {
        /* ignore */
      }
      return next
    })
  }, [])

  const requestBrowserPermission = useCallback(async () => {
    if (!('Notification' in window)) return 'unsupported'
    const result = await Notification.requestPermission()
    setPrefs({ browser: result === 'granted' })
    return result
  }, [setPrefs])

  const dismissToast = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), [])
  const markRead = useCallback(() => setUnread(0), [])

  // Inputs: replay frame when replaying, otherwise live values
  const inputs = useMemo(() => {
    if (r.active && r.frame) {
      return { kp: r.frame.kp, flareClass: r.frame.flare_class, protonPfu: r.frame.proton_10mev_pfu, criticalSats: 0, replay: r.event.id }
    }
    const kp = Number.parseFloat(kpIndex)
    return {
      kp: Number.isFinite(kp) ? kp : null,
      flareClass: flareData?.measuredFlareClass ?? flareData?.measured_flare_class ?? null, // NOAA measured, not the AI estimate
      protonPfu: satData?.metadata?.proton_live ? satData.metadata.proton_flux : null,
      criticalSats: (allSatellites || []).filter((s) => String(s.status).toUpperCase() === 'CRITICAL').length,
      replay: null,
    }
  }, [r.active, r.frame, r.event, kpIndex, flareData, satData, allSatellites])

  useEffect(() => {
    if (loading && !r.active) return
    if (!prefs.enabled) return
    const fresh = evaluate(inputs).filter((a) => prefs[a.category] && !announced.current.has(a.id))
    if (fresh.length === 0) return
    const stamp = r.active && r.frame ? r.frame.t : new Date().toISOString()
    const items = fresh.map((a) => ({ ...a, at: stamp, key: `${a.id}@${Date.now()}` }))
    items.forEach((a) => announced.current.add(a.id))
    setFeed((f) => [...items.reverse(), ...f].slice(0, MAX_FEED))
    setUnread((n) => n + items.length)
    setToasts((t) => [...t, ...items].slice(-3))
    items.forEach((a) => setTimeout(() => setToasts((t) => t.filter((x) => x.key !== a.key)), 9000))

    if (prefs.browser && 'Notification' in window && Notification.permission === 'granted' && document.visibilityState !== 'visible') {
      items.forEach((a) => {
        try {
          new Notification(`${a.replay ? '[Replay] ' : ''}SolarSentinel: ${a.title}`, { body: a.body, tag: a.id, icon: '/favicon.svg' })
        } catch {
          /* some browsers only allow notifications from a service worker */
        }
      })
    }
  }, [inputs, prefs, loading, r.active, r.frame])

  // Starting a new replay (or leaving it) lets its alerts fire again next time
  useEffect(() => {
    if (!r.active) {
      announced.current = new Set([...announced.current].filter((id) => !id.startsWith('replay:')))
    }
  }, [r.active])

  const value = { prefs, setPrefs, requestBrowserPermission, feed, toasts, dismissToast, unread, markRead, active: evaluate(inputs) }
  return <AlertsContext.Provider value={value}>{children}</AlertsContext.Provider>
}

export function useAlerts() {
  const ctx = useContext(AlertsContext)
  if (!ctx) throw new Error('useAlerts must be used inside <AlertsProvider>')
  return ctx
}
