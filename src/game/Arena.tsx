import { Edges, Grid } from '@react-three/drei'
import { CuboidCollider, CylinderCollider, RigidBody } from '@react-three/rapier'
import type { Color } from 'three'
import { CYAN, MAGENTA, VIOLET } from './colors'
import { solidRef } from './world'

export const ARENA_SIZE = 72
const HALF = ARENA_SIZE / 2
const WALL_H = 5
const PLATFORM_H = 1.2

type Vec3 = [number, number, number]

/** A solid block with glowing edges. */
export function NeonBlock({ position, size, edge, rotation }: { position: Vec3; size: Vec3; edge: Color; rotation?: Vec3 }) {
  return (
    <RigidBody type="fixed" position={position} rotation={rotation} colliders="cuboid">
      <mesh ref={solidRef} castShadow receiveShadow>
        <boxGeometry args={size} />
        <meshStandardMaterial color="#0d0b1f" roughness={0.6} metalness={0.3} />
        <Edges color={edge} toneMapped={false} />
      </mesh>
    </RigidBody>
  )
}

/** A light column: dark shaft with glowing rings. */
export function Pillar({ x, z, base = 0, height = 3.5, color }: { x: number; z: number; base?: number; height?: number; color: Color }) {
  return (
    <RigidBody type="fixed" position={[x, base + height / 2, z]} colliders={false}>
      <CylinderCollider args={[height / 2, 0.45]} />
      <mesh ref={solidRef}>
        <cylinderGeometry args={[0.4, 0.45, height, 12]} />
        <meshStandardMaterial color="#110e26" metalness={0.5} roughness={0.4} />
      </mesh>
      {[-0.35, 0, 0.35].map((f) => (
        <mesh key={f} position={[0, f * height, 0]}>
          <cylinderGeometry args={[0.47, 0.47, 0.07, 16]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </mesh>
      ))}
    </RigidBody>
  )
}

/** Gateway arch marking a base. */
function Arch({ z, color }: { z: number; color: Color }) {
  return (
    <group>
      <NeonBlock position={[-4.5, 2.1, z]} size={[1, 4.2, 1]} edge={color} />
      <NeonBlock position={[4.5, 2.1, z]} size={[1, 4.2, 1]} edge={color} />
      <NeonBlock position={[0, 4.5, z]} size={[10, 0.6, 1]} edge={color} />
      <mesh position={[0, 4.5, z]}>
        <boxGeometry args={[8, 0.12, 1.05]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
    </group>
  )
}

/** Glowing ring painted on the floor. */
export function FloorRing({ x, z, r, color }: { x: number; z: number; r: number; color: Color }) {
  return (
    <mesh position={[x, 0.02, z]} rotation-x={-Math.PI / 2}>
      <ringGeometry args={[r - 0.12, r, 48]} />
      <meshBasicMaterial color={color} toneMapped={false} />
    </mesh>
  )
}

// Cover layout, mirrored into all four quadrants where marked.
type Piece = { p: Vec3; s: Vec3; c: Color; mirrorX?: boolean; mirrorZ?: boolean }
const PIECES: Piece[] = [
  // L-shaped bunkers in each quadrant
  { p: [14, 1.5, 12], s: [8, 3, 1], c: CYAN, mirrorX: true, mirrorZ: true },
  { p: [17.5, 1.5, 15], s: [1, 3, 6], c: CYAN, mirrorX: true, mirrorZ: true },
  // side walls
  { p: [24, 1.25, 0], s: [1.2, 2.5, 8], c: VIOLET, mirrorX: true },
  // corner crates
  { p: [28, 0.9, 22], s: [3, 1.8, 3], c: MAGENTA, mirrorX: true, mirrorZ: true },
  // low barricades in the long lanes
  { p: [0, 0.6, 22], s: [6, 1.2, 1.2], c: MAGENTA, mirrorZ: true },
  { p: [7, 0.7, 21], s: [3, 1.4, 1.2], c: VIOLET, mirrorX: true, mirrorZ: true },
  // stepping blocks
  { p: [25, 1, 13], s: [2, 2, 2], c: MAGENTA, mirrorX: true, mirrorZ: true },
]

function expand(pieces: Piece[]) {
  const out: { p: Vec3; s: Vec3; c: Color }[] = []
  for (const { p, s, c, mirrorX, mirrorZ } of pieces) {
    for (const sx of mirrorX ? [1, -1] : [1]) {
      for (const sz of mirrorZ ? [1, -1] : [1]) out.push({ p: [p[0] * sx, p[1], p[2] * sz], s, c })
    }
  }
  return out
}
const COVER = expand(PIECES)

// Ramp up to the central platform: 5 m long, rising PLATFORM_H.
const RAMP_LEN = 5
const RAMP_ANGLE = Math.atan(PLATFORM_H / RAMP_LEN)
const RAMP_T = 0.3

export function Arena() {
  const walls: { p: Vec3; s: Vec3 }[] = [
    { p: [0, WALL_H / 2, -HALF], s: [ARENA_SIZE, WALL_H, 0.5] },
    { p: [0, WALL_H / 2, HALF], s: [ARENA_SIZE, WALL_H, 0.5] },
    { p: [-HALF, WALL_H / 2, 0], s: [0.5, WALL_H, ARENA_SIZE] },
    { p: [HALF, WALL_H / 2, 0], s: [0.5, WALL_H, ARENA_SIZE] },
  ]
  // Vertical light strips along the inside of each wall.
  const strips: { p: Vec3; s: Vec3; c: Color }[] = []
  for (let i = -HALF + 6; i <= HALF - 6; i += 8) {
    strips.push({ p: [i, 2.3, -HALF + 0.3], s: [0.12, 3.6, 0.05], c: MAGENTA })
    strips.push({ p: [i, 2.3, HALF - 0.3], s: [0.12, 3.6, 0.05], c: CYAN })
    strips.push({ p: [-HALF + 0.3, 2.3, i], s: [0.05, 3.6, 0.12], c: VIOLET })
    strips.push({ p: [HALF - 0.3, 2.3, i], s: [0.05, 3.6, 0.12], c: VIOLET })
  }

  return (
    <group>
      {/* Floor */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[HALF, 0.5, HALF]} position={[0, -0.5, 0]} />
        <mesh ref={solidRef} rotation-x={-Math.PI / 2} receiveShadow>
          <planeGeometry args={[ARENA_SIZE, ARENA_SIZE]} />
          <meshStandardMaterial color="#07060f" roughness={0.9} />
        </mesh>
      </RigidBody>
      <Grid
        position={[0, 0.01, 0]}
        args={[ARENA_SIZE, ARENA_SIZE]}
        cellSize={1}
        cellThickness={0.6}
        cellColor="#1c1a45"
        sectionSize={6}
        sectionThickness={1.2}
        sectionColor="#4b2cff"
        fadeDistance={70}
        fadeStrength={1.5}
      />

      {/* Perimeter walls */}
      {walls.map((w, i) => (
        <group key={i}>
          <NeonBlock position={w.p} size={w.s} edge={VIOLET} />
          <mesh position={[w.p[0], WALL_H - 0.15, w.p[2]]}>
            <boxGeometry args={[w.s[0] + 0.02, 0.08, w.s[2] + 0.02]} />
            <meshBasicMaterial color={i === 0 ? MAGENTA : i === 1 ? CYAN : VIOLET} toneMapped={false} />
          </mesh>
        </group>
      ))}
      {strips.map((s, i) => (
        <mesh key={i} position={s.p}>
          <boxGeometry args={s.s} />
          <meshBasicMaterial color={s.c} toneMapped={false} />
        </mesh>
      ))}

      {/* Central platform with ramps north and south */}
      <NeonBlock position={[0, PLATFORM_H / 2, 0]} size={[10, PLATFORM_H, 10]} edge={VIOLET} />
      {[1, -1].map((dir) => (
        <NeonBlock
          key={dir}
          position={[0, PLATFORM_H / 2 - RAMP_T / 2, dir * (5 + RAMP_LEN / 2)]}
          size={[4, RAMP_T, Math.hypot(RAMP_LEN, PLATFORM_H)]}
          rotation={[dir * RAMP_ANGLE, 0, 0]}
          edge={CYAN}
        />
      ))}
      {[[-4.3, -4.3], [4.3, -4.3], [-4.3, 4.3], [4.3, 4.3]].map(([x, z]) => (
        <Pillar key={`${x}${z}`} x={x} z={z} base={PLATFORM_H} height={2.6} color={MAGENTA} />
      ))}

      {COVER.map((c, i) => (
        <NeonBlock key={i} position={c.p} size={c.s} edge={c.c} />
      ))}
      {[[-10, 0], [10, 0], [-22, 29], [22, 29], [-22, -29], [22, -29]].map(([x, z]) => (
        <Pillar key={`${x}${z}`} x={x} z={z} color={x > 0 ? CYAN : VIOLET} />
      ))}

      {/* Bases: player (south, cyan) and drone hangar (north, magenta) */}
      <Arch z={31.5} color={CYAN} />
      <Arch z={-31.5} color={MAGENTA} />
      <FloorRing x={0} z={27} r={2} color={CYAN} />
      <FloorRing x={0} z={-33} r={2} color={MAGENTA} />
      <FloorRing x={0} z={0} r={8.5} color={VIOLET} />
    </group>
  )
}
