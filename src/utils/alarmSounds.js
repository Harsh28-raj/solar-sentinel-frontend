// Synthesized alarm tones (Web Audio API) — no audio files, no API key.
// Browsers only allow audio after a user gesture, so the context is created
// lazily and resumed on the first click/keypress anywhere on the page.

let ctx = null
let master = null

function getCtx() {
  if (typeof window === 'undefined') return null
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return null
  if (!ctx) {
    ctx = new AC()
    master = ctx.createGain()
    master.gain.value = 0.35
    master.connect(ctx.destination)
  }
  return ctx
}

export function unlockAudio() {
  const c = getCtx()
  if (c && c.state === 'suspended') c.resume().catch(() => {})
}

if (typeof window !== 'undefined') {
  const unlockOnce = () => {
    unlockAudio()
    window.removeEventListener('pointerdown', unlockOnce)
    window.removeEventListener('keydown', unlockOnce)
  }
  window.addEventListener('pointerdown', unlockOnce)
  window.addEventListener('keydown', unlockOnce)
}

function tone(c, { type = 'sine', from, to = from, start, dur, vol = 1 }) {
  const osc = c.createOscillator()
  const g = c.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(from, start)
  if (to !== from) osc.frequency.linearRampToValueAtTime(to, start + dur)
  g.gain.setValueAtTime(0.0001, start)
  g.gain.exponentialRampToValueAtTime(vol, start + 0.02)
  g.gain.setValueAtTime(vol, start + Math.max(0.02, dur - 0.06))
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur)
  osc.connect(g)
  g.connect(master)
  osc.start(start)
  osc.stop(start + dur + 0.02)
}

// RED: rising "red alert" siren, 4 whoops (~2.6 s)
function siren(c, t0) {
  for (let i = 0; i < 4; i++) {
    const s = t0 + i * 0.65
    tone(c, { type: 'sawtooth', from: 520, to: 1050, start: s, dur: 0.6, vol: 0.5 })
    tone(c, { type: 'square', from: 260, to: 525, start: s, dur: 0.6, vol: 0.18 })
  }
  return 2.6
}

// ORANGE: two-tone warning chime, played twice (~1.3 s)
function warning(c, t0) {
  for (let i = 0; i < 2; i++) {
    const s = t0 + i * 0.65
    tone(c, { type: 'triangle', from: 660, start: s, dur: 0.28, vol: 0.7 })
    tone(c, { type: 'triangle', from: 880, start: s + 0.3, dur: 0.3, vol: 0.7 })
  }
  return 1.3
}

// GREEN / LOW: soft confirmation ping (~0.8 s)
function ping(c, t0) {
  tone(c, { type: 'sine', from: 880, start: t0, dur: 0.7, vol: 0.6 })
  tone(c, { type: 'sine', from: 1320, start: t0 + 0.08, dur: 0.6, vol: 0.25 })
  return 0.8
}

export function severityFromRisk(level) {
  const s = String(level || '').toUpperCase()
  if (s === 'HIGH' || s === 'CRITICAL') return 'red'
  if (s === 'MEDIUM' || s === 'MODERATE') return 'orange'
  return 'green'
}

export function severityFromStormClass(stormClass) {
  const s = String(stormClass || '').toLowerCase()
  if (/g4|g5|catastroph|extreme|severe/.test(s)) return 'red'
  if (/g1|g2|g3|moderate|minor|strong/.test(s)) return 'orange'
  return 'green'
}

/**
 * Play the tone for a severity ('red' | 'orange' | 'green').
 * Resolves after the tone finishes (resolves immediately if audio is unavailable).
 */
export async function playAlarm(severity) {
  const c = getCtx()
  if (!c) return
  if (c.state === 'suspended') {
    try { await c.resume() } catch { return }
  }
  const t0 = c.currentTime + 0.05
  const dur = severity === 'red' ? siren(c, t0) : severity === 'orange' ? warning(c, t0) : ping(c, t0)
  await new Promise((r) => setTimeout(r, dur * 1000 + 100))
}
