import { NavLink } from 'react-router-dom'
import { MessageCircle } from 'lucide-react'
import { openSentinel } from '../utils/spaceWeatherApi'
import { useViewMode } from '../context/ViewModeContext'
import { AlertBell } from './AlertCenter'
import '../styles/alerts.css'

// What each audience sees. Public: plain-language, "what it means for me".
// Operator: full telemetry and the infrastructure tools.
const LINKS = {
  public: [
    { to: '/', label: 'Home' },
    { to: '/today', label: 'Space Weather Today' },
    { to: '/science', label: 'How It Works' },
    { to: '/replay', label: 'Storm Replay' },
    { to: '/solar-system', label: 'Solar System' },
    { to: '/globe-risk', label: 'Globe Risk' },
  ],
  operator: [
    { to: '/', label: 'Home' },
    { to: '/dashboard', label: 'Dashboard' },
    { to: '/satellites', label: 'HelioStar' },
    { to: '/magstorm', label: 'MagStorm Shield' },
    { to: '/grid-heatmap', label: 'Grid Heatmap' },
    { to: '/flare-impact', label: 'Flare Impact' },
    { to: '/analytics', label: 'Earth Threat Center' },
    { to: '/science', label: 'Mission Science' },
    { to: '/replay', label: 'Storm Replay' },
    { to: '/solar-system', label: 'Solar System' },
    { to: '/globe-risk', label: 'Globe Risk' },
  ],
}

export default function Sidebar() {
  const { mode, setMode } = useViewMode()

  return (
    <aside className="sidebar glass neon-border">
      <div className="sidebarBrand">
        <div>
          <div className="brandTitle">SolarSentinel</div>
          <div className="brandTag">Space Weather Intelligence</div>
        </div>
      </div>

      <div className="sidebar-controls">
        <div className="view-switch" role="group" aria-label="Dashboard view">
          <button type="button" aria-pressed={mode === 'public'} onClick={() => setMode('public')}>
            Public
          </button>
          <button type="button" aria-pressed={mode === 'operator'} onClick={() => setMode('operator')}>
            Operator
          </button>
        </div>
        <AlertBell />
      </div>

      <nav className="nav" aria-label={mode === 'public' ? 'Public navigation' : 'Operator navigation'}>
        {LINKS[mode].map((l) => (
          <NavLink key={l.to} to={l.to} end={l.to === '/'} className={({ isActive }) => (isActive ? 'active' : undefined)}>
            <span>{l.label}</span>
          </NavLink>
        ))}
      </nav>

      <button type="button" className="sidebar-ask" onClick={() => openSentinel()}>
        <MessageCircle size={16} aria-hidden />
        <span>Ask Sentinel</span>
      </button>
    </aside>
  )
}
