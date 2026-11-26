export function riskLevelFromScore(score) {
  // Same thresholds as the backend: CRITICAL > 75, WARNING > 45
  if (score > 75) return 'high'
  if (score > 45) return 'medium'
  return 'low'
}

export function riskColor(level) {
  switch (level) {
    case 'high':
      return 'var(--risk-high)'
    case 'medium':
    case 'normal':
      return 'var(--risk-med)'
    default:
      return 'var(--risk-low)'
  }
}

// Three.js cannot parse CSS variables via THREE.Color(). Use hex/rgb strings instead.
export function riskColorThree(level) {
  switch (level) {
    case 'high':
      return '#ff4d6d'
    case 'medium':
    case 'normal':
      return '#ffd166'
    default:
      return '#22c55e'
  }
}

export function formatRiskLabel(level) {
  if (!level) return ''
  if (level === 'medium') return 'Elevated'
  return level[0].toUpperCase() + level.slice(1)
}

// The MagStorm API sends raw severity colours (#00FF00 nominal, #FFA500 moderate,
// #8B0000 severe). Map them onto the design-system status colours so they read
// well on dark surfaces and match the rest of the UI.
export function severityColor(hex) {
  const v = String(hex || '').trim().toLowerCase()
  if (!v) return null
  if (/^#?(00ff00|0f0|22c55e)$/.test(v) || v === 'green') return '#22c55e'
  if (/^#?(ffa500|ffff00|f59e0b)$/.test(v) || v === 'orange' || v === 'yellow') return '#f59e0b'
  if (/^#?(8b0000|ff0000|f00|ef4444)$/.test(v) || v === 'red' || v === 'darkred') return '#ef4444'
  return hex
}

export function isSevereColor(hex) {
  const c = severityColor(hex)
  return c != null && c !== '#22c55e'
}

// "C-Class (Minor Fluctuations)" → "C-Class" for large stat tiles; the full
// string is still available as a tooltip / in detail views.
export function shortFlareClass(value) {
  if (value == null) return value
  return String(value).replace(/\s*\(.*\)\s*$/, '').trim()
}
