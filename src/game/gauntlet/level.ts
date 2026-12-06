/**
 * Gauntlet level format and parser.
 *
 * A level is a grid of characters, one per 4 m tile. Rows run north (top) to south.
 * The parser is a pure function of the rows, so hand-made levels and generated ones
 * (a future "new maze every run" mode) go through exactly the same path.
 *
 *   #  wall                    .  floor
 *   ,  lockdown-room floor     D  door into/out of a lockdown room
 *   S  start                   X  exit
 *   C  checkpoint (clean-section bonus if you weren't hit since the last one)
 *   t  turret (stationary, shoots)   r  runner (patrols the straight run it sits on)
 *   g  gold drone (optional bonus)   s  shield pickup (absorbs one hit)
 *   B  boss (the Hub)
 *
 * Lockdown rooms: every connected area containing a `,` tile. Its doors start open;
 * when you step inside, they all shut until every drone (and boss) in the room is tagged.
 * Entity tiles are floor of whatever area they sit in.
 */

export const CELL = 4
export const WALL_H = 4
const RUNNER_REACH = 3

export type EntityKind = 'turret' | 'runner' | 'gold' | 'shield' | 'boss' | 'checkpoint'
const ENTITY_CHARS: Record<string, EntityKind> = {
  t: 'turret',
  r: 'runner',
  g: 'gold',
  s: 'shield',
  B: 'boss',
  C: 'checkpoint',
}
/** Entities that count as enemies (must be tagged to clear a lockdown room). */
export const isEnemy = (k: EntityKind) => k === 'turret' || k === 'runner' || k === 'boss'

export type Entity = {
  id: number
  kind: EntityKind
  tx: number
  ty: number
  /** World position of the tile centre (y = 0). */
  x: number
  z: number
  region: number
  /** Runners: the two ends of their patrol, in world coords. */
  path?: [number, number, number, number]
}

export type Door = {
  id: number
  tx: number
  ty: number
  x: number
  z: number
  /** 'x': the passage runs east-west, so the door panel spans north-south (and vice versa). */
  axis: 'x' | 'z'
  room: number
}

export type Room = { region: number; doors: number[]; enemies: number[]; boss: boolean }

export type Level = {
  id: string
  name: string
  w: number
  h: number
  rows: string[]
  /** Region id per tile (row-major), -1 for walls and doors. */
  region: Int16Array
  /** Horizontal runs of wall tiles, merged for cheap geometry and colliders. */
  wallRuns: { x0: number; x1: number; ty: number }[]
  doors: Door[]
  rooms: Room[]
  /** Lockdown room index by region id (-1 if the region isn't a lockdown room). */
  roomOfRegion: Int16Array
  entities: Entity[]
  start: { x: number; z: number; yaw: number }
  exit: { x: number; z: number; tx: number; ty: number }
  /** Par time in seconds: walking the shortest route plus time per enemy that must be cleared. */
  par: number
}

export type LevelSource = { id: string; name: string; rows: string[]; par?: number }

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const

export function parseLevel(src: LevelSource): Level {
  const rows = src.rows
  const h = rows.length
  const w = Math.max(...rows.map((r) => r.length))
  const at = (tx: number, ty: number) => (tx < 0 || ty < 0 || tx >= w || ty >= h ? '#' : rows[ty][tx] ?? '#')
  const isWall = (tx: number, ty: number) => at(tx, ty) === '#'
  const isDoor = (tx: number, ty: number) => at(tx, ty) === 'D'
  // Centre the level on the world origin.
  const wx = (tx: number) => (tx - w / 2) * CELL + CELL / 2
  const wz = (ty: number) => (ty - h / 2) * CELL + CELL / 2

  // ---- regions: flood fill over walkable tiles, doors act as walls ----
  const region = new Int16Array(w * h).fill(-1)
  let regions = 0
  const regionHasLockFloor: boolean[] = []
  for (let ty = 0; ty < h; ty++)
    for (let tx = 0; tx < w; tx++) {
      if (isWall(tx, ty) || isDoor(tx, ty) || region[ty * w + tx] >= 0) continue
      const id = regions++
      regionHasLockFloor[id] = false
      const stack = [[tx, ty]]
      region[ty * w + tx] = id
      while (stack.length) {
        const [cx, cy] = stack.pop()!
        if (at(cx, cy) === ',') regionHasLockFloor[id] = true
        for (const [dx, dy] of DIRS) {
          const nx = cx + dx
          const ny = cy + dy
          if (isWall(nx, ny) || isDoor(nx, ny) || region[ny * w + nx] >= 0) continue
          region[ny * w + nx] = id
          stack.push([nx, ny])
        }
      }
    }
  const regionAt = (tx: number, ty: number) => (tx < 0 || ty < 0 || tx >= w || ty >= h ? -1 : region[ty * w + tx])

  // ---- lockdown rooms ----
  const roomOfRegion = new Int16Array(regions).fill(-1)
  const rooms: Room[] = []
  for (let r = 0; r < regions; r++) {
    if (!regionHasLockFloor[r]) continue
    roomOfRegion[r] = rooms.length
    rooms.push({ region: r, doors: [], enemies: [], boss: false })
  }

  // ---- walls, doors, entities ----
  const wallRuns: Level['wallRuns'] = []
  const doors: Door[] = []
  const entities: Entity[] = []
  let start: Level['start'] | null = null
  let exit: Level['exit'] | null = null
  for (let ty = 0; ty < h; ty++) {
    for (let tx = 0; tx < w; tx++) {
      const c = at(tx, ty)
      if (c === '#') {
        if (tx === 0 || !isWall(tx - 1, ty)) wallRuns.push({ x0: tx, x1: tx, ty })
        else wallRuns[wallRuns.length - 1].x1 = tx
      } else if (c === 'D') {
        const axis = isWall(tx, ty - 1) && isWall(tx, ty + 1) ? 'x' : 'z'
        const sides = axis === 'x' ? [regionAt(tx - 1, ty), regionAt(tx + 1, ty)] : [regionAt(tx, ty - 1), regionAt(tx, ty + 1)]
        const roomRegion = sides.find((r) => r >= 0 && roomOfRegion[r] >= 0)
        if (roomRegion === undefined) throw new Error(`Door at ${tx},${ty} isn't next to a lockdown room`)
        const room = roomOfRegion[roomRegion]
        rooms[room].doors.push(doors.length)
        doors.push({ id: doors.length, tx, ty, x: wx(tx), z: wz(ty), axis, room })
      } else if (c === 'S') start = { x: wx(tx), z: wz(ty), yaw: 0 }
      else if (c === 'X') exit = { x: wx(tx), z: wz(ty), tx, ty }
      else if (ENTITY_CHARS[c]) {
        const kind = ENTITY_CHARS[c]
        const e: Entity = { id: entities.length, kind, tx, ty, x: wx(tx), z: wz(ty), region: regionAt(tx, ty) }
        if (kind === 'runner') {
          // Patrol the longer of the horizontal/vertical straight runs through this tile,
          // up to RUNNER_REACH tiles each way.
          const run = (dx: number, dy: number) => {
            let n = 0
            while (
              n < RUNNER_REACH &&
              !isWall(tx + dx * (n + 1), ty + dy * (n + 1)) && !isDoor(tx + dx * (n + 1), ty + dy * (n + 1))
            )
              n++
            return n
          }
          const [l, r, u, d] = [run(-1, 0), run(1, 0), run(0, -1), run(0, 1)]
          e.path = l + r >= u + d ? [wx(tx - l), e.z, wx(tx + r), e.z] : [e.x, wz(ty - u), e.x, wz(ty + d)]
        }
        const room = e.region >= 0 ? roomOfRegion[e.region] : -1
        if (room >= 0 && isEnemy(kind)) {
          rooms[room].enemies.push(e.id)
          if (kind === 'boss') rooms[room].boss = true
        }
        entities.push(e)
      }
    }
  }
  if (!start) throw new Error('Level has no start (S)')
  if (!exit) throw new Error('Level has no exit (X)')

  // ---- shortest route S → X (doors walkable) for the par time, and the start facing ----
  const sTile = [Math.round((start.x - CELL / 2) / CELL + w / 2), Math.round((start.z - CELL / 2) / CELL + h / 2)]
  const dist = new Int32Array(w * h).fill(-1)
  dist[sTile[1] * w + sTile[0]] = 0
  const queue = [sTile]
  for (let i = 0; i < queue.length; i++) {
    const [cx, cy] = queue[i]
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx
      const ny = cy + dy
      if (isWall(nx, ny) || dist[ny * w + nx] >= 0) continue
      dist[ny * w + nx] = dist[cy * w + cx] + 1
      queue.push([nx, ny])
    }
  }
  const routeTiles = dist[exit.ty * w + exit.tx]
  if (routeTiles < 0) throw new Error('Exit is unreachable from the start')
  // Face along the first step of the shortest route (walk back from the exit).
  let [px, py] = [exit.tx, exit.ty]
  while (dist[py * w + px] > 1) {
    for (const [dx, dy] of DIRS) {
      if (dist[(py + dy) * w + px + dx] === dist[py * w + px] - 1 && !isWall(px + dx, py + dy)) {
        px += dx
        py += dy
        break
      }
    }
  }
  // Camera yaw 0 looks toward -z (north); positive yaw turns left (west).
  start.yaw = Math.atan2(-(px - sTile[0]), -(py - sTile[1]))

  const enemies = rooms.reduce((n, r) => n + r.enemies.length, 0)
  const par =
    src.par ?? Math.round((routeTiles * CELL) / 4 + enemies * 4 + rooms.filter((r) => r.boss).length * 25)

  return { id: src.id, name: src.name, w, h, rows, region, wallRuns, doors, rooms, roomOfRegion, entities, start, exit, par }
}

/** Tile under a world position. */
export function tileAt(level: Level, x: number, z: number): [number, number] {
  return [Math.floor(x / CELL + level.w / 2), Math.floor(z / CELL + level.h / 2)]
}
