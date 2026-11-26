import { Link, useLocation } from 'react-router-dom'
import { motion as Motion, AnimatePresence } from 'framer-motion'
import { History, Pause, Play, X } from 'lucide-react'
import { REPLAY_SPEEDS, useReplay } from '../context/ReplayContext'
import { formatReplayTime } from '../utils/replayApi'
import '../styles/replay.css'

/** Sticky banner shown on every page while a Storm Replay is active. */
export default function ReplayBanner() {
  const r = useReplay()
  const { pathname } = useLocation()

  return (
    <AnimatePresence>
      {r.active && (
        <Motion.div
          className="replay-banner"
          role="region"
          aria-label="Storm replay controls"
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          transition={{ duration: 0.2 }}
        >
          <div className="replay-banner-inner">
            <span className="replay-tag">
              <History size={14} aria-hidden /> REPLAY
            </span>
            <div className="replay-banner-title">
              <strong>{r.event.title}</strong>
              <span className="mono">{formatReplayTime(r.frame?.t)}</span>
            </div>

            <button type="button" className="replay-icon-btn" onClick={r.togglePlay} aria-label={r.playing ? 'Pause' : 'Play'}>
              {r.playing ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
            </button>

            <input
              className="replay-scrub"
              type="range"
              min={0}
              max={Math.max(0, r.total - 1)}
              value={r.index}
              onChange={(e) => r.seek(Number(e.target.value))}
              aria-label="Replay position"
              aria-valuetext={formatReplayTime(r.frame?.t)}
              style={{ '--pct': `${(r.index / Math.max(1, r.total - 1)) * 100}%` }}
            />

            <div className="replay-speeds" role="group" aria-label="Playback speed">
              {REPLAY_SPEEDS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={s === r.speed ? 'active' : ''}
                  onClick={() => r.setSpeed(s)}
                  aria-pressed={s === r.speed}
                >
                  {s}×
                </button>
              ))}
            </div>

            {pathname !== '/replay' && (
              <Link className="replay-link" to="/replay">
                Timeline
              </Link>
            )}
            <button type="button" className="replay-icon-btn" onClick={r.stop} aria-label="Exit replay and return to live data">
              <X size={16} aria-hidden />
            </button>
            {r.currentMilestone && (
              <div className="replay-banner-note" aria-live="polite">
                {r.currentMilestone.label}
              </div>
            )}
          </div>
        </Motion.div>
      )}
    </AnimatePresence>
  )
}
