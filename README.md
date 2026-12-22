# HELIOS RING: ZERO-G

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/dailg-g/helios-ring-gp/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/dailg-g/helios-ring-gp/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

Launch from fourth in the ivory and vermilion **#01 VALKYR**. Chase COBALT, MANTIS and NOVA around a gas giant, ride the banking and decide whether the green light bridge is worth the risk.

## 30-Second Judge Overview

1. **Three laps, four pilots.** The 816 m circuit climbs over itself twice, rolls through a 28° viewing turn and dives through the amber-lit corona tunnel. Take the checkered gate first to win.
2. **Time the release.** Start a drift while turning. Hold for cyan, amber or violet charge, then release for a progressively longer mini-turbo. Line up the next cyan pad before the burst ends.
3. **Choose the short line.** Follow the cyan arrows through the green arch. The 150 m bridge bypasses 186 m of main track and can save about four seconds. Stay between the low guide rails or lose speed on the tow back to the circuit.
4. **Counter a pass.** Rotating crystals favor Phase Shield up front and Overdrive Core or Ion Pulse in the chase. Watch for the red target ring and **ION LOCK**. A timely shield absorbs the pulse. An unprotected hit costs one spin.
5. **Read the race at speed.** Minimap colors identify the pilots. The numbers show current place, and the orange pointer shows your heading. In a tight pack, short lines connect the badges to the karts’ track positions. The finish board records each crossing, your best lap and drift bursts.
6. **Original geometry and sound.** WebGL2 draws the pilots, hover pods and truss bridges against a sky projected from the camera axes. The gas giant swings into view as the kart turns. Canvas 2D draws the instruments. Web Audio synthesizes the motor, charge, warnings and finish chord. Everything runs locally.
7. **Four real render freezes.** `1-launch-grid.jpg`, `2-items-drift.jpg`, `3-final-lap-sprint.jpg` and `4-finish-podium.jpg` use the live renderer at deterministic, staged race states. The game builds the scenes from geometry and state. It never loads the JPEGs.

## Four-Shot Story Arc

Each row pairs the intended capture with its reproducible query. Append the query to the local game URL. Press Enter to leave a freeze and start a fresh race.

| Frame | What to look for |
| --- | --- |
| ![Four pilots waiting behind the checkered line](screenshots/1-launch-grid.jpg) | **01 · Launch** — `?shot=grid&seed=1` puts VALKYR fourth. Three red lamps hold the grid at READY. All five turn cyan on GO. |
| ![Valkyr passing Cobalt behind Nova's shield](screenshots/2-items-drift.jpg) | **02 · Pass** — `?shot=drift&seed=1` catches a 270 km/h tier-two drift on the 28° bank. VALKYR takes second just as a pulse locks on. NOVA still leads under a shield. |
| ![Valkyr leading the field toward the elevated bridge](screenshots/3-final-lap-sprint.jpg) | **03 · Sprint** — `?shot=final&seed=1` puts VALKYR in front at 348 km/h under Overdrive. COBALT, MANTIS and NOVA follow in that order. The dotted map branch traces the bridge. |
| ![All four pilots at the Helios podium beside the timing board](screenshots/4-finish-podium.jpg) | **04 · Finish** — `?shot=finish&seed=1` places the first three finishers on the illuminated steps and NOVA alongside. Check the four times, best lap and drift bursts before selecting Play Again. |

## Zero-Clipping Engineering

1. **Local track frame.** A closed cubic spline is sampled by arc length. Its forward, lateral and up axes carry the kart and the banking together. The two main centerline crossings have about 22 m and 20 m of vertical separation. The light bridge uses its own distance table and maps both endpoints back to race progress.
2. **Hover clearance.** A 0.42 m minimum ride height, roll compensation and road probes along both sides of the kart protect the pods. Five soft contact shadows per kart follow the road triangles or podium top at a 0.015 m offset.
3. **Rail containment.** The main half-width is 10.5 m. The usable lane accounts for the rotated body and 0.35 m of rail clearance. Contact damps lateral speed and emits sparks. The bridge has a 4.6 m half-width, illuminated guide rails and automatic recovery at the edge.
4. **Kart separation.** Every 1/60 s step checks longitudinal and lateral gaps with a 0.30 m margin, then tests projected body extents in world space. This covers banked corners, spins and merging routes. A hit applies one smooth 360° turn and 1.8 s of invulnerability. At the ceremony, telemetry measures all six pairs at their parked positions.
5. **Track-mounted camera.** The chasing eye samples the route behind the player, follows 52% of lateral motion and sits at least 2.2 m above the deck. The camera adds distance on tight inside lines and limits pitch using the projected kart corners.

Inspect a read-only snapshot in the browser console with `window.__HELIOS_DEBUG__.getTelemetry()`. It exposes `phase`, `lap`, `place`, `speedKmh`, `item`, `minHoverClearance`, `minPairGap`, `maxWallOverflow`, `minCameraHeight`, `spinCount`, `raceTime` and `finished`. Distances are in meters and times in seconds. Sample throughout the run to check clearance ≥ 0.35, pair gap ≥ 0, wall overflow = 0 and camera height ≥ 2.2.

## Play locally

Use Node.js 22.18+ and a desktop browser with WebGL2. From the repository root, run

```sh
node serve.ts
```

Open [http://localhost:8080](http://localhost:8080). No install, build, account or network connection is required. Opening `game/index.html` directly with `file://` can give a blank screen because browsers restrict local ES module imports. The included server supplies the correct origin and MIME types.

Press Enter, then hold W through the countdown. Steer toward the inside of the first left bend and start a drift above 9 m/s. Ease off the steering key while keeping drift held to keep charging. Release over a clear lane. On the helix, move right to enter the green arch and straighten out on the bridge.

## Controls

| Action | Keyboard | Pointer |
| --- | --- | --- |
| Start or replay after the flag | Enter | Play / Start or Play Again |
| Accelerate and brake | W / S or ↑ / ↓ | — |
| Steer | A / D or ← / → | — |
| Charge and release a drift | Hold Shift or Space while steering, then release | — |
| Use the held item | E or K | Click the item socket |
| Toggle sound | M | Speaker icon |
| Restart from the grid | R | Circular arrow or Play Again |
| Pause or resume | P or Escape | Resume button while paused |

The race pauses on focus loss. Focus the game canvas with Tab. A polite live region announces race state, place, lap, item, speed, drift, lock warnings, sound and finish. The charge meter includes a numeric tier so its color is optional.

## Source Code Outline

| File | Responsibility |
| --- | --- |
| `main.ts` | Validates the entry, copies both trees and checks the rebuilt dossier byte for byte before writing it. |
| `serve.ts` | Local static server for the game directory. |
| `shots.json` | Ordered capture names and seed queries. |
| `vendor/makefun-game.ts` | Kit library for source classification, import order, limits and dossier construction. |
| `game/index.html` | Responsive 16:9 canvas stack, keyboard instructions, status and fallback. |
| `game/src/config.js` | Race rules, team palettes, grid and podium positions, item labels and turbo thresholds. |
| `game/src/random.js` | Seeded generator for repeatable drops and effects. |
| `game/src/track.js` | Arc-length spline, banked frames, shortcut, pads and pickups. |
| `game/src/kartGeometry.js` | Faceted chassis, pilot, wing supports, hover pods, thrusters and mesh primitives. |
| `game/src/physics.js` | Fixed-step driving, drift, spin, clearance, separation, standings and telemetry. |
| `game/src/items.js` | Pickup cooldowns, catch-up weights, shielding and guided or straight pulses. |
| `game/src/ai.js` | Rival lines, traffic avoidance, drift intent, route choices and pace adjustments. |
| `game/src/audio.js` | Gesture-activated Web Audio motor, drift and event voices. |
| `game/src/glRenderer.js` | WebGL2 programs, chase camera, sky, structures, circuit, karts and effects. |
| `game/src/hudRenderer.js` | High-DPI counters, instruments, minimap, alerts, results and button bounds. |
| `game/src/input.js` | Key state, pointer hit tests and focus handling. |
| `game/src/shots.js` | Seeded race initialization and four frozen formations. |
| `game/src/main.js` | Frame loop, sizing, restart, audio, accessibility and context recovery. |

Made for [make.fun](https://make.fun/bounty/best-kart-racer-game-20261222-1600).
