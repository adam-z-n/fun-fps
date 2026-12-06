import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Edges, Grid } from '@react-three/drei'
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import { Color, type Group, type Mesh, type MeshBasicMaterial } from 'three'
import { CYAN, MAGENTA, VIOLET } from '../colors'
import { FloorRing, NeonBlock, Pillar } from '../Arena'
import { solidRef, world } from '../world'
import { CORE_POS, DAIS_H, DAIS_RADIUS, GATES, PULSE_RADIUS } from './config'

type Vec3 = [number, number, number]

const HALF = 35
const WALL_H = 6
const GATE_W = 8
const RAMP_LEN = 5
const RAMP_ANGLE = Math.atan(DAIS_H / RAMP_LEN)
const RAMP_T = 0.3

/** One outer wall with a gate gap in the middle and a short tunnel behind it. */
function GateWall({ side }: { side: number }) {
  // side: 0 N, 1 E, 2 S, 3 W. Build it for the north side, then rotate.
  const seg = (HALF * 2 - GATE_W) / 2
  return (
    <group rotation-y={-side * (Math.PI / 2)}>
      <NeonBlock position={[-(GATE_W / 2 + seg / 2), WALL_H / 2, -HALF]} size={[seg, WALL_H, 0.5]} edge={VIOLET} />
      <NeonBlock position={[GATE_W / 2 + seg / 2, WALL_H / 2, -HALF]} size={[seg, WALL_H, 0.5]} edge={VIOLET} />
      {/* tunnel */}
      <NeonBlock position={[-GATE_W / 2 - 0.25, WALL_H / 2, -HALF - 2]} size={[0.5, WALL_H, 4]} edge={MAGENTA} />
      <NeonBlock position={[GATE_W / 2 + 0.25, WALL_H / 2, -HALF - 2]} size={[0.5, WALL_H, 4]} edge={MAGENTA} />
      <NeonBlock position={[0, WALL_H / 2, -HALF - 4]} size={[GATE_W + 1, WALL_H, 0.5]} edge={MAGENTA} />
      <NeonBlock position={[0, WALL_H - 0.5, -HALF]} size={[GATE_W, 1, 0.6]} edge={MAGENTA} />
      {/* glow strip on top of the wall */}
      <mesh position={[0, WALL_H - 0.12, -HALF]}>
        <boxGeometry args={[HALF * 2, 0.08, 0.52]} />
        <meshBasicMaterial color={VIOLET} toneMapped={false} />
      </mesh>
    </group>
  )
}

/** A drone gate: portal ring that lights up before and during a wave from this side. */
function Portal({ i }: { i: number }) {
  const ring = useRef<MeshBasicMaterial>(null)
  const disc = useRef<MeshBasicMaterial>(null)
  const g = GATES[i]
  const off = useMemo(() => new Color('#3a1240'), [])
  useFrame(({ clock }) => {
    const glow = world.gates[i]
    if (!ring.current || !disc.current) return
    const pulse = glow > 0 ? 0.75 + Math.sin(clock.elapsedTime * 8) * 0.25 : 0
    ring.current.color.copy(off).lerp(MAGENTA, glow * pulse)
    disc.current.opacity = 0.05 + glow * 0.35 * pulse
  })
  return (
    <group position={[g.x * 1.04, 2.7, g.z * 1.04]} rotation-y={i % 2 ? Math.PI / 2 : 0}>
      <mesh>
        <torusGeometry args={[2.6, 0.12, 10, 48]} />
        <meshBasicMaterial ref={ring} color={off} toneMapped={false} />
      </mesh>
      <mesh>
        <circleGeometry args={[2.5, 48]} />
        <meshBasicMaterial ref={disc} color={MAGENTA} toneMapped={false} transparent opacity={0.05} depthWrite={false} />
      </mesh>
    </group>
  )
}

const SEGMENTS = 24
// Kept just over the bloom threshold: the crystal is big, so a hotter colour floods the screen.
const HEALTHY = new Color('#22e6ff').multiplyScalar(1.15)
const DYING = new Color('#ff3355').multiplyScalar(1.15)

/** The core: a floating crystal on a pedestal, with a ring of lights showing its charge. */
function Core() {
  const crystal = useRef<Group>(null)
  const coreMat = useRef<MeshBasicMaterial>(null)
  const segs = useRef<(Mesh | null)[]>([])
  const shock = useRef<Mesh>(null)
  const col = useMemo(() => new Color(), [])

  useFrame(({ clock }, delta) => {
    const h = world.core / 100
    col.copy(DYING).lerp(HEALTHY, h)
    if (crystal.current) {
      crystal.current.rotation.y += delta * (0.6 + (1 - h) * 3)
      crystal.current.position.y = CORE_POS.y + Math.sin(clock.elapsedTime * 1.5) * 0.12
    }
    if (coreMat.current) {
      // Flicker as it gets low.
      const flicker = h < 0.35 ? 0.6 + Math.random() * 0.4 : 1
      coreMat.current.color.copy(col).multiplyScalar(flicker)
    }
    const lit = Math.ceil(h * SEGMENTS)
    segs.current.forEach((m, i) => {
      if (!m) return
      ;(m.material as MeshBasicMaterial).color.copy(i < lit ? col : off)
    })
    // Pulse shockwave.
    if (shock.current) {
      const t = world.clock - world.pulseAt
      shock.current.visible = t >= 0 && t < 0.6
      const r = (t / 0.6) * PULSE_RADIUS
      shock.current.scale.set(r, r, 1)
      ;(shock.current.material as MeshBasicMaterial).opacity = 1 - t / 0.6
    }
  })
  const off = useMemo(() => new Color('#1a1530'), [])

  return (
    <group>
      {/* pedestal */}
      <RigidBody type="fixed" colliders={false} position={[0, DAIS_H + 0.4, 0]}>
        <CylinderCollider args={[0.4, 1.1]} />
        <mesh ref={solidRef}>
          <cylinderGeometry args={[1, 1.2, 0.8, 24]} />
          <meshStandardMaterial color="#120f28" metalness={0.6} roughness={0.35} />
          <Edges color={VIOLET} toneMapped={false} threshold={20} />
        </mesh>
      </RigidBody>
      {/* crystal (blocks shots, so drones behind it are safe) */}
      <group ref={crystal} position={CORE_POS.toArray()}>
        <mesh ref={solidRef} scale={[1, 1.6, 1]}>
          <octahedronGeometry args={[0.8, 0]} />
          <meshBasicMaterial ref={coreMat} color={HEALTHY} toneMapped={false} />
        </mesh>
        <mesh rotation-x={Math.PI / 2}>
          <torusGeometry args={[1.4, 0.025, 8, 48]} />
          <meshBasicMaterial color={VIOLET} toneMapped={false} />
        </mesh>
      </group>
      {/* charge ring on the dais */}
      {Array.from({ length: SEGMENTS }, (_, i) => {
        const a = (i / SEGMENTS) * Math.PI * 2
        return (
          <mesh
            key={i}
            ref={(m) => void (segs.current[i] = m)}
            position={[Math.sin(a) * 3.6, DAIS_H + 0.03, -Math.cos(a) * 3.6]}
            rotation={[-Math.PI / 2, 0, -a]}
          >
            <planeGeometry args={[0.6, 0.16]} />
            <meshBasicMaterial color={HEALTHY} toneMapped={false} />
          </mesh>
        )
      })}
      <mesh ref={shock} position={[0, DAIS_H + 0.6, 0]} rotation-x={-Math.PI / 2} visible={false}>
        <ringGeometry args={[0.92, 1, 64]} />
        <meshBasicMaterial color={CYAN} toneMapped={false} transparent depthWrite={false} />
      </mesh>
    </group>
  )
}

// Cover ring between the lanes (lanes run along the axes, from each gate to the core).
const COVER: { p: Vec3; s: Vec3; r: number }[] = []
for (let k = 0; k < 8; k++) {
  const a = Math.PI / 8 + (k * Math.PI) / 4
  COVER.push({ p: [Math.sin(a) * 15, 1, -Math.cos(a) * 15], s: [3.5, 2, 1], r: -a })
}
for (let k = 0; k < 4; k++) {
  const a = Math.PI / 4 + (k * Math.PI) / 2
  COVER.push({ p: [Math.sin(a) * 25, 1.25, -Math.cos(a) * 25], s: [6, 2.5, 1.2], r: -a })
}

export function DefenseArena() {
  return (
    <group>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[40, 0.5, 40]} position={[0, -0.5, 0]} />
        <mesh ref={solidRef} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[80, 80]} />
          <meshStandardMaterial color="#07060f" roughness={0.9} />
        </mesh>
      </RigidBody>
      <Grid
        position={[0, 0.01, 0]}
        args={[80, 80]}
        cellSize={1}
        cellThickness={0.6}
        cellColor="#1c1a45"
        sectionSize={5}
        sectionThickness={1.2}
        sectionColor="#4b2cff"
        fadeDistance={70}
        fadeStrength={1.5}
      />
      {[0, 1, 2, 3].map((i) => (
        <group key={i}>
          <GateWall side={i} />
          <Portal i={i} />
        </group>
      ))}

      {/* Dais with four ramps */}
      <RigidBody type="fixed" colliders={false} position={[0, DAIS_H / 2, 0]}>
        <CylinderCollider args={[DAIS_H / 2, DAIS_RADIUS]} />
        <mesh ref={solidRef}>
          <cylinderGeometry args={[DAIS_RADIUS, DAIS_RADIUS, DAIS_H, 48]} />
          <meshStandardMaterial color="#0d0b1f" roughness={0.6} metalness={0.3} />
          <Edges color={CYAN} toneMapped={false} threshold={20} />
        </mesh>
      </RigidBody>
      {[0, 1, 2, 3].map((i) => {
        const d = DAIS_RADIUS - 0.4 + RAMP_LEN / 2
        const along: Vec3 = i === 0 ? [0, 0, -d] : i === 1 ? [d, 0, 0] : i === 2 ? [0, 0, d] : [-d, 0, 0]
        const len = Math.hypot(RAMP_LEN, DAIS_H)
        const ns = i % 2 === 0
        return (
          <NeonBlock
            key={i}
            position={[along[0], DAIS_H / 2 - RAMP_T / 2, along[2]]}
            size={ns ? [3, RAMP_T, len] : [len, RAMP_T, 3]}
            rotation={ns ? [(i === 2 ? 1 : -1) * RAMP_ANGLE, 0, 0] : [0, 0, (i === 3 ? 1 : -1) * RAMP_ANGLE]}
            edge={VIOLET}
          />
        )
      })}
      <Core />

      {COVER.map((c, i) => (
        <NeonBlock key={i} position={c.p} size={c.s} rotation={[0, c.r, 0]} edge={i < 8 ? CYAN : MAGENTA} />
      ))}
      {[0, 1, 2, 3].map((k) => {
        const a = Math.PI / 4 + (k * Math.PI) / 2
        return <Pillar key={k} x={Math.sin(a) * 9} z={-Math.cos(a) * 9} color={VIOLET} />
      })}
      <FloorRing x={0} z={0} r={15.8} color={VIOLET} />
      <FloorRing x={0} z={0} r={PULSE_RADIUS} color={new Color('#22e6ff').multiplyScalar(0.8)} />
    </group>
  )
}
