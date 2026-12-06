import { Vector3 } from 'three'
import type { DroneKind } from '../store'

export const DAIS_RADIUS = 6
export const DAIS_H = 1.2
/** Where the core crystal floats. */
export const CORE_POS = new Vector3(0, DAIS_H + 2.2, 0)
/** Drones latch on in a ring around the core at this radius. */
export const LATCH_RADIUS = 2.4
export const PULSE_RADIUS = 10
export const BUILD_SECONDS = 15
export const INCOMING_SECONDS = 4

export const GATE_NAMES = ['North', 'East', 'South', 'West']
/** Gate mouths, at the middle of each outer wall. */
export const GATES = [new Vector3(0, 3, -33), new Vector3(33, 3, 0), new Vector3(0, 3, 33), new Vector3(-33, 3, 0)]

export type DefenseKind = Extract<DroneKind, 'charger' | 'shielder' | 'swarm' | 'scout'>

export const DEFENSE_DRONES: Record<DefenseKind, { points: number; speed: number; drain: number; size: number }> = {
  charger: { points: 100, speed: 4.5, drain: 2.0, size: 1.2 },
  shielder: { points: 200, speed: 3.2, drain: 3.0, size: 1.45 },
  swarm: { points: 50, speed: 6.5, drain: 0.8, size: 0.75 },
  scout: { points: 150, speed: 6, drain: 0, size: 1.3 },
}

export type Spawn = { at: number; kind: DefenseKind; gate: number }

/** Build the spawn schedule for wave n (1-based). Times are seconds after the wave starts. */
export function planWave(n: number): { gates: number[]; spawns: Spawn[]; boss: boolean } {
  const boss = isBossWave(n)
  const gateCount = Math.min(4, 1 + Math.floor((n - 1) / 2))
  // Wave 1 always comes from the north, straight ahead of the spawn point.
  const order = n === 1 ? [0] : [0, 1, 2, 3].sort(() => Math.random() - 0.5)
  const gates = order.slice(0, gateCount)
  const duration = 10 + 2 * n
  const g = () => gates[Math.floor(Math.random() * gates.length)]
  const spawns: Spawn[] = []
  // Boss waves send half the chargers: the Carrier brings its own swarms.
  const chargers = boss ? Math.ceil((3 + 2 * n) / 2) : 3 + 2 * n
  for (let i = 0; i < chargers; i++) spawns.push({ at: Math.random() * duration, kind: 'charger', gate: g() })
  for (let i = 0; i < Math.max(0, n - 2); i++) spawns.push({ at: 2 + Math.random() * duration, kind: 'shielder', gate: g() })
  for (let k = 0; k < Math.floor(n / 2); k++) {
    const at = Math.random() * duration
    const gate = g()
    for (let i = 0; i < 4; i++) spawns.push({ at: at + i * 0.25, kind: 'swarm', gate })
  }
  for (let i = 0; i < Math.min(4, Math.floor(n / 2)); i++) spawns.push({ at: i * 1.5, kind: 'scout', gate: g() })
  spawns.sort((a, b) => a.at - b.at)
  return { gates, spawns, boss }
}

export const isBossWave = (n: number) => n % 5 === 0
/** Carrier weak spots: 5 on wave 5, 6 on wave 10, … */
export const carrierNodes = (n: number) => 4 + Math.floor(n / 5)
export const CARRIER_ORBIT = 16
export const CARRIER_Y = 8

/** Bonus for clearing wave n. */
export const waveBonus = (n: number) => 150 * n

export type ShopItem = 'barrier' | 'pylon' | 'overcharge' | 'repair'
/** `unlock`: waves that must be cleared before the item shows up in the shop (one new item per build phase). */
export const SHOP: { id: ShopItem; key: string; name: string; desc: string; cost: number; unlock: number }[] = [
  { id: 'barrier', key: '1', name: 'Light barrier', desc: 'Wall in front of you; tags 8 drones that fly into it', cost: 150, unlock: 4 },
  { id: 'pylon', key: '2', name: 'Tag pylon', desc: 'Placed at your feet; auto-tags 10 nearby drones', cost: 250, unlock: 3 },
  { id: 'overcharge', key: '3', name: 'Overcharge', desc: 'Double fire rate for the first 15 s of the next wave', cost: 100, unlock: 1 },
  { id: 'repair', key: '4', name: 'Core repair', desc: '+25% core charge', cost: 200, unlock: 2 },
]
export const isUnlocked = (item: ShopItem, wavesCleared: number) => wavesCleared >= SHOP.find((i) => i.id === item)!.unlock
/** Items that become available once `wavesCleared` waves are done. */
export const newlyUnlocked = (wavesCleared: number) => SHOP.filter((i) => i.unlock === wavesCleared)
export const MAX_EACH_DEPLOYABLE = 2
export const BARRIER_CHARGES = 8
export const PYLON_CHARGES = 10
/** Repairs get pricier each time. */
export const repairCost = (bought: number) => 200 + 50 * bought
