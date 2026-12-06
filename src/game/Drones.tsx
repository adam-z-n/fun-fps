import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Raycaster, Vector3, type Color, type Group, type MeshStandardMaterial } from 'three'
import { GOLD, LIME, MAGENTA, WHITE_HOT } from './colors'
import { ROUND_SECONDS, targetHandlers, useGame, type DroneKind } from './store'
import { world } from './world'

type Vec3 = [number, number, number]

const RESPAWN_AFTER = 2.5
const FLASH_FOR = 0.15
const FIRE_RANGE = 45

type ArenaKind = Extract<DroneKind, 'scout' | 'runner' | 'gold'>
const KINDS: Record<ArenaKind, { points: number; color: Color; size: number }> = {
  scout: { points: 100, color: MAGENTA, size: 1.5 },
  runner: { points: 150, color: LIME, size: 1.15 },
  gold: { points: 300, color: GOLD, size: 1.1 },
}

// Scouts hover above the cover and orbit these points.
const SCOUT_SPOTS: Vec3[] = [
  [0, 4.2, -8], [-12, 3.6, -16], [12, 3.6, -16], [-26, 3.8, -6], [26, 3.8, -6],
  [-8, 4.5, -26], [8, 4.5, -26], [0, 4.8, 10], [-20, 3.6, 20], [20, 3.6, 20],
  [-26, 4, 6], [26, 4, 6], [-6, 3.6, -14], [6, 3.6, -14],
]
// Runners zip back and forth along open lanes, low enough to hide behind cover.
const RUNNER_PATHS: [Vec3, Vec3][] = [
  [[-20, 2.2, -26], [20, 2.2, -26]],
  [[-31.5, 2.2, -16], [-31.5, 2.2, 16]],
  [[31.5, 2.2, 16], [31.5, 2.2, -16]],
  [[-8, 2.4, 17], [8, 2.4, 17]],
  [[-20, 2.2, -2], [-20, 2.2, -10]],
  [[20, 2.2, -2], [20, 2.2, -10]],
]

const pick = (n: number, not: number) => {
  let i = Math.floor(Math.random() * n)
  if (i === not) i = (i + 1) % n
  return i
}
const rand = (a: number, b: number) => a + Math.random() * (b - a)

/** Time between scout shots: gets shorter as the round goes on. */
const fireInterval = (t: number) => (7 - 3 * Math.min(1, t / ROUND_SECONDS)) * rand(0.8, 1.25) * world.diff.fireEvery

function freshState(id: number, kind: ArenaKind) {
  return {
    round: -1,
    spot: kind === 'scout' ? (id * 5) % SCOUT_SPOTS.length : id % RUNNER_PATHS.length,
    active: kind !== 'gold',
    appearAt: -10,
    goneAt: -10,
    tagged: false,
    returnAt: kind === 'gold' ? rand(8, 12) : 0,
    leaveAt: 0,
    nextFire: world.diff.grace + rand(0.5, 5) * world.diff.fireEvery,
    phase: Math.random() * 10,
    speed: kind === 'runner' ? rand(0.6, 0.9) : rand(0.4, 0.8),
    radius: rand(1.2, 3.2),
  }
}

/**
 * A hovering target drone. Its "vest" ring glows; when tagged it flashes white,
 * powers down, and reboots somewhere else. Scouts lob slow, dodgeable light orbs at the player.
 */
function Drone({ id, kind }: { id: number; kind: ArenaKind }) {
  const cfg = KINDS[kind]
  const group = useRef<Group>(null)
  const ring = useRef<MeshStandardMaterial>(null)
  const eye = useRef<MeshStandardMaterial>(null)
  const rotor = useRef<Group>(null)
  const s = useRef(freshState(id, kind)).current
  const tmp = useMemo(() => ({ ray: new Raycaster(), dir: new Vector3(), from: new Vector3(), aim: new Vector3() }), [])

  useEffect(() => {
    targetHandlers.set(id, () => {
      if (!s.active) return null
      s.active = false
      s.tagged = true
      s.goneAt = world.clock
      s.returnAt = world.clock + (kind === 'gold' ? rand(12, 18) : RESPAWN_AFTER)
      return { points: cfg.points, kind }
    })
    return () => {
      targetHandlers.delete(id)
    }
  }, [id, s, kind, cfg.points])

  /** Can this drone see the player? (cover blocks line of sight) */
  function canSee(from: Vector3) {
    tmp.aim.copy(world.playerEye).y -= 0.3
    tmp.dir.subVectors(tmp.aim, from)
    const dist = tmp.dir.length()
    if (dist > FIRE_RANGE) return false
    tmp.ray.set(from, tmp.dir.normalize())
    tmp.ray.far = dist
    return tmp.ray.intersectObjects(world.solids, false).length === 0
  }

  useFrame(({ camera }) => {
    const g = group.current
    if (!g || !ring.current || !eye.current || !rotor.current) return

    // New round: reset this drone.
    const round = useGame.getState().round
    if (s.round !== round) Object.assign(s, freshState(id, kind), { round })

    const t = world.clock
    const playing = useGame.getState().phase === 'playing'

    // Gold drone leaves if not caught in time.
    if (kind === 'gold' && s.active && t > s.leaveAt) {
      s.active = false
      s.tagged = false
      s.goneAt = t
      s.returnAt = t + rand(10, 16)
    }
    // Reappear.
    if (!s.active && t >= s.returnAt) {
      s.active = true
      s.appearAt = t
      s.leaveAt = t + 7
      if (kind === 'scout') s.spot = pick(SCOUT_SPOTS.length, s.spot)
      if (kind === 'runner') s.spot = pick(RUNNER_PATHS.length, s.spot)
      s.nextFire = Math.max(s.nextFire, t + rand(1.5, 3))
    }

    // Movement.
    const mt = (t + s.phase) * world.diff.speed // difficulty speeds up all motion
    if (kind === 'scout') {
      const [x, y, z] = SCOUT_SPOTS[s.spot]
      const a = mt * s.speed
      g.position.set(x + Math.cos(a) * s.radius, y + Math.sin(mt * 2) * 0.25, z + Math.sin(a) * s.radius)
    } else if (kind === 'runner') {
      const [a, b] = RUNNER_PATHS[s.spot]
      const u = (Math.sin(mt * s.speed) + 1) / 2
      g.position.set(a[0] + (b[0] - a[0]) * u, a[1] + Math.sin(mt * 5) * 0.12, a[2] + (b[2] - a[2]) * u)
    } else {
      // Gold: fast figure-eight high over the middle.
      g.position.set(Math.sin(mt * 1.1) * 16, 5.5 + Math.sin(mt * 3) * 0.6, Math.sin(mt * 2.2) * 9 - 4)
    }
    // Face the player so the ring reads as a bullseye.
    g.rotation.y = Math.atan2(camera.position.x - g.position.x, camera.position.z - g.position.z)
    rotor.current.rotation.y = mt * (kind === 'runner' ? 14 : 8)

    // Scale: grow in / flash and shrink away.
    let scale: number
    const since = t - s.goneAt
    if (s.active) scale = Math.min(1, (t - s.appearAt) / 0.4)
    else if (s.tagged && since < FLASH_FOR) scale = 1.25
    else scale = Math.max(0, 1 - (since - (s.tagged ? FLASH_FOR : 0)) / 0.35)
    g.scale.setScalar(Math.max(scale * cfg.size, 0.001))
    g.visible = scale > 0.01

    // Scouts: telegraph, then fire an orb if they can see the player.
    let charging = false
    const telegraph = world.diff.telegraph
    if (kind === 'scout' && s.active && playing && t > world.diff.grace) {
      if (t >= s.nextFire - telegraph) {
        tmp.from.copy(g.position)
        if (!canSee(tmp.from)) {
          s.nextFire = t + telegraph + 0.4 // wait for a clear shot
        } else if (t >= s.nextFire) {
          tmp.dir.subVectors(tmp.aim, tmp.from).normalize()
          tmp.from.addScaledVector(tmp.dir, 0.8)
          world.spawnOrb(tmp.from, tmp.dir)
          s.nextFire = t + fireInterval(t)
        } else {
          charging = true
        }
      }
    }

    const flashing = !s.active && s.tagged && since < FLASH_FOR
    ring.current.emissive.copy(flashing ? WHITE_HOT : cfg.color)
    const blink = charging && Math.floor(t * 12) % 2 === 0
    eye.current.emissive.copy(flashing || blink ? WHITE_HOT : cfg.color)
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
        <meshStandardMaterial ref={ring} color="black" emissive={cfg.color} toneMapped={false} />
      </mesh>
      {kind === 'gold' && (
        <mesh>
          <torusGeometry args={[0.82, 0.03, 8, 48]} />
          <meshBasicMaterial color={GOLD} toneMapped={false} />
        </mesh>
      )}
      {/* eye */}
      <mesh position={[0, 0, 0.4]}>
        <sphereGeometry args={[0.11, 16, 16]} />
        <meshStandardMaterial ref={eye} color="black" emissive={cfg.color} toneMapped={false} />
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

const ROSTER: ArenaKind[] = ['scout', 'scout', 'scout', 'scout', 'scout', 'scout', 'scout', 'runner', 'runner', 'runner', 'gold']

export function Drones() {
  return (
    <>
      {ROSTER.map((kind, i) => (
        <Drone key={i} id={i} kind={kind} />
      ))}
    </>
  )
}
