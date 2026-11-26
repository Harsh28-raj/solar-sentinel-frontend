import { createContext, useCallback, useContext, useState } from 'react'

/**
 * Public vs Operator view.
 *  - public:   plain-language status, what it means for you, alerts, replay, simple science
 *  - operator: full telemetry, grid / aviation / satellite tools, AI vs NOAA, full science
 * A presentation switch for the hackathon, not access control.
 */
const ViewModeContext = createContext(null)
const KEY = 'solarSentinel.viewMode'

function readMode() {
  try {
    const v = window.localStorage.getItem(KEY)
    return v === 'public' || v === 'operator' ? v : 'operator'
  } catch {
    return 'operator'
  }
}

export function ViewModeProvider({ children }) {
  const [mode, setModeState] = useState(readMode)
  const setMode = useCallback((m) => {
    setModeState(m)
    try {
      window.localStorage.setItem(KEY, m)
    } catch {
      /* storage unavailable: mode still applies for this visit */
    }
  }, [])
  return <ViewModeContext.Provider value={{ mode, setMode, isOperator: mode === 'operator' }}>{children}</ViewModeContext.Provider>
}

export function useViewMode() {
  const ctx = useContext(ViewModeContext)
  if (!ctx) throw new Error('useViewMode must be used inside <ViewModeProvider>')
  return ctx
}
