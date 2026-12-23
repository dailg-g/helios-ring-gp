# HELIOS — Drift, SLIPSTREAM & COMBO ×5 across 3 circuits (3 tracks · 4 weathers · 3 surfaces · 3 medals · 48 setups)

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/dailg-g/helios-ring-gp/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/dailg-g/helios-ring-gp/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

Tuck in behind a rival, follow the ivory wind trails and pull out to pass. Release a drift on the boost arrows to keep your combo alive. Three rivals stand between you and the top step.

## 30-Second Judge Overview

1. **Try the Live Showcase Hub.** Choose from 48 setups across 3 tracks, 4 weathers and 4 pilots. Click the grid to change pilots, the model to cycle circuits, the standings to inspect medal targets or the podium to preview the ceremony. Pick the weather on the right and press **Enter** to race.
2. **Race three laps.** Start fourth as 01 VALKYR, 02 COBALT, 03 MANTIS or 04 NOVA. Your choice puts that kart under player control and leaves the other three to the AI. All four share the same handling.
3. **Choose a line.** Ride the 28° banking on SOLAR’s compact loops, cut across BASALT’s two stepped hairpins or sweep across ATELIER’s two uneven wings. Each track has an elevated shortcut. Follow the gold arrows onto the widening green ramp. Stray over its edge and the recovery tow costs speed.
4. **Catch a SLIPSTREAM.** Stay 3.5–20 m behind a rival and within 2.8 m of their line on the same route. Cruise speed and acceleration rise as you draft. Hold the line for one second to reach +16% and count one slipstream. Pulling clear resets the meter.
5. **Counter a pass.** Catch a spinning crystal for an Overdrive Core, Phase Shield or Ion Pulse. Leaders get more shields. Chasers get more attacks and boosts. When the red ring and **ION LOCK** appear, a shield can save you from a spin.
6. **Build a COMBO ×5.** Release a charged drift, enter a boost pad, collect or use an item, or fill the slipstream meter. Each action adds a link and restarts the 4.5 s countdown. The red stamp appears at ×2. Its gold bar shows how much time you have left. The finish board records your longest combo, slipstreams and drift bursts.
7. **Read the pack.** The map badge shows the course and main lap length. The route matches the teal, brick red or ochre outline in the hub. Marker colors identify pilots and numbers show place. The red pointer follows your heading. A negative GAP estimates seconds to the leader. In first, a positive GAP estimates your lead over second. Both standings views mark the leader with **LEAD** and show trailing times in red with a minus sign.
8. **See the game draw its own poster.** One WebGL2 canvas renders four independently clipped previews and the main race view. Three-tone light, brown outlines and a printed HUD carry into gameplay. Web Audio synthesizes the engine and cues. The four capture queries freeze staged scenes in this renderer. The game never reads the JPEGs.

## Circuits and medal targets

Cross the line first to win the race. The fastest time limit you meet over three laps awards a medal, regardless of place. A slower finish is recorded as **FINISHER**.

| Track | Main lap | Shortcut | Gold | Silver | Bronze |
| --- | ---: | --- | ---: | ---: | ---: |
| 01 · SOLAR | 816 m | 150 m light bridge replaces 186 m | 1:53 | 2:12 | 2:44 |
| 02 · BASALT | 2,561 m | 214 m canyon crossing replaces 372 m | 5:00 | 5:50 | 7:30 |
| 03 · ATELIER | 2,156 m | 266 m twin-rail bridge replaces 311 m | 4:15 | 5:00 | 6:15 |

**48 setups** come from 3 circuits × 4 weather presets × 4 pilots. SUNLIT, HAZE, DUSK and ECLIPSE change the paper sky, sun position, fog and directional light. Use `?track=1&weather=3&pilot=3` to race NOVA through BASALT under a bronze eclipse with twin amber rings. Track indices run from 0 to 2. Weather and pilot indices run from 0 to 3. Omitting weather in a URL selects the circuit’s default light.

All three surfaces occur on each circuit. The factors below multiply steering grip, cruise speed and drift charge rate respectively.

| Surface | Grip | Speed | Charge | Cue |
| --- | ---: | ---: | ---: | --- |
| TILE | 1.00 | 1.00 | 1.00 | Smooth lane panels |
| GRIP | 1.22 | 0.97 | 1.38 | Continuous red trim and alternating ivory and red blocks |
| BOOST | 1.07 | 1.08 | 1.05 | Arrow pads and the light bridge |

Steer into a drift, hold for up to three charge tiers, then release. Crossing a pad adds a 1.12 s burst. The shortcut has a further 1.37× cruise multiplier. Drafting uses physical distance along the main road or bridge. During racing, GAP divides the distance in race progress by the opponent’s speed, with a 5 m/s floor and a bridge length correction. Once both pilots finish, their crossing times give the exact split.

## Four-Shot Story Arc

Append a query from `shots.json` to the local game URL to reproduce the corresponding frame. The opening hub animates by default. The capture queries hold the scene still for a repeatable frame. Press **Enter** to start a fresh race with that setup or **H** to return to the live hub.

| Frame | What to look for |
| --- | --- |
| ![The live hub above a four-kart pass on SOLAR](screenshots/1-cover-showcase.jpg) | **01 · Showcase** — `?shot=hub&seed=1&track=0&weather=0` shows the grid, track model, standings and podium above a 278 km/h pass. VALKYR is second, 0.6 s behind shielded NOVA, with a ×3 combo and 92% slipstream charge. |
| ![VALKYR drafting NOVA on the red clay bank during an eclipse](screenshots/2-basalt-drift.jpg) | **02 · BASALT** — `?shot=drift&seed=2&track=1&weather=3` catches a 282 km/h tier-two drift under ECLIPSE. Follow NOVA’s air trails and watch the approaching Ion Pulse. |
| ![All four pilots approaching the light bridge at dusk](screenshots/3-atelier-final.jpg) | **03 · ATELIER** — `?shot=final&seed=3&track=2&weather=2` shows the final lap at 342 km/h under Overdrive. Follow the arrow pad through the gear-framed shortcut gate. |
| ![All four pilots at the HELIOS podium beside the timing board](screenshots/4-finish-podium.jpg) | **04 · Finish** — `?shot=finish&seed=1&track=0&weather=0` stages a podium with a 1:50.732 gold time, a best combo of ×5 and eight slipstreams. In a live race, your finishing order and counters come from that race. |

## Zero-Clipping Engineering

1. **Local track frame.** Closed cubic splines use arc length for race progress. Each bridge has its own distance table. The smallest vertical separation at a centerline crossing, including the bridge, is 19.89 m on SOLAR, 23.93 m on BASALT and 24.13 m on ATELIER.
2. **Hover clearance.** A 0.42 m minimum ride height, roll compensation and road probes along both sides of the kart protect the pods. Five soft contact shadows per kart follow the road triangles or podium top at a 0.015 m offset.
3. **Rail containment.** The main half-width is 10.5 m. The usable lane accounts for the rotated body and 0.35 m of rail clearance. Contact damps lateral speed and emits sparks. The bridge has a 4.6 m half-width, illuminated guide rails and automatic recovery at the edge.
4. **Kart separation.** Every 1/60 s step checks longitudinal and lateral gaps with a 0.30 m margin, then tests projected body extents in world space. This covers banked corners, spins and merging routes. A hit applies one smooth 360° turn and 1.8 s of invulnerability. At the ceremony, telemetry measures all six pairs at their parked positions.
5. **Track-mounted camera.** The chasing eye samples the route behind the player, follows 52% of lateral motion and sits at least 2.2 m above the deck. The camera adds distance on tight inside lines and limits pitch using the projected kart corners.

Inspect a read-only snapshot with `window.__HELIOS_DEBUG__.getTelemetry()` in the browser console. It includes `slip` (0–1), `slips`, `combo`, `comboTimer` in seconds and `maxCombo`. Sample throughout a run to check `minHoverClearance` ≥ 0.35 m, `minPairGap` ≥ 0.30 m, `maxWallOverflow` = 0 and `minCameraHeight` ≥ 2.2 m.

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
| Choose pilot, track or weather in the hub | C / T / Y | Grid, track model or right-side selectors |
| Open or close the standings | B | Standings window or × |
| Preview the podium | V | Podium window |
| Start or replay after the flag | Enter | Play or Play Again |
| Return from pause, a preview or the finish | H | Hub |
| Accelerate and brake | W / S or ↑ / ↓ | — |
| Steer | A / D or ← / → | — |
| Charge and release a drift | Hold Shift or Space while steering, then release | — |
| Use the held item | E or K | Click the item socket |
| Toggle sound | M | SFX button |
| Restart from the grid | R | Retry or Play Again |
| Pause or resume | P or Escape | Pause or Resume |

The race pauses on focus loss. Focus the game canvas with Tab. A polite live region announces race state, place, lap, item, speed, drift, lock warnings, sound and finish. The charge meter includes a numeric tier so its color is optional.

## Source Code Outline

| File | Responsibility |
| --- | --- |
| `main.ts` | Validates the entry, copies both trees and checks the rebuilt dossier byte for byte before writing it. |
| `serve.ts` | Local static server for the game directory. |
| `shots.json` | Ordered capture names and seed queries. |
| `vendor/makefun-game.ts` | Kit library for source classification, import order, limits and dossier construction. |
| `game/index.html` | Single responsive 16:9 canvas, keyboard instructions, status and fallback. |
| `game/src/config.js` | Palettes, setups, surface factors, medal targets, window bounds and race rules. |
| `game/src/random.js` | Seeded generator for repeatable drops and effects. |
| `game/src/track.js` | Three spline circuits, banked frames, shortcuts, grip zones, pads and pickups. |
| `game/src/kartGeometry.js` | Faceted chassis, pilot, wing supports, hover pods, thrusters and mesh primitives. |
| `game/src/physics.js` | Fixed-step driving, traction, drift, separation, standings, gaps, medals and telemetry. |
| `game/src/items.js` | Pickup cooldowns, catch-up weights, shielding and guided or straight pulses. |
| `game/src/ai.js` | Rival lines, traffic avoidance, drift intent, route choices and pace adjustments. |
| `game/src/audio.js` | Gesture-activated Web Audio motor, drift and event voices. |
| `game/src/glRenderer.js` | Five clipped views, cel shading, inverted hulls, track scenery, karts, effects and HUD texture. |
| `game/src/hudRenderer.js` | Offscreen 2D instruments, minimap, alerts, standings, results and button bounds. |
| `game/src/input.js` | Key state, pointer hit tests and focus handling. |
| `game/src/shots.js` | Setup parsing, live showcase, seeded race initialization and capture states. |
| `game/src/main.js` | Frame loop, sizing, restart, audio, accessibility and context recovery. |

Made for [make.fun](https://make.fun/bounty/best-kart-racer-game-20261222-1600).
