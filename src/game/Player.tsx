import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useKeyboardControls } from '@react-three/drei'
import { CapsuleCollider, RigidBody, useRapier, type RapierRigidBody } from '@react-three/rapier'
import { Vector3 } from 'three'
import { useGame } from './store'
import { touch } from './input'
import { world as game } from './world'
import { MODES } from './modes'

export type Controls = 'forward' | 'backward' | 'left' | 'right' | 'jump'

const SPEED = 7
const JUMP = 5.5
const EYE_HEIGHT = 0.6
const UP = new Vector3(0, 1, 0)

export function Player() {
  // Initial spawn for the mode this physics world was mounted for (App remounts per mode).
  const spawn = MODES[useGame.getState().mode].spawn
  const body = useRef<RapierRigidBody>(null)
  const [, getKeys] = useKeyboardControls<Controls>()
  const camera = useThree((s) => s.camera)
  const { rapier, world } = useRapier()

  // Scratch vectors reused each frame to avoid garbage.
  const v = useRef({ fwd: new Vector3(), side: new Vector3(), dir: new Vector3() }).current

  // Back to spawn, facing into the arena, at the start of every round.
  useEffect(
    () =>
      useGame.subscribe((s, prev) => {
        if (s.round !== prev.round && body.current) {
          const sp = MODES[s.mode].spawn
          body.current.setTranslation({ x: sp.x, y: sp.y, z: sp.z }, true)
          body.current.setLinvel({ x: 0, y: 0, z: 0 }, true)
          camera.rotation.set(0, sp.yaw, 0, 'YXZ')
        }
      }),
    [camera],
  )

  useEffect(() => {
    game.teleport = (x, y, z) => {
      body.current?.setTranslation({ x, y, z }, true)
      body.current?.setLinvel({ x: 0, y: 0, z: 0 }, true)
    }
  }, [])

  useFrame(() => {
    const b = body.current
    if (!b) return
    const playing = useGame.getState().phase === 'playing'
    const { forward, backward, left, right, jump } = getKeys()

    camera.getWorldDirection(v.fwd)
    v.fwd.y = 0
    v.fwd.normalize()
    v.side.crossVectors(v.fwd, UP)
    v.dir
      .set(0, 0, 0)
      .addScaledVector(v.fwd, Number(forward) - Number(backward) + touch.move.y)
      .addScaledVector(v.side, Number(right) - Number(left) + touch.move.x)
    // Clamp to full speed but keep analog joystick values (half push = half speed).
    const len = v.dir.length()
    if (len > 0) v.dir.multiplyScalar(SPEED / Math.max(1, len))
    if (!playing) v.dir.set(0, 0, 0)

    const vel = b.linvel()
    let vy = vel.y
    if (playing && (jump || touch.jump)) {
      // Grounded if a short ray down from the capsule centre hits something.
      const t = b.translation()
      const ray = new rapier.Ray(t, { x: 0, y: -1, z: 0 })
      const hit = world.castRay(ray, 0.95, true, undefined, undefined, undefined, b)
      if (hit && vy <= 0.5) vy = JUMP
    }
    b.setLinvel({ x: v.dir.x, y: vy, z: v.dir.z }, true)

    const t = b.translation()
    camera.position.set(t.x, t.y + EYE_HEIGHT, t.z)
    game.playerEye.copy(camera.position)
    game.lookDir.copy(v.fwd)
  })

  return (
    <RigidBody
      ref={body}
      colliders={false}
      position={[spawn.x, spawn.y, spawn.z]}
      enabledRotations={[false, false, false]}
      friction={0}
      canSleep={false}
    >
      {/* half-height 0.5 + radius 0.4 → 1.8 units tall */}
      <CapsuleCollider args={[0.5, 0.4]} />
    </RigidBody>
  )
}
