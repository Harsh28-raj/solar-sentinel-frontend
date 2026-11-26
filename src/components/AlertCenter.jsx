import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion as Motion } from 'framer-motion'
import { AlertTriangle, Bell, BellRing, X } from 'lucide-react'
import { useAlerts } from '../context/AlertsContext'
import { useReplay } from '../context/ReplayContext'
import '../styles/alerts.css'

const CATEGORY_LABELS = {
  geomagnetic: 'Geomagnetic storms (Kp ≥ 5)',
  flare: 'M/X solar flares (NOAA measured)',
  radiation: 'Radiation storms (≥ 10 pfu)',
  satellites: 'Satellites at CRITICAL risk',
}

function timeLabel(iso) {
  const d = new Date(iso)
  return `${d.toISOString().slice(5, 10).replace('-', '/')} ${d.toISOString().slice(11, 16)} UTC`
}

/** Bell button + dropdown with the alert feed and alert settings. */
export function AlertBell() {
  const { feed, unread, markRead, prefs, setPrefs, requestBrowserPermission } = useAlerts()
  const [open, setOpen] = useState(false)
  const replay = useReplay()
  const [permission, setPermission] = useState(() => ('Notification' in window ? Notification.permission : 'unsupported'))
  const ref = useRef(null)
  const panelRef = useRef(null)
  const [pos, setPos] = useState(null)

  // The panel is portalled to <body> (so the sidebar or a 3D canvas can't clip it)
  // and placed next to the bell, kept inside the viewport.
  useLayoutEffect(() => {
    if (!open) return undefined
    const place = () => {
      const r = ref.current?.getBoundingClientRect()
      if (!r) return
      const width = Math.min(340, window.innerWidth - 24)
      const left = Math.max(12, Math.min(r.left, window.innerWidth - width - 12))
      const top = r.bottom + 8
      setPos({ top, left, width, maxHeight: Math.max(240, window.innerHeight - top - 12) })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open])

  useEffect(() => {
    if (!open) return undefined
    markRead()
    const onDown = (e) =>
      ref.current && !ref.current.contains(e.target) && !panelRef.current?.contains(e.target) && setOpen(false)
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, markRead])

  const Icon = unread > 0 ? BellRing : Bell

  return (
    <div className="alert-bell" ref={ref}>
      <button
        type="button"
        className="alert-bell-btn"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={unread > 0 ? `Alerts, ${unread} new` : 'Alerts'}
      >
        <Icon size={16} aria-hidden />
        {unread > 0 && <span className="alert-badge">{unread > 9 ? '9+' : unread}</span>}
      </button>

      {createPortal(
      <AnimatePresence>
        {open && pos && (
          <Motion.div
            ref={panelRef}
            style={{ top: pos.top, left: pos.left, width: pos.width, maxHeight: pos.maxHeight }}
            className="alert-panel"
            role="dialog"
            aria-label="Space-weather alerts"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
          >
            <header>
              <strong>Alerts</strong>
              <span>{!prefs.enabled ? 'Paused' : replay.active ? 'Watching the replay' : 'Watching live data'}</span>
            </header>

            <ul className="alert-feed">
              {feed.length === 0 && <li className="alert-empty">No alerts. Conditions below storm thresholds.</li>}
              {feed.map((a) => (
                <li key={a.key} className={`lvl-${a.level}`}>
                  <span className="alert-feed-title">
                    {a.replay && <em>Replay</em>}
                    {a.title}
                  </span>
                  <span className="alert-feed-body">{a.body}</span>
                  <span className="alert-feed-time mono">{timeLabel(a.at)}</span>
                </li>
              ))}
            </ul>

            <div className="alert-settings">
              <label className="alert-toggle">
                <input type="checkbox" checked={prefs.enabled} onChange={(e) => setPrefs({ enabled: e.target.checked })} />
                <span>Alerts on</span>
              </label>
              {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                <label key={key} className="alert-toggle sub">
                  <input type="checkbox" checked={prefs[key]} disabled={!prefs.enabled} onChange={(e) => setPrefs({ [key]: e.target.checked })} />
                  <span>{label}</span>
                </label>
              ))}
              {permission === 'unsupported' ? (
                <p className="alert-note">This browser doesn't support notifications.</p>
              ) : permission === 'granted' ? (
                <label className="alert-toggle">
                  <input type="checkbox" checked={prefs.browser} onChange={(e) => setPrefs({ browser: e.target.checked })} />
                  <span>Browser notifications when this tab is in the background</span>
                </label>
              ) : permission === 'denied' ? (
                <p className="alert-note">Browser notifications are blocked in your browser settings.</p>
              ) : (
                <button type="button" className="btn alert-enable" onClick={async () => setPermission(await requestBrowserPermission())}>
                  Enable browser notifications
                </button>
              )}
              <p className="alert-note">Alerts work while SolarSentinel is open in a tab.</p>
            </div>
          </Motion.div>
        )}
      </AnimatePresence>,
      document.body,
      )}
    </div>
  )
}

/** Toast stack for newly raised alerts. */
export function AlertToasts() {
  const { toasts, dismissToast } = useAlerts()
  return (
    <div className="alert-toasts" aria-live="assertive">
      <AnimatePresence>
        {toasts.map((a) => (
          <Motion.div
            key={a.key}
            layout
            className={`alert-toast lvl-${a.level}`}
            role="alert"
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 24 }}
            transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <AlertTriangle size={18} aria-hidden />
            <div>
              <strong>
                {a.replay && <em>Replay · </em>}
                {a.title}
              </strong>
              <p>{a.body}</p>
            </div>
            <button type="button" onClick={() => dismissToast(a.id)} aria-label="Dismiss alert">
              <X size={14} aria-hidden />
            </button>
          </Motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
