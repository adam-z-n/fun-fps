import { Raycaster, Vector3, type Object3D } from 'three'
import { DIFFICULTIES, type DifficultyParams } from './difficulty'
import type { TagResult } from './store'

/** A drone that defence helpers (pylons, barriers, core pulse) can see and tag. */
export type LiveDrone = { pos: Vector3; zap: () => TagResult | null }

/**
 * Per-frame shared game world state (plain mutable object, never React state).
 * Written by Player/RoundTimer/Projectiles/drones, read by everything else.
 */
export const world = {
  /** Player eye position and flat look direction, updated every frame. */
  playerEye: new Vector3(0, 2, 33),
  lookDir: new Vector3(0, 0, -1),
  /** Game clock in seconds; only advances while playing, resets each round. */
  clock: 0,
  /** Can't fire until this clock time (after being tagged). */
  stunnedUntil: 0,
  /** Can't be tagged again until this clock time. */
  invulnUntil: 0,
  /** Shield charges: each absorbs one orb hit (Gauntlet pickups). */
  shields: 0,
  /** Double fire rate until this clock time (Core Defense upgrade). */
  overchargeUntil: 0,
  /** Current difficulty tuning, set at round start. */
  diff: DIFFICULTIES.normal as DifficultyParams,
  /** Surfaces that block laser shots and drone orbs (and drone line of sight). */
  solids: [] as Object3D[],
  /** Set by <Projectiles/>; drones call it to launch an orb. */
  spawnOrb: (_from: Vector3, _dir: Vector3) => {},
  /** Set by <Player/>: move the player's body. */
  teleport: (_x: number, _y: number, _z: number) => {},
  // ---- Core Defense ----
  /** Core charge 0..100 (per-frame; the store gets whole numbers). */
  core: 100,
  /** Glow level 0..1 of each gate (N, E, S, W). */
  gates: [0, 0, 0, 0],
  /** Clock time of the last core pulse, for its shockwave visual. */
  pulseAt: -10,
  /** Defence drones alive right now, rebuilt each frame. */
  liveDrones: [] as LiveDrone[],
}

/** Ref callback: register a mesh as solid for as long as it is mounted. */
export function solidRef(o: Object3D | null) {
  if (!o) return
  o.userData.solid = true
  world.solids.push(o)
  return () => {
    const i = world.solids.indexOf(o)
    if (i >= 0) world.solids.splice(i, 1)
  }
}

const losRay = new Raycaster()
const losDir = new Vector3()
/**
 * Line of sight from `from` to the player's chest, within `range`.
 * On success writes the aim point into `aimOut` and returns true.
 */
export function canSeePlayer(from: Vector3, range: number, aimOut: Vector3) {
  aimOut.copy(world.playerEye).y -= 0.3
  losDir.subVectors(aimOut, from)
  const dist = losDir.length()
  if (dist > range) return false
  losRay.set(from, losDir.normalize())
  losRay.far = dist
  return losRay.intersectObjects(world.solids, false).length === 0
}
