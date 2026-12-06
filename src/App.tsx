import { Suspense } from 'react'
import { Canvas } from '@react-three/fiber'
import { KeyboardControls, PointerLockControls } from '@react-three/drei'
import { Physics } from '@react-three/rapier'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import { Arena } from './game/Arena'
import { Player, type Controls } from './game/Player'
import { Drones } from './game/Drones'
import { DefenseArena } from './game/defense/DefenseArena'
import { DefenseDrones } from './game/defense/DefenseDrones'
import { Deployables } from './game/defense/Deployables'
import { DefenseKeys } from './game/defense/DefenseKeys'
import { GauntletLevel } from './game/gauntlet/GauntletLevel'
import { GauntletDrones } from './game/gauntlet/GauntletDrones'
import { GauntletDirector } from './game/gauntlet/GauntletDirector'
import { levelById } from './game/gauntlet/levels'
import { Blaster } from './game/Blaster'
import { RoundTimer } from './game/RoundTimer'
import { Projectiles } from './game/Projectiles'
import { DevHooks } from './game/DevHooks'
import { Hud } from './game/Hud'
import { useGame } from './game/store'
import { isTouch } from './game/input'
import { TouchLook } from './game/TouchLook'
import { useEffect } from 'react'

const keyMap: { name: Controls; keys: string[] }[] = [
  { name: 'forward', keys: ['KeyW', 'ArrowUp'] },
  { name: 'backward', keys: ['KeyS', 'ArrowDown'] },
  { name: 'left', keys: ['KeyA', 'ArrowLeft'] },
  { name: 'right', keys: ['KeyD', 'ArrowRight'] },
  { name: 'jump', keys: ['Space'] },
]

export default function App() {
  const phase = useGame((s) => s.phase)
  const mode = useGame((s) => s.mode)
  const pause = useGame((s) => s.pause)
  const resume = useGame((s) => s.resume)
  const level = levelById(useGame((s) => s.levelId))

  // Pause when the tab/app is backgrounded (pointer lock covers this on desktop).
  useEffect(() => {
    const onHide = () => document.hidden && pause()
    document.addEventListener('visibilitychange', onHide)
    // Also pause if a phone is turned to portrait mid-round (the "rotate" screen covers the game).
    const portrait = window.matchMedia('(pointer: coarse) and (orientation: portrait)')
    const onRotate = () => portrait.matches && pause()
    portrait.addEventListener('change', onRotate)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      portrait.removeEventListener('change', onRotate)
    }
  }, [pause])

  return (
    <KeyboardControls map={keyMap}>
      <Canvas camera={{ fov: 75, near: 0.05, far: 150 }} dpr={[1, isTouch ? 1.5 : 2]}>
        <color attach="background" args={['#05040c']} />
        <fog attach="fog" args={['#05040c', 25, 85]} />
        <ambientLight intensity={0.35} />
        <hemisphereLight args={['#6a5cff', '#05040c', 0.6]} />
        <pointLight position={[0, 7, 0]} intensity={70} color="#7b5cff" />
        <pointLight position={[-22, 5, -20]} intensity={50} color="#22e6ff" />
        <pointLight position={[22, 5, -20]} intensity={50} color="#ff2bd6" />
        <pointLight position={[-22, 5, 20]} intensity={50} color="#ff2bd6" />
        <pointLight position={[22, 5, 20]} intensity={50} color="#22e6ff" />
        <pointLight position={[0, 5, 29]} intensity={30} color="#22e6ff" />

        <Suspense fallback={null}>
          {/* Remount the physics world per mode so the player spawns into the right level. */}
          <Physics key={mode === 'gauntlet' ? `${mode}:${level.id}` : mode} paused={phase !== 'playing'}>
            {mode === 'arena' ? <Arena /> : mode === 'defense' ? <DefenseArena /> : <GauntletLevel level={level} />}
            <Player />
          </Physics>
          {mode === 'arena' ? (
            <Drones />
          ) : mode === 'gauntlet' ? (
            <>
              <GauntletDrones level={level} />
              <GauntletDirector level={level} />
            </>
          ) : (
            <>
              <DefenseDrones />
              <Deployables />
            </>
          )}
          <Blaster />
          <Projectiles />
          {import.meta.env.DEV && <DevHooks />}
          <RoundTimer />
        </Suspense>

        {isTouch && <TouchLook />}

        {/* Locking is started from HUD buttons; the selector just stops drei auto-locking on any click. */}
        <PointerLockControls selector="#no-auto-lock" onLock={resume} onUnlock={pause} />

        <EffectComposer>
          <Bloom mipmapBlur luminanceThreshold={1} intensity={1.1} />
        </EffectComposer>
      </Canvas>
      <Hud />
      {mode === 'defense' && <DefenseKeys />}
    </KeyboardControls>
  )
}
