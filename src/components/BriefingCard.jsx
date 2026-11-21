import { useCallback, useEffect, useState } from 'react'
import { Volume2, Square, Loader2, RefreshCw } from 'lucide-react'
import { useVoice } from '../context/VoiceContext'
import { useMagStormMode } from '../context/MagStormContext'
import { useTelemetry } from '../context/TelemetryContext'
import { briefingAudioUrl, fetchBriefingText } from '../utils/voiceApi'
import '../styles/voice.css'

const LEVEL_ACCENT = {
  calm: 'var(--risk-low)',
  moderate: 'var(--risk-med)',
  severe: 'var(--risk-high)',
  unknown: 'var(--neonC)',
}

/**
 * Dashboard "Space Weather Briefing" card with a 🔊 Listen button.
 * Text is built server-side from live MagStorm data; audio is ElevenLabs TTS.
 */
export default function BriefingCard() {
  const { mode } = useMagStormMode()
  const { lastUpdated } = useTelemetry()
  const { current, play, stop } = useVoice()

  const [briefing, setBriefing] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [playError, setPlayError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)

  // Refresh the caption whenever telemetry refreshes (every 60 s) or mode changes.
  useEffect(() => {
    const ctrl = new AbortController()
    setLoading(true)
    fetchBriefingText(mode, ctrl.signal)
      .then((data) => {
        setBriefing(data)
        setError('')
      })
      .catch((err) => {
        if (err?.name !== 'AbortError') setError(err.message || 'Briefing unavailable.')
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false)
      })
    return () => ctrl.abort()
  }, [mode, lastUpdated, reloadTick])

  const playerId = `briefing:${mode}`
  const isMine = current?.id === playerId
  const isLoadingAudio = isMine && current.status === 'loading'
  const isPlaying = isMine && current.status === 'playing'

  const handleListen = useCallback(async () => {
    if (isMine) {
      stop()
      return
    }
    setPlayError('')
    const result = await play(playerId, briefingAudioUrl(mode))
    if (!result.ok && result.error) setPlayError(result.error)
  }, [isMine, stop, play, playerId, mode])

  const accent = LEVEL_ACCENT[briefing?.level] || LEVEL_ACCENT.unknown
  const voiceDisabled = briefing && briefing.voice_enabled === false

  return (
    <section className="voice-briefing" style={{ '--briefing-accent': accent }}>
      <div className="voice-briefing-head">
        <div className="voice-briefing-title">
          <span className="voice-briefing-dot" />
          <span>Space Weather Briefing</span>
          {mode === 'simulation' && <span className="voice-briefing-tag sim">SIMULATION</span>}
          <span className="voice-briefing-tag">VOICE · ELEVENLABS</span>
        </div>

        <div className="voice-briefing-actions">
          <button
            type="button"
            className="voice-icon-btn"
            onClick={() => setReloadTick((t) => t + 1)}
            title="Refresh briefing"
            aria-label="Refresh briefing"
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'voice-spin' : undefined} />
          </button>
          <button
            type="button"
            className={`voice-listen-btn${isPlaying ? ' playing' : ''}`}
            onClick={handleListen}
            disabled={!briefing || voiceDisabled}
            title={voiceDisabled ? 'Set ELEVENLABS_API_KEY on the server to enable voice' : undefined}
          >
            {isLoadingAudio ? (
              <><Loader2 size={15} className="voice-spin" /> Generating…</>
            ) : isPlaying ? (
              <><Square size={13} /> Stop</>
            ) : (
              <><Volume2 size={15} /> Listen</>
            )}
          </button>
        </div>
      </div>

      <div className="voice-briefing-body">
        {briefing ? (
          <p className="voice-briefing-text">{briefing.text}</p>
        ) : loading ? (
          <p className="voice-briefing-text subtle">Composing briefing from live telemetry…</p>
        ) : (
          <p className="voice-briefing-text subtle">Briefing unavailable.</p>
        )}

        {isPlaying && (
          <div className="voice-wave" aria-hidden>
            {Array.from({ length: 5 }).map((_, i) => <span key={i} style={{ animationDelay: `${i * 110}ms` }} />)}
          </div>
        )}
      </div>

      {(error || playError || voiceDisabled) && (
        <div className="voice-briefing-note">
          {playError || error || 'Voice is off: set ELEVENLABS_API_KEY on the server to enable the Listen button.'}
        </div>
      )}
    </section>
  )
}
