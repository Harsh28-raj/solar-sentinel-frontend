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
