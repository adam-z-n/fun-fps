import { create } from 'zustand'
import { isTouch, resetTouch } from './input'

export const ROUND_SECONDS = 60

export type Phase = 'menu' | 'playing' | 'paused' | 'over'

type GameState = {
  phase: Phase
  round: number
  score: number
  shots: number
  hits: number
  timeLeft: number
  /** Increments on every tag so the HUD can replay its hit-marker animation. */
  hitTick: number
  start: () => void
  pause: () => void
  resume: () => void
  end: () => void
  registerShot: () => void
  registerHit: () => void
  setTimeLeft: (t: number) => void
}

// Only low-frequency game state lives here (score, phase, whole seconds).
// Anything that changes every frame stays in refs inside useFrame.
export const useGame = create<GameState>((set, get) => ({
  phase: 'menu',
  round: 0,
  score: 0,
  shots: 0,
  hits: 0,
  timeLeft: ROUND_SECONDS,
  hitTick: 0,
  start: () =>
    set((s) => ({
      phase: 'playing',
      round: s.round + 1,
      score: 0,
      shots: 0,
      hits: 0,
      timeLeft: ROUND_SECONDS,
    })),
  pause: () => {
    resetTouch()
    if (get().phase === 'playing') set({ phase: 'paused' })
  },
  resume: () => {
    if (get().phase === 'paused') set({ phase: 'playing' })
  },
  end: () => {
    resetTouch()
    set({ phase: 'over' })
  },
  registerShot: () => set((s) => ({ shots: s.shots + 1 })),
  registerHit: () =>
    set((s) => ({ hits: s.hits + 1, score: s.score + 100, hitTick: s.hitTick + 1 })),
  setTimeLeft: (t) => set({ timeLeft: t }),
}))

/** Drones register a handler here; the blaster calls it on a hit. Returns true if the tag counted. */
export const targetHandlers = new Map<number, () => boolean>()

/** Desktop: grab the mouse. Touch devices have no pointer lock, so just resume. */
export function lockPointer() {
  if (isTouch) {
    useGame.getState().resume()
    return
  }
  const canvas = document.querySelector('canvas')
  // Browsers refuse a re-lock right after Esc; the user can just click again.
  canvas?.requestPointerLock()?.catch?.(() => {})
}
