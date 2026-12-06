export type Difficulty = 'easy' | 'normal' | 'hard' | 'insane'

export type DifficultyParams = {
  label: string
  blurb: string
  /** Multiplies drone movement speed. */
  speed: number
  /** Multiplies time between scout shots (lower = more fire). */
  fireEvery: number
  /** Orb speed in m/s. */
  orbSpeed: number
  /** Seconds a scout's eye blinks before it fires. */
  telegraph: number
  /** Seconds before drones start firing. */
  grace: number
  /** Points lost when tagged. */
  penalty: number
}

export const DIFFICULTIES: Record<Difficulty, DifficultyParams> = {
  easy: { label: 'Easy', blurb: 'Slow drones, rare fire', speed: 0.7, fireEvery: 1.6, orbSpeed: 8, telegraph: 1.0, grace: 5, penalty: 25 },
  normal: { label: 'Normal', blurb: 'The standard round', speed: 1, fireEvery: 1, orbSpeed: 11, telegraph: 0.7, grace: 3, penalty: 50 },
  hard: { label: 'Hard', blurb: 'Faster drones, more fire', speed: 1.35, fireEvery: 0.65, orbSpeed: 14, telegraph: 0.5, grace: 2, penalty: 75 },
  insane: { label: 'Insane', blurb: 'Keep moving', speed: 1.7, fireEvery: 0.42, orbSpeed: 17, telegraph: 0.35, grace: 1, penalty: 100 },
}

export const DIFFICULTY_ORDER: Difficulty[] = ['easy', 'normal', 'hard', 'insane']

const KEY = 'neon-tag-difficulty'
export function loadDifficulty(): Difficulty {
  try {
    const d = localStorage.getItem(KEY) as Difficulty | null
    return d && d in DIFFICULTIES ? d : 'normal'
  } catch {
    return 'normal'
  }
}
export function saveDifficulty(d: Difficulty) {
  try {
    localStorage.setItem(KEY, d)
  } catch {
    /* ignore */
  }
}
