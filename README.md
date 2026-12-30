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
| L1, R1 | Q, E | Yaw. In the field guide L1 and R1 change section, the D-pad turns the page and the left stick moves around on it, across to the other column too |
| R2 | Space | Fold the wings: hold to dive |
| L2 | X | Spread the wings: hold to fly slowly and turn tightly |
| ○ | Shift | Boost: hold. Heats the engine |
| Right stick | Drag | Look around |
| ✕ | P | Photo |
| △ | F | Call, give light in the den, or rest after dusk |
| D-pad down | R | Land, launch |
| R3 | C | Switch camera |
| □ | G | Field guide |
| In the menu | H | Free or steady flight. Steady levels itself and can't roll over |
| Options | Esc | Menu: graphics, time of day, go to a layer, sandbox |

Phones and tablets get an on-screen stick and buttons.

## Carry the light

Oona, Brim, Tull and Sorrel are six days from the Great Red Spot. The light they need to get there is sinking into the storm.

Follow the first goals until you can land on Oona. Launch, dive and fly along the curved strings of gold. The deeper you go, the brighter each drop. The more you carry, the higher the Hunters will follow you. Hide in thick cloud, find an open Veil or a Floater's Tenders, or turn and hold their gaze. A hit costs you light. Losing the aircraft costs you all you carry.

Land on a Giant's ring to give her your light. She holds 100. Anything left over goes with you to the next one. Each needs 30 to travel through the night. One night short and she falls behind. Two in a row and she stays behind, unless she is the last. The Hunters come for the young at dusk. A Drifter they take is gone for good.

After dusk, land and press Call to rest until dawn. Stay out all night and you wake in the air near the herd. From the third day, watch where the Hunters take their light. Fly slowly beside the one who is changing and press Call to give her yours.

On day six, cross the wall of the Great Red Spot and call in the eye. You can keep flying after the song. New journey in the pause menu starts the whole game again: it erases the field guide, photos and upgrades, and keeps only your settings. Go to and Moments leave your carried light behind unless Sandbox is on. The long fall in Moments leaves no fallen lights. Sandbox protects the aircraft, your light and the herd.

The journey saves automatically every few seconds and when you pause or leave the tab. Continue returns you to the same Giant or to level flight where you left off. If that place is no longer safe, you return near the herd with an empty lantern.

## The aliens

Eleven kinds, each with its own day. Skimmers ride with the Giants and settle on them at night, Tenders nest in the Floaters' tentacles, Hunters climb out of the brown layer after Drifters, Veils hang in the high haze, Weavers string nets across the canyons, and Lamps trail through the storm. They feed on Motes, warn each other, remember how you treat them, and all react to the time of day and to storms.

Great events happen on their own, some of them rarely. "Moments" in the pause menu takes you straight to any of them.

## Upgrades

Open the field guide while parked on a travelling Giant. She pays for each fitting out of her own light. The guide tells you if that would leave her short tonight.

| Fitting | Light, in order | What changes |
| --- | --- | --- |
| Pressure hull | 25, 45 | Dive another 2 km each time |
| Engine cooling | 20, 40 | Cool faster, even in warm air |
| Boost | 25, 40 | More thrust |
| Long wings | 25 | Turn tighter and fly slower |
| Deep voice | 15 | Call farther and calm the herd faster |
| Lantern | 25, 45 | Carry 90 light, then 130, up from 60 |

## Where things are

| Path | Holds |
| --- | --- |
| `src/config/tuning.ts` | Every number worth changing: flight, heat, light, Hunters, nights, layers, graphics |
| `src/game/flight.ts` | The flight model, plain TypeScript with tests |
| `src/game/sim.ts` | The world each frame: its state, landing, discoveries and the position of the herd |
| `src/game/light.ts` | Fallen lights, gathering, spilling and giving |
| `src/game/journey.ts` | Goals, the night crossing, the changing one, fittings and the ending |
| `src/state/store.ts` | Saved journey, field notes, settings and instruments |
| `src/ui/` | Flight instruments, touch controls, menus and the dawn and ending sheets |
| `src/game/life/` | How the aliens behave, a file for each kind, with tests. `world.ts` holds what they share (food, time of day, loose lights), `events.ts` the storms, the great fall and the Moments |
| `src/game/sky.ts`, `noise.ts` | The cloud map, rising air and light through the day. The shader and the rules share them |
| `src/game/guide.ts` | Field guide text and the opening's goals |
| `src/ui/FieldGuide.tsx` | The field guide, a book with two facing pages for each animal. Its pictures are in `src/ui/plates/`, one for each id in `guide.ts` |
| `src/game/upgrades.ts` | Upgrades, their prices and what they change |
| `src/game/input.ts` | Controller, keyboard, mouse and touch |
| `src/scene/chase.ts` | The view behind the aircraft in free flight |
| `src/scene/Pipeline.tsx` | How a frame is drawn: creatures, then clouds, then the finished picture, then the aircraft |
| `src/scene/*Geometry.ts` | The aliens' bodies, built from bent sheets and tubes. Each corner carries `aKind`, which tells the shader what part it is. Hunters and Tenders share one body and one `pose` in `shaders/flyer.ts` |
| `src/scene/Veils.tsx`, `Nets.tsx`, `Lights.tsx` | See-through things, drawn after the clouds and hidden behind them by hand |
| `src/scene/shaders/` | Clouds, sky, creatures. Flocks move in their vertex shaders; `tenderSpot` and `skimmerSpot` in `life/` repeat those paths for the photo rules, so change both together |
| `src/audio/` | All sound, made in the browser from oscillators and noise. `audio.ts` mixes wind, engine and events, `music.ts` plays the slow music, `voices.ts` holds the creatures |
| `scripts/shots.mjs` | Captures set scenes including drops, loaded, giving, dimherd, changing, dawn and end |
| `scripts/listen.mjs` | Records set scenes to WAV files for checking the sound |
| `scripts/pad.mjs` | Checks the controls with a pretend PS5 controller |

`sim` and `game` are in the browser console, for trying things while it runs.
