import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { EARTH_ORBIT_TILT, earthOrbitState } from './EarthWithSatellites'
import { REGION_COLORS, regionLevel } from '../utils/solarActivityApi'

const UP = new THREE.Vector3(0, 1, 0)
const ORBIT_EULER = new THREE.Euler()
const X_AXIS = new THREE.Vector3(1, 0, 0)

/**
 * NOAA active regions on the 3D Sun, on the hemisphere facing Earth (as seen from Earth:
 * north up, west to the right). The group re-orients every frame as Earth orbits.
 * Positions use each region's latitude and its longitude rotated to the current time.
 */
export default function SunActiveRegions({ radius, regions = [] }) {
  const groupRef = useRef(null)
  const basis = useMemo(() => ({ x: new THREE.Vector3(), y: new THREE.Vector3(), z: new THREE.Vector3(), m: new THREE.Matrix4() }), [])

  const visible = useMemo(
    () =>
      regions
        .filter((r) => r.on_disk_now)
        .map((r) => {
          const lat = THREE.MathUtils.degToRad(r.lat)
          const lon = THREE.MathUtils.degToRad(r.lon_now)
          const rr = radius * 1.005
          const pos = new THREE.Vector3(rr * Math.cos(lat) * Math.sin(lon), rr * Math.sin(lat), rr * Math.cos(lat) * Math.cos(lon))
          const normal = pos.clone().normalize()
          const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal)
          const level = regionLevel(r)
          const size = 0.16 + Math.min(0.3, Math.sqrt(r.area_millionths || 10) / 60)
          return { r, pos, quat, color: REGION_COLORS[level], level, size }
        }),
    [regions, radius],
  )

  useFrame(({ clock }) => {
    const g = groupRef.current
    if (!g) return
    // Direction Sun → Earth, using the same rotation as Earth's orbit pivot
    ORBIT_EULER.set(EARTH_ORBIT_TILT, earthOrbitState.angle, 0)
    basis.z.copy(X_AXIS).applyEuler(ORBIT_EULER).normalize()
    basis.y.copy(UP).addScaledVector(basis.z, -UP.dot(basis.z)).normalize() // solar north ≈ up
    basis.x.crossVectors(basis.y, basis.z) // west, to the right as seen from Earth
    basis.m.makeBasis(basis.x, basis.y, basis.z)
    g.quaternion.setFromRotationMatrix(basis.m)

    const t = clock.getElapsedTime()
    g.children.forEach((child) => {
      if (child.userData.pulse) child.scale.setScalar(1 + 0.18 * Math.sin(t * 3 + child.userData.phase))
    })
  })

  return (
    <group ref={groupRef}>
      {visible.map(({ r, pos, quat, color, level, size }, i) => (
        <group key={r.region} position={pos} quaternion={quat} userData={{ pulse: level !== 'quiet', phase: i }}>
          <mesh>
            <ringGeometry args={[size * 0.75, size, 40]} />
            <meshBasicMaterial color={color} transparent opacity={0.95} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
          <mesh>
            <circleGeometry args={[size * 0.32, 24]} />
            <meshBasicMaterial color={color} transparent opacity={0.85} toneMapped={false} />
          </mesh>
          <Html position={[0, size * 1.9, 0]} center distanceFactor={12} zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
            <div className="sun-region-label" style={{ '--c': color }}>
              AR {r.region}
              <span>
                M {r.probability.M}% · X {r.probability.X}%
              </span>
            </div>
          </Html>
        </group>
      ))}
    </group>
  )
}
