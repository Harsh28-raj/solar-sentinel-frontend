import { useMemo } from 'react'
import { useReducedMotion } from 'framer-motion'

/**
 * Animated (not-to-scale) Sun → L1 → Earth diagram.
 * Particle travel time on screen scales with the live solar-wind speed, so a
 * faster wind visibly streams faster. Distances are labelled with real values.
 */
export default function L1Scene({ speed, etaMinutes, compact = false }) {
  const reduce = useReducedMotion()
  const v = Number.isFinite(speed) && speed > 0 ? speed : 400
  // 400 km/s → 6 s across the screen; clamp so it stays watchable
  const duration = Math.max(1.8, Math.min(12, (400 / v) * 6))
  const particles = useMemo(
    () => Array.from({ length: 18 }, (_, i) => ({ id: i, y: 92 + ((i * 37) % 76) - 38, delay: (i * duration) / 18, r: 1.6 + ((i * 13) % 10) / 10 })),
    [duration],
  )

  return (
    <figure className={`l1-scene${compact ? ' compact' : ''}`}>
      <svg viewBox="0 0 900 200" role="img" aria-label={`Diagram: the Sun, the L1 point 1.5 million kilometres from Earth, and Earth. Solar wind at ${Math.round(v)} km/s takes about ${etaMinutes ?? '—'} minutes from L1 to Earth.`}>
        <defs>
          <radialGradient id="l1-sun" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fff7d6" />
            <stop offset="45%" stopColor="#fdba3b" />
            <stop offset="100%" stopColor="#f97316" />
          </radialGradient>
          <radialGradient id="l1-sun-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(249,115,22,0.45)" />
            <stop offset="100%" stopColor="rgba(249,115,22,0)" />
          </radialGradient>
          <radialGradient id="l1-earth" cx="35%" cy="35%" r="70%">
            <stop offset="0%" stopColor="#93c5fd" />
            <stop offset="60%" stopColor="#2563eb" />
            <stop offset="100%" stopColor="#1e3a8a" />
          </radialGradient>
          <linearGradient id="l1-wind" x1="0" x2="1">
            <stop offset="0%" stopColor="rgba(253,186,59,0.5)" />
            <stop offset="100%" stopColor="rgba(96,165,250,0.15)" />
          </linearGradient>
        </defs>

        {/* Sun */}
        <circle cx="70" cy="100" r="95" fill="url(#l1-sun-glow)" />
        <circle cx="70" cy="100" r="58" fill="url(#l1-sun)" />

        {/* Sun–Earth line */}
        <line x1="130" y1="100" x2="820" y2="100" stroke="rgba(255,255,255,0.12)" strokeDasharray="4 6" />

        {/* Solar wind particles */}
        {particles.map((p) => (
          <circle key={p.id} r={p.r} cy={p.y} fill="url(#l1-wind)" className="l1-particle">
            {!reduce && (
              <animate attributeName="cx" from="130" to="790" dur={`${duration}s`} begin={`${p.delay}s`} repeatCount="indefinite" />
            )}
            {!reduce && <animate attributeName="opacity" values="0;0.9;0.9;0" dur={`${duration}s`} begin={`${p.delay}s`} repeatCount="indefinite" />}
          </circle>
        ))}

        {/* L1 point and monitor */}
        <g transform="translate(690 100)">
          <circle r="22" fill="none" stroke="rgba(96,165,250,0.35)" strokeDasharray="3 4">
            {!reduce && <animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="20s" repeatCount="indefinite" />}
          </circle>
          <rect x="-6" y="-4" width="12" height="8" rx="1.5" fill="#cbd5e1" />
          <rect x="-20" y="-2" width="12" height="4" fill="#60a5fa" />
          <rect x="8" y="-2" width="12" height="4" fill="#60a5fa" />
          <text y="-32" textAnchor="middle" className="l1-label strong">L1</text>
          <text y="44" textAnchor="middle" className="l1-label">DSCOVR / ACE</text>
        </g>

        {/* Earth */}
        <circle cx="830" cy="100" r="26" fill="url(#l1-earth)" />
        <path d="M812 92 q10 -8 20 0 t18 4" stroke="rgba(255,255,255,0.35)" fill="none" strokeWidth="2" />
        <text x="830" y="148" textAnchor="middle" className="l1-label strong">Earth</text>
        <text x="70" y="182" textAnchor="middle" className="l1-label strong">Sun</text>

        {/* Distance brackets */}
        <g className="l1-bracket">
          <path d="M690 160 v8 h140 v-8" fill="none" />
          <text x="760" y="186" textAnchor="middle" className="l1-label">1.5 million km · ~{etaMinutes ?? '—'} min</text>
        </g>
        {!compact && (
          <g className="l1-bracket">
            <path d="M130 22 v-8 h560 v8" fill="none" />
            <text x="410" y="10" textAnchor="middle" className="l1-label">148 million km · solar wind takes 2–5 days · light takes 8 min</text>
          </g>
        )}
      </svg>
      <figcaption>Not to scale. Particle speed follows the live solar wind ({Math.round(v)} km/s).</figcaption>
    </figure>
  )
}
