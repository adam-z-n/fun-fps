import { Color } from 'three'

// Values above 1 push these past the bloom threshold so they glow.
export const CYAN = new Color('#22e6ff').multiplyScalar(3)
export const MAGENTA = new Color('#ff2bd6').multiplyScalar(3)
export const VIOLET = new Color('#7b5cff').multiplyScalar(2.5)
// Keep the brightest channel modest so bloom doesn't wash the hue out to white/yellow.
export const ORANGE = new Color('#ff6a00').multiplyScalar(1.6)
export const LIME = new Color('#4dff4d').multiplyScalar(1.6)
export const GOLD = new Color('#ffcc00').multiplyScalar(1.8)
export const RED = new Color('#ff3355').multiplyScalar(3)
export const WHITE_HOT = new Color(6, 6, 6)

/** Glow colour for the blaster strip at each combo multiplier (index = multiplier). */
export const COMBO_COLORS = [CYAN, CYAN, new Color('#3dff9a').multiplyScalar(3), ORANGE, MAGENTA, GOLD]
