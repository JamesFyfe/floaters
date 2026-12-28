# Floaters

A flying game prototype set in Jupiter's clouds, after Carl Sagan and Edwin Salpeter's floating creatures. Fold the wings to dive, spread them to soar, ride rising air, and get close enough to a 3 km Giant to land on her back.

```bash
npm install
npm run dev           # http://localhost:5173
npm test              # flight rules, and a scripted pilot that flies the opening
npm run build         # type check and build to dist/ (Vercel's Vite preset needs no settings)
npm run build:single  # one HTML file in dist-single/
```

Needs WebGL 2. Built with Vite, React, React Three Fiber, three.js and Zustand.

## Controls

The PS5 controller is the main one. Connect it, open the page and press any button.

| PS5 | Keyboard and mouse | Does |
| --- | --- | --- |
| Left stick | W A S D or arrows | Roll and pitch. Hold it over to barrel roll or loop (Invert pitch is in the menu) |
| L1, R1 | Q, E | Yaw |
| L2 | Space | Fold the wings: hold to dive |
| R2 | Shift | Boost: hold. Heats the engine |
| Right stick | Drag | Look around |
| ✕ | P | Photo |
| △ | F | Call to a creature |
| ○ | R | Land, launch |
| R3 | C | Switch camera |
| □ | G | Field guide |
| L3 | H | Free or steady flight. Steady levels itself and can't roll over |
| Options | Esc | Menu: graphics, time of day, go to a layer, sandbox |

Phones and tablets get an on-screen stick and buttons.

## The story so far

The on-screen goals lead from a first dive to landing on a Giant, then to the Great Red Spot: a wall of cloud with a calm eye where every Giant gathers. The pause menu's "Go to" jumps to any of it. Sandbox turns off damage and overheating.

## The aliens

Eleven kinds, each with its own day. Skimmers ride with the Giants and settle on them at night, Tenders nest in the Floaters' tentacles, Hunters climb out of the brown layer after Drifters, Veils hang in the high haze, Weavers string nets across the canyons, and Lamps trail through the storm. They feed on Motes, warn each other, remember how you treat them, and all react to the time of day and to storms.

Great events happen on their own, some of them rarely. "Moments" in the pause menu takes you straight to any of them.

## Upgrades

Finding things fills the field guide and earns Insight. Land on a Giant and open the guide to spend it on a stronger hull, engine cooling, boost, longer wings or a deeper voice. The hull opens the storm layer and the dark below it.

## Where things are

| Path | Holds |
| --- | --- |
| `src/config/tuning.ts` | Every number worth changing: flight, heat, herd, layers, graphics |
| `src/game/flight.ts` | The flight model, plain TypeScript with tests |
| `src/game/sim.ts` | The world each frame: its state, landing, discoveries, goals |
| `src/game/life/` | How the aliens behave, a file for each kind, with tests. `world.ts` holds what they share (food, time of day, loose lights), `events.ts` the storms, the great fall and the Moments |
| `src/game/sky.ts`, `noise.ts` | The cloud map, rising air and light through the day. The shader and the rules share them |
| `src/game/guide.ts` | Field guide text and the opening's goals |
| `src/game/upgrades.ts` | Upgrades, their prices and what they change |
| `src/game/input.ts` | Controller, keyboard, mouse and touch |
| `src/scene/chase.ts` | The view behind the aircraft in free flight |
| `src/scene/Pipeline.tsx` | How a frame is drawn: creatures, then clouds, then the finished picture, then the aircraft |
| `src/scene/Veils.tsx`, `Nets.tsx`, `Lights.tsx` | See-through things, drawn after the clouds and hidden behind them by hand |
| `src/scene/shaders/` | Clouds, sky, creatures. Flocks move in their vertex shaders; `tenderSpot` and `skimmerSpot` in `life/` repeat those paths for the photo rules, so change both together |
| `src/audio/` | All sound, made in the browser from oscillators and noise. `audio.ts` mixes wind, engine and events, `music.ts` plays the slow music, `voices.ts` holds the creatures |
| `scripts/shots.mjs` | Takes pictures of set scenes for checking changes |
| `scripts/listen.mjs` | Records set scenes to WAV files for checking the sound |
| `scripts/pad.mjs` | Checks the controls with a pretend PS5 controller |

`sim` and `game` are in the browser console, for trying things while it runs.
