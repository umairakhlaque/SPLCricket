# Solihull Premier League · V9 development build

Use Node 24 or newer. Run `npm ci`, then `npm run dev`. Open the printed address in a WebGL 2 browser. Run `npm test`, `npm run build` and `node harness.mjs` for match checks, the production bundle and two 240 Hz JSON traces. The Vite dev and preview servers host the in-memory room endpoint. Static hosting supports local play only.

## Playing

Bat first and Bowl first start quick friendlies. Full match & settings opens the lobby, mixer and competition selector. Select the pitch, weather, numeric conditions, quality, team, fielding and timing options. Call the toss and lock eleven players including the opening bowler. Space skips the entrance. Quick games draw a fresh seed. Full settings let you reproduce a seed. The line hint appears 0.42 seconds into the approach. New batters start at 25 readiness.

- Local batting uses the arrow keys. Up resets to straight, down aims behind. Left rotates clockwise and right counterclockwise by 3 degrees. Hold to turn continuously. Select A for normal, S for punch or D for hard hitting. Play starts after six seconds or immediately with Space. P requests replay during the result. In manual timing, strike when the marker reaches the centre, 125 ms before contact. The bar reports signed timing in milliseconds and the actual contact outcome separately. Auto timing reports the simulated shot. After contact, tap S once to run. Repeat before halfway to recall or after grounding the bat to start another run.
- Local bowling uses the arrows for line and length. Choose the bowler before each over. Press Space or Enter to start the needle and again to lock. The centre gives maximum pace, the outermost 10% at either end gives a no-ball. The bowler role determines pace or spin, O changes crease side, P changes the field and A/S/D/F select outswing, straight, inswing or slower. For spin they select the opposite break, stock ball, slider or flight. Shift toggles effort. In manual fielding WASD adjusts the intercept, F requests a dive and Q/E select a throw end.
- Use the camera menu or C outside bowling setup. G cycles quality. V appeals, R opens review after a result or during replay. Scrub the timeline and Space to advance. Log downloads the match to JSON. Mixer sliders reach mute at zero. Browser speech provides commentary where available.
- Two clients on the same server can queue with the same overs. Select a move and lock it. The server computes outcomes with equal player parameters. Bot fallback takes 25 seconds. A missing client has 30 seconds of grace with its current session. Rooms are ephemeral. League fixtures involving other teams use seeded outcomes.

## Scope

V8 uses stylized procedural characters. Shot families, dive and throw controls, crowd reactions, air and pitch effects, running checks and umpire calls are approximations. The review waveform is synthetic. The revised-target helper accepts an external target. The online mode uses turn submissions and omits the full local ceremony and review flow. The original opening artwork was generated with ImageGen and encoded as JPEG.

## Asset record

Codex created the original procedural wicket for SPL using Three.js primitives. No third-party artwork or paid assets. No separate asset licence has been assigned. Run `node asset.mjs` to regenerate the serialized Three.js object and check the reimport. UUIDs regenerate on export. Source edits position three posts and two horizontal bails and update world matrices. The pivot is centred at ground level, metres, Y up, X across the crease and +Z toward the striker. Bounds are 0.228 × 0.729 × 0.038 m. The script checks bounds, geometry attribute counts and material colour round trips. Each mesh uses one solid sRGB input colour, with no texture, skeleton or animation clips. Bail movement is procedural. The separate wicket hit test in physics/match.ts uses ball-centre thresholds. No render geometry is used for collision.


## Local match selection
Each XI includes five batters, one keeper, two pace specialists, one spinner and two medium-pace all-rounders. The supplied squad has only one designated all-rounder, so the finisher also bowls in this mode. The original JSON is unchanged. Use the full match lineup to swap specialists. Quick matches rank pace or spin, control and stamina. The first-over star indicates the preferred opener.

Bowling waits for input. Move the ring with arrows from bouncer to yorker, then beyond the crease for a full toss. The second press locks the gauge. Overs cannot be consecutive. Three overs use three different bowlers. Five overs use the SPL house split 2+1+1+1. Ten and twenty overs cap bowlers at two and four respectively. Random online rooms use separate controls.

The generated stadium murmur and celebration in apps/portal/stands.mp3 were made with OpenAI Sound for this project.

## Static build
Run `npm run build -- --base=./` to produce a relocatable dist directory. Static hosts can serve offline-style local games. Random online play needs a room server. Publishing is separate from committing the source.
