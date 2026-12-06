# Neon Tag

A non-violent, laser-tag-themed first-person web game built with React Three Fiber,
with three modes and four difficulty levels (Easy to Insane).

### Arena

Tag hovering training drones with a light blaster before the 60-second round ends.

- **Scouts** (magenta, 100) blink and lob slow light orbs. Getting tagged costs 50 points and briefly recharges your blaster.
- **Runners** (green, 150) zip along low lanes behind cover.
- **Gold** (300) appears now and then and leaves after 7 seconds.
- Consecutive tags build a combo (up to x5). A miss resets it.
- Final score = points + accuracy bonus (up to +50% at 100% accuracy). The top 10 for each mode and difficulty are kept on the device.

### Core Defense

Drones pour in from four gates in waves and drain the core's light once they latch on. The game ends when the core runs out.

- **Chargers** (100) fly straight at the core, **shielders** (200) need two tags, **swarms** (50) come in fours, and **scouts** (150) circle and shoot at you.
- Clearing a wave earns a wave bonus. Then a 15-second build phase lets you spend energy: **light barrier** (tags drones that fly through it; your own shots pass through), **tag pylon** (auto-tags nearby drones), **overcharge** (double fire rate), **core repair**.
- **Core pulse** (Q / PULSE button): once per wave, it clears every drone near the core.
- Upgrades unlock one per wave: overcharge after wave 1, repair after 2, pylon after 3, barrier after 4.
- **Boss waves** every 5th wave: the **Carrier** orbits high above the core dropping swarm packs. Its armoured body blocks shots; tag the weak spots on its spinning ring.
- Desktop: **1–4** buy, **Enter** starts the next wave early.

### Gauntlet

Fight through a maze to the gold exit beacon, against the clock.

- **Turrets** (150) are fixed and fire on sight, **runners** (150) patrol, **gold** (300) hides in side alcoves.
- Pink-floored **lockdown rooms** seal their doors when you step in and open them when every drone inside is tagged (+300). The last room holds the **Hub** boss.
- **Shields** absorb one hit. **Checkpoints** give +200 if you weren't tagged since the last one.
- Score = points + accuracy bonus + 20 per second under par + clean bonuses. Stars for finishing, beating par, and being tagged at most twice.
- Levels are plain text grids (`src/game/gauntlet/levels.ts`, legend in `level.ts`). The parser works out rooms, doors, patrols, the start facing and par, so a generator only has to output the same grid.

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
| `src/game/modes.ts`, `difficulty.ts` | Mode and difficulty definitions |
| `src/game/defense/` | Core Defense: level, wave director and drones, deployables, HUD, shop config |
| `src/game/BossDrone.tsx` | Shared boss: armoured body, spinning weak-spot ring (Carrier, Hub) |
| `src/game/gauntlet/` | Gauntlet: level format and parser, maze geometry and doors, drones, director, HUD and minimap |
| `src/game/audio.ts` | Synthesized zap and tag sounds (Web Audio, no files) |

## Performance rule

Anything that changes every frame (positions, beams, drone animation) lives in refs and is
updated inside `useFrame`. Only slow-changing state (score, phase, whole seconds) goes in the
zustand store, so React re-renders stay rare.
