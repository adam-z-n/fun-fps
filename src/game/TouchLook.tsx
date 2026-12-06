import { useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Euler } from 'three'
import { touch } from './input'

const SENSITIVITY = 0.005 // radians per pixel dragged
const MAX_PITCH = Math.PI / 2 - 0.05

/** Applies on-screen drag deltas to the camera, mirroring what pointer-lock does for a mouse. */
export function TouchLook() {
  const camera = useThree((s) => s.camera)
  const euler = useMemo(() => new Euler(0, 0, 0, 'YXZ'), [])

  useFrame(() => {
    const { dx, dy } = touch.look
    if (!dx && !dy) return
    touch.look.dx = touch.look.dy = 0
    euler.setFromQuaternion(camera.quaternion)
    euler.y -= dx * SENSITIVITY
    euler.x = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, euler.x - dy * SENSITIVITY))
    camera.quaternion.setFromEuler(euler)
  })
  return null
}
