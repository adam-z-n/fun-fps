import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Raycaster, Vector3, type Mesh } from 'three'
import { MAGENTA } from './colors'
import { playOrb, playTagged } from './audio'
import { useGame } from './store'
import { world } from './world'

const POOL = 24
const LIFE = 5
const PLAYER_RADIUS = 0.5
const STUN = 0.9
const INVULN = 1.6

/** Light orbs fired by scout drones. Hitting the player "tags" them: points lost and a brief blaster recharge. */
export function Projectiles() {
  const meshes = useRef<(Mesh | null)[]>([])
  const orbs = useMemo(
    () => Array.from({ length: POOL }, () => ({ alive: false, pos: new Vector3(), dir: new Vector3(), age: 0 })),
    [],
  )
  const tmp = useMemo(() => ({ ray: new Raycaster(), feet: new Vector3(), closest: new Vector3() }), [])

  useEffect(() => {
    let next = 0
    world.spawnOrb = (from, dir) => {
      const o = orbs[next]
      next = (next + 1) % POOL
      o.alive = true
      o.age = 0
      o.pos.copy(from)
      o.dir.copy(dir).normalize()
      playOrb()
    }
    return () => {
      world.spawnOrb = () => {}
    }
  }, [orbs])

  useFrame((_, delta) => {
    const game = useGame.getState()
    if (game.phase === 'menu' || game.phase === 'over') for (const o of orbs) o.alive = false
    const playing = game.phase === 'playing'
    const dt = playing ? Math.min(delta, 0.1) : 0

    for (let i = 0; i < POOL; i++) {
      const o = orbs[i]
      const m = meshes.current[i]
      if (!m) continue
      if (o.alive && dt > 0) {
        const step = world.diff.orbSpeed * dt // slow enough to see and sidestep
        o.age += dt
        // Stop on cover.
        tmp.ray.set(o.pos, o.dir)
        tmp.ray.far = step
        if (o.age > LIFE || tmp.ray.intersectObjects(world.solids, false).length) {
          o.alive = false
        } else {
          o.pos.addScaledVector(o.dir, step)
          // Hit test against the player's body: a vertical segment from feet to eyes.
          tmp.feet.copy(world.playerEye).y -= 1.5
          const y = Math.min(world.playerEye.y, Math.max(tmp.feet.y, o.pos.y))
          tmp.closest.set(world.playerEye.x, y, world.playerEye.z)
          if (tmp.closest.distanceTo(o.pos) < PLAYER_RADIUS && world.clock >= world.invulnUntil) {
            o.alive = false
            world.invulnUntil = world.clock + INVULN
            if (world.shields > 0) {
              world.shields--
              game.shieldAbsorbed()
            } else {
              world.stunnedUntil = world.clock + STUN
              game.playerTagged()
              playTagged()
            }
          }
        }
      }
      m.visible = o.alive
      if (o.alive) {
        m.position.copy(o.pos)
        m.scale.setScalar(1 + Math.sin(o.age * 30) * 0.15)
      }
    }
  })

  return (
    <>
      {orbs.map((_, i) => (
        <mesh key={i} ref={(m) => void (meshes.current[i] = m)} visible={false}>
          <sphereGeometry args={[0.16, 12, 12]} />
          <meshBasicMaterial color={MAGENTA} toneMapped={false} />
        </mesh>
      ))}
    </>
  )
}
