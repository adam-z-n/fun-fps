import { useEffect } from 'react'
import { useGame } from '../store'
import { SHOP } from './config'

/** Desktop keys for Core Defense: 1-4 buy upgrades, Enter starts the next wave early, Q fires the core pulse. */
export function DefenseKeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const g = useGame.getState()
      if (g.phase !== 'playing' || g.mode !== 'defense') return
      const item = SHOP.find((i) => i.key === e.key)
      if (item) g.buy(item.id)
      else if (e.key === 'Enter' && g.waveState === 'build') g.patchDefense({ skipBuild: true })
      else if (e.code === 'KeyQ') g.firePulse()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return null
}
