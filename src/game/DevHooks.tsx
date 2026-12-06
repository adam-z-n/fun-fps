import { useThree } from '@react-three/fiber'
import { targetHandlers, useGame } from './store'
import { world } from './world'
import { touch } from './input'

/** Dev-only: exposes game internals on window for scripted playtests. Not included in production builds. */
export function DevHooks() {
  const three = useThree()
  Object.assign(window, { __game: useGame, __world: world, __three: three, __targets: targetHandlers, __touch: touch })
  return null
}
