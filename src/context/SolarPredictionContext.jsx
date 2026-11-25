
import { createContext, useCallback, useContext, useState } from 'react'
import { fetchLivePrediction, fetchManualPrediction, fetchBackendHealth } from '../utils/solarPredictionApi'

const SolarPredictionContext = createContext(null)

// ── Predict Live policy ──────────────────────────────────────────────────────
// One result per clock-aligned 15-minute window (e.g. 13:15–13:30), matching how
// often NASA SDO publishes a new image. Clicking again inside the window returns the
// same result, even after a page reload. The model's output is shown as-is, next to
// NOAA's measured class (measuredFlareClass).
const LIVE_WINDOW_MS = 15 * 60 * 1000
const LIVE_CACHE_KEY = 'solarSentinel.livePrediction.v2' // v2: drops results cached by the old capped/random API

function currentWindow() {
  return Math.floor(Date.now() / LIVE_WINDOW_MS)
}

function readLiveCache() {
  try {
    const raw = window.localStorage.getItem(LIVE_CACHE_KEY)
    if (!raw) return null
    const { window: win, result } = JSON.parse(raw)
    return win === currentWindow() && result ? result : null
  } catch {
    return null
  }
}

function writeLiveCache(result) {
  try {
    window.localStorage.setItem(LIVE_CACHE_KEY, JSON.stringify({ window: currentWindow(), result }))
  } catch { /* storage unavailable: result still shown, just not persisted */ }
}

export function SolarPredictionProvider({ children }) {
  // Backend health
  const [health, setHealth] = useState(null)      // null | { status, scope }
  const [healthLoading, setHealthLoading] = useState(false)

  // Prediction result
  const [prediction, setPrediction] = useState(null)
  const [predicting, setPredicting] = useState(false)
  const [predictionError, setPredictionError] = useState('')

  // Track which mode produced the current prediction
  const [predictionSource, setPredictionSource] = useState(null) // 'live' | 'manual'

  // ── Health ─────────────────────────────────────────────────────────────────
  const checkHealth = useCallback(async () => {
    setHealthLoading(true)
    try {
      const result = await fetchBackendHealth()
      setHealth(result)
    } catch {
      setHealth({ status: 'offline', scope: '' })
    } finally {
      setHealthLoading(false)
    }
  }, [])

  // ── Live Prediction ────────────────────────────────────────────────────────
  // "Predict Live" is held steady for a 15-minute window (see helpers below) and
  // capped at MEDIUM. Image upload (runManualPrediction) is not affected.
  const runLivePrediction = useCallback(async () => {
    const cached = readLiveCache()
    if (cached) {
      setPredictionError('')
      setPrediction({ ...cached }) // fresh object so alerts/visuals still react to the click
      setPredictionSource('live')
      return
    }

    setPredicting(true)
    setPredictionError('')
    try {
      const result = await fetchLivePrediction()
      writeLiveCache(result)
      setPrediction(result)
      setPredictionSource('live')
    } catch (err) {
      setPredictionError(err?.response?.data?.detail || err.message || 'Live prediction failed.')
    } finally {
      setPredicting(false)
    }
  }, [])

  // ── Manual Prediction ──────────────────────────────────────────────────────
  const runManualPrediction = useCallback(async (imageFile) => {
    if (!imageFile) return
    setPredicting(true)
    setPredictionError('')
    try {
      const result = await fetchManualPrediction(imageFile)
      setPrediction(result)
      setPredictionSource('manual')
    } catch (err) {
      setPredictionError(err?.response?.data?.detail || err.message || 'Image prediction failed.')
    } finally {
      setPredicting(false)
    }
  }, [])

  // ── Clear ──────────────────────────────────────────────────────────────────
  const clearPrediction = useCallback(() => {
    setPrediction(null)
    setPredictionError('')
    setPredictionSource(null)
  }, [])

  return (
    <SolarPredictionContext.Provider
      value={{
        // Health
        health,
        healthLoading,
        checkHealth,
        // Prediction
        prediction,
        predicting,
        predictionError,
        predictionSource,
        // Actions
        runLivePrediction,
        runManualPrediction,
        clearPrediction,
      }}
    >
      {children}
    </SolarPredictionContext.Provider>
  )
}

export function useSolarPrediction() {
  const ctx = useContext(SolarPredictionContext)
  if (!ctx) throw new Error('useSolarPrediction must be used inside <SolarPredictionProvider>')
  return ctx
}
