import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Vector3, type Color, type Group, type Mesh, type MeshStandardMaterial } from 'three'
import { CYAN, GOLD, LIME, MAGENTA, ORANGE, WHITE_HOT } from '../colors'
import { BossDrone, activateBoss, newBoss, resetBoss } from '../BossDrone'
import { targetHandlers, useGame, type TagResult } from '../store'
import { canSeePlayer, world, type LiveDrone } from '../world'
import {
  BUILD_SECONDS,
  CARRIER_ORBIT,
  CARRIER_Y,
  carrierNodes,
  CORE_POS,
  DEFENSE_DRONES,
  GATES,
  INCOMING_SECONDS,
  LATCH_RADIUS,
  newlyUnlocked,
  planWave,
  waveBonus,
  type DefenseKind,
  type Spawn,
} from './config'

const POOL = 48
const ID_BASE = 1000 // keeps target ids clear of the arena drones
const FLASH_FOR = 0.15
const SCOUT_RANGE = 40
const SCOUT_RING = 19
const CARRIER_ID = 2000
const CARRIER_SPEED = 3.5

const COLORS: Record<DefenseKind, Color> = { charger: ORANGE, shielder: CYAN, swarm: LIME, scout: MAGENTA }
const rand = (a: number, b: number) => a + Math.random() * (b - a)

type Slot = {
  alive: boolean
  kind: DefenseKind
  pos: Vector3
  /** Path start (gate) for fliers. */
  from: Vector3
  latched: boolean
  latchAngle: number
  shield: boolean
  goneAt: number
  tagged: boolean
  spawnAt: number
  phase: number
  speed: number
  nextFire: number
  orbitAngle: number
}

const newSlot = (): Slot => ({
  alive: false,
  kind: 'charger',
  pos: new Vector3(),
  from: new Vector3(),
  latched: false,
  latchAngle: 0,
  shield: false,
  goneAt: -10,
  tagged: false,
  spawnAt: 0,
  phase: 0,
  speed: 1,
  nextFire: 0,
  orbitAngle: 0,
})

/**
 * Core Defense: the wave director plus a pool of drones.
 * Chargers, shielders and swarms fly from the gates to the core and drain it once latched on;
 * scouts circle the mid-ring and lob orbs at the player.
 */
export function DefenseDrones() {
  const slots = useMemo(() => Array.from({ length: POOL }, newSlot), [])
  const groups = useRef<(Group | null)[]>([])
  const rings = useRef<(MeshStandardMaterial | null)[]>([])
  const eyes = useRef<(MeshStandardMaterial | null)[]>([])
  const bubbles = useRef<(Mesh | null)[]>([])
  const dir = useRef({
    round: -1,
    phaseEndsAt: 0,
    waveStart: 0,
    queue: [] as Spawn[],
    bossPlanned: false,
    carrierAngle: 0,
    nextRelease: 0,
    gatePos: new Vector3(),
    lastCountdown: -1,
    lastCore: -1,
    tmp: new Vector3(),
    aim: new Vector3(),
    target: new Vector3(),
  }).current
  const carrier = useMemo(newBoss, [])

  // Tag handlers, one per pool slot.
  useEffect(() => {
    slots.forEach((s, i) => {
      targetHandlers.set(ID_BASE + i, () => {
        if (!s.alive) return null
        if (s.shield) {
          s.shield = false
          return { points: 0, kind: s.kind }
        }
        s.alive = false
        s.tagged = true
        s.goneAt = world.clock
        return { points: DEFENSE_DRONES[s.kind].points, kind: s.kind }
      })
    })
    return () => slots.forEach((_, i) => targetHandlers.delete(ID_BASE + i))
  }, [slots])

  function spawn(sp: Spawn) {
    const g = GATES[sp.gate]
    dir.gatePos.set(g.x * 1.06, g.y + rand(-0.5, 1.5), g.z * 1.06)
    launch(sp.kind, dir.gatePos)
  }

  /** Launch a drone from `from` (a gate, or the Carrier). */
  function launch(kind: DefenseKind, from: Vector3) {
    const s = slots.find((x) => !x.alive && world.clock - x.goneAt > 0.6)
    if (!s) return
    s.alive = true
    s.kind = kind
    s.tagged = false
    s.latched = false
    s.shield = kind === 'shielder'
    s.spawnAt = world.clock
    s.phase = Math.random() * 10
    s.speed = DEFENSE_DRONES[kind].speed * world.diff.speed * rand(0.9, 1.1)
    s.from.copy(from)
    s.pos.copy(s.from)
    s.orbitAngle = Math.atan2(from.x, from.z)
    // Latch onto the side of the core facing its gate (spread a little).
    s.latchAngle = s.orbitAngle + rand(-0.8, 0.8)
    s.nextFire = world.clock + world.diff.grace + rand(1, 3) * world.diff.fireEvery
  }

  /** Zap function for pylons / barriers / pulse (no combo, half points for assists). */
  const live: LiveDrone[] = useMemo(
    () =>
      slots.map((s, i) => ({
        pos: s.pos,
        zap: (): TagResult | null => {
          if (!s.alive) return null
          s.shield = false
          return targetHandlers.get(ID_BASE + i)!()
        },
      })),
    [slots],
  )

  /** Carrier: flies in from its gate to a high orbit round the core and drops swarm packs. */
  function moveCarrier(t: number, dt: number) {
    dir.target.set(Math.sin(dir.carrierAngle) * CARRIER_ORBIT, CARRIER_Y, Math.cos(dir.carrierAngle) * CARRIER_ORBIT)
    const d = dir.tmp.subVectors(dir.target, carrier.pos)
    const dist = d.length()
    if (dist > 0.5) carrier.pos.addScaledVector(d.normalize(), Math.min(dist, CARRIER_SPEED * world.diff.speed * dt))
    else dir.carrierAngle += dt * 0.12 * world.diff.speed
    if (t >= dir.nextRelease) {
      dir.nextRelease = t + 5 + 4 * world.diff.fireEvery
      for (let k = 0; k < 4; k++) {
        dir.aim.copy(carrier.pos).add(dir.tmp.set(rand(-1, 1), -1.5, rand(-1, 1)))
        launch('swarm', dir.aim)
      }
    }
  }
  const dt0 = (delta: number) => Math.min(delta, 0.1)

  useFrame((_, delta) => {
    const game = useGame.getState()
    const t = world.clock

    // ---- new round: reset everything ----
    if (dir.round !== game.round) {
      dir.round = game.round
      slots.forEach((s) => Object.assign(s, { alive: false, goneAt: -10 }))
      dir.queue = []
      resetBoss(carrier)
      dir.lastCountdown = dir.lastCore = -1
      world.gates = [0, 0, 0, 0]
      world.core = 100
      dir.phaseEndsAt = t + INCOMING_SECONDS
      const plan = planWave(1)
      dir.queue = plan.spawns
      dir.bossPlanned = plan.boss
      plan.gates.forEach((g) => (world.gates[g] = 0.5))
      game.patchDefense({ wave: 1, waveState: 'incoming', waveGates: plan.gates, bossWave: plan.boss })
    }
    const playing = game.phase === 'playing'
    const dt = playing ? Math.min(delta, 0.1) : 0

    // ---- wave director ----
    if (playing) {
      if (game.waveState === 'incoming' && t >= dir.phaseEndsAt) {
        dir.waveStart = t
        game.waveGates.forEach((g) => (world.gates[g] = 1))
        if (game.overchargePending) world.overchargeUntil = t + 15
        if (dir.bossPlanned) {
          const g = GATES[game.waveGates[0]]
          dir.gatePos.set(g.x * 1.1, CARRIER_Y, g.z * 1.1)
          dir.carrierAngle = Math.atan2(g.x, g.z)
          dir.nextRelease = t + 6
          activateBoss(carrier, 'Carrier', carrierNodes(game.wave), dir.gatePos)
          game.popup('Boss incoming!', 'tagged')
        }
        game.patchDefense({ waveState: 'active', pulseReady: true, overchargePending: false })
      } else if (game.waveState === 'active') {
        while (dir.queue.length && t - dir.waveStart >= dir.queue[0].at) spawn(dir.queue.shift()!)
        if (carrier.alive) moveCarrier(t, dt0(delta))
        if (!dir.queue.length && !carrier.alive && !slots.some((s) => s.alive)) {
          // Wave cleared.
          const bonus = waveBonus(game.wave)
          world.gates = [0, 0, 0, 0]
          dir.phaseEndsAt = t + BUILD_SECONDS
          game.patchDefense({
            waveState: 'build',
            wavesCleared: game.wave,
            waveBonusTotal: game.waveBonusTotal + bonus,
            energy: game.energy + bonus,
            skipBuild: false,
            deployables: game.deployables
              .map((d) => ({ ...d, wavesLeft: d.wavesLeft - 1 }))
              .filter((d) => d.wavesLeft > 0),
          })
          game.popup(`Wave ${game.wave} cleared +${bonus}`, 'gold')
          for (const item of newlyUnlocked(game.wave)) game.popup(`New upgrade: ${item.name}`, 'combo')
        }
      } else if (game.waveState === 'build' && (t >= dir.phaseEndsAt || game.skipBuild)) {
        const n = game.wave + 1
        const plan = planWave(n)
        dir.queue = plan.spawns
        dir.bossPlanned = plan.boss
        dir.phaseEndsAt = t + INCOMING_SECONDS + (plan.boss ? 2 : 0)
        plan.gates.forEach((g) => (world.gates[g] = 0.5))
        game.patchDefense({ wave: n, waveState: 'incoming', waveGates: plan.gates, skipBuild: false, bossWave: plan.boss })
      }
      const cd = game.waveState === 'active' ? 0 : Math.max(0, Math.ceil(dir.phaseEndsAt - t))
      if (cd !== dir.lastCountdown) {
        dir.lastCountdown = cd
        game.patchDefense({ countdown: cd })
      }
    }

    // ---- drones ----
    world.liveDrones.length = 0
    let draining = 0
    for (let i = 0; i < POOL; i++) {
      const s = slots[i]
      const g = groups.current[i]
      if (!g) continue
      const cfg = DEFENSE_DRONES[s.kind]
      const mt = t + s.phase

      if (s.alive && dt > 0) {
        if (s.kind === 'scout') {
          // Fly in to the mid-ring, then circle and shoot.
          dir.target.set(Math.sin(s.orbitAngle) * SCOUT_RING, 5 + Math.sin(mt * 1.3) * 0.6, Math.cos(s.orbitAngle) * SCOUT_RING)
          const d = dir.tmp.subVectors(dir.target, s.pos)
          if (d.length() > 0.5) s.pos.addScaledVector(d.normalize(), Math.min(d.length(), s.speed * dt))
          else s.orbitAngle += (dt * 0.25 * world.diff.speed) * (i % 2 ? 1 : -1)
          if (t >= s.nextFire && canSeePlayer(s.pos, SCOUT_RANGE, dir.aim)) {
            dir.tmp.subVectors(dir.aim, s.pos).normalize()
            world.spawnOrb(dir.target.copy(s.pos).addScaledVector(dir.tmp, 0.9), dir.tmp)
            s.nextFire = t + rand(3, 5) * world.diff.fireEvery
          }
        } else if (!s.latched) {
          // Fly toward the core with a weave; latch on when close.
          dir.target.set(Math.sin(s.latchAngle) * LATCH_RADIUS, CORE_POS.y, Math.cos(s.latchAngle) * LATCH_RADIUS)
          const d = dir.tmp.subVectors(dir.target, s.pos)
          const dist = d.length()
          if (dist < 0.3) s.latched = true
          else {
            d.normalize()
            s.pos.addScaledVector(d, Math.min(dist, s.speed * dt))
            // weave sideways (bigger for swarms)
            const w = (s.kind === 'swarm' ? 2.2 : 0.8) * Math.cos(mt * (s.kind === 'swarm' ? 5 : 2)) * dt
            s.pos.x += -d.z * w
            s.pos.z += d.x * w
          }
        } else {
          // Latched: orbit slowly on the core and drain it.
          s.latchAngle += dt * 0.6
          s.pos.set(
            Math.sin(s.latchAngle) * LATCH_RADIUS,
            CORE_POS.y + Math.sin(mt * 3) * 0.3,
            Math.cos(s.latchAngle) * LATCH_RADIUS,
          )
          draining += cfg.drain * world.diff.speed
        }
      }
      if (s.alive) world.liveDrones.push(live[i])

      // Visuals.
      g.position.copy(s.pos)
      g.lookAt(world.playerEye)
      const since = t - s.goneAt
      let scale: number
      if (s.alive) scale = Math.min(1, (t - s.spawnAt) / 0.4)
      else if (s.tagged && since < FLASH_FOR) scale = 1.25
      else scale = Math.max(0, 1 - (since - FLASH_FOR) / 0.35)
      g.scale.setScalar(Math.max(scale * cfg.size, 0.001))
      g.visible = scale > 0.01
      if (!g.visible) continue
      const flashing = !s.alive && s.tagged && since < FLASH_FOR
      const c = flashing ? WHITE_HOT : COLORS[s.kind]
      rings.current[i]?.emissive.copy(c)
      const blink = s.latched && Math.floor(t * 8) % 2 === 0
      eyes.current[i]?.emissive.copy(blink || flashing ? WHITE_HOT : c)
      const b = bubbles.current[i]
      if (b) b.visible = s.alive && s.shield
    }

    // ---- core drain ----
    if (draining > 0 && dt > 0) {
      world.core = Math.max(0, world.core - draining * dt)
    }
    const coreInt = Math.ceil(world.core)
    if (coreInt !== dir.lastCore) {
      dir.lastCore = coreInt
      game.patchDefense({ coreHealth: coreInt })
    }
    if (playing && world.core <= 0) {
      game.end()
      if (document.pointerLockElement) document.exitPointerLock()
    }
  })

  return (
    <>
      <BossDrone ctl={carrier} idBase={CARRIER_ID} color={GOLD} size={1.8} nodePoints={150} defeatPoints={1000} />
      {slots.map((_, i) => (
        <group key={i} ref={(g) => void (groups.current[i] = g)} visible={false} userData={{ targetId: ID_BASE + i }}>
          <mesh>
            <icosahedronGeometry args={[0.42, 1]} />
            <meshStandardMaterial color="#2a2550" emissive="#2a1a60" metalness={0.7} roughness={0.35} flatShading />
          </mesh>
          <mesh>
            <torusGeometry args={[0.62, 0.06, 10, 40]} />
            <meshStandardMaterial ref={(m) => void (rings.current[i] = m)} color="black" emissive={ORANGE} toneMapped={false} />
          </mesh>
          <mesh position={[0, 0, 0.4]}>
            <sphereGeometry args={[0.11, 12, 12]} />
            <meshStandardMaterial ref={(m) => void (eyes.current[i] = m)} color="black" emissive={ORANGE} toneMapped={false} />
          </mesh>
          {/* shielder bubble: first tag pops it */}
          <mesh ref={(m) => void (bubbles.current[i] = m)} visible={false}>
            <icosahedronGeometry args={[0.95, 2]} />
            <meshBasicMaterial color={CYAN} toneMapped={false} transparent opacity={0.22} depthWrite={false} />
          </mesh>
          <mesh visible={false}>
            <sphereGeometry args={[0.75, 10, 10]} />
          </mesh>
        </group>
      ))}
    </>
  )
}
