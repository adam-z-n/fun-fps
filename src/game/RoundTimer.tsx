import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { ROUND_SECONDS, useGame } from './store'
import { world } from './world'

/** Advances the game clock and counts down the round; only pushes whole seconds to the store. */
export function RoundTimer() {
  const st = useRef({ round: -1 }).current

  useFrame((_, delta) => {
    const game = useGame.getState()
    if (game.round !== st.round) {
      st.round = game.round
      world.clock = 0
      world.stunnedUntil = world.invulnUntil = 0
    }
    if (game.phase !== 'playing') return

    world.clock += Math.min(delta, 0.1)
    if (game.mode !== 'arena') return // Core Defense has no countdown
    const left = Math.max(0, Math.ceil(ROUND_SECONDS - world.clock))
    if (left !== game.timeLeft) game.setTimeLeft(left)
    if (left === 0) {
      game.end()
      if (document.pointerLockElement) document.exitPointerLock()
    }
  })
  return null
}
