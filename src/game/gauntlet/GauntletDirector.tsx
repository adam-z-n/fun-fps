import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Vector3 } from 'three'
import { ROOM_BONUS, useGame } from '../store'
import { world } from '../world'
import { playGold } from '../audio'
import { activateBoss, resetBoss } from '../BossDrone'
import { tileAt, type Level } from './level'
import { gx, resetGauntlet } from './state'
import { hub } from './GauntletDrones'

const SEE = 2 // minimap reveal radius in tiles
const HUB_NODES = 6

/**
 * Gauntlet rules, run once per frame: lockdown rooms, checkpoints, pickups, the exit,
 * the run timer and the minimap's fog of war. Level-agnostic: works off the parsed Level.
 */
export function GauntletDirector({ level }: { level: Level }) {
  const st = useRef({ round: -1, lastElapsed: -1, lastLeft: -2, tile: -1, done: false, tmp: new Vector3() }).current

  useFrame(() => {
    const game = useGame.getState()
    if (st.round !== game.round) {
      st.round = game.round
      resetGauntlet(level)
      resetBoss(hub)
      st.lastElapsed = st.lastLeft = -2
      st.tile = -1
      st.done = false
      game.patchGauntlet({ levelId: level.id })
    }
    if (game.phase !== 'playing' || st.done) return
    const t = world.clock

    const elapsed = Math.floor(t)
    if (elapsed !== st.lastElapsed) {
      st.lastElapsed = elapsed
      game.patchGauntlet({ elapsed })
    }

    const [tx, ty] = tileAt(level, world.playerEye.x, world.playerEye.z)
    const tileIdx = ty * level.w + tx
    if (tileIdx !== st.tile && tx >= 0 && ty >= 0 && tx < level.w && ty < level.h) {
      st.tile = tileIdx
      for (let y = ty - SEE; y <= ty + SEE; y++)
        for (let x = tx - SEE; x <= tx + SEE; x++) if (x >= 0 && y >= 0 && x < level.w && y < level.h) gx.seen[y * level.w + x] = 1

      // Entering a lockdown room seals it (unless it was already cleared from the doorway).
      const region = level.region[tileIdx]
      const room = region >= 0 ? level.roomOfRegion[region] : -1
      if (room >= 0 && !gx.roomCleared[room] && gx.lockedRoom < 0) {
        const r = level.rooms[room]
        if (r.boss) {
          const e = level.entities.find((x) => x.kind === 'boss')!
          activateBoss(hub, 'Hub', HUB_NODES, st.tmp.set(e.x, 5, e.z))
        }
        if (enemiesLeft(level, room) > 0) {
          gx.lockedRoom = room
          for (const d of r.doors) gx.doorShut[d] = true
          game.popup(r.boss ? 'Boss lockdown!' : 'Lockdown!', 'tagged')
        } else clearRoom(level, room)
      }

      // Checkpoints and the exit trigger on the tile you step on.
      for (const e of level.entities) {
        if (e.kind !== 'checkpoint' || !gx.live[e.id] || e.tx !== tx || e.ty !== ty) continue
        gx.live[e.id] = false
        if (game.tagged === gx.taggedAtCheckpoint) game.cleanSection()
        else game.popup('Checkpoint', 'info')
        gx.taggedAtCheckpoint = game.tagged
      }
      if (tx === level.exit.tx && ty === level.exit.ty) {
        st.done = true
        playGold()
        game.end()
        if (document.pointerLockElement) document.exitPointerLock()
        return
      }
    }

    // Shields are picked up by walking through them.
    for (const e of level.entities) {
      if (e.kind !== 'shield' || !gx.live[e.id]) continue
      if (Math.hypot(e.x - world.playerEye.x, e.z - world.playerEye.z) < 1.4) {
        gx.live[e.id] = false
        game.addShield()
      }
    }

    // Lockdown progress.
    if (gx.lockedRoom >= 0) {
      const left = enemiesLeft(level, gx.lockedRoom)
      if (left !== st.lastLeft) {
        st.lastLeft = left
        game.patchGauntlet({ lockLeft: left })
      }
      if (left === 0) {
        clearRoom(level, gx.lockedRoom)
        gx.lockedRoom = -1
        st.lastLeft = -2
        game.patchGauntlet({ lockLeft: -1 })
        game.registerAssist(ROOM_BONUS)
        game.popup(`Room clear +${ROOM_BONUS}`, 'gold')
      }
    }
  })
  return null
}

function enemiesLeft(level: Level, room: number) {
  const r = level.rooms[room]
  let n = 0
  for (const id of r.enemies) if (level.entities[id].kind !== 'boss' && gx.live[id]) n++
  if (r.boss && hub.alive) n++
  return n
}

function clearRoom(level: Level, room: number) {
  gx.roomCleared[room] = true
  for (const d of level.rooms[room].doors) gx.doorShut[d] = false
}
