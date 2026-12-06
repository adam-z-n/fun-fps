import type { Difficulty } from './difficulty'

export type Result = {
  id: number
  /** Final score: points + accuracy bonus. */
  score: number
  points: number
  bonus: number
  /** 0..100 */
  accuracy: number
  hits: number
  shots: number
  tagged: number
  bestCombo: number
  /** Missing on scores saved before difficulty levels existed: treat as normal. */
  difficulty?: Difficulty
  date: string
}

const KEY = 'neon-tag-scores-v1'
const KEEP = 40 // ~10 per difficulty

/** Accuracy bonus: up to +50% of points at 100% accuracy. */
export const accuracyBonus = (points: number, accuracy: number) => Math.round(points * (accuracy / 100) * 0.5)

export function rating(accuracy: number) {
  if (accuracy >= 80) return 'Sharpshooter'
  if (accuracy >= 60) return 'Marksman'
  if (accuracy >= 40) return 'Steady hand'
  return 'Trigger happy'
}

// Storage can be missing or throw (private mode, sandboxed frames): fail soft.
export function loadScores(): Result[] {
  try {
    const raw = localStorage.getItem(KEY)
    const list = raw ? (JSON.parse(raw) as Result[]) : []
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

export const difficultyOf = (r: Result): Difficulty => r.difficulty ?? 'normal'

export function saveScore(list: Result[], r: Result): Result[] {
  const sorted = [...list, r].sort((a, b) => b.score - a.score || b.accuracy - a.accuracy)
  // Keep the top 10 of each difficulty.
  const count: Record<string, number> = {}
  const next = sorted.filter((x) => (count[difficultyOf(x)] = (count[difficultyOf(x)] ?? 0) + 1) <= 10).slice(0, KEEP)
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* not persisted; still shown this session */
  }
  return next
}
