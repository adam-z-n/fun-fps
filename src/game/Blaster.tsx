import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Group, Mesh, MeshBasicMaterial, Raycaster, Vector2, Vector3, type Object3D } from 'three'
import { CYAN } from './colors'
import { playTag, playZap } from './audio'
import { targetHandlers, useGame } from './store'
import { touch } from './input'

const FIRE_COOLDOWN = 0.14
const RANGE = 60
const POOL = 8
const CENTER = new Vector2(0, 0)
const MUZZLE = new Vector3(0, 0.035, -0.42)

/** Walk up from a hit object to find whether it's a drone or a solid surface. */
function classify(o: Object3D | null): { targetId?: number; solid: boolean } | null {
  while (o) {
    if (o.userData.targetId !== undefined) return { targetId: o.userData.targetId, solid: true }
    if (o.userData.solid) return { solid: true }
    o = o.parent
  }
  return null
}

export function Blaster() {
  const camera = useThree((s) => s.camera)
  const scene = useThree((s) => s.scene)
  const gun = useRef<Group>(null)
  const beams = useRef<(Mesh | null)[]>([])
  const sparks = useRef<(Mesh | null)[]>([])
  const life = useRef(new Float32Array(POOL)).current
  const st = useRef({ trigger: false, cooldown: 0, recoil: 0, next: 0 }).current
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
    if (targetId !== undefined && targetHandlers.get(targetId)?.()) {
      game.registerHit()
      playTag()
    }

    // Draw the beam from the muzzle to the impact point.
    const i = st.next
    st.next = (st.next + 1) % POOL
    const beam = beams.current[i]
    const spark = sparks.current[i]
    if (beam && spark && gun.current) {
      gun.current.updateMatrixWorld()
      gun.current.localToWorld(tmp.start.copy(MUZZLE))
      beam.position.lerpVectors(tmp.start, tmp.end, 0.5)
      beam.lookAt(tmp.end)
      beam.scale.set(1, 1, tmp.start.distanceTo(tmp.end))
      spark.position.copy(tmp.end)
      life[i] = 1
    }
    st.recoil = 1
  }

  useFrame((_, delta) => {
    const g = gun.current
    if (!g) return

    // Keep the blaster pinned to the lower-right of the view.
    st.recoil = Math.max(0, st.recoil - delta * 10)
    g.position.copy(camera.position)
    g.quaternion.copy(camera.quaternion)
    g.translateX(0.2)
    g.translateY(-0.17)
    g.translateZ(-0.42 + st.recoil * 0.05)
    g.rotateX(st.recoil * 0.08)

    const playing = useGame.getState().phase === 'playing'
    st.cooldown -= delta
    if (playing && (st.trigger || touch.fire) && st.cooldown <= 0) {
      st.cooldown = FIRE_COOLDOWN
      fire()
    }

    for (let i = 0; i < POOL; i++) {
      life[i] = Math.max(0, life[i] - delta * 5)
      const beam = beams.current[i]
      const spark = sparks.current[i]
      if (!beam || !spark) continue
      beam.visible = spark.visible = life[i] > 0
      ;(beam.material as MeshBasicMaterial).opacity = life[i]
      ;(spark.material as MeshBasicMaterial).opacity = life[i]
      spark.scale.setScalar(0.5 + (1 - life[i]) * 1.5)
    }
  })

  return (
    <>
      {/* The blaster: a chunky toy-like body with a glowing strip */}
      <group ref={gun} scale={0.55}>
        <mesh>
          <boxGeometry args={[0.1, 0.12, 0.5]} />
          <meshStandardMaterial color="#e8e8f5" roughness={0.4} />
        </mesh>
        <mesh position={[0, -0.1, 0.12]} rotation-x={0.3}>
          <boxGeometry args={[0.07, 0.16, 0.08]} />
          <meshStandardMaterial color="#2a2550" />
        </mesh>
        <mesh position={MUZZLE.toArray()} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.025, 0.035, 0.12, 12]} />
          <meshBasicMaterial color={CYAN} toneMapped={false} />
        </mesh>
        <mesh position={[0.051, 0.02, -0.02]}>
          <boxGeometry args={[0.005, 0.02, 0.36]} />
          <meshBasicMaterial color={CYAN} toneMapped={false} />
        </mesh>
      </group>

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
