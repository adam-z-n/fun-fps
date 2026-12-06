import { LEVELS } from './gauntlet/levels'

export type Mode = 'arena' | 'defense' | 'gauntlet'
export type Spawn = { x: number; y: number; z: number; yaw: number }

const g1 = LEVELS[0].start
export const MODES: Record<Mode, { label: string; blurb: string; spawn: Spawn }> = {
  arena: { label: 'Arena', blurb: '60-second score attack', spawn: { x: 0, y: 1.5, z: 27, yaw: 0 } },
  defense: { label: 'Core Defense', blurb: 'Protect the core from waves', spawn: { x: 0, y: 2.8, z: -4.2, yaw: 0 } },
  gauntlet: { label: 'Gauntlet', blurb: 'Fight through the maze to the exit', spawn: { x: g1.x, y: 1.5, z: g1.z, yaw: g1.yaw } },
}
export const MODE_ORDER: Mode[] = ['arena', 'defense', 'gauntlet']

const KEY = 'neon-tag-mode'
export function loadMode(): Mode {
  try {
    const m = localStorage.getItem(KEY) as Mode | null
    return m && m in MODES ? m : 'arena'
  } catch {
    return 'arena'
  }
}
export function saveMode(m: Mode) {
  try {
    localStorage.setItem(KEY, m)
  } catch {
    /* ignore */
  }
}
