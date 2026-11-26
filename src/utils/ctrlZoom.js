import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Ctrl + scroll to zoom (like Google Maps). A plain wheel scrolls the page instead of
 * zooming the 3D scene; trackpad pinch works too, because browsers send it as ctrl+wheel.
 * Must be attached before OrbitControls handles the event, so it listens in the capture phase.
 *
 * @returns {() => void} detach
 */
export function attachCtrlZoom(domElement, controls, onPlainWheel) {
  if (!domElement || !controls) return () => {}
  controls.enableZoom = false
  const onWheel = (e) => {
    if (e.ctrlKey || e.metaKey) {
      controls.enableZoom = true
      e.preventDefault() // stop the browser from zooming the whole page
    } else {
      controls.enableZoom = false
      onPlainWheel?.()
    }
  }
  domElement.addEventListener('wheel', onWheel, { capture: true, passive: false })
  return () => domElement.removeEventListener('wheel', onWheel, { capture: true })
}

/** State for the "Hold Ctrl to zoom" hint: show() reveals it for 1.5 s. */
export function useZoomHint() {
  const [visible, setVisible] = useState(false)
  const timer = useRef(null)
  const show = useCallback(() => {
    setVisible(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setVisible(false), 1500)
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])
  return { visible, show }
}

export const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
