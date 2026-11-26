import { useState } from 'react'
import { motion as Motion } from 'framer-motion'
import { Info, Sun } from 'lucide-react'
import { REGION_COLORS, regionLevel, useSolarActivity } from '../utils/solarActivityApi'
import { shortFlareClass } from '../utils/risk'
import '../styles/disk.css'

function fmtTime(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  return `${d.toISOString().slice(5, 10).replace('-', '/')} ${d.toISOString().slice(11, 16)} UTC`
}

/**
 * Live solar disk: NASA SDO/HMI white-light image with NOAA active regions placed on
 * the visible sunspots. Each region shows NOAA's flare counts and official C/M/X
 * probabilities. The AI estimate (from a different SDO channel) is shown as text only.
 */
export default function SolarDiskViewer({ riskLevel, flareClass }) {
  const { data, error } = useSolarActivity()
  const [focus, setFocus] = useState(null)
  const regions = (data?.regions ?? []).filter((r) => r.on_disk_in_image)
  const cx = data?.image.disk_center[0] ?? 0.5
  const cy = data?.image.disk_center[1] ?? 0.5
  const R = data?.image.disk_radius ?? 0.47

  return (
    <div className="disk-layout">
      <figure className="disk-figure">
        <div className="disk-frame">
          {data && <img className="disk-image" src={data.image.url} alt={`NASA SDO white-light image of the Sun, ${fmtTime(data.image.time)}`} loading="lazy" />}
          {!data && !error && <div className="disk-loading" aria-hidden />}
          {data && (
            <svg className="disk-overlay" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden>
              {/* heliographic grid: equator, central meridian, ±30° latitude */}
              <ellipse cx={cx} cy={cy} rx={R} ry={R} className="disk-grid" />
              <line x1={cx - R} y1={cy} x2={cx + R} y2={cy} className="disk-grid" />
              <line x1={cx} y1={cy - R} x2={cx} y2={cy + R} className="disk-grid" />
              {[30, -30].map((lat) => {
                const y = cy - R * Math.sin((lat * Math.PI) / 180)
                const half = R * Math.cos((lat * Math.PI) / 180)
                return <line key={lat} x1={cx - half} y1={y} x2={cx + half} y2={y} className="disk-grid faint" />
              })}
            </svg>
          )}
          {regions.map((r, i) => {
            const lvl = regionLevel(r)
            const active = focus === r.region
            return (
              <Motion.button
                key={r.region}
                type="button"
                className={`disk-marker lvl-${lvl}${active ? ' is-active' : ''}${r.image_x > 0.82 ? ' edge-right' : r.image_x < 0.18 ? ' edge-left' : ''}`}
                style={{ left: `${r.image_x * 100}%`, top: `${r.image_y * 100}%`, '--c': REGION_COLORS[lvl] }}
                initial={{ opacity: 0, scale: 0.4 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.1 + i * 0.08, duration: 0.3 }}
                onMouseEnter={() => setFocus(r.region)}
                onMouseLeave={() => setFocus(null)}
                onFocus={() => setFocus(r.region)}
                onBlur={() => setFocus(null)}
                aria-label={`Active region ${r.region} at ${r.location_reported}. NOAA flare probability C ${r.probability.C}%, M ${r.probability.M}%, X ${r.probability.X}%`}
              >
                <span className="disk-marker-ring" />
                <span className="disk-marker-label">AR {r.region}</span>
              </Motion.button>
            )
          })}
          <span className="disk-compass n">N</span>
          <span className="disk-compass e">E</span>
          <span className="disk-compass w">W</span>
        </div>
        <figcaption>
          {data ? (
            <>
              <Sun size={12} aria-hidden /> {data.image.source} · {fmtTime(data.image.time)} · regions: NOAA SWPC
            </>
          ) : error ? (
            error
          ) : (
            'Loading the live Sun…'
          )}
        </figcaption>
      </figure>

      <div className="disk-side">
        <section className="disk-panel">
          <h4>Active regions on the disk</h4>
          {data && regions.length === 0 && <p className="disk-muted">No numbered active regions on the visible disk right now.</p>}
          <ul className="disk-regions">
            {regions.map((r) => {
              const lvl = regionLevel(r)
              return (
                <li
                  key={r.region}
                  className={focus === r.region ? 'is-active' : undefined}
                  onMouseEnter={() => setFocus(r.region)}
                  onMouseLeave={() => setFocus(null)}
                >
                  <span className="disk-dot" style={{ background: REGION_COLORS[lvl] }} />
                  <div>
                    <strong>AR {r.region}</strong> <span className="mono">{r.location_reported}</span>
                    <small>
                      {r.number_spots ?? 0} spot{r.number_spots === 1 ? '' : 's'} · {r.area_millionths ?? 0} MSH
                      {r.mag_class ? ` · ${r.mag_class}` : ''}
                      {r.flares_today.M || r.flares_today.X ? ` · flares today: ${r.flares_today.M}M ${r.flares_today.X}X` : r.flares_today.C ? ` · ${r.flares_today.C} C-flares today` : ''}
                    </small>
                  </div>
                  <span className="disk-prob mono" title="NOAA official flare probability, next 24 h">
                    C {r.probability.C}% · M {r.probability.M}% · X {r.probability.X}%
                  </span>
                </li>
              )
            })}
          </ul>
        </section>

        <section className="disk-panel">
          <h4>Flares (NOAA GOES)</h4>
          <ul className="disk-flares">
            {(data?.flares_24h ?? []).slice(0, 5).map((f) => (
              <li key={f.peak_time}>
                <strong className="mono">{f.class}</strong>
                <span>{fmtTime(f.peak_time)}</span>
              </li>
            ))}
            {data && data.flares_24h.length === 0 && <li className="disk-muted">No flares in the last 24 h.</li>}
          </ul>
          {data?.strongest_flare_7d && (
            <p className="disk-muted">
              Strongest in 7 days: <strong className="mono">{data.strongest_flare_7d.class}</strong> at {fmtTime(data.strongest_flare_7d.peak_time)}
            </p>
          )}
          {flareClass && (
            <p className="disk-muted">
              AI estimate (experimental): <strong>{shortFlareClass(flareClass)}</strong>
              {riskLevel ? ` · ${String(riskLevel).toLowerCase()} risk` : ''}
            </p>
          )}
        </section>

        <p className="disk-note">
          <Info size={12} aria-hidden /> Markers are NOAA active regions, where flares erupt, placed on NASA's latest sunspot image.
          NOAA's flare list gives class and time but not position.
        </p>
      </div>
    </div>
  )
}
