import { useEffect, useMemo, useRef } from 'react'
import { createPortal, useFrame, useThree } from '@react-three/fiber'
import { Group, Mesh, MeshBasicMaterial, Raycaster, Vector2, Vector3, type Object3D } from 'three'
import { COMBO_COLORS, CYAN, RED } from './colors'
import { playTag, playGold, playZap } from './audio'
import { multiplierFor, targetHandlers, useGame } from './store'
import { touch } from './input'
import { world } from './world'
import { BlasterModel, MUZZLE } from './BlasterModel'

const FIRE_COOLDOWN = 0.16
const RANGE = 80
const POOL = 8
const CENTER = new Vector2(0, 0)
const MUZZLE_V = new Vector3(...MUZZLE)

/** Walk up from a hit object to find whether it's a drone or a solid surface. */
function classify(o: Object3D | null): { targetId?: number } | null {
  while (o) {
    if (o.userData.playerPass) return null // light barriers let your own shots through
    if (o.userData.targetId !== undefined) return { targetId: o.userData.targetId }
    if (o.userData.solid) return {}
    o = o.parent
  }
  return null
}

export function Blaster() {
  const camera = useThree((s) => s.camera)
  const scene = useThree((s) => s.scene)
  const gun = useRef<Group>(null)
  const strip = useRef<MeshBasicMaterial | null>(null)
  const beams = useRef<(Mesh | null)[]>([])
  const sparks = useRef<(Mesh | null)[]>([])
  const st = useMemo(
    () => ({ trigger: false, cooldown: 0, recoil: 0, kick: 0, bob: 0, bobAmp: 0, next: 0, life: new Float32Array(POOL), lastEye: new Vector3() }),
    [],
  )
  // The gun is parented to the camera so it moves in lockstep with the view (no one-frame lag).
  useEffect(() => {
    scene.add(camera)
    return () => void scene.remove(camera)
  }, [scene, camera])
  const raycaster = useMemo(() => new Raycaster(), [])
  const tmp = useMemo(() => ({ end: new Vector3(), start: new Vector3() }), [])

  useEffect(() => {
    const down = (e: MouseEvent) => {
      if (e.button === 0 && document.pointerLockElement) st.trigger = true
    }
    const up = (e: MouseEvent) => {
      if (e.button === 0) st.trigger = false
    }
    window.addEventListener('mousedown', down)
    window.addEventListener('mouseup', up)
    return () => {
      window.removeEventListener('mousedown', down)
      window.removeEventListener('mouseup', up)
    }
  }, [st])

  function fire() {
    const game = useGame.getState()
    raycaster.setFromCamera(CENTER, camera)
    raycaster.far = RANGE

    let targetId: number | undefined
    let found = false
    for (const hit of raycaster.intersectObjects(scene.children, true)) {
      const c = classify(hit.object)
      if (!c) continue // grid lines, beams, the gun itself, etc.
      tmp.end.copy(hit.point)
      targetId = c.targetId
      found = true
      break
    }
    if (!found) raycaster.ray.at(RANGE, tmp.end)

    game.registerShot()
    playZap()
    const tag = targetId !== undefined ? targetHandlers.get(targetId)?.() : null
    if (tag) {
      const mult = game.registerHit(tag.points, tag.kind)
      if (tag.kind === 'gold') playGold()
      else playTag(mult)
    } else {
      game.registerMiss()
    }

    // Draw the beam from the muzzle to the impact point.
    const i = st.next
    st.next = (st.next + 1) % POOL
    const beam = beams.current[i]
    const spark = sparks.current[i]
    if (beam && spark && gun.current) {
      gun.current.updateWorldMatrix(true, false)
      gun.current.localToWorld(tmp.start.copy(MUZZLE_V))
      beam.position.lerpVectors(tmp.start, tmp.end, 0.5)
      beam.lookAt(tmp.end)
      beam.scale.set(1, 1, tmp.start.distanceTo(tmp.end))
      spark.position.copy(tmp.end)
      st.life[i] = 1
    }
    st.kick = 1
  }

  useFrame((_, delta) => {
    const g = gun.current
    if (!g) return

    // Recoil eases in fast and settles back smoothly instead of snapping.
    const dt = Math.min(delta, 0.05)
    st.kick = Math.max(0, st.kick - dt * 9)
    st.recoil += (st.kick - st.recoil) * (1 - Math.exp(-dt * 40))
    // Gentle walk bob that fades in and out with movement speed.
    const speed = st.lastEye.distanceTo(world.playerEye) / Math.max(delta, 1e-3)
    st.lastEye.copy(world.playerEye)
    const moving = Math.min(1, speed > 20 ? 0 : speed / 7) // ignore teleports/respawns
    st.bobAmp += (moving - st.bobAmp) * (1 - Math.exp(-dt * 8))
    st.bob += dt * 9 * st.bobAmp
    // Local offset in camera space: lower-right of the view.
    g.position.set(0.2 + Math.sin(st.bob) * 0.006 * st.bobAmp, -0.17 - Math.abs(Math.cos(st.bob)) * 0.008 * st.bobAmp, -0.4 + st.recoil * 0.04)
    g.rotation.set(st.recoil * 0.07, 0, 0)

    // Strip colour: red while recharging after being tagged, else the combo colour.
    const stunned = world.clock < world.stunnedUntil
    if (strip.current) {
      strip.current.color.copy(stunned ? RED : COMBO_COLORS[multiplierFor(useGame.getState().combo)])
    }

    const playing = useGame.getState().phase === 'playing'
    st.cooldown -= delta
    if (playing && !stunned && (st.trigger || touch.fire) && st.cooldown <= 0) {
      st.cooldown = world.clock < world.overchargeUntil ? FIRE_COOLDOWN / 2 : FIRE_COOLDOWN
      fire()
    }

    for (let i = 0; i < POOL; i++) {
      st.life[i] = Math.max(0, st.life[i] - delta * 5)
      const beam = beams.current[i]
      const spark = sparks.current[i]
      if (!beam || !spark) continue
      beam.visible = spark.visible = st.life[i] > 0
      ;(beam.material as MeshBasicMaterial).opacity = st.life[i]
      ;(spark.material as MeshBasicMaterial).opacity = st.life[i]
      spark.scale.setScalar(0.5 + (1 - st.life[i]) * 1.5)
    }
  })

  return (
    <>
      {createPortal(
        <group ref={gun} scale={0.55}>
          <BlasterModel strip={(m) => void (strip.current = m)} />
        </group>,
        camera,
      )}

      {Array.from({ length: POOL }, (_, i) => (
        <group key={i}>
          <mesh ref={(m) => void (beams.current[i] = m)} visible={false}>
            <boxGeometry args={[0.025, 0.025, 1]} />
            <meshBasicMaterial color={CYAN} toneMapped={false} transparent depthWrite={false} />
          </mesh>
          <mesh ref={(m) => void (sparks.current[i] = m)} visible={false}>
            <sphereGeometry args={[0.12, 12, 12]} />
            <meshBasicMaterial color={CYAN} toneMapped={false} transparent depthWrite={false} />
          </mesh>
        </group>
      ))}
    </>
  )
}
