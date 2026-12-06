import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Edges, Grid } from '@react-three/drei'
import { CuboidCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier'
import { BoxGeometry, Color, BufferGeometry, Float32BufferAttribute, PlaneGeometry, type Group, type Mesh, type MeshBasicMaterial } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { CYAN, GOLD, LIME, MAGENTA, VIOLET } from '../colors'
import { solidRef, world } from '../world'
import { CELL, WALL_H, type Door, type Level } from './level'
import { gx } from './state'

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const

/** One merged mesh for every wall, plus neon outline segments only where walls meet floor. */
function buildWalls(level: Level) {
  const { w, h, rows } = level
  const wx = (tx: number) => (tx - w / 2) * CELL
  const wz = (ty: number) => (ty - h / 2) * CELL
  const isWall = (tx: number, ty: number) => tx < 0 || ty < 0 || tx >= w || ty >= h || rows[ty][tx] === '#'

  const boxes = level.wallRuns.map((r) => {
    const len = (r.x1 - r.x0 + 1) * CELL
    const g = new BoxGeometry(len, WALL_H, CELL)
    g.translate(wx(r.x0) + len / 2, WALL_H / 2, wz(r.ty) + CELL / 2)
    return g
  })
  const walls = mergeGeometries(boxes)
  boxes.forEach((b) => b.dispose())

  // Outline: for each wall face that looks onto a walkable tile, a top and bottom line,
  // plus a vertical line wherever that face ends (a corner).
  const pos: number[] = []
  const col: number[] = []
  const line = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, c: { r: number; g: number; b: number }) => {
    pos.push(ax, ay, az, bx, by, bz)
    col.push(c.r, c.g, c.b, c.r, c.g, c.b)
  }
  for (let ty = 0; ty < h; ty++)
    for (let tx = 0; tx < w; tx++) {
      if (!isWall(tx, ty)) continue
      for (const [dx, dy] of DIRS) {
        const fx = tx + dx
        const fy = ty + dy
        if (isWall(fx, fy)) continue
        const c = rows[fy][fx] === ',' || rows[fy][fx] === 'B' ? MAGENTA : VIOLET
        // Face corners in tile space: the shared edge between (tx,ty) and (fx,fy).
        const cx = tx + 0.5 + dx * 0.5
        const cy = ty + 0.5 + dy * 0.5
        const px = dy !== 0 ? 0.5 : 0 // perpendicular half-extent
        const py = dx !== 0 ? 0.5 : 0
        const a = [wx(cx - px), wz(cy - py)]
        const b = [wx(cx + px), wz(cy + py)]
        const off = 0.02 // sit just proud of the wall to avoid z-fighting
        const ox = dx * off
        const oz = dy * off
        line(a[0] + ox, WALL_H, a[1] + oz, b[0] + ox, WALL_H, b[1] + oz, c)
        line(a[0] + ox, 0.03, a[1] + oz, b[0] + ox, 0.03, b[1] + oz, c)
        // Corner verticals where this face doesn't continue into the neighbouring tile.
        for (const s of [-1, 1]) {
          const nx = tx + (dy !== 0 ? s : 0)
          const ny = ty + (dx !== 0 ? s : 0)
          if (isWall(nx, ny) && !isWall(nx + dx, ny + dy)) continue
          const p = s < 0 ? a : b
          line(p[0] + ox, 0, p[1] + oz, p[0] + ox, WALL_H, p[1] + oz, c)
        }
      }
    }
  const edges = new BufferGeometry()
  edges.setAttribute('position', new Float32BufferAttribute(pos, 3))
  edges.setAttribute('color', new Float32BufferAttribute(col, 3))

  // Lockdown-room floors get a faint tint so you can tell a room is a trap before you walk in.
  const tiles: BufferGeometry[] = []
  for (let ty = 0; ty < h; ty++)
    for (let tx = 0; tx < w; tx++) {
      const r = level.region[ty * w + tx]
      if (r < 0 || level.roomOfRegion[r] < 0) continue
      const g = new PlaneGeometry(CELL, CELL)
      g.rotateX(-Math.PI / 2)
      g.translate(wx(tx) + CELL / 2, 0.015, wz(ty) + CELL / 2)
      tiles.push(g)
    }
  const roomFloor = tiles.length ? mergeGeometries(tiles) : null
  tiles.forEach((t) => t.dispose())
  return { walls, edges, roomFloor }
}

export function GauntletLevel({ level }: { level: Level }) {
  const geo = useMemo(() => buildWalls(level), [level])
  const W = level.w * CELL
  const H = level.h * CELL
  const wx = (tx: number) => (tx - level.w / 2) * CELL

  return (
    <group>
      {/* Floor */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[W / 2, 0.5, H / 2]} position={[0, -0.5, 0]} />
        <mesh ref={solidRef} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[W, H]} />
          <meshStandardMaterial color="#07060f" roughness={0.9} />
        </mesh>
      </RigidBody>
      <Grid
        position={[0, 0.01, 0]}
        args={[W, H]}
        cellSize={1}
        cellThickness={0.5}
        cellColor="#16143a"
        sectionSize={CELL}
        sectionThickness={1}
        sectionColor="#3a24c0"
        fadeDistance={60}
        fadeStrength={1.5}
      />
      {geo.roomFloor && (
        <mesh geometry={geo.roomFloor}>
          <meshBasicMaterial color="#3a0a3a" transparent opacity={0.45} depthWrite={false} />
        </mesh>
      )}

      {/* Walls: one mesh, one collider per run */}
      <RigidBody type="fixed" colliders={false}>
        {level.wallRuns.map((r, i) => {
          const len = (r.x1 - r.x0 + 1) * CELL
          return (
            <CuboidCollider
              key={i}
              args={[len / 2, WALL_H / 2, CELL / 2]}
              position={[wx(r.x0) + len / 2, WALL_H / 2, (r.ty - level.h / 2) * CELL + CELL / 2]}
            />
          )
        })}
      </RigidBody>
      <mesh ref={solidRef} geometry={geo.walls}>
        <meshStandardMaterial color="#0d0b1f" emissive="#0c0a24" roughness={0.6} metalness={0.3} />
      </mesh>
      <lineSegments geometry={geo.edges}>
        <lineBasicMaterial vertexColors toneMapped={false} />
      </lineSegments>

      {level.doors.map((d) => (
        <DoorPanel key={d.id} door={d} />
      ))}
      <Markers level={level} />
    </group>
  )
}

const DOOR_FILL = new Color('#ff2bd6').multiplyScalar(0.35)
const OPEN_Y = -WALL_H / 2 - 0.2
const SHUT_Y = WALL_H / 2

/** Sliding door: sinks into the floor when open, rises to seal a lockdown room. */
function DoorPanel({ door }: { door: Door }) {
  const body = useRef<RapierRigidBody>(null)
  const panel = useRef<Mesh>(null)
  const sill = useRef<MeshBasicMaterial>(null)
  const st = useRef({ y: OPEN_Y }).current
  const size: [number, number, number] = door.axis === 'x' ? [0.3, WALL_H, CELL] : [CELL, WALL_H, 0.3]

  useFrame((_, delta) => {
    const shut = gx.doorShut[door.id]
    const target = shut ? SHUT_Y : OPEN_Y
    // Fast to close (so nobody slips out), a little slower to open.
    st.y += Math.sign(target - st.y) * Math.min(Math.abs(target - st.y), delta * (shut ? 9 : 5))
    body.current?.setNextKinematicTranslation({ x: door.x, y: st.y, z: door.z })
    if (panel.current) panel.current.userData.solid = st.y > 0
    sill.current?.color.copy(shut ? MAGENTA : gx.roomCleared[door.room] ? LIME : CYAN)
  })

  return (
    <>
      <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[door.x, OPEN_Y, door.z]}>
        <CuboidCollider args={[size[0] / 2, size[1] / 2, size[2] / 2]} />
        <mesh ref={(m) => {
          panel.current = m
          return solidRef(m)
        }}>
          <boxGeometry args={size} />
          <meshBasicMaterial color={DOOR_FILL} transparent opacity={0.35} depthWrite={false} />
          <Edges color={MAGENTA} toneMapped={false} />
        </mesh>
        {/* Horizontal light bars so a shut door reads as a force field */}
        {[0.25, 0, -0.25].map((f) => (
          <mesh key={f} position-y={f * WALL_H}>
            <boxGeometry args={[size[0] + 0.02, 0.06, size[2] + 0.02]} />
            <meshBasicMaterial color={MAGENTA} toneMapped={false} />
          </mesh>
        ))}
      </RigidBody>
      {/* Glowing sill shows the door state from a distance */}
      <mesh position={[door.x, 0.03, door.z]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={door.axis === 'x' ? [0.5, CELL] : [CELL, 0.5]} />
        <meshBasicMaterial ref={sill} color={CYAN} toneMapped={false} />
      </mesh>
    </>
  )
}

/** Exit beacon, checkpoint rings and shield pickups. */
function Markers({ level }: { level: Level }) {
  const checkpoints = level.entities.filter((e) => e.kind === 'checkpoint')
  const shields = level.entities.filter((e) => e.kind === 'shield')
  const ringMats = useRef<(MeshBasicMaterial | null)[]>([])
  const shieldGroups = useRef<(Group | null)[]>([])
  const beacon = useRef<Mesh>(null)

  useFrame(() => {
    const t = world.clock
    checkpoints.forEach((e, i) => ringMats.current[i]?.color.copy(gx.live[e.id] ? CYAN : GOLD))
    shields.forEach((e, i) => {
      const g = shieldGroups.current[i]
      if (!g) return
      g.visible = gx.live[e.id]
      g.rotation.y = t * 2
      g.position.y = 1.1 + Math.sin(t * 2.5 + i) * 0.15
    })
    if (beacon.current) beacon.current.scale.x = beacon.current.scale.z = 1 + Math.sin(t * 3) * 0.1
  })

  return (
    <>
      <group position={[level.exit.x, 0, level.exit.z]}>
        <mesh rotation-x={-Math.PI / 2} position-y={0.04}>
          <ringGeometry args={[1.2, 1.6, 40]} />
          <meshBasicMaterial color={GOLD} toneMapped={false} />
        </mesh>
        <mesh ref={beacon} position-y={6}>
          <cylinderGeometry args={[1.1, 1.1, 12, 24, 1, true]} />
          <meshBasicMaterial color={GOLD} transparent opacity={0.18} depthWrite={false} />
        </mesh>
      </group>
      {checkpoints.map((e, i) => (
        <mesh key={e.id} position={[e.x, 0.04, e.z]} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[1.3, 1.5, 40]} />
          <meshBasicMaterial ref={(m) => void (ringMats.current[i] = m)} color={CYAN} toneMapped={false} />
        </mesh>
      ))}
      {shields.map((e, i) => (
        <group key={e.id} ref={(g) => void (shieldGroups.current[i] = g)} position={[e.x, 1.1, e.z]}>
          <mesh>
            <cylinderGeometry args={[0.45, 0.45, 0.12, 6]} />
            <meshBasicMaterial color={CYAN} toneMapped={false} />
          </mesh>
          <mesh>
            <torusGeometry args={[0.6, 0.04, 6, 6]} />
            <meshBasicMaterial color={CYAN} transparent opacity={0.6} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </>
  )
}
