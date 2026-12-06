import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { ROUND_SECONDS, useGame } from './store'

/** Counts down the round inside the render loop; only pushes whole seconds to the store. */
export function RoundTimer() {
  const st = useRef({ round: -1, elapsed: 0 }).current

  useFrame((_, delta) => {
    const game = useGame.getState()
    if (game.round !== st.round) {
      st.round = game.round
      st.elapsed = 0
    }
    if (game.phase !== 'playing') return

    st.elapsed += Math.min(delta, 0.1)
    const left = Math.max(0, Math.ceil(ROUND_SECONDS - st.elapsed))
    if (left !== game.timeLeft) game.setTimeLeft(left)
    if (left === 0) {
      game.end()
      if (document.pointerLockElement) document.exitPointerLock()
    }
  })
  return null
}
