// Backend base URLs. Set the VITE_* variables in Vercel (Project → Settings →
// Environment Variables) to point at different deployments; they are read at build time.
const clean = (url) => url.replace(/\/$/, '')

export const FLARE_API_URL = clean(
  import.meta.env.VITE_FLARE_API_URL || 'https://solar-sentinel-backend.onrender.com'
)
export const MAGSTORM_API_URL = clean(
  import.meta.env.VITE_MAGSTORM_API_URL || 'https://solar-sentinel-backend-1.onrender.com'
)
export const SATELLITE_API_URL = clean(
  import.meta.env.VITE_SATELLITE_API_URL || 'https://solar-sentinel-backend-2.onrender.com'
)
