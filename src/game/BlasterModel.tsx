import { forwardRef } from 'react'
import type { Group, MeshBasicMaterial } from 'three'
import { CYAN, VIOLET } from './colors'

export const MUZZLE: [number, number, number] = [0, 0.035, -0.5]

const SHELL = '#eceaf8'
const TRIM = '#2a2550'

/**
 * Low-poly toy-style light blaster, built from primitives.
 * `strip` receives the side light-strip material so the parent can recolour it (combo / recharge).
 */
export const BlasterModel = forwardRef<Group, { strip: (m: MeshBasicMaterial | null) => void }>(
  function BlasterModel({ strip }, ref) {
    return (
      <group ref={ref}>
        {/* upper receiver */}
        <mesh position={[0, 0.03, -0.05]}>
          <boxGeometry args={[0.11, 0.1, 0.42]} />
          <meshStandardMaterial color={SHELL} roughness={0.35} />
        </mesh>
        {/* lower body */}
        <mesh position={[0, -0.04, 0.02]}>
          <boxGeometry args={[0.095, 0.06, 0.3]} />
          <meshStandardMaterial color={TRIM} roughness={0.5} />
        </mesh>
        {/* angled grip */}
        <mesh position={[0, -0.12, 0.12]} rotation-x={0.35}>
          <boxGeometry args={[0.075, 0.17, 0.085]} />
          <meshStandardMaterial color={TRIM} roughness={0.6} />
        </mesh>
        {/* trigger guard */}
        <mesh position={[0, -0.09, 0.03]}>
          <torusGeometry args={[0.035, 0.008, 6, 12, Math.PI]} />
          <meshStandardMaterial color={SHELL} />
        </mesh>
        {/* barrel shroud with glowing rings */}
        <mesh position={[0, 0.035, -0.34]} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.045, 0.05, 0.2, 14]} />
          <meshStandardMaterial color={SHELL} roughness={0.3} />
        </mesh>
        {[-0.29, -0.35, -0.41].map((z) => (
          <mesh key={z} position={[0, 0.035, z]} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.053, 0.053, 0.012, 14]} />
            <meshBasicMaterial color={VIOLET} toneMapped={false} />
          </mesh>
        ))}
        {/* emitter */}
        <mesh position={MUZZLE} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.028, 0.038, 0.05, 14]} />
          <meshBasicMaterial color={CYAN} toneMapped={false} />
        </mesh>
        {/* energy cell on the side */}
        <mesh position={[-0.056, 0.03, 0.02]}>
          <boxGeometry args={[0.005, 0.04, 0.1]} />
          <meshBasicMaterial color={VIOLET} toneMapped={false} />
        </mesh>
        {/* sight */}
        <mesh position={[0, 0.1, -0.08]}>
          <boxGeometry args={[0.03, 0.04, 0.12]} />
          <meshStandardMaterial color={TRIM} />
        </mesh>
        <mesh position={[0, 0.115, -0.14]}>
          <sphereGeometry args={[0.012, 8, 8]} />
          <meshBasicMaterial color={CYAN} toneMapped={false} />
        </mesh>
        {/* side light strip (combo / recharge indicator) */}
        <mesh position={[0.056, 0.035, -0.05]}>
          <boxGeometry args={[0.005, 0.022, 0.34]} />
          <meshBasicMaterial ref={strip} color={CYAN} toneMapped={false} />
        </mesh>
      </group>
    )
  },
)
