import { Vector3, type Object3D } from 'three'
import { DIFFICULTIES, type DifficultyParams } from './difficulty'

/**
 * Per-frame shared game world state (plain mutable object, never React state).
 * Written by Player/RoundTimer/Projectiles, read by drones and the blaster.
 */
export const world = {
  /** Player eye position, updated every frame. */
  playerEye: new Vector3(0, 2, 33),
  /** Game clock in seconds; only advances while playing, resets each round. */
  clock: 0,
  /** Can't fire until this clock time (after being tagged). */
  stunnedUntil: 0,
  /** Can't be tagged again until this clock time. */
  invulnUntil: 0,
  /** Current difficulty tuning, set at round start. */
  diff: DIFFICULTIES.normal as DifficultyParams,
  /** Surfaces that block laser shots and drone orbs (and drone line of sight). */
  solids: [] as Object3D[],
  /** Set by <Projectiles/>; drones call it to launch an orb. */
  spawnOrb: (_from: Vector3, _dir: Vector3) => {},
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
