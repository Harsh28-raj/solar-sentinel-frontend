import { useEffect, useMemo, useState } from 'react'
import { motion as Motion } from 'framer-motion'
import { Bar, Line } from 'react-chartjs-2'
import PageTransition from '../components/PageTransition'
import Sidebar from '../components/Sidebar'
import Topbar from '../components/Topbar'
import L1Scene from '../components/science/L1Scene'
import AnimatedNumber from '../components/AnimatedNumber'
import '../components/Charts' // registers Chart.js components
import { useTelemetry } from '../context/TelemetryContext'
import { useViewMode } from '../context/ViewModeContext'
import { useReplay } from '../context/ReplayContext'
import { fetchBriefing } from '../utils/spaceWeatherApi'
import '../styles/science.css'

// ── Constants (standard values) ───────────────────────────────────────────────
const AU_KM = 1.496e8
const EARTH_SUN_MASS_RATIO = 3.003e-6
const L1_KM = 1.5e6 // value used by the platform's ETA
const NOAA_KP_FORECAST = 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json'
const NOAA_MAG = 'https://services.swpc.noaa.gov/products/summary/solar-wind-mag-field.json'

const fmt = (n, d = 0) => (n == null || !Number.isFinite(n) ? '—' : n.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d }))
const sci = (n, d = 2) => (n == null || !Number.isFinite(n) ? '—' : n.toExponential(d).replace('e', '×10^').replace('^+', '^'))

function flareFromFlux(f) {
  if (!f || f <= 0) return null
  const ladder = [['X', 1e-4], ['M', 1e-5], ['C', 1e-6], ['B', 1e-7], ['A', 1e-8]]
  for (const [l, b] of ladder) if (f >= b) return { letter: l, base: b, label: `${l}${(f / b).toFixed(1)}` }
  return { letter: 'A', base: 1e-8, label: 'A0' }
}

// Newell et al. (2007) solar-wind–magnetosphere coupling: dΦ/dt = v^(4/3) · Bt^(2/3) · sin^(8/3)(θ/2)
function newell(v, bt, bz) {
  if (![v, bt, bz].every(Number.isFinite) || bt <= 0) return null
  const cos = Math.max(-1, Math.min(1, bz / bt))
  const sinHalf = Math.sqrt((1 - cos) / 2)
  return Math.pow(v, 4 / 3) * Math.pow(bt, 2 / 3) * Math.pow(sinHalf, 8 / 3)
}
const NEWELL_QUIET = newell(400, 5, 0) // ≈ 3,400
const NEWELL_STORM = newell(700, 20, -20) // ≈ 45,800

// ── Building blocks ─────────────────────────────────────────────────────────
function Chapter({ n, id, title, lead, children }) {
  return (
    <Motion.section
      id={id}
      className="sci-chapter glass"
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
    >
      <header>
        <span className="sci-n mono">{String(n).padStart(2, '0')}</span>
        <div>
          <h2>{title}</h2>
          {lead && <p className="sci-lead">{lead}</p>}
        </div>
      </header>
      {children}
    </Motion.section>
  )
}

/** Equation with live values substituted, shown step by step (operator view). */
function Formula({ title, steps, note }) {
  return (
    <div className="sci-formula">
      {title && <span className="sci-formula-title">{title}</span>}
      <ol>
        {steps.map((s, i) => (
          <Motion.li
            key={i}
            className="mono"
            initial={{ opacity: 0, x: -6 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.12 * i, duration: 0.25 }}
          >
            {s}
          </Motion.li>
        ))}
      </ol>
      {note && <p className="sci-note">{note}</p>}
    </div>
  )
}

function Simple({ children }) {
  return <p className="sci-simple">{children}</p>
}

function LogLadder({ marks, value, unit, label, min, max }) {
  const pos = (x) => ((Math.log10(x) - Math.log10(min)) / (Math.log10(max) - Math.log10(min))) * 100
  const p = value ? Math.max(0, Math.min(100, pos(value))) : null
  return (
    <div className="sci-ladder" role="img" aria-label={`${label}: ${value ?? 'no data'} ${unit}`}>
      <div className="sci-ladder-track">
        {marks.map((m) => (
          <span key={m.label} className="sci-ladder-mark" style={{ left: `${pos(m.at)}%`, '--c': m.color }}>
            <i />
            <b>{m.label}</b>
          </span>
        ))}
        {p != null && (
          <Motion.span className="sci-ladder-now" initial={{ left: '0%' }} animate={{ left: `${p}%` }} transition={{ duration: 1, ease: [0.2, 0.8, 0.2, 1] }}>
            <em>{label}</em>
          </Motion.span>
        )}
      </div>
    </div>
  )
}

const AXIS = { ticks: { color: '#94a3b8', font: { family: 'Fira Code', size: 11 } }, grid: { color: 'rgba(255,255,255,0.06)' } }

// ── Page ─────────────────────────────────────────────────────────────────────
export default function SciencePage() {
  const t = useTelemetry()
  const { isOperator } = useViewMode()
  const r = useReplay()
  const [briefing, setBriefing] = useState(null)
  const [kpSeries, setKpSeries] = useState(null)
  const [mag, setMag] = useState(null)

  useEffect(() => {
    const ctrl = new AbortController()
    fetchBriefing(ctrl.signal).then(setBriefing).catch(() => {})
    fetch(NOAA_KP_FORECAST, { signal: ctrl.signal }).then((res) => res.json()).then(setKpSeries).catch(() => {})
    fetch(NOAA_MAG, { signal: ctrl.signal }).then((res) => res.json()).then((d) => setMag(Array.isArray(d) ? d[0] : null)).catch(() => {})
    return () => ctrl.abort()
  }, [])

  const live = useMemo(() => {
    const replay = r.active && r.frame
    const v = replay ? r.frame.speed_km_s : Number.parseFloat(t.solarWindSpeed)
    const kp = replay ? r.frame.kp : Number.parseFloat(t.kpIndex)
    const bz = replay ? r.frame.bz_nT : mag?.bz_gsm ?? briefing?.inputs?.bz_gsm_nt
    const bt = replay ? null : mag?.bt
    const flux = replay ? r.frame.xray_flux_w_m2 : briefing?.inputs?.xray_flux_w_m2
    const protons = replay ? r.frame.proton_10mev_pfu : t.satData?.metadata?.proton_flux
    return {
      v: Number.isFinite(v) ? v : null,
      kp: Number.isFinite(kp) ? kp : null,
      bz: Number.isFinite(bz) ? bz : null,
      bt: Number.isFinite(bt) ? bt : null,
      flux: Number.isFinite(flux) ? flux : null,
      protons: Number.isFinite(protons) ? protons : null,
      aurora: replay ? null : briefing?.inputs?.aurora_north_boundary_lat ?? null,
      replay: Boolean(replay),
    }
  }, [r.active, r.frame, t.solarWindSpeed, t.kpIndex, t.satData, mag, briefing])

  // Derived science
  const l1Calc = AU_KM * Math.cbrt(EARTH_SUN_MASS_RATIO / 3)
  const etaSec = live.v ? L1_KM / live.v : null
  const etaMin = etaSec ? Math.round(etaSec / 60) : null
  const g = live.kp != null ? Math.max(0, Math.min(5, Math.floor(live.kp) - 4)) : null
  const ey = live.v != null && live.bz != null ? (-live.v * live.bz) / 1000 : null // mV/m, positive = southward IMF
  const coupling = newell(live.v, live.bt, live.bz)
  const flare = flareFromFlux(live.flux)
  const sScale = live.protons == null ? null : live.protons >= 1e5 ? 5 : live.protons >= 1e4 ? 4 : live.protons >= 1e3 ? 3 : live.protons >= 100 ? 2 : live.protons >= 10 ? 1 : 0
  const ai = t.flareData

  // Highest-risk satellite and its factor breakdown
  const topSat = useMemo(() => {
    const list = t.allSatellites || []
    return list.length ? [...list].sort((a, b) => (b.riskScore ?? 0) - (a.riskScore ?? 0))[0] : null
  }, [t.allSatellites])
  const factors = topSat?.raw?.risk_factors ?? []
  const factorTotal = factors.reduce((s, f) => s + (f.points || 0), 0)

  // ETA vs speed curve
  const etaCurve = useMemo(() => {
    const speeds = Array.from({ length: 25 }, (_, i) => 250 + i * 50)
    return {
      labels: speeds,
      datasets: [
        { data: speeds.map((s) => L1_KM / s / 60), borderColor: '#60a5fa', pointRadius: 0, borderWidth: 2, tension: 0.3 },
        {
          data: speeds.map((s) => (live.v && Math.abs(s - live.v) < 25 ? L1_KM / live.v / 60 : null)),
          borderColor: '#f97316',
          backgroundColor: '#f97316',
          pointRadius: 7,
          showLine: false,
        },
      ],
    }
  }, [live.v])

  // NOAA Kp: observed week + official forecast
  const kpChart = useMemo(() => {
    if (!Array.isArray(kpSeries)) return null
    const rows = kpSeries.filter((d) => d && d.time_tag && Number.isFinite(Number(d.kp))).slice(-56)
    return {
      labels: rows.map((d) => `${d.time_tag.slice(5, 10).replace('-', '/')} ${d.time_tag.slice(11, 13)}h`),
      datasets: [
        {
          data: rows.map((d) => Number(d.kp)),
          backgroundColor: rows.map((d) => {
            const k = Number(d.kp)
            const base = k >= 7 ? '239,68,68' : k >= 5 ? '245,158,11' : k >= 4 ? '234,179,8' : '34,197,94'
            return d.observed === 'observed' ? `rgba(${base},0.9)` : `rgba(${base},0.35)`
          }),
          borderColor: rows.map((d) => (d.observed === 'observed' ? 'transparent' : 'rgba(255,255,255,0.35)')),
          borderWidth: rows.map((d) => (d.observed === 'observed' ? 0 : 1)),
          borderRadius: 2,
        },
      ],
      predicted: rows.filter((d) => d.observed !== 'observed'),
    }
  }, [kpSeries])
  const forecastMax = kpChart?.predicted?.length ? Math.max(...kpChart.predicted.map((d) => Number(d.kp))) : null

  const chapters = [
    ['l1', 'The early-warning line'],
    ['eta', 'How much warning?'],
    ['flares', 'Measuring flares'],
    ['coupling', 'Will it hit us?'],
    ['kp', 'Storms & forecast'],
    ['radiation', 'Radiation'],
    ['satellites', 'Satellites'],
    ['aurora', 'Aurora'],
  ]

  return (
    <PageTransition>
      <div className="container" style={{ padding: '16px 0 34px' }}>
        <div className="split">
          <Sidebar />
          <main className="main sci-root">
            <Topbar
              title={isOperator ? 'Mission Science' : 'How It Works'}
              subtitle={isOperator ? 'Every calculation behind SolarSentinel, with live values plugged in' : 'From the Sun to your phone, step by step'}
            />

            <nav className="sci-toc" aria-label="Chapters">
              {chapters.map(([id, label], i) => (
                <a key={id} href={`#${id}`}>
                  <span className="mono">{String(i + 1).padStart(2, '0')}</span> {label}
                </a>
              ))}
            </nav>

            {live.replay && <p className="sci-replay-note">Showing values from the Storm Replay ({r.event.title}). Exit the replay to see live data.</p>}

            <Chapter n={1} id="l1" title="The early-warning line" lead="Storms are spotted 1.5 million km before they reach Earth.">
              <L1Scene speed={live.v} etaMinutes={etaMin} />
              <Simple>
                Between the Sun and Earth there is a balance point called <strong>L1</strong>, where the Sun's and Earth's gravity
                (plus the orbit) cancel out. Spacecraft like NASA's ACE and NOAA's DSCOVR park there and measure the solar wind
                before it reaches us, like a weather station placed upwind.
              </Simple>
              {isOperator && (
                <Formula
                  title="L1 distance (Hill-sphere approximation)"
                  steps={[
                    'r ≈ R · (m / 3M)^(1/3)',
                    `r ≈ ${sci(AU_KM, 3)} km · (${sci(EARTH_SUN_MASS_RATIO, 3)} / 3)^(1/3)`,
                    `r ≈ ${sci(AU_KM, 3)} km · ${(Math.cbrt(EARTH_SUN_MASS_RATIO / 3)).toFixed(5)}`,
                    `r ≈ ${fmt(l1Calc)} km  ≈ 1.5 million km`,
                  ]}
                  note="R = Sun–Earth distance (1 AU), m/M = Earth/Sun mass ratio. SolarSentinel uses 1,500,000 km."
                />
              )}
            </Chapter>

            <Chapter n={2} id="eta" title="How much warning do we get?" lead="Warning time = distance ÷ solar-wind speed.">
              <div className="sci-bigstat">
                <AnimatedNumber className="num" value={etaMin ?? '—'} />
                <small>minutes from L1 to Earth at {fmt(live.v)} km/s{live.replay && live.v == null ? ' (no L1 measurement in this hour)' : ''}</small>
              </div>
              <Simple>
                The faster the wind, the less warning: about an hour on a normal day, but only 15–20 minutes during the fastest
                storms. This is the platform's "storm ETA". It is the travel time of wind already measured at L1, not a forecast
                of a future eruption.
              </Simple>
              {isOperator && (
                <div className="sci-grid-2">
                  <Formula
                    title="Transit time L1 → Earth"
                    steps={['t = d / v', `t = ${fmt(L1_KM)} km ÷ ${fmt(live.v, 1)} km/s`, `t = ${fmt(etaSec)} s ≈ ${etaMin ?? '—'} min`]}
                    note="Assumes constant speed along the Sun–Earth line."
                  />
                  <figure className="sci-chart">
                    <figcaption>Warning time vs solar-wind speed (orange = now)</figcaption>
                    <div className="sci-chart-canvas">
                      <Line
                        data={etaCurve}
                        options={{
                          responsive: true,
                          maintainAspectRatio: false,
                          plugins: { legend: { display: false }, tooltip: { enabled: false } },
                          scales: {
                            x: { ...AXIS, title: { display: true, text: 'km/s', color: '#94a3b8' }, ticks: { ...AXIS.ticks, maxTicksLimit: 7 } },
                            y: { ...AXIS, title: { display: true, text: 'minutes', color: '#94a3b8' } },
                          },
                        }}
                      />
                    </div>
                  </figure>
                </div>
              )}
            </Chapter>

            <Chapter n={3} id="flares" title="Measuring solar flares" lead="Flares are graded by X-ray brightness on a ×10 scale, like earthquakes.">
              <LogLadder
                min={1e-8}
                max={1e-3}
                value={live.flux}
                unit="W/m²"
                label={flare ? `Now: ${flare.label}` : 'Now'}
                marks={[
                  { label: 'A', at: 1e-8, color: '#64748b' },
                  { label: 'B', at: 1e-7, color: '#22c55e' },
                  { label: 'C', at: 1e-6, color: '#eab308' },
                  { label: 'M', at: 1e-5, color: '#f59e0b' },
                  { label: 'X', at: 1e-4, color: '#ef4444' },
                ]}
              />
              <Simple>
                NOAA's GOES satellites measure the Sun's X-rays every minute. Each letter is ten times stronger than the one
                before: an X-class flare is 10× an M and 100× a C. M and X flares can black out HF radio on the day side of Earth
                within minutes, because X-rays travel at the speed of light.
              </Simple>
              {isOperator && (
                <div className="sci-grid-2">
                  <Formula
                    title="Class from measured flux (NOAA GOES, 0.1–0.8 nm)"
                    steps={[
                      'class = letter for 10^⌊log₁₀ F⌋ , number = F / 10^⌊log₁₀ F⌋',
                      `F = ${sci(live.flux)} W/m²`,
                      flare ? `${flare.letter} (≥ ${sci(flare.base, 0)}) · ${(live.flux / flare.base).toFixed(1)} → ${flare.label}` : '—',
                    ]}
                  />
                  <Formula
                    title="AI estimate (experimental CNN on NASA SDO AIA 94 Å)"
                    steps={[
                      'image → grayscale 128×128 → 3 conv blocks → FC → ŷ = log₁₀ F',
                      `ŷ = ${ai?.predictedLogFlux != null ? Number(ai.predictedLogFlux).toFixed(3) : '—'}`,
                      `F̂ = 10^ŷ = ${sci(ai?.realSpaceFlux)} W/m² → ${ai?.flareClass ?? '—'}`,
                    ]}
                    note={`NOAA measured: ${ai?.measuredFlareClass ?? flare?.label ?? '—'}. In validation the CNN was right on average (≈4× error) but missed individual flares, so NOAA's value is authoritative.`}
                  />
                </div>
              )}
            </Chapter>

            <Chapter n={4} id="coupling" title="Will the storm hit us?" lead="Only solar wind with a southward magnetic field opens Earth's magnetic shield.">
              <div className="sci-bz">
                <div className={`sci-bz-arrow ${live.bz != null && live.bz < 0 ? 'south' : 'north'}`} aria-hidden>
                  <span style={{ transform: `rotate(${live.bz != null && live.bz < 0 ? 180 : 0}deg)` }}>↑</span>
                </div>
                <div>
                  <span className="sci-bz-value num">{live.bz != null ? `${live.bz > 0 ? '+' : ''}${live.bz.toFixed(1)} nT` : '—'}</span>
                  <p>
                    {live.bz == null
                      ? 'No magnetic-field reading right now.'
                      : live.bz <= -10
                      ? 'Strongly southward: energy pours into Earth\'s magnetic field. Storm conditions likely.'
                      : live.bz < 0
                      ? 'Southward: some energy gets in.'
                      : 'Northward: Earth\'s magnetic shield stays mostly closed.'}
                  </p>
                </div>
              </div>
              <Simple>
                Think of Earth's magnetic field as a door. The solar wind carries its own magnetic field (Bz). When it points
                south, opposite to Earth's, the fields connect and the door opens, letting energy in. A fast wind with a strong
                southward Bz is the recipe for a big storm.
              </Simple>
              {isOperator && (
                <div className="sci-grid-2">
                  <Formula
                    title="Dawn–dusk electric field (Burton et al. 1975)"
                    steps={['E_y = −v · B_z', `E_y = −${fmt(live.v, 0)} km/s · (${live.bz?.toFixed(1) ?? '—'} nT) × 10⁻³`, `E_y = ${ey != null ? ey.toFixed(2) : '—'} mV/m`]}
                    note="Positive E_y (southward Bz) drives the ring current; storms typically need > ~5 mV/m sustained for hours."
                  />
                  <Formula
                    title="Coupling function (Newell et al. 2007)"
                    steps={[
                      'dΦ/dt = v^(4/3) · B_T^(2/3) · sin^(8/3)(θ/2),  cos θ = B_z / B_T',
                      `v = ${fmt(live.v)} km/s, B_T = ${live.bt ?? '—'} nT, B_z = ${live.bz ?? '—'} nT`,
                      `dΦ/dt = ${fmt(coupling)}  (quiet ≈ ${fmt(NEWELL_QUIET)}, storm example ≈ ${fmt(NEWELL_STORM)})`,
                    ]}
                    note={live.replay ? 'B_T is not part of the replay dataset, so the coupling function is shown for live data only.' : 'Units (km/s)^4/3 nT^2/3. Reference values computed for v=400, B_T=5, B_z=0 and v=700, B_T=20, B_z=−20.'}
                  />
                </div>
              )}
            </Chapter>

            <Chapter n={5} id="kp" title="Geomagnetic storms and the forecast" lead="Kp (0–9) measures how disturbed Earth's magnetic field is; NOAA turns it into the G-scale.">
              <div className="sci-bigstat">
                <AnimatedNumber className="num" value={live.kp != null ? live.kp.toFixed(1) : '—'} />
                <small>Kp now · {g ? `G${g} storm` : 'no storm (below G1)'}</small>
              </div>
              {kpChart && !live.replay && (
                <figure className="sci-chart">
                  <figcaption>
                    NOAA planetary Kp: solid = observed (last days), faded = <strong>NOAA official forecast</strong>
                    {forecastMax != null && ` · forecast peak Kp ${forecastMax.toFixed(1)}`}
                  </figcaption>
                  <div className="sci-chart-canvas tall">
                    <Bar
                      data={kpChart}
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: { legend: { display: false } },
                        scales: { x: { ...AXIS, ticks: { ...AXIS.ticks, maxTicksLimit: 8, maxRotation: 0 } }, y: { ...AXIS, min: 0, max: 9 } },
                      }}
                    />
                  </div>
                </figure>
              )}
              <Simple>
                Magnetometers around the world measure how much the field wobbles. Kp 5 or more is a storm. The bars on the right
                are NOAA's official 3-day forecast. SolarSentinel shows it as published and does not make its own Kp forecast.
              </Simple>
              {isOperator && (
                <Formula
                  title="NOAA G-scale from Kp"
                  steps={['G = clamp(⌊Kp⌋ − 4, 0, 5)', `G = clamp(⌊${live.kp?.toFixed(2) ?? '—'}⌋ − 4, 0, 5) = ${g ?? '—'}`]}
                  note="G1 minor (Kp 5) · G2 moderate (6) · G3 strong (7) · G4 severe (8) · G5 extreme (9). Grid heatmap and aviation tables are selected from these levels."
                />
              )}
            </Chapter>

            <Chapter n={6} id="radiation" title="Radiation storms" lead="Fast protons from the Sun raise radiation for astronauts, polar flights and satellites.">
              <LogLadder
                min={0.1}
                max={1e5}
                value={live.protons}
                unit="pfu"
                label={live.protons != null ? `Now: ${fmt(live.protons, live.protons < 10 ? 2 : 0)} pfu` : 'Now'}
                marks={[
                  { label: 'S1', at: 10, color: '#eab308' },
                  { label: 'S2', at: 100, color: '#f59e0b' },
                  { label: 'S3', at: 1e3, color: '#f97316' },
                  { label: 'S4', at: 1e4, color: '#ef4444' },
                  { label: 'S5', at: 1e5, color: '#b91c1c' },
                ]}
              />
              <Simple>
                GOES counts protons with more than 10 MeV of energy. Above 10 "particle flux units" (pfu) NOAA declares a
                radiation storm, S1. Polar flights may reroute at S2–S3 because the magnetic field protects less near the poles.
              </Simple>
              {isOperator && (
                <Formula
                  title="NOAA S-scale (≥10 MeV integral proton flux)"
                  steps={['S1 ≥ 10 · S2 ≥ 10² · S3 ≥ 10³ · S4 ≥ 10⁴ · S5 ≥ 10⁵ pfu', `flux = ${fmt(live.protons, 2)} pfu → ${sScale ? `S${sScale}` : 'below S1'}`]}
                />
              )}
            </Chapter>

            <Chapter n={7} id="satellites" title="Satellites at risk" lead="Real orbits, live positions, and a transparent risk score.">
              <Simple>
                Every satellite's orbit comes from public tracking data (CelesTrak). SolarSentinel calculates where each one is
                right now and scores its risk from its orbit, today's space weather, whether it is over the poles or the South
                Atlantic Anomaly, and its age.
              </Simple>
              {topSat && (
                <div className="sci-sat">
                  <div className="sci-sat-head">
                    <strong>{topSat.name}</strong>
                    <span className="mono">
                      {topSat.orbit} · {fmt(topSat.altitudeKm)} km · score {fmt(topSat.riskScore, 1)}
                    </span>
                  </div>
                  <div className="sci-stack" role="img" aria-label={`Risk score breakdown for ${topSat.name}`}>
                    {factors.map((f, i) => (
                      <Motion.span
                        key={f.reason}
                        className={`seg seg-${i % 6}`}
                        initial={{ width: 0 }}
                        whileInView={{ width: `${(f.points / Math.max(100, factorTotal)) * 100}%` }}
                        viewport={{ once: true }}
                        transition={{ delay: 0.15 * i, duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}
                        title={`${f.reason}: +${f.points}`}
                      />
                    ))}
                  </div>
                  <ul className="sci-factors">
                    {factors.map((f, i) => (
                      <li key={f.reason}>
                        <i className={`seg-${i % 6}`} /> {f.reason} <b className="num">+{f.points}</b>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {isOperator && (
                <div className="sci-grid-2">
                  <Formula
                    title="Position (SGP4)"
                    steps={['TLE → SGP4 → position r in TEME frame', 'lon = atan2(y, x) − GMST(t)', 'lat = atan2(z, √(x² + y²)),  alt = |r| − 6371 km']}
                    note="Orbit class from mean motion n and eccentricity e: e > 0.25 HEO · n ≤ 1.1 GEO · n < 11.25 MEO · else LEO."
                  />
                  <Formula
                    title="Risk score (heuristic, 0–100)"
                    steps={[
                      'orbit (LEO 20 · GEO 35 · MEO/HEO 40)',
                      '+ X-ray (C 8 · M 20 · X 30) + Kp (≥4 6 · ≥5 15 · ≥7 25)',
                      '+ LEO over poles 12 / SAA 10 + 0.75·age (max 15)',
                      'CRITICAL > 75 · WARNING > 45',
                    ]}
                    note="Engineering weights, not fitted to anomaly records."
                  />
                </div>
              )}
            </Chapter>

            <Chapter n={8} id="aurora" title="Where can you see the aurora?" lead="NOAA's OVATION model maps where aurora is likely right now.">
              <div className="sci-lat">
                {[
                  ['Tromsø', 69.6],
                  ['Oslo', 59.9],
                  ['London', 51.5],
                  ['New York', 40.7],
                  ['Leh (Ladakh)', 34.2],
                  ['Delhi', 28.6],
                  ['Mumbai', 19.1],
                ].map(([city, lat]) => {
                  const visible = live.aurora != null && lat >= live.aurora
                  return (
                    <div key={city} className={`sci-lat-row${visible ? ' visible' : ''}`}>
                      <span>{city}</span>
                      <span className="mono">{lat}° N</span>
                      <span className="sci-lat-flag">{live.aurora == null ? '—' : visible ? 'Likely' : 'No'}</span>
                    </div>
                  )
                })}
              </div>
              <Simple>
                {live.aurora != null
                  ? `Right now aurora is likely north of about ${live.aurora}° N. India would need an extreme storm (Kp 8–9), like May 2024, when it was photographed from Ladakh.`
                  : 'The live aurora boundary is not available in replay mode.'}
              </Simple>
            </Chapter>

            <p className="sci-sources">
              Data: NOAA SWPC (solar wind, Bz, Bt, Kp and forecast, GOES X-ray and protons, OVATION aurora), NASA SDO, CelesTrak.
              References: Burton, McPherron & Russell (1975); Newell et al. (2007); NOAA Space Weather Scales.
            </p>
          </main>
        </div>
      </div>
    </PageTransition>
  )
}
