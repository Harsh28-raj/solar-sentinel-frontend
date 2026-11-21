import { useCallback, useEffect, useRef, useState } from 'react'
import { BellRing, BellOff } from 'lucide-react'
import { useVoice } from '../context/VoiceContext'
import { useMagStormMode } from '../context/MagStormContext'
import { useTelemetry } from '../context/TelemetryContext'
import { useSolarPrediction } from '../context/SolarPredictionContext'
import { fetchInfrastructureImpact } from '../utils/solarPredictionApi'
import { alertAudioUrl } from '../utils/voiceApi'
import { playAlarm, severityFromRisk, severityFromStormClass, unlockAudio } from '../utils/alarmSounds'
import '../styles/voice.css'

const SIM_POLL_MS = 30_000

const SUN_LABEL = { red: 'RED', orange: 'ORANGE', green: 'NORMAL' }

/**
 * Global audio alarm. Mounted once in App.jsx.
 *
 * Triggers:
 *  1. Sun colour — every new AI prediction (Predict Live / image upload) sets the
 *     Sun's colour from risk_level: HIGH/CRITICAL = red siren, MEDIUM = orange
 *     chime, LOW = soft ping.
 *  2. Storm level — when storm_class changes (live, or simulation on MagStorm Shield).
 *
 * Each alert plays a built-in tone (Web Audio, always works), then an ElevenLabs
 * spoken line if ELEVENLABS_API_KEY is configured on the server.
 */
export default function StormVoiceAlert() {
  const { mode } = useMagStormMode()
  const { stormClass: liveStormClass } = useTelemetry()
  const { prediction } = useSolarPrediction()
  const { play, alertsEnabled, setAlertsEnabled } = useVoice()

  const [simStormClass, setSimStormClass] = useState(null)
  const [toast, setToast] = useState(null) // { text, tone }
  const lastClassRef = useRef(null)
  const lastPredictionRef = useRef(prediction)
  const toastTimer = useRef(null)
  const queueRef = useRef(Promise.resolve())
  const voiceUnavailableRef = useRef(false)

  // Simulation data only while simulation mode is active.
  useEffect(() => {
    if (mode !== 'simulation') return undefined
    const ctrl = new AbortController()
    const load = () =>
      fetchInfrastructureImpact('simulation', ctrl.signal)
        .then((d) => setSimStormClass(d?.storm_metadata?.storm_class ?? null))
        .catch(() => {})
    load()
    const iv = setInterval(load, SIM_POLL_MS)
    return () => {
      ctrl.abort()
      clearInterval(iv)
    }
  }, [mode])

  const activeClass = mode === 'simulation' ? simStormClass : liveStormClass

  const showToast = useCallback((text, tone = 'info', ms = 6000) => {
    clearTimeout(toastTimer.current)
    setToast({ text, tone })
    toastTimer.current = setTimeout(() => setToast(null), ms)
  }, [])

  useEffect(() => () => clearTimeout(toastTimer.current), [])

  // Tone first, then the spoken line. Alerts are queued so they never overlap.
  const announce = useCallback((severity, voiceId, voiceUrl) => {
    queueRef.current = queueRef.current.then(async () => {
      await playAlarm(severity)
      if (voiceUnavailableRef.current) return
      const result = await play(voiceId, voiceUrl)
      if (!result.ok && result.error) {
        if (/not configured/i.test(result.error)) {
          voiceUnavailableRef.current = true
          showToast('Alarm tones only: set ELEVENLABS_API_KEY on the server to hear spoken alerts.', 'error', 8000)
        } else {
          showToast(`Voice alert failed: ${result.error}`, 'error', 8000)
        }
      }
    }).catch(() => {})
  }, [play, showToast])

  // 1. Sun colour: fire on every NEW prediction result.
  useEffect(() => {
    if (!prediction || prediction === lastPredictionRef.current) {
      lastPredictionRef.current = prediction
      return
    }
    lastPredictionRef.current = prediction

    const risk = String(prediction.riskLevel || 'LOW').toUpperCase()
    const severity = severityFromRisk(risk)
    showToast(
      `Sun turned ${SUN_LABEL[severity]}: ${risk} flare risk${prediction.flareClass ? ` (${prediction.flareClass})` : ''}`,
      severity === 'red' ? 'alert' : severity === 'orange' ? 'error' : 'calm'
    )

    if (!alertsEnabled) return
    announce(severity, `flare:${risk}`, alertAudioUrl(risk, 'flare'))
  }, [prediction, alertsEnabled, announce, showToast])

  // 2. Storm level: fire when storm_class changes.
  useEffect(() => {
    if (!activeClass) return
    const prev = lastClassRef.current
    lastClassRef.current = activeClass
    if (prev === null || prev === activeClass) return // first reading or no change

    const severity = severityFromStormClass(activeClass)
    const label = mode === 'simulation' ? `${activeClass} (simulation)` : activeClass
    showToast(`Storm level changed: ${label}`, severity === 'green' ? 'calm' : 'alert')

    if (!alertsEnabled) return
    announce(severity, `alert:${activeClass}`, alertAudioUrl(activeClass))
  }, [activeClass, mode, alertsEnabled, announce, showToast])

  const toggle = () => {
    const next = !alertsEnabled
    setAlertsEnabled(next)
    if (next) {
      unlockAudio()
      playAlarm('green') // test ping so the user knows audio works
      showToast('Alerts on: Sun RED = siren, ORANGE = chime, NORMAL = ping. Storm changes are announced too.', 'info', 5000)
    } else {
      showToast('Alerts off.', 'info', 3000)
    }
  }

  return (
    <div className="voice-alert-dock">
      {toast && <div className={`voice-alert-toast ${toast.tone}`} role="status">{toast.text}</div>}
      <button
        type="button"
        className={`voice-alert-toggle${alertsEnabled ? ' on' : ''}`}
        onClick={toggle}
        title={alertsEnabled ? 'Sound + voice alerts are on' : 'Turn on sound + voice alerts'}
        aria-pressed={alertsEnabled}
      >
        {alertsEnabled ? <BellRing size={15} /> : <BellOff size={15} />}
        <span>Voice alerts {alertsEnabled ? 'on' : 'off'}</span>
      </button>
    </div>
  )
}
