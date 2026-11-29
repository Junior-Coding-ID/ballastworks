# BALLASTWORKS — Coastal Counterweight & Contraption Sandbox

[![make.fun competition](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![make.fun rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/junior-coding-id/ballastworks/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![make.fun reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/junior-coding-id/ballastworks/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

An original physics sandbox game for the [make.fun bounty "Make the best physics sandbox game"](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300). You are the head engineer of a 19th-century coastal shipyard: build trebuchets, pontoon bridges, steam vehicles and demolition cranes from cedar, iron, rope, springs, 2.5-tonne ballast, brass wheels, steam thrusters, release latches and blasting kegs — then test them against gravity, the tide and gunpowder.

## Play

Open `game/index.html` in a desktop browser (no network, no build step). Pick a part in the bottom toolbar, drag to lay beams on the 24 px grid, click to drop ballast, wheels, thrusters and kegs, link parts with cables and springs, then press **SIMULATE** (Space) to run the physics. In SIMULATE mode you can grab parts live with the mouse, drive wheels with **A/D**, fire thrusters with **W**, release latches with **Space**, detonate kegs with **F**, slow-mo with **Tab**, step one frame with **.**, and return to build with **R**. Right-click or **Delete** removes a part; **Ctrl+Z** undoes.

## Contracts (goals beyond free play)

1. **01 Ballast Fling** — fling the cargo crate over the sea-stack onto the Floating Beacon Barge. Par 1,350 Cr / 12.0 s.
2. **02 Tidal Pontoon** — carry the ore cart across the tidal channel to the East Dock on a floating cedar pontoon. Par 1,250 Cr / 15.0 s.
3. **03 Cliff Vault** — jump the 336 px gorge in a steam vehicle and stop whole on the Mine Depot. Par 1,550 Cr / 12.0 s.
4. **04 Kiln Topple** — topple ≥ 85% of the 4-tier brick chimney below the Demolition Line. Par 1,300 Cr / 12.0 s.
5. **05 Open Cove** — free play with every preset, Live Grab Hand, gravity and tide controls.

Score = 1000 + (Par − Spent) × 2 + Integrity × 5 + (ParTime − t) × 30. Stars: goal, integrity ≥ 85% or t ≤ 10 s, spent ≤ par.

## Physics

- Matter.js 0.20.0, vendored as `game/vendor/matter.min.js` (MIT), 2 substeps per 60 Hz tick, gravity scale 0.0008, velocity clamps against tunneling.
- Rivet graph: parts sharing a 24 px node are pinned; stress is calibrated in pixels (28 N/px) and a beam splits in half when it holds ≥ 100% for 2 substeps after a 12-tick grace period. Overload glows amber (>65%) then red (>85%) with cracks.
- Pure Archimedes buoyancy (water density 0.0024): cedar floats at 58% submersion; all metals and the 2.5T ballast sink.
- Blasting kegs throw a mass-calibrated radial velocity impulse (radius 165 px).

## Structure (10 ES modules, one job each)

- `game/src/config.js` — world, physics, water, stress constants + seeded RNG
- `game/src/materials.js` — the 9-part catalog, cost rule, specs
- `game/src/physics.js` — Matter world, blueprint compilation, substeps, grab hand
- `game/src/fracture.js` — stress evaluation, beam splitting, integrity
- `game/src/actuators.js` — wheel motors, steam thrusters, latches, kegs, procedural audio
- `game/src/buoyancy.js` — wave surface, Archimedes lift and water drag
- `game/src/blueprint.js` — grid/node snapping, parts, undo, failure markers
- `game/src/contracts.js` — 4 contracts + Open Cove, presets, goals, scoring
- `game/src/renderer.js` — procedural textures, VFX pool, 7-layer scene, HUD + toolbar
- `game/src/main.js` — app, input, modes, deterministic shots

Screenshots are deterministic renders of the game's own code (`?shot=1..4`, seeds 1029/2029/3029/4029, ticks 108/0/138/234); capture with `node scripts/capture-shots.mjs`.

## License

MIT — see `LICENSE`.
