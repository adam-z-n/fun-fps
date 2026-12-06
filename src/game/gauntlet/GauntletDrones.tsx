import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Vector3, type Color, type Group, type MeshStandardMaterial } from 'three'
import { GOLD, LIME, MAGENTA, VIOLET, WHITE_HOT } from '../colors'
import { targetHandlers, useGame, type DroneKind } from '../store'
import { canSeePlayer, world } from '../world'
import { BossDrone, newBoss, resetBoss } from '../BossDrone'
import type { Entity, Level } from './level'
import { gx } from './state'

export const ID_BASE = 3000
export const HUB_ID = 4000
const FLASH_FOR = 0.15
const TURRET_RANGE = 30
const HUB_RANGE = 40

type Kind = Extract<DroneKind, 'turret' | 'runner' | 'gold'>
const INFO: Record<Kind, { points: number; color: Color; y: number; size: number }> = {
  turret: { points: 150, color: MAGENTA, y: 2.4, size: 1.15 },
  runner: { points: 150, color: LIME, y: 1.3, size: 1 },
  gold: { points: 300, color: GOLD, y: 2, size: 0.9 },
}

type Slot = {
  e: Entity
  kind: Kind
  pos: Vector3
  goneAt: number
  /** Runner: 0..1 along its path and direction. */
  u: number
  dir: number
  nextFire: number
  phase: number
}

/** Hub boss state, shared with the director (which wakes it on lockdown). */
export const hub = newBoss()

/**
 * Gauntlet drones: stationary turrets that fire orbs, runners on patrol, optional gold,
 * and the Hub boss. Which ones are alive lives in gx.live, so the director can count a room.
 */
export function GauntletDrones({ level }: { level: Level }) {
  const slots = useMemo<Slot[]>(
    () =>
      level.entities
        .filter((e) => e.kind === 'turret' || e.kind === 'runner' || e.kind === 'gold')
        .map((e) => ({
          e,
          kind: e.kind as Kind,
          pos: new Vector3(e.x, INFO[e.kind as Kind].y, e.z),
          goneAt: -10,
          u: Math.random(),
          dir: Math.random() < 0.5 ? 1 : -1,
          nextFire: 0,
          phase: Math.random() * 10,
        })),
    [level],
  )
  const groups = useRef<(Group | null)[]>([])
  const eyes = useRef<(MeshStandardMaterial | null)[]>([])
  const rings = useRef<(MeshStandardMaterial | null)[]>([])
  const tmp = useMemo(() => ({ aim: new Vector3(), dir: new Vector3(), from: new Vector3(), round: -1 }), [])
  const hubFire = useRef({ next: 0, burst: 0, burstAt: 0 }).current

  useEffect(() => {
    slots.forEach((s) => {
      targetHandlers.set(ID_BASE + s.e.id, () => {
        if (!gx.live[s.e.id]) return null
        gx.live[s.e.id] = false
        s.goneAt = world.clock
        return { points: INFO[s.kind].points, kind: s.kind }
      })
    })
    return () => slots.forEach((s) => targetHandlers.delete(ID_BASE + s.e.id))
  }, [slots])

  useEffect(() => () => resetBoss(hub), [])

  useFrame((_, delta) => {
    const t = world.clock
    // New round (clock reset): restore drones.
    if (t < 0.05 || tmp.round < 0) {
      tmp.round = 1
      slots.forEach((s) => {
        s.goneAt = -10
        s.nextFire = world.diff.grace + Math.random() * 2
      })
      hubFire.next = 0
    }
    const dt = Math.min(delta, 0.1)
    const moving = useGame.getState().phase === 'playing'

    for (let i = 0; i < slots.length; i++) {
      const s = slots[i]
      const g = groups.current[i]
      if (!g) continue
      const alive = gx.live[s.e.id]
      const info = INFO[s.kind]
      const mt = t + s.phase

      if (alive && moving) {
        if (s.kind === 'runner' && s.e.path) {
          const [ax, az, bx, bz] = s.e.path
          const len = Math.hypot(bx - ax, bz - az) || 1
          s.u += (s.dir * 4.5 * world.diff.speed * dt) / len
          if (s.u > 1 || s.u < 0) {
            s.u = Math.min(1, Math.max(0, s.u))
            s.dir *= -1
          }
          s.pos.set(ax + (bx - ax) * s.u, info.y + Math.sin(mt * 4) * 0.2, az + (bz - az) * s.u)
        } else {
          s.pos.y = info.y + Math.sin(mt * 1.6) * 0.2
        }
        if (s.kind === 'turret' && t >= s.nextFire && canSeePlayer(s.pos, TURRET_RANGE, tmp.aim)) {
          tmp.dir.subVectors(tmp.aim, s.pos).normalize()
          world.spawnOrb(tmp.from.copy(s.pos).addScaledVector(tmp.dir, 0.8), tmp.dir)
          s.nextFire = t + (2.4 + Math.random() * 1.2) * world.diff.fireEvery
        }
      }

      // Visuals
      g.position.copy(s.pos)
      g.lookAt(world.playerEye)
      const since = t - s.goneAt
      const scale = alive ? 1 : since < FLASH_FOR ? 1.25 : Math.max(0, 1 - (since - FLASH_FOR) / 0.35)
      g.visible = scale > 0.01
      g.scale.setScalar(Math.max(0.001, scale * info.size))
      if (!g.visible) continue
      const flashing = !alive && since < FLASH_FOR
      // Turrets blink their eye just before they fire (the telegraph).
      const warn = s.kind === 'turret' && alive && s.nextFire - t < world.diff.telegraph && Math.floor(t * 10) % 2 === 0
      eyes.current[i]?.emissive.copy(flashing || warn ? WHITE_HOT : info.color)
      rings.current[i]?.emissive.copy(flashing ? WHITE_HOT : info.color)
    }

    // ---- Hub boss: drifts in a small circle and fires three-orb bursts ----
    if (hub.alive && moving) {
      const home = level.entities.find((e) => e.kind === 'boss')!
      hub.pos.set(home.x + Math.sin(t * 0.4) * 3, 5, home.z + Math.cos(t * 0.4) * 3)
      if (t >= hubFire.next && canSeePlayer(hub.pos, HUB_RANGE, tmp.aim)) {
        hubFire.burst = 3
        hubFire.burstAt = t
        hubFire.next = t + 3 * world.diff.fireEvery + 0.6
      }
      if (hubFire.burst > 0 && t >= hubFire.burstAt) {
        canSeePlayer(hub.pos, HUB_RANGE * 2, tmp.aim)
        tmp.dir.subVectors(tmp.aim, hub.pos).normalize()
        // Fan: centre, left, right
        const spread = [0, 0.14, -0.14][3 - hubFire.burst]
        const c = Math.cos(spread)
        const sn = Math.sin(spread)
        const x = tmp.dir.x * c - tmp.dir.z * sn
        const z = tmp.dir.x * sn + tmp.dir.z * c
        tmp.dir.set(x, tmp.dir.y, z)
        world.spawnOrb(tmp.from.copy(hub.pos).addScaledVector(tmp.dir, 2.6), tmp.dir)
        hubFire.burst--
        hubFire.burstAt = t + 0.18
      }
    }
  })

  const hasHub = level.entities.some((e) => e.kind === 'boss')

  return (
    <>
      {hasHub && <BossDrone ctl={hub} idBase={HUB_ID} color={MAGENTA} size={1.7} nodePoints={150} defeatPoints={1500} />}
      {slots.map((s, i) => (
        <group key={s.e.id} ref={(g) => void (groups.current[i] = g)} userData={{ targetId: ID_BASE + s.e.id }}>
          <mesh>
            <icosahedronGeometry args={[0.42, 1]} />
            <meshStandardMaterial color="#2a2550" emissive="#2a1a60" metalness={0.7} roughness={0.35} flatShading />
          </mesh>
          <mesh rotation={s.kind === 'runner' ? [Math.PI / 2, 0, 0] : [0, 0, 0]}>
            <torusGeometry args={[0.62, 0.06, 10, 40]} />
            <meshStandardMaterial ref={(m) => void (rings.current[i] = m)} color="black" emissive={INFO[s.kind].color} toneMapped={false} />
          </mesh>
          <mesh position={[0, 0, 0.4]}>
            <sphereGeometry args={[0.12, 12, 12]} />
            <meshStandardMaterial ref={(m) => void (eyes.current[i] = m)} color="black" emissive={INFO[s.kind].color} toneMapped={false} />
          </mesh>
          {s.kind === 'turret' && (
            // A short mast down to the floor makes turrets read as fixed emplacements.
            <mesh position={[0, -1.2, 0]}>
              <cylinderGeometry args={[0.05, 0.12, 1.6, 6]} />
              <meshStandardMaterial color="#1a1535" emissive={VIOLET} emissiveIntensity={0.15} />
            </mesh>
          )}
          <mesh visible={false}>
            <sphereGeometry args={[0.75, 10, 10]} />
          </mesh>
        </group>
      ))}
    </>
  )
}
