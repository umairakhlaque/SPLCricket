# Solihull Premier League · V10.2 development build

Use Node 24 or newer. Run `npm ci`, then `npm run dev`. Open the printed address in a WebGL 2 browser. Run `npm test`, `npm run build` and `node harness.mjs` for match checks, the production bundle and two 240 Hz JSON traces. The Vite dev and preview servers host the in-memory room endpoint. Static hosting supports local play only.

## V10.2 concept look

- **Ground.** Twilight sky, glazed pavilions at both ends, floodlight towers in shot, and a brick town with a spire behind. All of it is generated in code or uses assets already in the repository.
- **Shot fan.** The aimed sector is lit on the grass. White rays show the real gaps in the current field. They are guidance, not guaranteed landing points.
- **Cameras.** Bowling is seen over the bowler's shoulder.
- **Score bar.** Adds the striker's confidence out of 100 and a timing label.
- **Ball paths.** After each ball, a plan view shows every delivery of the over, sampled from the simulated flight. Its width is stretched so swing and turn can be read.
- **Aim dial.** Drag it to aim, on touch or mouse.

The renderer is WebGL 2. WebGPU is not implemented: the grass, crowd, sky and finishing effects use WebGL shaders that the WebGPU renderer cannot run.

## V10.1 cricket intelligence

- **Pitch marker.** The bowler commits first, and the marker shows the simulated pitching point before the run-up: 2, 1.75, 1.5, 1 or 0.5 seconds from Beginner to Legend. An orange hoop means a full toss. Set it in Full match & settings.
- **Batting.** Aim with the arrows and choose A normal, S punch, D hard, W defend or X leave. Shift lofts. Line, length, height and aim pick one of 25 strokes. Any stroke is allowed on any ball, but unsuitable ones are riskier.
- **Confidence.** Each batter has their own value per innings. It appears beside the name.
- **Readouts.** Pace and turn come from the simulated flight, and estimates are labelled. Ball feedback can be Full, Brief or Off in the match menu.
- **Tuning.** All balance values are in `games/spl-t20-cricket/src/tuning.ts`. `npm test` runs the seeded gameplay checks in `gameplay.test.mjs`.

## Playing

Bat first and Bowl first start quick friendlies. Full match & settings opens the lobby, mixer and competition selector. Select the pitch, weather, numeric conditions, quality, team, fielding and timing options. Call the toss and lock eleven players including the opening bowler. Space skips the entrance. Quick games draw a fresh seed. Full settings let you reproduce a seed. The line hint appears 0.42 seconds into the approach. New batters start at 25 readiness.

- Local batting uses the arrow keys. Up resets to straight, down aims behind. Left rotates clockwise and right counterclockwise by 3 degrees. Hold to turn continuously. Select A for normal, S for punch or D for hard hitting. Play starts after six seconds or immediately with Space. P requests replay during the result. In manual timing, strike when the marker reaches the centre, 125 ms before contact. The bar reports signed timing in milliseconds and the actual contact outcome separately. Auto timing reports the simulated shot. After contact, tap S once to run. Repeat before halfway to recall or after grounding the bat to start another run.
- Local bowling uses the arrows for line and length. Choose the bowler before each over. Press Space or Enter to start the needle and again to lock. The centre gives maximum pace, the outermost 10% at either end gives a no-ball. The bowler role determines pace or spin, O changes crease side, P changes the field and A/S/D/F select outswing, straight, inswing or slower. For spin they select the opposite break, stock ball, slider or flight. Shift toggles effort. In manual fielding WASD adjusts the intercept, F requests a dive and Q/E select a throw end.
- Camera, graphics, match log and exit are in the menu at the top right. C also changes camera outside bowling setup. G cycles quality. V appeals, R opens review after a result or during replay. Scrub the timeline and Space to advance. Log downloads the match to JSON. Mixer sliders reach mute at zero. Browser speech provides commentary where available.
- Two clients on the same server can queue with the same overs. Select a move and lock it. The server computes outcomes with equal player parameters. Bot fallback takes 25 seconds. A missing client has 30 seconds of grace with its current session. Rooms are ephemeral. League fixtures involving other teams use seeded outcomes.

## Scope

V10 replaces the procedural figures, stadium and lighting. Players are rigged human models with six faces, simulated kit and authored batting, bowling and fielding movement. Every pose is calculated from the delivery and the time, so live play and replays always match. `physics/match.ts` decides every result. The review waveform is synthetic. The online mode uses turn submissions and omits the full local ceremony and review flow.

- `assets.ts` loads models, textures and faces once. `rig.ts` holds the skeleton and limb solver, `motion.ts` the cricket actions, `kit.ts` the shirts.
- `stadium.ts` builds the ground, light and crowd. `props.ts` holds the bat, ball, stumps and dust. `view.ts` directs the match and cameras.

## Asset record

| Asset | Source | Licence |
| --- | --- | --- |
| Human body and face shapes in `players.glb` | MakeHuman base mesh and targets, from `makehumancommunity/mpfb2` (`data/`), reshaped by `tools/build_players.py` | CC0 1.0 |
| Shirts, trousers, shoes, pads, gloves, helmets, caps, face textures | Made for SPL by `tools/build_players.py`. Cloth simulated in Blender | SPL original |
| Turf, pitch and bat textures | Made for SPL by `tools/build_ground.py` | SPL original |
| Impact sounds | Synthesised for SPL by `tools/build_sound.py` | SPL original |
| Crowd sheet | Rendered from the SPL players | SPL original |
| `cover.jpg` | Generated with ImageGen in V9 | As V9 |
| `stands.mp3` | Generated with OpenAI Sound in V9 | As V9 |

To rebuild the models, clone mpfb2, set `MPFB_DATA` to its `src/mpfb/data` folder, install `bpy numpy scipy opencv-python`, and run the scripts in `tools`.

## Local match selection
Each XI includes five batters, one keeper, two pace specialists, one spinner and two medium-pace all-rounders. The supplied squad has only one designated all-rounder, so the finisher also bowls in this mode. The original JSON is unchanged. Use the full match lineup to swap specialists. Quick matches rank pace or spin, control and stamina. The first-over star indicates the preferred opener.

Bowling waits for input. Move the ring with arrows from bouncer to yorker, then beyond the crease for a full toss. The second press locks the gauge. Overs cannot be consecutive. Three overs use three different bowlers. Five overs use the SPL house split 2+1+1+1. Ten and twenty overs cap bowlers at two and four respectively. Random online rooms use separate controls.

The generated stadium murmur and celebration in apps/portal/stands.mp3 were made with OpenAI Sound for this project.

## Static build
Run `npm run build -- --base=./` to produce a relocatable dist directory. Static hosts can serve offline-style local games. Random online play needs a room server. Publishing is separate from committing the source.
