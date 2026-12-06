import { LEVELS } from './levels'
import type { Level } from './level'

/**
 * Per-frame Gauntlet runtime state (mutable, never React state), reset each round.
 * Written by the director and drones; read by the level geometry and the minimap.
 */
export const gx = {
  level: LEVELS[0] as Level,
  /** Per door: should it be shut right now? */
  doorShut: [] as boolean[],
  /** Per entity id: still in play (enemy not tagged / pickup not taken / checkpoint not crossed). */
  live: [] as boolean[],
  roomCleared: [] as boolean[],
  /** Lockdown room the player is sealed in, or -1. */
  lockedRoom: -1,
  /** Tiles the player has seen, for the minimap. */
  seen: new Uint8Array(0),
  /** Player's `tagged` count at the last checkpoint, for clean-section bonuses. */
  taggedAtCheckpoint: 0,
}

export function resetGauntlet(level: Level) {
  gx.level = level
  gx.doorShut = level.doors.map(() => false)
  gx.live = level.entities.map(() => true)
  gx.roomCleared = level.rooms.map(() => false)
  gx.lockedRoom = -1
  gx.seen = new Uint8Array(level.w * level.h)
  gx.taggedAtCheckpoint = 0
}
resetGauntlet(LEVELS[0])
