import { useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { touch } from './input'
import { useGame } from './store'

const STICK_RADIUS = 55

type Stick = { id: number; ox: number; oy: number; kx: number; ky: number }

/**
 * On-screen controls for phones and tablets:
 * left half = floating joystick, right half = drag to aim,
 * FIRE button (also aims while held), JUMP button, pause.
 */
export function TouchControls() {
  const pause = useGame((s) => s.pause)
  const [stick, setStick] = useState<Stick | null>(null)
  const last = useRef(new Map<number, { x: number; y: number }>())

  // ---- joystick (left zone) ----
  const stickDown = (e: RPointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    setStick({ id: e.pointerId, ox: e.clientX, oy: e.clientY, kx: 0, ky: 0 })
  }
  const stickMove = (e: RPointerEvent) => {
    if (!stick || e.pointerId !== stick.id) return
    let kx = e.clientX - stick.ox
    let ky = e.clientY - stick.oy
    const len = Math.hypot(kx, ky)
    if (len > STICK_RADIUS) {
      kx = (kx / len) * STICK_RADIUS
      ky = (ky / len) * STICK_RADIUS
    }
    touch.move.x = kx / STICK_RADIUS
    touch.move.y = -ky / STICK_RADIUS
    setStick({ ...stick, kx, ky })
  }
  const stickUp = (e: RPointerEvent) => {
    if (stick && e.pointerId !== stick.id) return
    touch.move.x = touch.move.y = 0
    setStick(null)
  }

  // ---- look drag (right zone and the fire button) ----
  const lookDown = (e: RPointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    last.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }
  const lookMove = (e: RPointerEvent) => {
    const p = last.current.get(e.pointerId)
    if (!p) return
    touch.look.dx += e.clientX - p.x
    touch.look.dy += e.clientY - p.y
    p.x = e.clientX
    p.y = e.clientY
  }
  const lookUp = (e: RPointerEvent) => {
    last.current.delete(e.pointerId)
  }

  return (
    <div className="touch">
      <div
        className="zone left"
        onPointerDown={stickDown}
        onPointerMove={stickMove}
        onPointerUp={stickUp}
        onPointerCancel={stickUp}
      >
        {stick && (
          <div className="stick" style={{ left: stick.ox, top: stick.oy }}>
            <div className="knob" style={{ transform: `translate(${stick.kx}px, ${stick.ky}px)` }} />
          </div>
        )}
        {!stick && <div className="hint">Move</div>}
      </div>

      <div
        className="zone right"
        onPointerDown={lookDown}
        onPointerMove={lookMove}
        onPointerUp={lookUp}
        onPointerCancel={lookUp}
      >
        <div className="hint">Drag to aim</div>
      </div>

      <button
        className="tbtn fire"
        onPointerDown={(e) => {
          touch.fire = true
          lookDown(e)
        }}
        onPointerMove={lookMove}
        onPointerUp={(e) => {
          touch.fire = false
          lookUp(e)
        }}
        onPointerCancel={(e) => {
          touch.fire = false
          lookUp(e)
        }}
      >
        FIRE
      </button>
      <button
        className="tbtn jump"
        onPointerDown={() => (touch.jump = true)}
        onPointerUp={() => (touch.jump = false)}
        onPointerCancel={() => (touch.jump = false)}
      >
        JUMP
      </button>
      <button className="tbtn pause" onClick={pause} aria-label="Pause">
        ❚❚
      </button>
    </div>
  )
}
