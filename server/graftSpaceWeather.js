/**
 * Server-side Graftcode client for the chatbot (Node.js on Vercel → Python on Render).
 *
 * Calls the Python SpaceWeather methods hosted by the Graftcode Gateway on the
 * magstorm backend, over one WebSocket, through the generated package
 * @graft/pypi-space-weather. No REST endpoint or DTO is written for these calls.
 */
// The Graftcode SDK loads `ws` with a dynamic require, which Vercel's bundler cannot
// trace. This static import makes sure `ws` ships with the serverless function.
import 'ws'

const CALL_TIMEOUT_MS = 12000
let clientPromise = null

function load(host) {
  if (!clientPromise) {
    clientPromise = import('@graft/pypi-space-weather')
      .then(({ GraftConfig, SpaceWeather }) => {
        GraftConfig.host = host
        return SpaceWeather
      })
      .catch((err) => {
        clientPromise = null
        throw err
      })
  }
  return clientPromise
}

/** Call a SpaceWeather method (camelCase name) and parse its JSON result. */
export async function callSpaceWeather(host, method, ...args) {
  const SpaceWeather = await load(host)
  let timer
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Graftcode ${method} timed out`)), CALL_TIMEOUT_MS)
  })
  try {
    const raw = await Promise.race([SpaceWeather[method](...args), timeout])
    return typeof raw === 'string' ? JSON.parse(raw) : raw
  } finally {
    clearTimeout(timer)
  }
}
