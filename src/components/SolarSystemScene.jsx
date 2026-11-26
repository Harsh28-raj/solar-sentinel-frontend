import { Suspense, useEffect } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { OrbitControls, Stars } from '@react-three/drei'
import { EffectComposer, Bloom } from '@react-three/postprocessing'
import Sun from './Sun'
import EarthWithSatellites from './EarthWithSatellites'
import SunActiveRegions from './SunActiveRegions'
import { attachCtrlZoom, useZoomHint, IS_MAC } from '../utils/ctrlZoom'

// Earth orbits at 11.5 units (+ its satellites); keep the whole orbit in frame.
const ORBIT_EXTENT = 13.2
const VIEW_DIRECTION = [0, 0.42, 1] // slightly above the orbital plane

/** Places the camera so the full Earth orbit fits the canvas at any aspect ratio. */
function FitOrbitToView() {
  const { camera, size, controls } = useThree()
  useEffect(() => {
    const halfFov = (camera.fov * Math.PI) / 360
    const aspect = size.width / Math.max(1, size.height)
    // distance needed horizontally and vertically (the orbit is seen as an ellipse from above)
    const dWidth = ORBIT_EXTENT / (Math.tan(halfFov) * aspect)
    const dHeight = (ORBIT_EXTENT * 0.62) / Math.tan(halfFov)
    const d = Math.max(dWidth, dHeight) * 1.05
    const len = Math.hypot(...VIEW_DIRECTION)
    camera.position.set((VIEW_DIRECTION[0] / len) * d, (VIEW_DIRECTION[1] / len) * d, (VIEW_DIRECTION[2] / len) * d)
    camera.lookAt(0, 0, 0)
    camera.updateProjectionMatrix()
    controls?.update?.()
  }, [camera, size.width, size.height, controls])
  return null
}

/** Ctrl + scroll zoom for the drei OrbitControls (registered with makeDefault). */
function CtrlZoom({ onPlainWheel }) {
  const { gl, controls } = useThree()
  useEffect(() => attachCtrlZoom(gl.domElement, controls, onPlainWheel), [gl, controls, onPlainWheel])
  return null
}

/**
 * SolarSystemScene.jsx
 * Accepts optional `predictionState` to drive Sun risk visuals.
 * predictionState: { riskLevel: 'LOW'|'MEDIUM'|'HIGH', anomaly: { xPercent, yPercent, regionName } }
 */
function SolarSystemScene({ className, satellites = null, predictionState = null, activeRegions = [] }) {
  // Derive Bloom intensity from risk level so the scene glow matches the AI state
  const bloomIntensity = predictionState?.riskLevel === 'HIGH'
    ? 2.4
    : predictionState?.riskLevel === 'MEDIUM'
    ? 1.8
    : 1.4

  const zoomHint = useZoomHint()

  return (
    <div className={className} style={{ width: '100%', height: '100%', position: 'relative' }}>
      <div className={`zoom-hint${zoomHint.visible ? ' is-visible' : ''}`} aria-hidden>
        Hold {IS_MAC ? '⌘' : 'Ctrl'} and scroll to zoom
      </div>
      <Canvas
        camera={{ position: [0, 5, 14], fov: 42, near: 0.1, far: 300 }}
        dpr={[1, 1.75]}
        gl={{ antialias: true }}
      >
        <color attach="background" args={['#02050d']} />

        <Suspense fallback={null}>
          <Stars
            radius={120}
            depth={75}
            count={4200}
            factor={3.4}
            fade
            speed={0.35}
            saturation={0}
          />

          <ambientLight intensity={0.14} color="#9fb4ff" />

          {/* Sun receives prediction state — controls glow, pulse, and hotspot */}
          <Sun radius={3} predictionState={predictionState} />
          <SunActiveRegions radius={3} regions={activeRegions} />

          <EarthWithSatellites satellites={satellites} />

          <EffectComposer multisampling={4}>
            <Bloom
              intensity={bloomIntensity}
              luminanceThreshold={0.15}
              luminanceSmoothing={0.9}
              mipmapBlur
              radius={0.6}
            />
          </EffectComposer>
        </Suspense>

        <FitOrbitToView />
        <CtrlZoom onPlainWheel={zoomHint.show} />

        <OrbitControls
          makeDefault
          enablePan
          enableZoom
          enableRotate
          minDistance={4}
          maxDistance={60}
          target={[0, 0, 0]}
          dampingFactor={0.08}
          rotateSpeed={0.56}
          zoomSpeed={0.82}
          panSpeed={0.78}
          maxPolarAngle={Math.PI}
          minPolarAngle={0}
        />
      </Canvas>
    </div>
  )
}

export default SolarSystemScene
