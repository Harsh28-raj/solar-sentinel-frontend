/**
 * ElevenLabs voice proxy — shared by the Vercel function (api/voice.js)
 * and the Vite dev/preview middleware (vite.config.js).
 *
 * The ElevenLabs key is read from server-side env only (ELEVENLABS_API_KEY,
 * no VITE_ prefix), so it never ends up in the browser bundle.
 *
 * Routes (all GET, all on /api/voice):
 *   ?action=status                            → { enabled }
 *   ?action=briefing&mode=live|simulation&format=json → { text, storm_class, ... }
 *   ?action=briefing&mode=live|simulation     → audio/mpeg (spoken briefing)
 *   ?action=alert&level=<storm_class>         → audio/mpeg (spoken storm alarm)
 *
 * Text is always built on the server (from magstorm data or a fixed table),
 * so the endpoint cannot be abused as a free general-purpose TTS proxy.
 */

const ELEVEN_TTS_URL = 'https://api.elevenlabs.io/v1/text-to-speech'
const DEFAULT_VOICE_ID = 'JBFqnCBsd6RMkjVDRZzb' // ElevenLabs premade voice "George"
const DEFAULT_MODEL_ID = 'eleven_flash_v2_5'
const DEFAULT_MAGSTORM_URL = 'https://solar-sentinel-backend-1.onrender.com'

// Reuse a briefing (text + audio) for this long unless the storm class changes.
const BRIEFING_TTL_MS = 15 * 60 * 1000
const MAX_TEXT_CHARS = 900

// ── In-memory caches (per server instance) ─────────────────────────────────
const briefingCache = new Map() // mode → { stormClass, at, text, inputs, audio }
const alertCache = new Map()    // alert text → audio Buffer
const inflight = new Map()      // key → Promise (dedupe concurrent TTS calls)

// ── Helpers ────────────────────────────────────────────────────────────────
function json(status, body, extraHeaders = {}) {
  return {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extraHeaders },
    body: JSON.stringify(body),
  }
}

function audio(buffer, cacheControl = 'no-store') {
  return {
    status: 200,
    headers: {
      'Content-Type': 'audio/mpeg',
      'Content-Length': String(buffer.length),
      'Cache-Control': cacheControl,
    },
    body: buffer,
  }
}

function num(value) {
  const n = parseFloat(value)
  return Number.isFinite(n) ? n : null
}

function joinList(items) {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

function stormTier(stormClass) {
  const s = String(stormClass || '').toLowerCase()
  if (!s) return 'unknown'
  if (s.includes('nominal') || s.includes('quiet') || s.includes('calm')) return 'calm'
  if (/g4|g5|catastroph|extreme|severe/.test(s)) return 'severe'
  if (/g1|g2|g3|moderate|minor|strong/.test(s)) return 'moderate'
  return 'unknown'
}

// ── Text builders ──────────────────────────────────────────────────────────
export function buildBriefingText(impact, mode) {
  const parts = []
  const stormClass = impact?.storm_metadata?.storm_class || 'Unknown'
  const tier = stormTier(stormClass)

  if (mode === 'simulation' || impact?.simulation_active) {
    parts.push('This is a simulation exercise.')
  }

  if (tier === 'calm') parts.push('Space weather is calm.')
  else if (tier === 'moderate') parts.push(`A moderate geomagnetic storm is in progress, class ${stormClass.split(' ')[0]}.`)
  else if (tier === 'severe') parts.push(`Warning. A severe geomagnetic storm is in progress, class ${stormClass.split(' ')[0]}.`)
  else parts.push(`Current storm status: ${stormClass}.`)

  const kp = num(impact?.live_telemetry?.kp_index)
  const speed = num(impact?.live_telemetry?.speed)
  if (kp !== null && speed !== null) {
    parts.push(`Kp is ${kp.toFixed(1)} and the solar wind is ${Math.round(speed)} kilometres per second.`)
  } else if (kp !== null) {
    parts.push(`Kp is ${kp.toFixed(1)}.`)
  }

  const etaSec = num(impact?.storm_metadata?.eta_seconds)
  if (etaSec !== null && etaSec > 0) {
    const mins = Math.max(1, Math.round(etaSec / 60))
    parts.push(`Solar wind measured at L1 reaches Earth in about ${mins} minute${mins === 1 ? '' : 's'}.`)
  }

  const triggers = Array.isArray(impact?.grid_heatmap_triggers) ? impact.grid_heatmap_triggers : []
  if (triggers.length) {
    const red = triggers.filter((t) => String(t.alert_level).toUpperCase() === 'RED')
    const yellow = triggers.filter((t) => String(t.alert_level).toUpperCase() === 'YELLOW')
    if (!red.length && !yellow.length) {
      parts.push(`All ${triggers.length} monitored grid regions are green.`)
    } else {
      const bits = []
      if (red.length) {
        const names = red.slice(0, 2).map((t) => String(t.region || '').replace(/\s*\(.*?\)\s*/g, '').trim()).filter(Boolean)
        bits.push(`${red.length} grid region${red.length === 1 ? ' is' : 's are'} on red alert${names.length ? `, including ${joinList(names)}` : ''}`)
      }
      if (yellow.length) bits.push(`${yellow.length} ${yellow.length === 1 ? 'is' : 'are'} on watch`)
      parts.push(`${bits.join('; ')}.`)
    }
  }

  const aviation = Array.isArray(impact?.aviation_alerts) ? impact.aviation_alerts : []
  if (aviation.length) {
    const byStatus = {}
    for (const a of aviation) {
      const st = String(a.status || 'UNKNOWN').toUpperCase()
      byStatus[st] = (byStatus[st] || 0) + 1
    }
    const offNominal = Object.entries(byStatus).filter(([st]) => st !== 'NOMINAL')
    if (!offNominal.length) {
      parts.push(`All ${aviation.length} polar flight corridors are nominal.`)
    } else {
      const words = offNominal.map(([st, n]) => {
        const label = st === 'RE-ROUTED' ? 're-routed' : st === 'MONITOR' ? 'under monitoring' : st.toLowerCase().replace(/[_-]/g, ' ')
        return `${n} ${label}`
      })
      parts.push(`Flight corridors: ${joinList(words)}.`)
    }
  }

  const action = Array.isArray(impact?.automated_actions) ? impact.automated_actions[0] : null
  if (action && tier !== 'calm') {
    parts.push(`Recommended action: ${String(action).replace(/\[[^\]]*\]\s*/g, '').slice(0, 200)}`)
  }

  let text = parts.join(' ').replace(/\s+/g, ' ').trim()
  if (text.length > MAX_TEXT_CHARS) text = `${text.slice(0, MAX_TEXT_CHARS - 1)}…`
  return { text, stormClass, tier, inputs: { kp_index: kp, solar_wind_speed_km_s: speed, eta_seconds: etaSec } }
}

const FLARE_ALERTS = {
  CRITICAL: 'Red alert. Critical solar flare risk. Our AI estimates X-class activity. Expect high-frequency radio blackouts on the sunlit side of Earth. Satellite operators should enable radiation safe mode now.',
  HIGH: 'Red alert. High solar flare risk. Our AI estimates M-class activity. Radio blackouts and satellite radiation exposure are likely. Operators should prepare protective measures.',
  MEDIUM: 'Caution. Moderate solar flare risk. Our AI estimates C-class activity. Minor radio disturbances are possible. Continue monitoring.',
  LOW: 'Solar activity is low. Background flare levels only. All systems normal.',
}

export function buildAlertText(level, kind = 'storm') {
  if (kind === 'flare') {
    return FLARE_ALERTS[String(level || '').toUpperCase()] || FLARE_ALERTS.LOW
  }
  const clean = String(level || '').replace(/[^\w\s().-]/g, '').slice(0, 60).trim()
  const tier = stormTier(clean)
  if (tier === 'severe') {
    return 'Warning. Severe geomagnetic storm detected, class G4 to G5. Northern and north-eastern grid operators should reduce transformer loading and prepare for load shedding. Polar flights are being re-routed.'
  }
  if (tier === 'moderate') {
    return 'Caution. Moderate geomagnetic storm detected. Northern grid operators should monitor transformer loads. Polar flight corridors are under watch.'
  }
  if (tier === 'calm') {
    return 'Update. Geomagnetic conditions have returned to nominal. Grids and flight corridors are operating normally.'
  }
  return `Alert. Geomagnetic storm level has changed${clean ? ` to ${clean}` : ''}.`
}

// ── Upstream calls ─────────────────────────────────────────────────────────
async function fetchWithTimeout(url, options = {}, timeoutMs = 60000) {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    return await fetch(url, { ...options, signal: ctrl.signal })
  } finally {
    clearTimeout(t)
  }
}

async function fetchImpact(magstormUrl, mode) {
  const res = await fetchWithTimeout(
    `${magstormUrl}/api/v1/infrastructure/impact?mode=${encodeURIComponent(mode)}`,
    { headers: { Accept: 'application/json' } },
    60000
  )
  if (!res.ok) throw new Error(`MagStorm API returned ${res.status}`)
  return res.json()
}

async function textToSpeech(cfg, text) {
  const url = `${ELEVEN_TTS_URL}/${encodeURIComponent(cfg.voiceId)}?output_format=mp3_44100_128`
  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: {
        'xi-api-key': cfg.apiKey,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({
        text,
        model_id: cfg.modelId,
        voice_settings: { stability: 0.5, similarity_boost: 0.75 },
      }),
    },
    30000
  )
  if (!res.ok) {
    let detail = ''
    try {
      const body = await res.json()
      detail = body?.detail?.message || body?.detail?.status || (typeof body?.detail === 'string' ? body.detail : '')
    } catch { /* ignore */ }
    const err = new Error(`ElevenLabs returned ${res.status}${detail ? `: ${detail}` : ''}`)
    err.status = res.status
    throw err
  }
  return Buffer.from(await res.arrayBuffer())
}

function dedupe(key, fn) {
  if (inflight.has(key)) return inflight.get(key)
  const p = fn().finally(() => inflight.delete(key))
  inflight.set(key, p)
  return p
}

// ── Briefing (text + cached audio) ─────────────────────────────────────────
async function getBriefing(cfg, mode) {
  const impact = await fetchImpact(cfg.magstormUrl, mode)
  const fresh = buildBriefingText(impact, mode)
  const cached = briefingCache.get(mode)
  const stillValid =
    cached && cached.stormClass === fresh.stormClass && Date.now() - cached.at < BRIEFING_TTL_MS

  if (stillValid) return cached

  const entry = { ...fresh, at: Date.now(), audio: null, generatedAt: new Date().toISOString() }
  briefingCache.set(mode, entry)
  return entry
}

// ── Main handler ───────────────────────────────────────────────────────────
export function createVoiceHandler(env = process.env) {
  const cfg = {
    apiKey: env.ELEVENLABS_API_KEY || '',
    voiceId: env.ELEVENLABS_VOICE_ID || DEFAULT_VOICE_ID,
    modelId: env.ELEVENLABS_MODEL_ID || DEFAULT_MODEL_ID,
    magstormUrl: (env.MAGSTORM_API_URL || DEFAULT_MAGSTORM_URL).replace(/\/$/, ''),
  }

  return async function handleVoice(method, rawUrl) {
    if (method !== 'GET' && method !== 'HEAD') {
      return json(405, { error: 'Method not allowed' }, { Allow: 'GET' })
    }

    const url = new URL(rawUrl, 'http://localhost')
    const action = url.searchParams.get('action') || 'status'
    const mode = url.searchParams.get('mode') === 'simulation' ? 'simulation' : 'live'

    try {
      if (action === 'status') {
        return json(200, { enabled: Boolean(cfg.apiKey), voice_id: cfg.voiceId, model_id: cfg.modelId })
      }

      if (action === 'briefing') {
        const entry = await getBriefing(cfg, mode)

        if (url.searchParams.get('format') === 'json') {
          return json(200, {
            mode,
            text: entry.text,
            storm_class: entry.stormClass,
            level: entry.tier,
            inputs: entry.inputs,
            generated_at: entry.generatedAt,
            audio_cached: Boolean(entry.audio),
            voice_enabled: Boolean(cfg.apiKey),
          })
        }

        if (!cfg.apiKey) return json(503, { error: 'Voice is not configured: set ELEVENLABS_API_KEY on the server.' })

        if (!entry.audio) {
          entry.audio = await dedupe(`briefing:${mode}:${entry.at}`, () => textToSpeech(cfg, entry.text))
        }
        return audio(entry.audio)
      }

      if (action === 'alert') {
        const text = buildAlertText(url.searchParams.get('level'), url.searchParams.get('kind') === 'flare' ? 'flare' : 'storm')
        if (!cfg.apiKey) return json(503, { error: 'Voice is not configured: set ELEVENLABS_API_KEY on the server.' })

        let buf = alertCache.get(text)
        if (!buf) {
          buf = await dedupe(`alert:${text}`, () => textToSpeech(cfg, text))
          alertCache.set(text, buf)
        }
        return audio(buf, 'public, max-age=86400')
      }

      return json(404, { error: `Unknown action "${action}"` })
    } catch (err) {
      const isAbort = err?.name === 'AbortError'
      const message = isAbort ? 'Upstream request timed out (Render backend may be waking up — try again).' : err?.message || 'Voice request failed'
      return json(502, { error: message })
    }
  }
}
