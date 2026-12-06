import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Edges } from '@react-three/drei'
import { Vector3, type Group, type Mesh, type MeshBasicMaterial } from 'three'
import { CYAN, VIOLET } from '../colors'
import { useGame, type Deployable } from '../store'
import { solidRef, world } from '../world'
import { playTag } from '../audio'

const BARRIER_W = 7
const BARRIER_H = 5
const PYLON_RANGE = 11
const PYLON_EVERY = 1.1

/**
 * Light barrier: a translucent wall. Blocks drone orbs (and drone line of sight);
 * the player's own shots pass through. Drones that fly into it are tagged, using a charge.
 */
function Barrier({ d }: { d: Deployable }) {
  const mat = useRef<MeshBasicMaterial>(null)
  const local = useMemo(() => new Vector3(), [])
  const cos = Math.cos(d.rot)
  const sin = Math.sin(d.rot)

  useFrame(({ clock }) => {
    if (useGame.getState().phase !== 'playing') return
    for (const drone of world.liveDrones) {
      // Drone position in the barrier's local frame.
      local.set(drone.pos.x - d.x, drone.pos.y - d.y, drone.pos.z - d.z)
      const lx = local.x * cos - local.z * sin
      const lz = local.x * sin + local.z * cos
      if (Math.abs(lx) < BARRIER_W / 2 && Math.abs(lz) < 0.6 && local.y < BARRIER_H && local.y > 0) {
        const r = drone.zap()
        if (r) {
          useGame.getState().registerAssist(Math.round(r.points / 2))
          useGame.getState().spendCharge(d.id)
          playTag(1)
          break
        }
      }
    }
    if (mat.current) mat.current.opacity = 0.1 + Math.sin(clock.elapsedTime * 4) * 0.03
  })

  return (
    <group position={[d.x, d.y + BARRIER_H / 2, d.z]} rotation-y={d.rot}>
      <mesh ref={solidRef} userData={{ playerPass: true }}>
        <boxGeometry args={[BARRIER_W, BARRIER_H, 0.15]} />
        <meshBasicMaterial ref={mat} color="#22e6ff" transparent opacity={0.15} depthWrite={false} />
        <Edges color={CYAN} toneMapped={false} />
      </mesh>
      {/* charge pips along the top */}
      {Array.from({ length: d.charges }, (_, i) => (
        <mesh key={i} position={[-BARRIER_W / 2 + 0.5 + i * 0.4, BARRIER_H / 2 + 0.2, 0]}>
          <boxGeometry args={[0.25, 0.12, 0.12]} />
          <meshBasicMaterial color={CYAN} toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}

/** Tag pylon: every ~1 s, beams the nearest drone in range. */
function Pylon({ d }: { d: Deployable }) {
  const ring = useRef<Group>(null)
  const beam = useRef<Mesh>(null)
  const st = useRef({ next: 0, beamLife: 0 }).current
  const top = useMemo(() => new Vector3(d.x, d.y + 2.6, d.z), [d.x, d.y, d.z])

  useFrame((_, delta) => {
    if (ring.current) ring.current.rotation.y += delta * 3
    const playing = useGame.getState().phase === 'playing'
    st.beamLife = Math.max(0, st.beamLife - delta * 5)
    if (beam.current) {
      beam.current.visible = st.beamLife > 0
      ;(beam.current.material as MeshBasicMaterial).opacity = st.beamLife
    }
    if (!playing || world.clock < st.next) return
    let best = null
    let bestD = PYLON_RANGE
    for (const drone of world.liveDrones) {
      const dist = drone.pos.distanceTo(top)
      if (dist < bestD) {
        bestD = dist
        best = drone
      }
    }
    if (!best) return
    const target = best.pos.clone()
    const r = best.zap()
    if (!r) return
    st.next = world.clock + PYLON_EVERY
    useGame.getState().registerAssist(Math.round(r.points / 2))
    useGame.getState().spendCharge(d.id)
    playTag(1)
    if (beam.current) {
      beam.current.position.lerpVectors(top, target, 0.5)
      beam.current.lookAt(target)
      beam.current.scale.set(1, 1, top.distanceTo(target))
      st.beamLife = 1
    }
  })

  return (
    <>
      <group position={[d.x, d.y, d.z]}>
        <mesh ref={solidRef} position={[0, 1.2, 0]}>
          <cylinderGeometry args={[0.18, 0.3, 2.4, 10]} />
          <meshStandardMaterial color="#1a1535" metalness={0.6} roughness={0.3} />
        </mesh>
        <group ref={ring} position={[0, 2.6, 0]}>
          <mesh rotation-x={Math.PI / 2}>
            <torusGeometry args={[0.45, 0.05, 8, 32]} />
            <meshBasicMaterial color={VIOLET} toneMapped={false} />
          </mesh>
          <mesh>
            <octahedronGeometry args={[0.22, 0]} />
            <meshBasicMaterial color={CYAN} toneMapped={false} />
          </mesh>
        </group>
        {/* range ring on the floor */}
        <mesh position={[0, 0.03, 0]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[PYLON_RANGE - 0.1, PYLON_RANGE, 64]} />
          <meshBasicMaterial color={VIOLET} toneMapped={false} transparent opacity={0.35} />
        </mesh>
      </group>
      <mesh ref={beam} visible={false}>
        <boxGeometry args={[0.05, 0.05, 1]} />
        <meshBasicMaterial color={CYAN} toneMapped={false} transparent depthWrite={false} />
      </mesh>
    </>
  )
}

export function Deployables() {
  const items = useGame((s) => s.deployables)
  return (
    <>
      {items.map((d) => (d.kind === 'barrier' ? <Barrier key={d.id} d={d} /> : <Pylon key={d.id} d={d} />))}
    </>
  )
}
