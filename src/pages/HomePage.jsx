import { lazy, Suspense, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { motion as Motion } from 'framer-motion'
import PageTransition from '../components/PageTransition'
import AnimatedNumber from '../components/AnimatedNumber'
import { useTelemetry } from '../context/TelemetryContext'
import { useViewMode } from '../context/ViewModeContext'
import '../styles/home.css'
import { shortFlareClass } from '../utils/risk'

// Three.js is ~700 kB: load it after the text and live numbers have painted
const EarthScene = lazy(() => import('../components/EarthScene'))

function Stat({ label, value }) {
  return (
    <div className="statItem">
      <div className="statLabel">{label}</div>
      <div className="statValue">
        {/^[A-Z]-?Class|^[ABCMX]\d/.test(String(value)) ? value : <AnimatedNumber value={value} />}
      </div>
    </div>
  )
}

export default function HomePage() {
  const { solarWindSpeed, kpIndex, flareClass, stormEta, lastUpdated, loading, flareLoading } = useTelemetry()
  const { isOperator } = useViewMode()

  const stats = useMemo(
    () => [
      {
        label: 'Solar Wind',
        value: solarWindSpeed != null ? String(solarWindSpeed) : loading ? 'Syncing…' : 'Unavailable',
      },
      {
        label: 'Kp Index',
        value: kpIndex != null ? String(kpIndex) : loading ? 'Syncing…' : 'Unavailable',
      },
      {
        label: 'Flare Class',
        value: flareClass != null ? shortFlareClass(flareClass) : flareLoading ? 'Syncing…' : 'Unavailable',
      },
      {
        label: 'Storm ETA',
        value: stormEta != null ? String(stormEta) : loading ? 'Syncing…' : 'Unavailable',
      },
    ],
    [solarWindSpeed, kpIndex, flareClass, stormEta, loading, flareLoading]
  )

  const updatedDisplay = lastUpdated
    ? new Date(lastUpdated).toUTCString().replace('GMT', 'UTC').slice(0, 25)
    : loading
    ? 'Connecting to live APIs…'
    : 'Telemetry offline'

  return (
    <PageTransition>
      <div className="home">
        <div className="canvasWrap">
          <Suspense fallback={<div className="canvasWrap earth-placeholder" aria-hidden />}>
            <EarthScene className="canvasWrap" />
          </Suspense>
        </div>

        <div className="homeOverlay">
          <div className="container">
            <div className="heroGrid">
              <Motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, ease: 'easeOut' }}
              >
                <h1 className="heroTitle">SolarSentinel — Real-Time Space Weather Intelligence</h1>
                <p className="heroSub">
                  Live space-weather monitoring for satellites, India's power grid and aviation. Real-time data from
                  NASA SDO, NOAA SWPC and CelesTrak, with an experimental AI flare model and spoken alerts.
                </p>
                <div className="heroActions">
                  <Link className="btn btn-primary" to={isOperator ? '/dashboard' : '/today'}>
                    {isOperator ? 'Enter Operator Dashboard' : 'See Space Weather Today'}
                  </Link>
                  <span className="pill" style={{ marginLeft: 4 }}>
                    <span
                      className="pill-dot"
                      style={{ background: loading ? 'var(--risk-med)' : 'var(--neonC)' }}
                    />
                    last updated: {updatedDisplay}
                  </span>
                </div>
                <div className="homeHint">
                  Interactive 3D Earth • Live solar, grid, and orbital satellite telemetry
                </div>
              </Motion.div>

              <Motion.aside
                className="floatingPanel glass neon-border"
                initial={{ opacity: 0, x: 18 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.1, duration: 0.7, ease: 'easeOut' }}
              >
                <h3 style={{ marginTop: 0 }}>Live Telemetry</h3>
                <div className="statGrid">
                  {stats.map((s) => (
                    <Stat key={s.label} label={s.label} value={s.value} />
                  ))}
                </div>

                <div style={{ display: 'flex', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
                  <Link className="btn" to="/satellites">
                    Satellite Risk
                  </Link>
                  <Link className="btn" to="/grid-heatmap">
                    Heatmap
                  </Link>
                </div>

                <div className="homeHint" style={{ marginTop: 14 }}>
                  Live from NOAA, NASA SDO and CelesTrak via the SolarSentinel APIs. Refreshes every 60 s.
                </div>
              </Motion.aside>
            </div>
          </div>
        </div>
      </div>
    </PageTransition>
  )
}
