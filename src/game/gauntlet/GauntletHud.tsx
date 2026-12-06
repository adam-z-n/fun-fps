import { useEffect, useRef } from 'react'
import { useGame } from '../store'
import { world } from '../world'
import { CELL } from './level'
import { gx } from './state'
import { levelById } from './levels'
import { formatTime } from '../scores'


/** In-run Gauntlet HUD: par clock, shields, lockdown counter and the minimap. */
export function GauntletHud() {
  const elapsed = useGame((s) => s.elapsed)
  const shields = useGame((s) => s.shields)
  const lockLeft = useGame((s) => s.lockLeft)
  const levelId = useGame((s) => s.levelId)
  const boss = useGame((s) => s.boss)
  const par = levelById(levelId).par
  const over = elapsed > par

  return (
    <>
      <div className="run-bar">
        <span className={over ? 'over' : ''}>
          <label>Par</label> {formatTime(par)}
        </span>
        <span className="shields">
          <label>Shield</label>
          {[0, 1].map((i) => (
            <i key={i} className={i < shields ? 'on' : ''} />
          ))}
        </span>
      </div>
      {lockLeft > 0 && (
        <div className="lockdown">
          <b>LOCKDOWN</b> {boss && lockLeft === 1 ? 'Take down the boss' : `${lockLeft} drone${lockLeft === 1 ? '' : 's'} left`}
        </div>
      )}
      <Minimap />
    </>
  )
}

const PX = 5 // canvas pixels per tile

/** Fog-of-war minimap: tiles you've been near, doors, pickups, exit and you. Redrawn ~10×/s. */
function Minimap() {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const draw = () => {
      const c = canvas.current
      const ctx = c?.getContext('2d')
      if (!c || !ctx) return
      const L = gx.level
      if (c.width !== L.w * PX) {
        c.width = L.w * PX
        c.height = L.h * PX
      }
      ctx.clearRect(0, 0, c.width, c.height)
      for (let y = 0; y < L.h; y++)
        for (let x = 0; x < L.w; x++) {
          if (!gx.seen[y * L.w + x]) continue
          const ch = L.rows[y][x]
          if (ch === '#') ctx.fillStyle = 'rgba(123,92,255,0.75)'
          else {
            const r = L.region[y * L.w + x]
            ctx.fillStyle = r >= 0 && L.roomOfRegion[r] >= 0 ? 'rgba(255,43,214,0.18)' : 'rgba(34,230,255,0.10)'
          }
          ctx.fillRect(x * PX, y * PX, PX, PX)
        }
      for (const d of L.doors) {
        if (!gx.seen[d.ty * L.w + d.tx]) continue
        ctx.fillStyle = gx.doorShut[d.id] ? '#ff2bd6' : gx.roomCleared[d.room] ? '#4dff4d' : '#22e6ff'
        ctx.fillRect(d.tx * PX + 1, d.ty * PX + 1, PX - 2, PX - 2)
      }
      for (const e of L.entities) {
        if (!gx.seen[e.ty * L.w + e.tx] || !gx.live[e.id]) continue
        if (e.kind === 'shield') ctx.fillStyle = '#22e6ff'
        else if (e.kind === 'checkpoint') ctx.fillStyle = 'rgba(34,230,255,0.6)'
        else continue
        ctx.fillRect(e.tx * PX + 1.5, e.ty * PX + 1.5, PX - 3, PX - 3)
      }
      // The exit beacon is visible from anywhere once you've seen it.
      if (gx.seen[L.exit.ty * L.w + L.exit.tx]) {
        ctx.fillStyle = '#ffd23f'
        ctx.fillRect(L.exit.tx * PX, L.exit.ty * PX, PX, PX)
      }
      // You: an arrow pointing where you look.
      const px = (world.playerEye.x / CELL + L.w / 2) * PX
      const py = (world.playerEye.z / CELL + L.h / 2) * PX
      const a = Math.atan2(world.lookDir.x, -world.lookDir.z)
      ctx.save()
      ctx.translate(px, py)
      ctx.rotate(a)
      ctx.fillStyle = '#fff'
      ctx.beginPath()
      ctx.moveTo(0, -5)
      ctx.lineTo(3.5, 4)
      ctx.lineTo(-3.5, 4)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }
    const id = setInterval(draw, 100)
    draw()
    return () => clearInterval(id)
  }, [])

  return <canvas ref={canvas} className="minimap" />
}
