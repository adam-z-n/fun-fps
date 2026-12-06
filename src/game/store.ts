import { create } from 'zustand'
import { isTouch, resetTouch } from './input'
import { accuracyBonus, loadScores, saveScore, type Result } from './scores'
import { LEVELS } from './gauntlet/levels'
import { world } from './world'
import { DIFFICULTIES, loadDifficulty, saveDifficulty, type Difficulty } from './difficulty'
import { loadMode, saveMode, type Mode } from './modes'
import {
  BARRIER_CHARGES,
  CORE_POS,
  MAX_EACH_DEPLOYABLE,
  PULSE_RADIUS,
  PYLON_CHARGES,
  SHOP,
  isUnlocked,
  repairCost,
  type ShopItem,
} from './defense/config'

export const ROUND_SECONDS = 60

export type Phase = 'menu' | 'playing' | 'paused' | 'over'
export type DroneKind = 'scout' | 'runner' | 'gold' | 'charger' | 'shielder' | 'swarm' | 'boss' | 'turret'
export type Popup = { id: number; text: string; kind: 'hit' | 'gold' | 'tagged' | 'combo' | 'info' }
export type BossInfo = { name: string; left: number; total: number }
export type WaveState = 'incoming' | 'active' | 'build'
export type Deployable = {
  id: number
  kind: 'barrier' | 'pylon'
  x: number
  y: number
  z: number
  rot: number
  charges: number
  wavesLeft: number
}

/** Combo multiplier from consecutive tags: 1-2 → x1, 3-4 → x2, … capped at x5. */
export const multiplierFor = (combo: number) => Math.min(5, 1 + Math.floor(Math.max(0, combo - 1) / 2))

type DefenseState = {
  wave: number
  waveState: WaveState
  waveGates: number[]
  bossWave: boolean
  /** Whole seconds left in the incoming/build phase. */
  countdown: number
  /** Whole-number core charge for the HUD (world.core is the precise value). */
  coreHealth: number
  energy: number
  wavesCleared: number
  waveBonusTotal: number
  pulseReady: boolean
  skipBuild: boolean
  overchargePending: boolean
  repairsBought: number
  deployables: Deployable[]
}

type GauntletState = {
  levelId: string
  /** Whole seconds since the run started. */
  elapsed: number
  shields: number
  cleanTotal: number
  /** Enemies left in the lockdown room you're sealed in, or -1. */
  lockLeft: number
}
const freshGauntlet = (): Omit<GauntletState, 'levelId'> => ({ elapsed: 0, shields: 0, cleanTotal: 0, lockLeft: -1 })

/** Gauntlet stars: finishing, beating par, and being tagged at most twice. */
export const gauntletStars = (time: number, par: number, tagged: number) => 1 + (time <= par ? 1 : 0) + (tagged <= 2 ? 1 : 0)
/** Points per second under par. */
export const TIME_BONUS_RATE = 20
export const CLEAN_BONUS = 200
export const ROOM_BONUS = 300

const freshDefense = (): DefenseState => ({
  wave: 0,
  waveState: 'incoming',
  waveGates: [],
  bossWave: false,
  countdown: 0,
  coreHealth: 100,
  energy: 0,
  wavesCleared: 0,
  waveBonusTotal: 0,
  pulseReady: true,
  skipBuild: false,
  overchargePending: false,
  repairsBought: 0,
  deployables: [],
})

type GameState = DefenseState &
  GauntletState & {
  mode: Mode
  setMode: (m: Mode) => void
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
  /** Boss health bar (weak spots left), or null when no boss is up. */
  boss: BossInfo | null
  setBoss: (b: BossInfo | null) => void
  lastResult: Result | null
  highScores: Result[]
  start: () => void
  pause: () => void
  resume: () => void
  end: () => void
  registerShot: () => void
  registerMiss: () => void
  registerHit: (base: number, kind: DroneKind) => number
  /** Points from a pylon/barrier/pulse tag: no combo or accuracy effect. */
  registerAssist: (points: number) => void
  playerTagged: () => void
  setTimeLeft: (t: number) => void
  popup: (text: string, kind: Popup['kind']) => void
  // Core Defense
  patchDefense: (p: Partial<DefenseState>) => void
  buy: (item: ShopItem) => boolean
  firePulse: () => void
  spendCharge: (id: number) => void
  // Gauntlet
  patchGauntlet: (p: Partial<GauntletState>) => void
  shieldAbsorbed: () => void
  addShield: () => void
  cleanSection: () => void
}

let popupId = 0
let deployId = 0

// Only low-frequency game state lives here (score, phase, whole seconds).
// Anything that changes every frame stays in refs/world inside useFrame.
export const useGame = create<GameState>((set, get) => {
  const popup = (text: string, kind: Popup['kind']) => {
    const id = ++popupId
    set((s) => ({ popups: [...s.popups.slice(-3), { id, text, kind }] }))
    setTimeout(() => set((s) => ({ popups: s.popups.filter((p) => p.id !== id) })), 900)
  }

  return {
    ...freshDefense(),
    ...freshGauntlet(),
    levelId: LEVELS[0].id,
    mode: loadMode(),
    setMode: (mode) => {
      saveMode(mode)
      set({ mode })
    },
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
    boss: null,
    setBoss: (boss) => set({ boss }),
    lastResult: null,
    highScores: loadScores(),
    popup,

    start: () => {
      world.diff = DIFFICULTIES[get().difficulty]
      world.core = 100
      world.overchargeUntil = 0
      world.shields = 0
      set((s) => ({
        ...freshDefense(),
        ...freshGauntlet(),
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
        boss: null,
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
      const waveBonus = s.mode === 'defense' ? s.waveBonusTotal : 0
      let gauntlet: Partial<Result> = {}
      if (s.mode === 'gauntlet') {
        const level = LEVELS.find((l) => l.id === s.levelId) ?? LEVELS[0]
        const time = Math.round(world.clock * 10) / 10
        gauntlet = {
          level: level.id,
          time,
          par: level.par,
          stars: gauntletStars(time, level.par, s.tagged),
          timeBonus: Math.round(Math.max(0, level.par - time) * TIME_BONUS_RATE),
          cleanBonus: s.cleanTotal,
        }
      }
      const result: Result = {
        id: Date.now(),
        score: s.points + bonus + waveBonus + (gauntlet.timeBonus ?? 0) + (gauntlet.cleanBonus ?? 0),
        points: s.points,
        bonus,
        accuracy,
        hits: s.hits,
        shots: s.shots,
        tagged: s.tagged,
        bestCombo: s.bestCombo,
        difficulty: s.difficulty,
        mode: s.mode,
        ...(s.mode === 'defense' ? { waves: s.wavesCleared, waveBonus } : {}),
        ...gauntlet,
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
        energy: s.energy + gained,
        combo,
        bestCombo: Math.max(s.bestCombo, combo),
        hitTick: s.hitTick + 1,
      })
      if (base === 0) popup('Shield down', 'info')
      else popup(`+${gained}`, kind === 'gold' ? 'gold' : 'hit')
      if (mult > multiplierFor(s.combo)) popup(`Combo x${mult}`, 'combo')
      return mult
    },
    registerAssist: (points) => {
      if (points <= 0) return
      set((s) => ({ points: s.points + points, energy: s.energy + points }))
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

    // ---- Core Defense ----
    patchDefense: (p) => set(p),
    buy: (item) => {
      const s = get()
      if (s.mode !== 'defense' || s.phase !== 'playing' || s.waveState !== 'build') return false
      const cost = item === 'repair' ? repairCost(s.repairsBought) : SHOP.find((i) => i.id === item)!.cost
      const name = SHOP.find((i) => i.id === item)!.name
      if (!isUnlocked(item, s.wavesCleared)) return false
      if (s.energy < cost) {
        popup('Not enough energy', 'tagged')
        return false
      }
      const eye = world.playerEye
      const baseY = Math.max(0, eye.y - 1.7)
      if (item === 'barrier' || item === 'pylon') {
        if (s.deployables.filter((d) => d.kind === item).length >= MAX_EACH_DEPLOYABLE) {
          popup(`Max ${MAX_EACH_DEPLOYABLE} ${name.toLowerCase()}s`, 'tagged')
          return false
        }
        const ahead = item === 'barrier' ? 5 : 0
        const d: Deployable = {
          id: ++deployId,
          kind: item,
          x: eye.x + world.lookDir.x * ahead,
          y: item === 'barrier' ? 0 : baseY,
          z: eye.z + world.lookDir.z * ahead,
          rot: Math.atan2(world.lookDir.x, world.lookDir.z),
          charges: item === 'barrier' ? BARRIER_CHARGES : PYLON_CHARGES,
          wavesLeft: item === 'barrier' ? 2 : 3,
        }
        set({ deployables: [...s.deployables, d] })
      } else if (item === 'overcharge') {
        if (s.overchargePending) {
          popup('Already charged', 'tagged')
          return false
        }
        set({ overchargePending: true })
      } else {
        if (world.core >= 100) {
          popup('Core already full', 'tagged')
          return false
        }
        world.core = Math.min(100, world.core + 25)
        set({ coreHealth: Math.round(world.core), repairsBought: s.repairsBought + 1 })
      }
      set((x) => ({ energy: x.energy - cost }))
      popup(`${name}`, 'info')
      return true
    },
    firePulse: () => {
      const s = get()
      if (s.mode !== 'defense' || s.phase !== 'playing' || !s.pulseReady || s.waveState !== 'active') return
      world.pulseAt = world.clock
      let n = 0
      for (const d of world.liveDrones) {
        if (Math.hypot(d.pos.x - CORE_POS.x, d.pos.z - CORE_POS.z) < PULSE_RADIUS && d.zap()) n++
      }
      set({ pulseReady: false })
      popup(n ? `Pulse cleared ${n}` : 'Pulse', 'info')
    },
    // ---- Gauntlet ----
    patchGauntlet: (p) => set(p),
    shieldAbsorbed: () => {
      set({ shields: world.shields })
      popup('Shield absorbed', 'info')
    },
    addShield: () => {
      world.shields = Math.min(2, world.shields + 1)
      set({ shields: world.shields })
      popup('Shield +1', 'info')
    },
    cleanSection: () => {
      set((s) => ({ cleanTotal: s.cleanTotal + CLEAN_BONUS }))
      popup(`Clean section +${CLEAN_BONUS}`, 'gold')
    },
    spendCharge: (id) =>
      set((s) => ({
        deployables: s.deployables
          .map((d) => (d.id === id ? { ...d, charges: d.charges - 1 } : d))
          .filter((d) => d.charges > 0),
      })),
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
