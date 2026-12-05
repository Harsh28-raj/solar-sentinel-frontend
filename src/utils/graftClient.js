// Graftcode client: calls the Python SpaceWeather methods on the magstorm backend
// directly from the browser, over one WebSocket. No REST endpoint is involved.
//
// The generated package (@graft/pypi-space-weather) is loaded lazily, so it never
// slows down the first page load, and every call falls back to the REST API if
// Graftcode is unreachable, so a page never breaks because of it.
import { GRAFT_WS_URL } from '../config/api'

const CALL_TIMEOUT_MS = 12000
let clientPromise = null

function loadClient() {
  if (!clientPromise) {
    clientPromise = import('@graft/pypi-space-weather')
      .then(({ GraftConfig, SpaceWeather }) => {
        GraftConfig.host = GRAFT_WS_URL
        return SpaceWeather
      })
      .catch((err) => {
        clientPromise = null // allow a retry on the next call
        throw err
      })
  }
  return clientPromise
}

function withTimeout(promise, ms) {
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Graftcode call timed out after ${ms} ms`)), ms)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

/** Call a SpaceWeather method through Graftcode. Methods return JSON strings. */
export async function callSpaceWeather(method, ...args) {
  const SpaceWeather = await loadClient()
  const raw = await withTimeout(SpaceWeather[method](...args), CALL_TIMEOUT_MS)
  return typeof raw === 'string' ? JSON.parse(raw) : raw
}

/**
 * Try Graftcode first, then the REST fallback. The result is tagged with how it
 * arrived (`_via: 'graftcode' | 'rest'`) so the UI can show it.
 */
export async function viaGraft(method, args, restFallback) {
  try {
    const data = await callSpaceWeather(method, ...args)
    return { ...data, _via: 'graftcode' }
  } catch (err) {
    console.warn(`[graftcode] ${method} failed, using REST:`, err?.message || err)
    const data = await restFallback()
    return { ...data, _via: 'rest' }
  }
}
