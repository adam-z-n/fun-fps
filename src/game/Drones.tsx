import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Group, MeshStandardMaterial } from 'three'
import { MAGENTA, WHITE_HOT } from './colors'
import { targetHandlers, useGame } from './store'

const DRONE_COUNT = 6
const RESPAWN_AFTER = 2.5
const FLASH_FOR = 0.15
const SIZE = 1.5

// Where drones hover. They orbit gently around these points.
const SPAWNS: [number, number, number][] = [
  [0, 2.8, -6],
  [-12, 2.2, -12],
  [12, 2.2, -12],
  [-14, 1.8, 8],
  [14, 1.8, 8],
  [-5, 3.2, -16],
  [5, 3.2, -16],
  [0, 3.5, 4],
  [-16, 2.5, -4],
  [16, 2.5, -4],
]

const pickSpawn = () => Math.floor(Math.random() * SPAWNS.length)

/**
 * A hovering target drone. Its "vest" ring glows magenta; when tagged it
 * flashes white, powers down, and reboots somewhere else a moment later.
 */
function Drone({ id }: { id: number }) {
  const group = useRef<Group>(null)
  const ring = useRef<MeshStandardMaterial>(null)
  const eye = useRef<MeshStandardMaterial>(null)
  const rotor = useRef<Group>(null)
  const s = useRef({
    spawn: (id * 3) % SPAWNS.length,
    time: Math.random() * 10,
    active: true,
    taggedAt: -100,
    speed: 0.5 + Math.random() * 0.6,
    radius: 1 + Math.random() * 2.5,
  }).current

  useEffect(() => {
    targetHandlers.set(id, () => {
      if (!s.active) return false
      s.active = false
      s.taggedAt = s.time
      return true
    })
    return () => {
      targetHandlers.delete(id)
    }
  }, [id, s])

  useFrame(({ camera }, delta) => {
    const g = group.current
    if (!g || !ring.current || !eye.current || !rotor.current) return
    if (useGame.getState().phase === 'playing') s.time += delta

    const since = s.time - s.taggedAt
    if (!s.active && since > RESPAWN_AFTER) {
      s.active = true
      s.spawn = pickSpawn()
    }

    // Orbit + bob around the spawn point.
    const [x, y, z] = SPAWNS[s.spawn]
    const a = s.time * s.speed + id
    g.position.set(x + Math.cos(a) * s.radius, y + Math.sin(s.time * 2 + id) * 0.25, z + Math.sin(a) * s.radius)
    // Always turn the target ring toward the player, so it reads as a bullseye.
    g.rotation.y = Math.atan2(camera.position.x - g.position.x, camera.position.z - g.position.z)
    rotor.current.rotation.y = s.time * 8

    let scale = 1
    if (!s.active) {
      // Flash, then shrink away.
      scale = since < FLASH_FOR ? 1.25 : Math.max(0, 1 - (since - FLASH_FOR) / 0.35)
    } else if (since < RESPAWN_AFTER + 0.4) {
      scale = Math.min(1, (since - RESPAWN_AFTER) / 0.4) // grow back in
    }
    g.scale.setScalar(Math.max(scale * SIZE, 0.001))
    g.visible = scale > 0.01

    const flashing = !s.active && since < FLASH_FOR
    ring.current.emissive.copy(flashing ? WHITE_HOT : MAGENTA)
    eye.current.emissive.copy(flashing ? WHITE_HOT : MAGENTA)
  })

  return (
    <group ref={group} userData={{ targetId: id }}>
      {/* body */}
      <mesh>
        <icosahedronGeometry args={[0.42, 1]} />
        <meshStandardMaterial color="#2a2550" emissive="#2a1a60" metalness={0.7} roughness={0.35} flatShading />
      </mesh>
      {/* glowing target ring, the "vest" you tag; faces the player */}
      <mesh>
        <torusGeometry args={[0.62, 0.06, 12, 48]} />
        <meshStandardMaterial ref={ring} color="black" emissive={MAGENTA} toneMapped={false} />
      </mesh>
      {/* eye */}
      <mesh position={[0, 0, 0.4]}>
        <sphereGeometry args={[0.11, 16, 16]} />
        <meshStandardMaterial ref={eye} color="black" emissive={MAGENTA} toneMapped={false} />
      </mesh>
      {/* spinning rotor on top */}
      <group ref={rotor} position={[0, 0.5, 0]}>
        <mesh>
          <cylinderGeometry args={[0.04, 0.04, 0.12]} />
          <meshStandardMaterial color="#2a2550" />
        </mesh>
        <mesh position={[0, 0.06, 0]}>
          <boxGeometry args={[0.9, 0.02, 0.08]} />
          <meshStandardMaterial color="#c9c3ff" emissive="#7b5cff" emissiveIntensity={0.6} />
        </mesh>
      </group>
      {/* invisible, slightly larger hit sphere so tags feel fair */}
      <mesh visible={false}>
        <sphereGeometry args={[0.75, 12, 12]} />
      </mesh>
    </group>
  )
}

export function Drones() {
  return (
    <>
      {Array.from({ length: DRONE_COUNT }, (_, i) => (
        <Drone key={i} id={i} />
      ))}
    </>
  )
}
