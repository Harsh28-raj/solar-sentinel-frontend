import { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react'
import { fetchLivePrediction, fetchInfrastructureImpact } from '../utils/solarPredictionApi'
import { fetchFullHelioRisk, pickCuratedTop50Satellites } from '../utils/helioApi'
import { useReplay } from './ReplayContext'

const TelemetryContext = createContext(null)

// Last good readings, shown instantly on the next visit while fresh data loads
// (stale-while-revalidate). The satellite list is too large to keep here.
const SNAPSHOT_KEY = 'solarSentinel.telemetrySnapshot.v1'
const SNAPSHOT_MAX_AGE_MS = 6 * 60 * 60 * 1000

function readSnapshot() {
  try {
    const snap = JSON.parse(window.localStorage.getItem(SNAPSHOT_KEY) || 'null')
    return snap && Date.now() - snap.savedAt < SNAPSHOT_MAX_AGE_MS ? snap : null
  } catch {
    return null
  }
}

function writeSnapshot(patch) {
  try {
    const prev = readSnapshot() || {}
    window.localStorage.setItem(SNAPSHOT_KEY, JSON.stringify({ ...prev, ...patch, savedAt: Date.now() }))
  } catch {
    /* storage full or unavailable: the app still works without the snapshot */
  }
}

export function TelemetryProvider({ children }) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [lastUpdated, setLastUpdated] = useState(null)

  // Real telemetry states from APIs
  const [snapshot] = useState(readSnapshot)
  const [liveFlareData, setFlareData] = useState(() => snapshot?.flare ?? null)
  const [liveInfraData, setInfraData] = useState(() => snapshot?.infra ?? null)
  const [satData, setSatData] = useState(null)
  const [flareLoading, setFlareLoading] = useState(true)

  const fetchAll = useCallback(async (signal) => {
    setLoading(true)
    setError('')

    // Each source updates the UI as soon as it answers, so a slow AI prediction
    // never holds back solar wind / Kp; errors are summarised once all settle.
    const results = await Promise.allSettled([
      fetchLivePrediction()
        .then((v) => {
          setFlareData(v)
          return v
        })
        .finally(() => setFlareLoading(false)),
      fetchInfrastructureImpact('live', signal).then((v) => {
        setInfraData(v)
        setLoading(false)
        return v
      }),
      fetchFullHelioRisk(signal).then((v) => {
        setSatData(v)
        return v
      }),
    ])

    // A cancelled round (page left, or React StrictMode's double mount in dev) must not
    // report an outage, and must not overwrite the result of a newer round.
    if (signal?.aborted) return

    const isCancel = (r) => r.status === 'rejected' && (r.reason?.name === 'AbortError' || r.reason?.name === 'CanceledError' || r.reason?.code === 'ERR_CANCELED')
    let errCount = 0
    let errMsgs = []

    if (results[0].status === 'fulfilled') {
      writeSnapshot({ flare: results[0].value })
    } else {
      errCount++
      errMsgs.push('Solar Flare AI offline')
    }

    if (results[1].status === 'fulfilled') {
      writeSnapshot({ infra: results[1].value })
    } else if (!isCancel(results[1])) {
      errCount++
      errMsgs.push('Infrastructure API offline')
    }

    if (results[2].status === 'fulfilled') {
      /* already applied */
    } else if (!isCancel(results[2])) {
      errCount++
      errMsgs.push('Helio Risk API offline')
    }

    if (errCount === 3) {
      setError('All space weather telemetry endpoints offline.')
    } else if (errCount > 0) {
      setError(errMsgs.join(' · '))
    } else {
      setError('')
    }

    setLastUpdated(new Date().toISOString())
    setLoading(false)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    fetchAll(controller.signal)
    // Optional refresh every 60s
    const timer = setInterval(() => {
      fetchAll(controller.signal)
    }, 60000)

    return () => {
      controller.abort()
      clearInterval(timer)
    }
  }, [fetchAll])

  // Storm Replay: archived values replace live telemetry while a replay is active
  const replay = useReplay()
  let infraData = liveInfraData
  let flareData = liveFlareData
  if (replay.active && replay.impact) {
    const fc = replay.frame?.flare_class
    const letter = fc ? fc.charAt(0) : ''
    infraData = replay.impact
    flareData = {
      ...(flareData || {}),
      flare_class: fc ? `${fc} (measured, replay)` : 'No X-ray data',
      measured_flare_class: fc ?? null,
      risk_level: letter === 'X' ? 'CRITICAL' : letter === 'M' ? 'HIGH' : letter === 'C' ? 'MEDIUM' : 'LOW',
    }
  }

  // Derived clean fields
  const solarWindSpeed = infraData?.live_telemetry?.speed ?? null
  const kpIndex = infraData?.live_telemetry?.kp_index ?? null
  const stormEta = infraData?.storm_metadata?.formatted_eta ?? null
  const stormClass = infraData?.storm_metadata?.storm_class ?? null
  const flareClass = flareData?.flare_class ?? null
  const riskLevel = flareData?.risk_level ?? null
  const gridTriggers = infraData?.grid_heatmap_triggers ?? []
  const aviationAlerts = infraData?.aviation_alerts ?? []
  const automatedActions = infraData?.automated_actions ?? []
  const allSatellites = satData?.all_satellites ?? []
  const curatedTop50 = useMemo(() => {
    const list =
      satData?.all_satellites && satData.all_satellites.length > 0
        ? satData.all_satellites
        : satData?.curated_top_10 ?? []
    return pickCuratedTop50Satellites(list)
  }, [satData])
  const curatedTop10 = satData?.curated_top_10 ?? curatedTop50.slice(0, 10)

  return (
    <TelemetryContext.Provider
      value={{
        loading: replay.active ? false : loading,
        error: replay.active ? '' : error,
        replayActive: replay.active,
        flareLoading: replay.active ? false : flareLoading,
        lastUpdated,
        solarWindSpeed,
        kpIndex,
        stormEta,
        stormClass,
        flareClass,
        riskLevel,
        gridTriggers,
        aviationAlerts,
        automatedActions,
        curatedTop10,
        curatedTop50,
        allSatellites,
        flareData,
        infraData,
        satData,
        refresh: () => fetchAll(),
      }}
    >
      {children}
    </TelemetryContext.Provider>
  )
}

export function useTelemetry() {
  const ctx = useContext(TelemetryContext)
  if (!ctx) throw new Error('useTelemetry must be used inside <TelemetryProvider>')
  return ctx
}
