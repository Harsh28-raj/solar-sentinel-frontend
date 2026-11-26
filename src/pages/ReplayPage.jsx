import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion as Motion } from 'framer-motion'
import { Chart as ChartJS, LogarithmicScale } from 'chart.js'
import { Bar, Line } from 'react-chartjs-2'
import { Activity, Gauge, History, Play, Radiation, Sun, Wind, Zap } from 'lucide-react'
import PageTransition from '../components/PageTransition'
import Sidebar from '../components/Sidebar'
import Topbar from '../components/Topbar'
import AnimatedNumber from '../components/AnimatedNumber'
import '../components/Charts' // registers the base Chart.js components
import { useReplay } from '../context/ReplayContext'
import { fetchReplayEvents, formatReplayTime, scaleColor } from '../utils/replayApi'
import { severityColor } from '../utils/risk'
import '../styles/replay.css'

ChartJS.register(LogarithmicScale)

// Draws a vertical "now" line at the current replay frame.
const cursorPlugin = {
  id: 'replayCursor',
  afterDatasetsDraw(chart, _args, opts) {
    const i = opts?.index
    if (i == null || !chart.scales.x) return
    const x = chart.scales.x.getPixelForValue(i)
    const { top, bottom } = chart.chartArea
    const ctx = chart.ctx
    ctx.save()
    ctx.strokeStyle = 'rgba(96, 165, 250, 0.9)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(x, top)
    ctx.lineTo(x, bottom)
    ctx.stroke()
    ctx.restore()
  },
}

const AXIS = {
  ticks: { color: '#94a3b8', font: { family: 'Fira Code', size: 11 }, maxRotation: 0, autoSkipPadding: 18 },
  grid: { color: 'rgba(255,255,255,0.06)' },
  border: { color: 'rgba(255,255,255,0.12)' },
}

function chartOptions({ index, yTitle, log = false, min, max, reverse = false }) {
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: { backgroundColor: '#1c1c25', borderColor: '#334155', borderWidth: 1, titleFont: { family: 'Fira Sans' }, bodyFont: { family: 'Fira Code' } },
      replayCursor: { index },
    },
    scales: {
      x: { ...AXIS },
      y: {
        ...AXIS,
        type: log ? 'logarithmic' : 'linear',
        min,
        max,
        reverse,
        title: { display: true, text: yTitle, color: '#94a3b8', font: { family: 'Fira Sans', size: 11 } },
      },
    },
  }
}

const kpColor = (kp) => (kp == null ? '#334155' : kp >= 7 ? '#ef4444' : kp >= 5 ? '#f59e0b' : kp >= 4 ? '#eab308' : '#22c55e')

function Kpi({ icon, label, value, unit, sub, color }) {
  const Icon = icon
  return (
    <div className="replay-kpi">
      <span className="replay-kpi-label">
        <Icon size={14} aria-hidden /> {label}
      </span>
      <span className="replay-kpi-value num" style={{ color }}>
        {value == null || /^[ABCMX]\d/.test(String(value)) ? value ?? '—' : <AnimatedNumber value={value} />}
        {value != null && unit && <small>{unit}</small>}
      </span>
      <span className="replay-kpi-sub">{sub}</span>
    </div>
  )
}

function EventPicker({ onStart, loading }) {
  const [events, setEvents] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const ctrl = new AbortController()
    fetchReplayEvents(ctrl.signal)
      .then(setEvents)
      .catch((e) => e.name !== 'AbortError' && setError(e.message))
    return () => ctrl.abort()
  }, [])

  return (
    <>
      <section className="replay-intro glass">
        <History size={22} aria-hidden />
        <div>
          <h2>Replay a real solar storm</h2>
          <p>
            Space weather is calm most days. Pick a historic storm to see how SolarSentinel would have responded,
            hour by hour. The values are real archived measurements (NASA OMNI2, NOAA GOES), and every impact is
            computed by the same rules the platform uses for live data.
          </p>
        </div>
      </section>

      {error && <p className="replay-error">{error}</p>}
      {!events && !error && <div className="replay-skeleton-grid">{[0, 1, 2].map((i) => <div key={i} className="replay-skeleton" />)}</div>}

      <div className="replay-events">
        {events?.map((ev, i) => (
          <Motion.article
            key={ev.id}
            className="replay-event glass"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.06, duration: 0.25 }}
          >
            <span className="replay-event-date mono">{formatReplayTime(ev.stats.start).split(' · ')[0]}</span>
            <h3>{ev.title}</h3>
            <p className="replay-event-sub">{ev.subtitle}</p>
            <p className="replay-event-summary">{ev.summary}</p>
            <ul className="replay-event-stats">
              <li><span>Kp max</span><strong className="num">{ev.stats.kp_max ?? '—'}</strong></li>
              <li><span>Dst min</span><strong className="num">{ev.stats.dst_min_nT ?? '—'} nT</strong></li>
              <li><span>Peak flare</span><strong className="num">{ev.stats.flare_peak ?? '—'}</strong></li>
              <li><span>Protons</span><strong className="num">{ev.stats.proton_max_pfu != null ? Math.round(ev.stats.proton_max_pfu).toLocaleString() : '—'} pfu</strong></li>
            </ul>
            <p className="replay-event-india"><strong>India:</strong> {ev.india_angle}</p>
            <button type="button" className="btn btn-primary replay-start" onClick={() => onStart(ev.id)} disabled={loading}>
              <Play size={16} aria-hidden /> Replay this storm
            </button>
          </Motion.article>
        ))}
      </div>
    </>
  )
}

function Theater() {
  const r = useReplay()
  const { event, frame, index } = r
  const frames = event.frames
  const labels = useMemo(
    () => frames.map((f) => (f.t.slice(11, 13) === '00' ? f.t.slice(5, 10).replace('-', '/') : f.t.slice(11, 16))),
    [frames],
  )

  const kpData = useMemo(
    () => ({ labels, datasets: [{ data: frames.map((f) => f.kp), backgroundColor: frames.map((f) => kpColor(f.kp)), borderRadius: 2, barPercentage: 1, categoryPercentage: 0.9 }] }),
    [frames, labels],
  )
  const dstData = useMemo(
    () => ({ labels, datasets: [{ data: frames.map((f) => f.dst_nT), borderColor: '#e2e8f0', backgroundColor: 'rgba(226,232,240,0.08)', fill: true, pointRadius: 0, borderWidth: 2, spanGaps: false, tension: 0.25 }] }),
    [frames, labels],
  )
  const windData = useMemo(
    () => ({ labels, datasets: [{ data: frames.map((f) => f.speed_km_s), borderColor: '#60a5fa', pointRadius: 0, borderWidth: 2, spanGaps: false, tension: 0.25 }] }),
    [frames, labels],
  )
  const bzData = useMemo(
    () => ({ labels, datasets: [{ data: frames.map((f) => f.bz_nT), borderColor: '#f472b6', pointRadius: 0, borderWidth: 2, spanGaps: false, tension: 0.2 }] }),
    [frames, labels],
  )
  const xrayData = useMemo(
    () => ({ labels, datasets: [{ data: frames.map((f) => f.xray_flux_w_m2), borderColor: '#f97316', backgroundColor: 'rgba(249,115,22,0.1)', fill: true, pointRadius: 0, borderWidth: 2, spanGaps: false }] }),
    [frames, labels],
  )
  const protonData = useMemo(
    () => ({ labels, datasets: [{ data: frames.map((f) => (f.proton_10mev_pfu > 0 ? f.proton_10mev_pfu : null)), borderColor: '#facc15', pointRadius: 0, borderWidth: 2, spanGaps: false }] }),
    [frames, labels],
  )

  const sev = severityColor(frame?.storm_metadata?.severity_color) || '#22c55e'
  const grid = frame?.grid_heatmap_triggers ?? []
  const counts = grid.reduce((a, g) => ({ ...a, [g.alert_level]: (a[g.alert_level] || 0) + 1 }), {})
  const progress = (index / Math.max(1, r.total - 1)) * 100

  return (
    <div className="replay-theater">
      <section className="replay-hero glass" style={{ '--sev': sev }}>
        <div>
          <span className="replay-hero-label">Replaying · {event.subtitle}</span>
          <h2>{event.title}</h2>
          <p className="replay-hero-time mono">{formatReplayTime(frame?.t)}</p>
        </div>
        <div className="replay-hero-storm">
          <span>Storm class</span>
          <strong style={{ color: sev }}>{frame?.storm_metadata?.storm_class}</strong>
          <span className="mono">L1 → Earth: {frame?.storm_metadata?.formatted_eta}</span>
        </div>
        <div className="replay-progress" aria-hidden>
          <span style={{ width: `${progress}%` }} />
          {event.milestones.map((m) => {
            const i = frames.findIndex((f) => f.t === m.t)
            if (i < 0) return null
            return <i key={m.t + m.label} className={`kind-${m.kind}`} style={{ left: `${(i / Math.max(1, r.total - 1)) * 100}%` }} title={m.label} />
          })}
        </div>
      </section>

      <div className="replay-kpis">
        <Kpi icon={Gauge} label="Kp index" value={frame?.kp?.toFixed(1)} sub={frame?.g_scale != null ? `NOAA G${frame.g_scale}` : 'no data'} color={kpColor(frame?.kp)} />
        <Kpi icon={Activity} label="Dst" value={frame?.dst_nT} unit=" nT" sub="ring current" color={frame?.dst_nT != null && frame.dst_nT <= -250 ? '#ef4444' : frame?.dst_nT <= -100 ? '#f59e0b' : undefined} />
        <Kpi icon={Wind} label="Solar wind" value={frame?.speed_km_s != null ? Math.round(frame.speed_km_s) : null} unit=" km/s" sub={frame?.speed_km_s == null ? 'no L1 measurement' : 'at L1'} />
        <Kpi icon={Zap} label="Bz (GSM)" value={frame?.bz_nT?.toFixed(1)} unit=" nT" sub={frame?.bz_nT != null && frame.bz_nT < -10 ? 'strongly southward' : 'magnetic field'} color={frame?.bz_nT != null && frame.bz_nT < -10 ? '#f472b6' : undefined} />
        <Kpi icon={Sun} label="X-ray" value={frame?.flare_class} sub={frame?.r_scale ? `NOAA R${frame.r_scale}` : 'no blackout'} color={scaleColor(frame?.r_scale)} />
        <Kpi icon={Radiation} label="Protons ≥10 MeV" value={frame?.proton_10mev_pfu != null ? Math.round(frame.proton_10mev_pfu).toLocaleString() : null} unit=" pfu" sub={frame?.s_scale ? `NOAA S${frame.s_scale}` : 'below S1'} color={scaleColor(frame?.s_scale)} />
      </div>

      <div className="replay-body">
        <div className="replay-charts">
          <figure className="replay-chart glass">
            <figcaption>Kp index <span>(geomagnetic activity, 0–9)</span></figcaption>
            <div className="replay-chart-canvas"><Bar data={kpData} options={chartOptions({ index, yTitle: 'Kp', min: 0, max: 9 })} plugins={[cursorPlugin]} /></div>
          </figure>
          <figure className="replay-chart glass">
            <figcaption>Dst <span>(storm strength; more negative = stronger)</span></figcaption>
            <div className="replay-chart-canvas"><Line data={dstData} options={chartOptions({ index, yTitle: 'nT' })} plugins={[cursorPlugin]} /></div>
          </figure>
          <figure className="replay-chart glass">
            <figcaption>Solar wind speed <span>(km/s at L1; gaps = no measurement)</span></figcaption>
            <div className="replay-chart-canvas"><Line data={windData} options={chartOptions({ index, yTitle: 'km/s' })} plugins={[cursorPlugin]} /></div>
          </figure>
          <figure className="replay-chart glass">
            <figcaption>IMF Bz <span>(nT; southward/negative drives storms)</span></figcaption>
            <div className="replay-chart-canvas"><Line data={bzData} options={chartOptions({ index, yTitle: 'nT' })} plugins={[cursorPlugin]} /></div>
          </figure>
          <figure className="replay-chart glass">
            <figcaption>X-ray flux <span>(W/m², log; C=1e-6, M=1e-5, X=1e-4)</span></figcaption>
            <div className="replay-chart-canvas"><Line data={xrayData} options={chartOptions({ index, yTitle: 'W/m²', log: true, min: 1e-7, max: 1e-2 })} plugins={[cursorPlugin]} /></div>
          </figure>
          <figure className="replay-chart glass">
            <figcaption>Protons ≥10 MeV <span>(pfu, log; S1 = 10)</span></figcaption>
            <div className="replay-chart-canvas"><Line data={protonData} options={chartOptions({ index, yTitle: 'pfu', log: true, min: 0.1, max: 1e5 })} plugins={[cursorPlugin]} /></div>
          </figure>
        </div>

        <aside className="replay-side">
          <section className="replay-panel glass">
            <h3>Impact now</h3>
            <div className="replay-grid-counts">
              <span className="red"><strong className="num">{counts.RED || 0}</strong> red</span>
              <span className="yellow"><strong className="num">{counts.YELLOW || 0}</strong> yellow</span>
              <span className="green"><strong className="num">{counts.GREEN || 0}</strong> green</span>
            </div>
            <p className="replay-muted">India grid regions (of {grid.length})</p>
            <ul className="replay-avi">
              {(frame?.aviation_alerts ?? []).map((a) => (
                <li key={a.route_id}>
                  <span className="mono">{a.route_id}</span>
                  <em className={`st-${String(a.status).toLowerCase()}`}>{a.status}</em>
                </li>
              ))}
            </ul>
            <div className="replay-links">
              <Link to="/magstorm">MagStorm view →</Link>
              <Link to="/grid-heatmap">Grid map →</Link>
            </div>
          </section>

          <section className="replay-panel glass">
            <h3>Timeline</h3>
            <ol className="replay-milestones">
              {event.milestones.map((m) => {
                const i = frames.findIndex((f) => f.t === m.t)
                const state = i < 0 ? 'future' : i < index ? 'past' : i === index ? 'now' : 'future'
                return (
                  <li key={m.t + m.label} className={`${state} kind-${m.kind}`}>
                    <button type="button" onClick={() => i >= 0 && r.seek(i)}>
                      <span className="mono">{m.t.slice(5, 10).replace('-', '/')} {m.t.slice(11, 16)}</span>
                      <span>{m.label}</span>
                      {m.derived && <small>from data</small>}
                    </button>
                  </li>
                )
              })}
            </ol>
          </section>
        </aside>
      </div>

      <p className="replay-sources">
        Sources: {Object.values(event.sources).join(' · ')}. {event.notes}
      </p>
    </div>
  )
}

export default function ReplayPage() {
  const r = useReplay()
  return (
    <PageTransition>
      <div className="container" style={{ padding: '16px 0 34px' }}>
        <div className="split">
          <Sidebar />
          <main className="main">
            <Topbar title="Storm Replay" subtitle="Real historic storms, replayed through SolarSentinel's live rules" />
            {r.error && <p className="replay-error">{r.error}</p>}
            {r.active ? <Theater /> : <EventPicker onStart={r.start} loading={r.loading} />}
          </main>
        </div>
      </div>
    </PageTransition>
  )
}
