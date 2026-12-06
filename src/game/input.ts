// Shared, mutable touch input. Written by the on-screen controls, read in useFrame.
// Plain object (not React state) because it changes many times per second.
export const isTouch =
  typeof window !== 'undefined' &&
  (window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window)

export const touch = {
  /** Joystick: x = strafe right, y = forward. Each in -1..1. */
  move: { x: 0, y: 0 },
  /** Look drag accumulated since last frame, in CSS pixels. */
  look: { dx: 0, dy: 0 },
  fire: false,
  jump: false,
}

export function resetTouch() {
  touch.move.x = touch.move.y = 0
  touch.look.dx = touch.look.dy = 0
  touch.fire = touch.jump = false
}
