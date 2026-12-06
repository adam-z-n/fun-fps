import { Edges, Grid } from '@react-three/drei'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { CYAN, MAGENTA, VIOLET } from './colors'
import type { Color } from 'three'

const SIZE = 40
const HALF = SIZE / 2
const WALL_H = 4

type Vec3 = [number, number, number]

/** A solid block with glowing edges. `solid` lets laser shots stop on it. */
function NeonBlock({ position, size, edge }: { position: Vec3; size: Vec3; edge: Color }) {
  return (
    <RigidBody type="fixed" position={position} colliders="cuboid">
      <mesh userData={{ solid: true }} castShadow receiveShadow>
        <boxGeometry args={size} />
        <meshStandardMaterial color="#0d0b1f" roughness={0.6} metalness={0.3} />
        <Edges color={edge} toneMapped={false} />
      </mesh>
    </RigidBody>
  )
}

// Cover blocks scattered around the arena (position, size).
const COVER: { p: Vec3; s: Vec3; c: Color }[] = [
  { p: [0, 1, 0], s: [4, 2, 4], c: VIOLET },
  { p: [-9, 1.25, -6], s: [2, 2.5, 6], c: CYAN },
  { p: [9, 1.25, -6], s: [2, 2.5, 6], c: CYAN },
  { p: [-9, 0.75, 7], s: [5, 1.5, 1.5], c: MAGENTA },
  { p: [9, 0.75, 7], s: [5, 1.5, 1.5], c: MAGENTA },
  { p: [0, 1.5, -13], s: [8, 3, 1.5], c: VIOLET },
  { p: [-15, 1, 0], s: [1.5, 2, 1.5], c: CYAN },
  { p: [15, 1, 0], s: [1.5, 2, 1.5], c: CYAN },
  { p: [-4, 0.6, 10], s: [1.2, 1.2, 1.2], c: MAGENTA },
  { p: [4, 0.6, 10], s: [1.2, 1.2, 1.2], c: MAGENTA },
]

export function Arena() {
  const walls: { p: Vec3; s: Vec3 }[] = [
    { p: [0, WALL_H / 2, -HALF], s: [SIZE, WALL_H, 0.5] },
    { p: [0, WALL_H / 2, HALF], s: [SIZE, WALL_H, 0.5] },
    { p: [-HALF, WALL_H / 2, 0], s: [0.5, WALL_H, SIZE] },
    { p: [HALF, WALL_H / 2, 0], s: [0.5, WALL_H, SIZE] },
  ]

  return (
    <group>
      {/* Floor */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[HALF, 0.5, HALF]} position={[0, -0.5, 0]} />
        <mesh rotation-x={-Math.PI / 2} userData={{ solid: true }} receiveShadow>
          <planeGeometry args={[SIZE, SIZE]} />
          <meshStandardMaterial color="#07060f" roughness={0.9} />
        </mesh>
      </RigidBody>
      <Grid
        position={[0, 0.01, 0]}
        args={[SIZE, SIZE]}
        cellSize={1}
        cellThickness={0.6}
        cellColor="#1c1a45"
        sectionSize={5}
        sectionThickness={1.2}
        sectionColor="#4b2cff"
        fadeDistance={45}
        fadeStrength={1.5}
      />

      {/* Perimeter walls with a glowing strip along the top */}
      {walls.map((w, i) => (
        <group key={i}>
          <NeonBlock position={w.p} size={w.s} edge={VIOLET} />
          <mesh position={[w.p[0], WALL_H - 0.15, w.p[2]]}>
            <boxGeometry args={[w.s[0] + 0.02, 0.08, w.s[2] + 0.02]} />
            <meshBasicMaterial color={i % 2 ? MAGENTA : CYAN} toneMapped={false} />
          </mesh>
        </group>
      ))}

      {COVER.map((c, i) => (
        <NeonBlock key={i} position={c.p} size={c.s} edge={c.c} />
      ))}
    </group>
  )
}
