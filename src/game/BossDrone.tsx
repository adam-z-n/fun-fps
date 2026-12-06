import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Vector3, type Color, type Group, type MeshStandardMaterial } from 'three'
import { WHITE_HOT } from './colors'
import { playGold } from './audio'
import { targetHandlers, useGame } from './store'
import { world } from './world'

export const MAX_NODES = 8

/**
 * Mutable boss state. The owning mode moves `pos` and reads `alive` each frame;
 * <BossDrone/> renders it and handles tags. Shared by Core Defense (Carrier) and Gauntlet (Hub).
 */
export type BossCtl = {
  alive: boolean
  name: string
  pos: Vector3
  total: number
  nodes: boolean[]
  nodeGoneAt: number[]
  spawnAt: number
  goneAt: number
  hitAt: number
}

export const newBoss = (): BossCtl => ({
  alive: false,
  name: '',
  pos: new Vector3(),
  total: 0,
  nodes: Array(MAX_NODES).fill(false),
  nodeGoneAt: Array(MAX_NODES).fill(-10),
  spawnAt: -10,
  goneAt: -10,
  hitAt: -10,
})

export function activateBoss(ctl: BossCtl, name: string, nodes: number, at: Vector3) {
  const total = Math.min(MAX_NODES, nodes)
  Object.assign(ctl, { alive: true, name, total, spawnAt: world.clock, goneAt: -10, hitAt: -10 })
  ctl.pos.copy(at)
  for (let i = 0; i < MAX_NODES; i++) {
    ctl.nodes[i] = i < total
    ctl.nodeGoneAt[i] = -10
  }
  useGame.getState().setBoss({ name, left: total, total })
}

export function resetBoss(ctl: BossCtl) {
  ctl.alive = false
  ctl.goneAt = -10
  ctl.nodes.fill(false)
}

type Props = {
  ctl: BossCtl
  /** First target id; nodes use idBase..idBase+MAX_NODES-1. */
  idBase: number
  color: Color
  /** Body radius in metres. */
  size: number
  nodePoints: number
  defeatPoints: number
}

const SPIN = 0.7

/**
 * A big armoured drone with glowing weak-spot nodes on a spinning ring.
 * The body blocks shots, so you time your shots as nodes swing round, or move to flank.
 * Tag every node to bring it down.
 */
export function BossDrone({ ctl, idBase, color, size, nodePoints, defeatPoints }: Props) {
  const root = useRef<Group>(null)
  const ring = useRef<Group>(null)
  const body = useRef<MeshStandardMaterial>(null)
  const nodeGroups = useRef<(Group | null)[]>([])
  const nodeMats = useRef<(MeshStandardMaterial | null)[]>([])
  const R = size * 1.35
  const angles = useMemo(() => Array.from({ length: MAX_NODES }, (_, i) => i), [])

  useEffect(() => {
    for (let i = 0; i < MAX_NODES; i++) {
      targetHandlers.set(idBase + i, () => {
        if (!ctl.alive || !ctl.nodes[i]) return null
        ctl.nodes[i] = false
        ctl.nodeGoneAt[i] = ctl.hitAt = world.clock
        const left = ctl.nodes.filter(Boolean).length
        const game = useGame.getState()
        if (left === 0) {
          ctl.alive = false
          ctl.goneAt = world.clock
          game.setBoss(null)
          // Defer so the node's own +points popup shows first.
          setTimeout(() => {
            game.registerAssist(defeatPoints)
            game.popup(`${ctl.name} down! +${defeatPoints}`, 'gold')
            playGold()
          }, 0)
        } else game.setBoss({ name: ctl.name, left, total: ctl.total })
        return { points: nodePoints, kind: 'boss' }
      })
    }
    return () => {
      for (let i = 0; i < MAX_NODES; i++) targetHandlers.delete(idBase + i)
    }
  }, [ctl, idBase, nodePoints, defeatPoints])

  useFrame(() => {
    const g = root.current
    if (!g) return
    const t = world.clock
    let scale: number
    if (ctl.alive) scale = Math.min(1, (t - ctl.spawnAt) / 0.8)
    else {
      const since = t - ctl.goneAt
      scale = since < 0.2 ? 1.15 : Math.max(0, 1 - (since - 0.2) / 0.8)
    }
    g.visible = scale > 0.01
    g.scale.setScalar(Math.max(scale, 0.001))
    if (!g.visible) return
    g.position.copy(ctl.pos)
    g.position.y += Math.sin(t * 1.1) * 0.25
    if (ring.current) ring.current.rotation.y = t * SPIN
    const flash = t - ctl.hitAt < 0.12 || (!ctl.alive && t - ctl.goneAt < 0.2)
    body.current?.emissive.set(flash ? '#8888aa' : '#1a1240')
    // Spread the live nodes evenly round the ring.
    for (let i = 0; i < MAX_NODES; i++) {
      const ng = nodeGroups.current[i]
      if (!ng) continue
      const a = (i / Math.max(1, ctl.total)) * Math.PI * 2
      ng.position.set(Math.sin(a) * R, 0, Math.cos(a) * R)
      const since = t - ctl.nodeGoneAt[i]
      let s = i < ctl.total ? (ctl.nodes[i] ? 1 + Math.sin(t * 6 + i) * 0.08 : since < 0.12 ? 1.4 : Math.max(0, 1 - (since - 0.12) / 0.25)) : 0
      if (!ctl.alive && ctl.nodes[i]) s = 0
      ng.visible = s > 0.01
      ng.scale.setScalar(Math.max(s, 0.001))
      nodeMats.current[i]?.emissive.copy(ctl.nodes[i] ? color : WHITE_HOT)
    }
  })

  return (
    <group ref={root} visible={false}>
      {/* Armoured body: blocks your shots (not in world.solids, so its own orbs fly out freely). */}
      <mesh userData={{ solid: true }}>
        <icosahedronGeometry args={[size, 1]} />
        <meshStandardMaterial ref={body} color="#2a2550" emissive="#1a1240" metalness={0.75} roughness={0.3} flatShading />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[size * 1.02, 0.08, 8, 48]} />
        <meshStandardMaterial color="black" emissive={color} toneMapped={false} />
      </mesh>
      <mesh position={[0, size * 0.95, 0]}>
        <coneGeometry args={[size * 0.25, size * 0.5, 6]} />
        <meshStandardMaterial color="#2a2550" emissive={color} emissiveIntensity={0.25} flatShading />
      </mesh>
      <group ref={ring}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[R, 0.05, 6, 64]} />
          <meshBasicMaterial color={color} toneMapped={false} transparent opacity={0.5} />
        </mesh>
        {angles.map((i) => (
          <group key={i} ref={(n) => void (nodeGroups.current[i] = n)} userData={{ targetId: idBase + i }}>
            <mesh>
              <octahedronGeometry args={[size * 0.22, 0]} />
              <meshStandardMaterial ref={(m) => void (nodeMats.current[i] = m)} color="black" emissive={color} toneMapped={false} />
            </mesh>
            {/* generous hit area */}
            <mesh visible={false}>
              <sphereGeometry args={[size * 0.34, 8, 8]} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  )
}
