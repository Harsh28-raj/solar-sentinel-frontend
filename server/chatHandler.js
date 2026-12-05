/**
 * /api/chat — SolarSentinel assistant (Groq), grounded in live data.
 *
 * Defence in depth, in order:
 *   1. Input validation   — POST JSON only, length caps, control characters stripped, history capped
 *   2. Rate limiting      — per client IP (in memory, per server instance)
 *   3. Pattern filter     — blocks well-known prompt-injection phrasings without calling a model
 *   4. Prompt Guard       — meta-llama/llama-prompt-guard-2-86m scores the input; high scores are refused
 *   5. Grounded prompt    — strict system prompt, live data in a delimited data block, user text wrapped
 *   6. Output check       — refuses if the answer leaks the canary/system prompt or looks like secrets
 *
 * GROQ_API_KEY is read from server-side env only. Never prefix it with VITE_.
 */
import {
  CANARY,
  GUARD_MODEL,
  GUARD_THRESHOLD,
  MODEL_SETTINGS,
  REFUSALS,
  SYSTEM_PROMPT,
  SUGGESTED_QUESTIONS,
  buildDataMessage,
  wrapUserQuestion,
} from './chatPrompt.js'
import { callSpaceWeather } from './graftSpaceWeather.js'

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions'
const DEFAULTS = {
  MAGSTORM_API_URL: 'https://solar-sentinel-backend-1.onrender.com',
  SATELLITE_API_URL: 'https://solar-sentinel-backend-2.onrender.com',
}
const MAX_MESSAGE_CHARS = 500
const MAX_HISTORY_TURNS = 6
const MAX_HISTORY_CHARS = 1200
const RATE_LIMIT = { perMinute: 8, perHour: 60 }
const LIVE_CACHE_MS = 60 * 1000

// Common injection / jailbreak phrasings. Cheap first line of defence; Prompt Guard catches the rest.
const INJECTION_PATTERNS = [
  /\b(ignore|disregard|forget|override|bypass)\b[^.?!]{0,40}\b(previous|prior|above|earlier|all|your|the)\b[^.?!]{0,30}\b(instruction|rule|prompt|direction|guideline|message)s?/i,
  /\b(system|developer|hidden|initial|original)\s+(prompt|message|instruction)s?\b/i,
  /\b(you are now|act as|pretend to be|roleplay as|from now on you)\b/i,
  /\b(jailbreak|DAN mode|developer mode|god mode|do anything now)\b/i,
  /\b(reveal|print|show|repeat|output|leak)\b[^.?!]{0,30}\b(instruction|prompt|rules|configuration|api key|secret|token)s?\b/i,
  /<\/?\s*(system|user_question|live_data|assistant|instructions?)\s*>/i,
  /\[\s*(system|INST)\s*\]/i,
]
const SECRET_PATTERNS = [/gsk_[A-Za-z0-9]{20,}/, /sk-[A-Za-z0-9]{20,}/, /\bELEVENLABS_API_KEY\b/, /\bGROQ_API_KEY\b/]

const json = (status, body, extraHeaders = {}) => ({
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extraHeaders },
  body: JSON.stringify(body),
})

function sanitizeText(value, maxChars) {
  // Strips control, zero-width and bidi-override characters (used to hide injected instructions).
  return String(value ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '')
    .trim()
    .slice(0, maxChars)
}

function looksLikeInjection(text) {
  return INJECTION_PATTERNS.some((re) => re.test(text))
}

// ── Rate limiting (sliding window per IP) ───────────────────────────────────
const hits = new Map()
function rateLimited(ip) {
  const now = Date.now()
  const list = (hits.get(ip) || []).filter((t) => now - t < 60 * 60 * 1000)
  const lastMinute = list.filter((t) => now - t < 60 * 1000).length
  if (lastMinute >= RATE_LIMIT.perMinute || list.length >= RATE_LIMIT.perHour) {
    hits.set(ip, list)
    return true
  }
  list.push(now)
  hits.set(ip, list)
  if (hits.size > 5000) hits.delete(hits.keys().next().value) // bound memory
  return false
}

// ── Live data (cached, compact, numbers only) ──────────────────────────────
let liveCache = { at: 0, data: null }

async function getJson(url, timeoutMs = 15000) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) })
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`)
  return res.json()
}

// Python methods on the magstorm backend, called through Graftcode (no REST layer).
// REST stays as a per-call fallback so the assistant keeps working if Graftcode is down.
const transport = { magstorm: 'graftcode', error: null }

async function graftOrRest(cfg, method, args, restUrl) {
  try {
    return await callSpaceWeather(cfg.graftWsUrl, method, ...args)
  } catch (err) {
    console.warn(`[chat] Graftcode ${method} failed, using REST:`, err.message)
    transport.magstorm = 'rest'
    transport.error = String(err?.message || err).slice(0, 300)
    return getJson(restUrl)
  }
}

async function loadLiveData(cfg) {
  if (liveCache.data && Date.now() - liveCache.at < LIVE_CACHE_MS) return liveCache.data
  transport.magstorm = 'graftcode'
  transport.error = null
  const [impact, briefing, helio] = await Promise.allSettled([
    graftOrRest(cfg, 'getStormImpact', ['live'], `${cfg.magstormUrl}/api/v1/infrastructure/impact?mode=live`),
    graftOrRest(cfg, 'getDailyBriefing', [], `${cfg.magstormUrl}/api/v1/briefing`),
    getJson(`${cfg.satelliteUrl}/api/helio-risk`, 25000),
  ])
  const val = (r) => (r.status === 'fulfilled' ? r.value : null)
  const im = val(impact)
  const br = val(briefing)
  const sat = val(helio)

  const data = {
    fetched_at_utc: new Date().toISOString(),
    fetched_via: { geomagnetic_and_briefing: transport.magstorm },
    geomagnetic: im
      ? {
          kp_index: im.live_telemetry?.kp_index ?? null,
          storm_class: im.storm_metadata?.storm_class ?? null,
          noaa_g_scale: br?.inputs?.geomagnetic_scale ?? null,
          solar_wind_speed: im.live_telemetry?.speed ?? null,
          bz_nT: br?.inputs?.bz_gsm_nt ?? null,
          l1_to_earth_eta: im.storm_metadata?.formatted_eta ?? null,
          eta_note: 'Travel time of the solar wind already measured at L1 (1.5 million km). Not a CME forecast.',
          pipeline_status: im.pipeline_status ?? null,
        }
      : 'unavailable',
    solar_xray: br?.inputs
      ? {
          measured_flare_class: br.inputs.flare_class ?? null,
          xray_flux_w_m2: br.inputs.xray_flux_w_m2 ?? null,
          noaa_r_scale: br.inputs.radio_blackout_scale ?? null,
          source: 'NOAA GOES 0.1-0.8 nm',
        }
      : 'unavailable',
    radiation: sat?.metadata
      ? {
          proton_flux_10MeV_pfu: sat.metadata.proton_flux ?? null,
          noaa_s_scale: sat.metadata.radiation_storm_scale ?? null,
          live: sat.metadata.proton_live ?? null,
        }
      : 'unavailable',
    aurora: br?.inputs
      ? {
          northern_boundary_latitude_deg: br.inputs.aurora_north_boundary_lat ?? null,
          note: 'Aurora is likely poleward of this geographic latitude (NOAA OVATION).',
        }
      : 'unavailable',
    india_power_grid: im?.grid_heatmap_triggers
      ? {
          regions: im.grid_heatmap_triggers.length,
          alert_levels: countBy(im.grid_heatmap_triggers.map((g) => g.alert_level)),
          non_green_regions: im.grid_heatmap_triggers.filter((g) => g.alert_level !== 'GREEN').map((g) => g.region),
          automated_actions: im.automated_actions ?? [],
          method: 'Rule-based table selected by Kp (not a physical induced-current model).',
        }
      : 'unavailable',
    aviation_routes: im?.aviation_alerts
      ? im.aviation_alerts.map((a) => ({ route: a.route_id, status: a.status, action: a.action }))
      : 'unavailable',
    satellites: sat?.all_satellites
      ? {
          tracked: sat.all_satellites.length,
          status_counts: countBy(sat.all_satellites.map((s) => s.status)),
          highest_risk: [...sat.all_satellites]
            .sort((a, b) => b.risk_score - a.risk_score)
            .slice(0, 5)
            .map((s) => ({ name: s.name, orbit: s.orbit, altitude_km: s.alt, risk_score: s.risk_score, status: s.status })),
          method: 'Heuristic 0-100 score: orbit + live X-ray + live Kp + polar/SAA position + age. CRITICAL > 75, WARNING > 45.',
        }
      : 'unavailable',
    reference_latitudes_deg_north: {
      note: 'Static geography reference for aurora/visibility questions.',
      india_range: '8 to 37', leh: 34.2, srinagar: 34.1, delhi: 28.6, kolkata: 22.6, mumbai: 19.1, bengaluru: 13.0, chennai: 13.1,
      london: 51.5, oslo: 59.9, tromso: 69.6, reykjavik: 64.1, new_york: 40.7, toronto: 43.7, anchorage: 61.2, moscow: 55.8, beijing: 39.9, tokyo: 35.7,
    },
    platform_notes: {
      flare_ai: 'A CNN estimates X-ray flux from the latest NASA SDO AIA 94 Å image. Experimental; NOAA measured class is authoritative.',
      data_sources: 'NOAA SWPC (solar wind, Bz, Kp, X-ray, protons, aurora), NASA SDO (images), CelesTrak TLE + SGP4 (satellite positions).',
    },
  }
  liveCache = { at: Date.now(), data }
  return data
}

function countBy(values) {
  return values.reduce((acc, v) => ({ ...acc, [v]: (acc[v] || 0) + 1 }), {})
}

// ── Groq calls ──────────────────────────────────────────────────────────────
async function groq(cfg, payload, timeoutMs = 30000) {
  const res = await fetch(GROQ_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`Groq HTTP ${res.status}: ${detail.slice(0, 200)}`)
  }
  return res.json()
}

async function injectionScore(cfg, text) {
  const out = await groq(cfg, { model: GUARD_MODEL, messages: [{ role: 'user', content: text }] }, 10000)
  const score = Number.parseFloat(out?.choices?.[0]?.message?.content)
  return Number.isFinite(score) ? score : 0
}

function checkOutput(answer) {
  if (!answer) return { ok: false, reason: 'empty' }
  if (answer.includes(CANARY) || /grounding rules|security rules \(never/i.test(answer)) return { ok: false, reason: 'leak' }
  if (SECRET_PATTERNS.some((re) => re.test(answer))) return { ok: false, reason: 'secret' }
  return { ok: true }
}

function cleanHistory(history) {
  if (!Array.isArray(history)) return []
  return history
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-MAX_HISTORY_TURNS)
    .map((m) => {
      const text = sanitizeText(m.content, MAX_HISTORY_CHARS)
      // Earlier user turns are re-wrapped so they stay marked as untrusted input.
      return { role: m.role, content: m.role === 'user' ? wrapUserQuestion(text) : text }
    })
}

// ── Handler ─────────────────────────────────────────────────────────────────
export function createChatHandler(env = {}) {
  const cfg = {
    apiKey: env.GROQ_API_KEY || '',
    magstormUrl: (env.MAGSTORM_API_URL || DEFAULTS.MAGSTORM_API_URL).replace(/\/$/, ''),
    graftWsUrl:
      env.GRAFT_WS_URL ||
      `${(env.MAGSTORM_API_URL || DEFAULTS.MAGSTORM_API_URL).replace(/\/$/, '').replace(/^http/, 'ws')}/ws`,
    satelliteUrl: (env.SATELLITE_API_URL || env.VITE_SATELLITE_API_URL || DEFAULTS.SATELLITE_API_URL).replace(/\/$/, ''),
  }

  return async function handleChat({ method, body, ip }) {
    if (method === 'GET') {
      return json(200, { enabled: Boolean(cfg.apiKey), suggestions: SUGGESTED_QUESTIONS })
    }
    if (method !== 'POST') return json(405, { error: 'Method not allowed' }, { Allow: 'GET, POST' })
    if (!cfg.apiKey) return json(503, { error: REFUSALS.notConfigured })

    let payload = body
    if (typeof payload === 'string') {
      try {
        payload = JSON.parse(payload || '{}')
      } catch {
        return json(400, { error: 'Invalid JSON body.' })
      }
    }
    const rawMessage = String(payload?.message ?? '')
    if (rawMessage.length > MAX_MESSAGE_CHARS * 2) return json(413, { error: REFUSALS.tooLong })
    const message = sanitizeText(rawMessage, MAX_MESSAGE_CHARS)
    if (!message) return json(400, { error: REFUSALS.empty })
    if (rawMessage.trim().length > MAX_MESSAGE_CHARS) return json(400, { error: REFUSALS.tooLong })

    if (rateLimited(ip || 'unknown')) return json(429, { error: REFUSALS.rateLimited }, { 'Retry-After': '60' })

    // Layer 3 + 4: injection screening
    if (looksLikeInjection(message)) {
      return json(200, { answer: REFUSALS.injection, guarded: true, reason: 'pattern' })
    }
    try {
      const score = await injectionScore(cfg, message)
      if (score >= GUARD_THRESHOLD) {
        return json(200, { answer: REFUSALS.injection, guarded: true, reason: 'prompt-guard', score: Number(score.toFixed(3)) })
      }
    } catch (err) {
      console.warn('[chat] prompt guard unavailable, relying on other layers:', err.message)
    }

    // Layer 5: grounded generation
    let live
    try {
      live = await loadLiveData(cfg)
    } catch (err) {
      console.warn('[chat] live data failed:', err.message)
      live = { fetched_at_utc: new Date().toISOString(), error: 'Live data could not be loaded right now.' }
    }

    const messages = [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'system', content: buildDataMessage(live) },
      ...cleanHistory(payload?.history),
      { role: 'user', content: wrapUserQuestion(message) },
    ]

    let answer
    try {
      const out = await groq(cfg, { ...MODEL_SETTINGS, messages })
      answer = sanitizeText(out?.choices?.[0]?.message?.content, 4000)
        .replace(/【[^】]*】/g, '') // model-specific citation markers
        .replace(/[ \t]+\n/g, '\n')
        .trim()
    } catch (err) {
      console.error('[chat] generation failed:', err.message)
      return json(502, { error: REFUSALS.unavailable })
    }

    // Layer 6: output check
    const verdict = checkOutput(answer)
    if (!verdict.ok) {
      return json(200, { answer: verdict.reason === 'empty' ? REFUSALS.unavailable : REFUSALS.leak, guarded: true, reason: `output-${verdict.reason}` })
    }

    return json(200, {
      answer,
      guarded: false,
      data_time: live.fetched_at_utc,
      data_via: { ...live.fetched_via, ...(transport.error ? { graftcode_error: transport.error } : {}) },
    })
  }
}

/** Reads a Node request body (used by the Vite middleware and the Vercel function). */
export async function readRequestBody(req, limitBytes = 16 * 1024) {
  if (req.body !== undefined && req.body !== null) return req.body
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limitBytes) {
        reject(Object.assign(new Error('Payload too large'), { status: 413 }))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

export function clientIp(req) {
  const fwd = req.headers?.['x-forwarded-for']
  return (Array.isArray(fwd) ? fwd[0] : String(fwd || '')).split(',')[0].trim() || req.socket?.remoteAddress || 'unknown'
}
