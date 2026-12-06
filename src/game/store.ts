import { create } from 'zustand'
import { isTouch, resetTouch } from './input'
import { accuracyBonus, loadScores, saveScore, type Result } from './scores'
import { world } from './world'
import { DIFFICULTIES, loadDifficulty, saveDifficulty, type Difficulty } from './difficulty'

export const ROUND_SECONDS = 60

export type Phase = 'menu' | 'playing' | 'paused' | 'over'
export type DroneKind = 'scout' | 'runner' | 'gold'
export type Popup = { id: number; text: string; kind: 'hit' | 'gold' | 'tagged' | 'combo' }

/** Combo multiplier from consecutive tags: 1-2 → x1, 3-4 → x2, … capped at x5. */
export const multiplierFor = (combo: number) => Math.min(5, 1 + Math.floor(Math.max(0, combo - 1) / 2))

type GameState = {
  difficulty: Difficulty
  setDifficulty: (d: Difficulty) => void
  phase: Phase
  round: number
  points: number
  shots: number
  hits: number
  combo: number
  bestCombo: number
  tagged: number
  timeLeft: number
  /** Increments on every tag / every time the player is tagged, to replay HUD animations. */
  hitTick: number
  taggedTick: number
  popups: Popup[]
  lastResult: Result | null
  highScores: Result[]
  start: () => void
  pause: () => void
  resume: () => void
  end: () => void
  registerShot: () => void
  registerMiss: () => void
  registerHit: (base: number, kind: DroneKind) => number
  playerTagged: () => void
  setTimeLeft: (t: number) => void
}

let popupId = 0

// Only low-frequency game state lives here (score, phase, whole seconds).
// Anything that changes every frame stays in refs/world inside useFrame.
export const useGame = create<GameState>((set, get) => {
  const popup = (text: string, kind: Popup['kind']) => {
    const id = ++popupId
    set((s) => ({ popups: [...s.popups.slice(-3), { id, text, kind }] }))
    setTimeout(() => set((s) => ({ popups: s.popups.filter((p) => p.id !== id) })), 900)
  }

  return {
    difficulty: loadDifficulty(),
    setDifficulty: (difficulty) => {
      saveDifficulty(difficulty)
      set({ difficulty })
    },
    phase: 'menu',
    round: 0,
    points: 0,
    shots: 0,
    hits: 0,
    combo: 0,
    bestCombo: 0,
    tagged: 0,
    timeLeft: ROUND_SECONDS,
    hitTick: 0,
    taggedTick: 0,
    popups: [],
    lastResult: null,
    highScores: loadScores(),

    start: () => {
      world.diff = DIFFICULTIES[get().difficulty]
      set((s) => ({
        phase: 'playing',
        round: s.round + 1,
        points: 0,
        shots: 0,
        hits: 0,
        combo: 0,
        bestCombo: 0,
        tagged: 0,
        timeLeft: ROUND_SECONDS,
        popups: [],
        lastResult: null,
      }))
    },
    pause: () => {
      resetTouch()
      if (get().phase === 'playing') set({ phase: 'paused' })
    },
    resume: () => {
      if (get().phase === 'paused') set({ phase: 'playing' })
    },
    end: () => {
      resetTouch()
      const s = get()
      const accuracy = s.shots ? Math.round((s.hits / s.shots) * 100) : 0
      const bonus = accuracyBonus(s.points, accuracy)
      const result: Result = {
        id: Date.now(),
        score: s.points + bonus,
        points: s.points,
        bonus,
        accuracy,
        hits: s.hits,
        shots: s.shots,
        tagged: s.tagged,
        bestCombo: s.bestCombo,
        difficulty: s.difficulty,
        date: new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      }
      set({ phase: 'over', lastResult: result, highScores: saveScore(s.highScores, result) })
    },
    registerShot: () => set((s) => ({ shots: s.shots + 1 })),
    registerMiss: () => {
      if (get().combo >= 3) popup('Combo lost', 'tagged')
      set({ combo: 0 })
    },
    registerHit: (base, kind) => {
      const s = get()
      const combo = s.combo + 1
      const mult = multiplierFor(combo)
      const gained = base * mult
      set({
        hits: s.hits + 1,
        points: s.points + gained,
        combo,
        bestCombo: Math.max(s.bestCombo, combo),
        hitTick: s.hitTick + 1,
      })
      popup(`+${gained}`, kind === 'gold' ? 'gold' : 'hit')
      if (mult > multiplierFor(s.combo)) popup(`Combo x${mult}`, 'combo')
      return mult
    },
    playerTagged: () => {
      const penalty = DIFFICULTIES[get().difficulty].penalty
      set((s) => ({
        points: Math.max(0, s.points - penalty),
        combo: 0,
        tagged: s.tagged + 1,
        taggedTick: s.taggedTick + 1,
      }))
      popup(`Tagged −${penalty}`, 'tagged')
    },
    setTimeLeft: (t) => set({ timeLeft: t }),
  }
})

export type TagResult = { points: number; kind: DroneKind }
/** Drones register a handler here; the blaster calls it on a hit. Returns null if the tag didn't count. */
export const targetHandlers = new Map<number, () => TagResult | null>()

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
