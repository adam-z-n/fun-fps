# Neon Tag

A non-violent, laser-tag-themed first-person web game built with React Three Fiber.
Tag hovering training drones with a light blaster before the 60-second round ends.

- **Scouts** (magenta, 100) blink and lob slow light orbs. Getting tagged costs 50 points and briefly recharges your blaster.
- **Runners** (green, 150) zip along low lanes behind cover.
- **Gold** (300) appears now and then and leaves after 7 seconds.
- Consecutive tags build a combo (up to x5). A miss resets it.
- Final score = points + accuracy bonus (up to +50% at 100% accuracy). The top 10 are kept on the device.

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build in dist/
```

## Deploy

Every push to the default branch builds the game and publishes it to GitHub Pages
(`.github/workflows/deploy.yml`). One-time setup: repo **Settings → Pages → Source: GitHub Actions**.
The site is at `https://<owner>.github.io/fun-fps/`.

Controls: **WASD** move · **mouse** aim · **click** fire (hold for rapid) · **Space** jump · **Esc** pause.

## Stack

- [three](https://threejs.org) + [@react-three/fiber](https://r3f.docs.pmnd.rs): rendering
- [@react-three/drei](https://drei.docs.pmnd.rs): pointer-lock look, keyboard input, grid, edges
- [@react-three/rapier](https://github.com/pmndrs/react-three-rapier): player physics and collisions
- [@react-three/postprocessing](https://github.com/pmndrs/react-postprocessing): bloom glow
- [zustand](https://zustand.docs.pmnd.rs): game state shared between the 3D scene and the HUD

## Layout

| File | What it does |
| --- | --- |
| `src/App.tsx` | Canvas, lights, physics world, bloom, HUD |
| `src/game/store.ts` | Phase, score, timer (zustand) and the drone hit registry |
| `src/game/Player.tsx` | Capsule body, WASD movement, jump, camera follow |
| `src/game/Blaster.tsx` | Raycast firing, beam and impact effects, viewmodel |
| `src/game/Drones.tsx` | Hovering target drones: tag, power down, respawn |
| `src/game/Arena.tsx` | Floor, walls and neon cover blocks |
| `src/game/RoundTimer.tsx` | Round countdown |
| `src/game/Hud.tsx` | Crosshair, score, combo, popups, menus |
| `src/game/Projectiles.tsx` | Drone light orbs and player-tagged logic |
| `src/game/scores.ts`, `ScoreTable.tsx` | Accuracy bonus, local high scores |
| `src/game/world.ts` | Per-frame shared state (player position, solids, game clock) |
| `src/game/BlasterModel.tsx` | Low-poly blaster built from primitives |
| `src/game/audio.ts` | Synthesized zap and tag sounds (Web Audio, no files) |

## Performance rule

Anything that changes every frame (positions, beams, drone animation) lives in refs and is
updated inside `useFrame`. Only slow-changing state (score, phase, whole seconds) goes in the
zustand store, so React re-renders stay rare.
