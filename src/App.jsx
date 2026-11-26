import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AnimatePresence } from 'framer-motion'
import { MagStormProvider } from './context/MagStormContext'
import { SolarPredictionProvider } from './context/SolarPredictionContext'
import { TelemetryProvider } from './context/TelemetryContext'
import { VoiceProvider } from './context/VoiceContext'
import { ReplayProvider } from './context/ReplayContext'
import { ViewModeProvider } from './context/ViewModeContext'
import { AlertsProvider } from './context/AlertsContext'
import { AlertToasts } from './components/AlertCenter'
import ReplayBanner from './components/ReplayBanner'
import StormVoiceAlert from './components/StormVoiceAlert'
import ChatAssistant from './components/ChatAssistant'

import HomePage from './pages/HomePage'

const DashboardPage = lazy(() => import('./pages/DashboardPage'))
const SatelliteRiskPage = lazy(() => import('./pages/SatelliteRiskPage'))
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'))
const GlobeRiskPage = lazy(() => import('./pages/GlobeRiskPage'))
const SolarSystemPage = lazy(() => import('./pages/SolarSystemPage'))
const MagStormDashboardPage = lazy(() => import('./pages/MagStormDashboardPage'))
const GridRiskMapPage = lazy(() => import('./pages/GridRiskMapPage'))
const SolarFlareImpactPage = lazy(() => import('./pages/SolarFlareImpactPage'))
const ReplayPage = lazy(() => import('./pages/ReplayPage'))
const TodayPage = lazy(() => import('./pages/TodayPage'))
const SciencePage = lazy(() => import('./pages/SciencePage'))

function Loading() {
  return (
    <div className="container" style={{ padding: '88px 0' }}>
      <div className="glass neon-border" style={{ padding: 18, borderRadius: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <div style={{ fontWeight: 750, fontSize: 16 }}>Loading module…</div>
            <div className="subtle" style={{ fontSize: 12, marginTop: 6 }}>
              Warming up charts / map engine
            </div>
          </div>
          <div
            aria-hidden
            style={{
              width: 30,
              height: 30,
              borderRadius: 999,
              border: '2px solid rgba(255,255,255,0.18)',
              borderTopColor: 'rgba(96, 165, 250,0.9)',
              animation: 'spin 900ms linear infinite',
            }}
          />
        </div>
      </div>
    </div>
  )
}

export default function App() {
  const location = useLocation()

  return (
    <div className="app-shell">
      <div className="app-bg" />

      <SolarPredictionProvider>
      <MagStormProvider>
      <ReplayProvider>
      <TelemetryProvider>
      <AlertsProvider>
      <ViewModeProvider>
      <VoiceProvider>
      <ReplayBanner />
      <Suspense fallback={<Loading />}>
        <AnimatePresence mode="wait">
          <Routes location={location} key={location.pathname}>
            <Route path="/" element={<HomePage />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/satellites" element={<SatelliteRiskPage />} />
            <Route path="/solar-system" element={<SolarSystemPage />} />
            <Route path="/globe-risk" element={<GlobeRiskPage />} />
            <Route path="/grid-risk" element={<Navigate to="/grid-heatmap" replace />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/magstorm" element={<MagStormDashboardPage />} />
            <Route path="/grid-heatmap" element={<GridRiskMapPage />} />
            <Route path="/flare-impact" element={<SolarFlareImpactPage />} />
            <Route path="/replay" element={<ReplayPage />} />
            <Route path="/today" element={<TodayPage />} />
            <Route path="/science" element={<SciencePage />} />
            <Route path="/solar-flare-impact" element={<Navigate to="/flare-impact" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AnimatePresence>
      </Suspense>
      <StormVoiceAlert />
      <ChatAssistant />
      <AlertToasts />
      </VoiceProvider>
      </ViewModeProvider>
      </AlertsProvider>
      </TelemetryProvider>
      </ReplayProvider>
      </MagStormProvider>
      </SolarPredictionProvider>
    </div>
  )
}
