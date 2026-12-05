import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion as Motion } from 'framer-motion'
import { History, MessageCircle, Plane, Radio, Satellite, Sparkles, Zap, BookOpen } from 'lucide-react'
import PageTransition from '../components/PageTransition'
import Sidebar from '../components/Sidebar'
import Topbar from '../components/Topbar'
import { useTelemetry } from '../context/TelemetryContext'
import { useReplay } from '../context/ReplayContext'
import { useAlerts } from '../context/AlertsContext'
import { fetchBriefing, openSentinel } from '../utils/spaceWeatherApi'
import '../styles/today.css'

const LEH_LAT = 34.2

// Overall status from Kp (NOAA G-scale wording, simplified for the public)
function overall(kp) {
  if (kp == null) return { word: 'Checking…', tone: 'muted', line: 'Waiting for the latest readings.' }
  if (kp >= 8) return { word: 'Severe storm', tone: 'critical', line: 'A severe geomagnetic storm is under way. Expect disruption to GPS, radio and some power systems.' }
  if (kp >= 7) return { word: 'Strong storm', tone: 'critical', line: 'A strong geomagnetic storm is under way. Some technology may be disrupted.' }
  if (kp >= 5) return { word: 'Storm', tone: 'warning', line: 'A geomagnetic storm is in progress. Most people won\'t notice; operators are watching.' }
  if (kp >= 4) return { word: 'Active', tone: 'warning', line: 'Space weather is unsettled. No impact on daily life expected.' }
  return { word: 'Calm', tone: 'ok', line: 'Space weather is quiet. No impact on daily life.' }
}

const TONE_LABEL = { ok: 'Normal', warning: 'Watch', critical: 'Disrupted', muted: '—' }

function KpGauge({ kp }) {
  const v = Math.max(0, Math.min(9, kp ?? 0))
  const angle = (v / 9) * 180
  const r = 70
  const toXY = (deg) => {
    const rad = ((180 - deg) * Math.PI) / 180
    return [90 + r * Math.cos(rad), 90 - r * Math.sin(rad)]
  }
  const [x, y] = toXY(angle)
  const color = v >= 7 ? '#ef4444' : v >= 5 ? '#f59e0b' : v >= 4 ? '#eab308' : '#22c55e'
  return (
    <svg className="kp-gauge" viewBox="0 0 180 104" role="img" aria-label={`Kp index ${kp ?? 'unknown'} out of 9`}>
      <path d="M20 90 A70 70 0 0 1 160 90" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="12" strokeLinecap="round" />
      <Motion.path
        d={`M20 90 A70 70 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)}`}
        fill="none"
        stroke={color}
        strokeWidth="12"
        strokeLinecap="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }}
      />
      <text x="90" y="80" textAnchor="middle" className="kp-gauge-value">{kp != null ? Number(kp).toFixed(1) : '—'}</text>
      <text x="90" y="100" textAnchor="middle" className="kp-gauge-label">Kp of 9</text>
    </svg>
  )
}

function ImpactTile({ icon, title, tone, text, i }) {
  const Icon = icon
  return (
    <Motion.article
      className={`today-tile tone-${tone}`}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.05 * i, duration: 0.25 }}
    >
      <header>
        <span className="today-tile-icon"><Icon size={18} aria-hidden /></span>
        <h3>{title}</h3>
        <span className="today-chip">{TONE_LABEL[tone]}</span>
      </header>
      <p>{text}</p>
    </Motion.article>
  )
}

export default function TodayPage() {
  const t = useTelemetry()
  const r = useReplay()
  const { active: activeAlerts } = useAlerts()
  const [briefing, setBriefing] = useState(null)

  useEffect(() => {
    const ctrl = new AbortController()
    const load = () => fetchBriefing(ctrl.signal).then(setBriefing).catch(() => {})
    load()
    const id = setInterval(load, 5 * 60 * 1000)
    return () => {
      ctrl.abort()
      clearInterval(id)
    }
  }, [])

  const view = useMemo(() => {
    const replay = r.active && r.frame
    const kp = replay ? r.frame.kp : Number.isFinite(Number.parseFloat(t.kpIndex)) ? Number.parseFloat(t.kpIndex) : null
    const rScale = replay ? r.frame.r_scale ?? 0 : briefing?.inputs?.radio_blackout_scale ?? 0
    const flare = replay ? r.frame.flare_class : briefing?.inputs?.flare_class ?? null
    const protons = replay ? r.frame.proton_10mev_pfu : t.satData?.metadata?.proton_flux ?? null
    const aviation = t.aviationAlerts || []
    const grid = t.gridTriggers || []
    // Aurora boundary: NOAA OVATION when live; no model output exists for replays (see aurora tile text)
    const auroraLat = replay ? null : briefing?.inputs?.aurora_north_boundary_lat ?? null
    return { kp, rScale, flare, protons, aviation, grid, auroraLat, replay }
  }, [r.active, r.frame, t.kpIndex, t.satData, t.aviationAlerts, t.gridTriggers, briefing])

  const status = overall(view.kp)
  const rerouted = view.aviation.filter((a) => a.status !== 'NOMINAL')
  const redGrid = view.grid.filter((g) => g.alert_level === 'RED').length
  const yellowGrid = view.grid.filter((g) => g.alert_level === 'YELLOW').length
  const sScale = view.protons == null ? 0 : view.protons >= 1e3 ? 3 : view.protons >= 100 ? 2 : view.protons >= 10 ? 1 : 0

  const tiles = [
    {
      icon: Plane,
      title: 'Flights',
      tone: rerouted.some((a) => a.status === 'RE-ROUTED') || sScale >= 2 ? 'critical' : rerouted.length || sScale >= 1 ? 'warning' : 'ok',
      text: rerouted.length
        ? `${rerouted.length} of ${view.aviation.length} high-latitude routes from India have advisories (${rerouted.map((a) => a.route_id).join(', ')}). Ordinary domestic flights are not affected.`
        : 'All monitored polar and high-latitude routes are normal. No space-weather reason to change travel plans.',
    },
    {
      icon: Radio,
      title: 'GPS & radio',
      tone: view.rScale >= 3 || (view.kp ?? 0) >= 7 ? 'critical' : view.rScale >= 1 || (view.kp ?? 0) >= 5 ? 'warning' : 'ok',
      text:
        view.rScale >= 1
          ? `A ${view.flare} flare is affecting HF radio on the day side of Earth. Phone GPS may be slightly less accurate.`
          : (view.kp ?? 0) >= 5
          ? 'Storm conditions can reduce GPS accuracy by a few metres, mostly at high latitudes.'
          : 'GPS and radio are working normally.',
    },
    {
      icon: Zap,
      title: 'Power supply',
      tone: redGrid ? 'critical' : yellowGrid ? 'warning' : 'ok',
      text: redGrid
        ? `${redGrid} northern grid regions are on high alert for storm-induced currents. Operators may switch lines to protect transformers.`
        : yellowGrid
        ? `${yellowGrid} grid regions are being watched. Power cuts from space weather are very unlikely.`
        : 'No space-weather risk to India\'s power grid right now.',
    },
    {
      icon: Satellite,
      title: 'Satellites & internet',
      tone: sScale >= 3 ? 'critical' : sScale >= 1 || (view.kp ?? 0) >= 7 ? 'warning' : 'ok',
      text:
        sScale >= 1
          ? `A solar radiation storm (S${sScale}) is raising radiation for satellites and polar flights. Satellite internet may slow briefly.`
          : 'Satellites are operating normally. TV, internet and weather satellites are not affected.',
    },
    {
      icon: Sparkles,
      title: 'Aurora',
      tone: view.replay ? ((view.kp ?? 0) >= 8 ? 'warning' : 'ok') : view.auroraLat != null && view.auroraLat <= LEH_LAT ? 'warning' : 'ok',
      text: view.replay
        ? (view.kp ?? 0) >= 9
          ? 'Kp 9: aurora reaches unusually low latitudes. In May 2024 it was photographed from Hanle, Ladakh.'
          : (view.kp ?? 0) >= 7
          ? 'Kp 7-8: aurora visible at mid latitudes such as northern Europe and the northern USA.'
          : (view.kp ?? 0) >= 5
          ? 'Kp 5-6: aurora at high latitudes (Scandinavia, Canada, Alaska).'
          : 'Aurora near the polar regions only.'
        : view.auroraLat == null
          ? 'Checking the aurora forecast…'
          : view.auroraLat <= LEH_LAT
          ? `Aurora may be visible as far south as about ${view.auroraLat}° N, which includes Ladakh. Look north on a clear, dark night.`
          : `Aurora is only likely north of about ${view.auroraLat}° N (e.g. Scandinavia, Canada). Not visible from India tonight.`,
    },
  ]

  return (
    <PageTransition>
      <div className="container" style={{ padding: '16px 0 34px' }}>
        <div className="split">
          <Sidebar />
          <main className="main">
            <Topbar title="Space Weather Today" subtitle="What the Sun is doing right now, and what it means for you" />

            <Motion.section className={`today-hero glass tone-${status.tone}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
              <div className="today-hero-text">
                <span className="today-eyebrow">{view.replay ? `Replay · ${r.event.title}` : 'Right now'}</span>
                <h2>{status.word}</h2>
                <p>{status.line}</p>
                {briefing?.summary && !view.replay && <p className="today-summary">{briefing.summary}</p>}
                {briefing?._via === 'graftcode' && !view.replay && (
                  <span className="today-via" title="Fetched by calling the Python SpaceWeather.get_daily_briefing method directly over Graftcode, with no REST endpoint">
                    Live from the Python backend via Graftcode
                  </span>
                )}
              </div>
              <KpGauge kp={view.kp} />
            </Motion.section>

            {activeAlerts.length > 0 && (
              <section className="today-alerts" aria-label="Active alerts">
                {activeAlerts.map((a) => (
                  <div key={a.id} className={`today-alert lvl-${a.level}`}>
                    <strong>{a.title}</strong>
                    <span>{a.body}</span>
                  </div>
                ))}
              </section>
            )}

            <h2 className="today-section-title">What it means for you</h2>
            <div className="today-tiles">
              {tiles.map((tile, i) => (
                <ImpactTile key={tile.title} i={i} {...tile} />
              ))}
            </div>

            <div className="today-ctas">
              <button type="button" className="today-cta" onClick={() => openSentinel()}>
                <MessageCircle size={20} aria-hidden />
                <span>
                  <strong>Ask Sentinel</strong>
                  <small>"Is it safe to fly to New York?"</small>
                </span>
              </button>
              <Link className="today-cta" to="/replay">
                <History size={20} aria-hidden />
                <span>
                  <strong>See a real storm</strong>
                  <small>Replay May 2024, 2003 or 1989</small>
                </span>
              </Link>
              <Link className="today-cta" to="/science">
                <BookOpen size={20} aria-hidden />
                <span>
                  <strong>How it works</strong>
                  <small>From the Sun to your phone, step by step</small>
                </span>
              </Link>
            </div>

            <p className="today-footnote">
              Live data from NOAA SWPC, NASA SDO and CelesTrak. SolarSentinel shows current conditions, not forecasts.
              {view.replay && ' During a replay, aurora visibility is described from Kp (NOAA viewline guidance).'}
            </p>
          </main>
        </div>
      </div>
    </PageTransition>
  )
}
