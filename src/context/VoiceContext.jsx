import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { fetchAudioObjectUrl } from '../utils/voiceApi'

/**
 * One shared audio channel for ElevenLabs voice playback, so the briefing and
 * storm alarms never talk over each other. Alerts interrupt a briefing.
 */
const VoiceContext = createContext(null)

const ALERTS_KEY = 'solarSentinel.voiceAlerts'

function readAlertsPref() {
  try {
    return window.localStorage.getItem(ALERTS_KEY) === 'on'
  } catch {
    return false
  }
}

export function VoiceProvider({ children }) {
  const audioRef = useRef(null)
  const objectUrlRef = useRef(null)
  const requestRef = useRef(null)

  const [current, setCurrent] = useState(null) // { id, status: 'loading' | 'playing' }
  const [alertsEnabled, setAlertsEnabledState] = useState(readAlertsPref)

  const cleanup = useCallback(() => {
    requestRef.current?.abort()
    requestRef.current = null
    if (audioRef.current) {
      audioRef.current.onended = null
      audioRef.current.onerror = null
      audioRef.current.pause()
      audioRef.current = null
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current)
      objectUrlRef.current = null
    }
  }, [])

  const stop = useCallback(() => {
    cleanup()
    setCurrent(null)
  }, [cleanup])

  // Resolves to { ok: true } when playback started, or { ok: false, error }.
  const play = useCallback(async (id, url) => {
    cleanup()
    setCurrent({ id, status: 'loading' })

    const ctrl = new AbortController()
    requestRef.current = ctrl

    try {
      const objectUrl = await fetchAudioObjectUrl(url, ctrl.signal)
      if (ctrl.signal.aborted) {
        URL.revokeObjectURL(objectUrl)
        return { ok: false, error: '' }
      }
      objectUrlRef.current = objectUrl

      const el = new Audio(objectUrl)
      audioRef.current = el
      el.onended = () => {
        if (audioRef.current === el) stop()
      }
      el.onerror = () => {
        if (audioRef.current === el) stop()
      }
      await el.play()
      if (audioRef.current === el) setCurrent({ id, status: 'playing' })
      return { ok: true }
    } catch (err) {
      if (ctrl.signal.aborted || err?.name === 'AbortError') return { ok: false, error: '' }
      const msg =
        err?.name === 'NotAllowedError'
          ? 'Browser blocked autoplay. Click anywhere on the page, then try again.'
          : err?.message || 'Voice playback failed.'
      cleanup()
      setCurrent(null)
      return { ok: false, error: msg }
    }
  }, [cleanup, stop])

  const setAlertsEnabled = useCallback((value) => {
    setAlertsEnabledState(value)
    try {
      window.localStorage.setItem(ALERTS_KEY, value ? 'on' : 'off')
    } catch { /* storage unavailable */ }
  }, [])

  useEffect(() => cleanup, [cleanup])

  return (
    <VoiceContext.Provider
      value={{ current, play, stop, alertsEnabled, setAlertsEnabled }}
    >
      {children}
    </VoiceContext.Provider>
  )
}

export function useVoice() {
  const ctx = useContext(VoiceContext)
  if (!ctx) throw new Error('useVoice must be used inside <VoiceProvider>')
  return ctx
}
