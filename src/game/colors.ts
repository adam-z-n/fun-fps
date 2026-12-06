import { Color } from 'three'

// Values above 1 push these past the bloom threshold so they glow.
export const CYAN = new Color('#22e6ff').multiplyScalar(3)
export const MAGENTA = new Color('#ff2bd6').multiplyScalar(3)
export const VIOLET = new Color('#7b5cff').multiplyScalar(2.5)
export const WHITE_HOT = new Color(6, 6, 6)
