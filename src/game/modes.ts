export type Mode = 'arena' | 'defense'

export const MODES: Record<Mode, { label: string; blurb: string; spawn: { x: number; y: number; z: number } }> = {
  arena: { label: 'Arena', blurb: '60-second score attack', spawn: { x: 0, y: 1.5, z: 27 } },
  defense: { label: 'Core Defense', blurb: 'Protect the core from waves', spawn: { x: 0, y: 2.8, z: -4.2 } },
}
export const MODE_ORDER: Mode[] = ['arena', 'defense']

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
