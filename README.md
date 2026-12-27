# Solihull Premier League · V4 development build

Use Node 24 or newer. Run `npm ci`, then `npm run dev`. Open the printed address in a WebGL 2 browser. Run `npm test`, `npm run build` and `node harness.mjs` for match checks, the production bundle and two 240 Hz JSON traces. The Vite dev and preview servers host the in-memory room endpoint. Static hosting supports local play only.

## Playing

Bat first and Bowl first start quick friendlies. Full match & settings opens the lobby, mixer and competition selector. Select the pitch, weather, numeric conditions, quality, team, fielding and timing options. Call the toss and lock eleven players including the opening bowler. Space skips the entrance.

- Local batting uses the arrow keys. Up is straight, down is behind, left and right are square. Combine two arrows for diagonals. Select A for normal, S for punch or D for hard hitting. Space starts play. With manual timing, strike near contact. After contact, tap S twice within 340 ms to run. Repeat before halfway to recall or after grounding the bat to start another run.
- Local bowling uses the arrows for line and length. Press A to start the needle and A again to lock. The centre gives maximum pace, the outermost 10% at either end gives a no-ball. T switches pace or spin, O changes crease side, P changes the field and Z/X/C select variation. Shift toggles effort. In manual fielding WASD adjusts the intercept, F requests a dive and Q/E select a throw end.
- Use the camera menu or C outside bowling setup. G cycles quality. V appeals, R opens review after a result or during replay. Scrub the timeline and Space to advance. Log downloads the match to JSON. Mixer sliders reach mute at zero. Browser speech provides commentary where available.
- Two clients on the same server can queue with the same overs. Select a move and lock it. The server computes outcomes with equal player parameters. Bot fallback takes 25 seconds. A missing client has 30 seconds of grace with its current session. Rooms are ephemeral. League fixtures involving other teams use seeded outcomes.

## Scope

V4 uses stylized procedural characters. Shot families, dive and throw controls, crowd reactions, air and pitch effects, running checks and umpire calls are approximations. The review waveform is synthetic. The revised-target helper accepts an external target. The online mode uses turn submissions and omits the full local ceremony and review flow. The original opening artwork was generated with ImageGen and encoded as JPEG.

## Asset record

Codex created the original procedural wicket for SPL using Three.js primitives. No third-party artwork or paid assets. No separate asset licence has been assigned. Run `node asset.mjs` to regenerate the serialized Three.js object and check the reimport. UUIDs regenerate on export. Source edits position three posts and two horizontal bails and update world matrices. The pivot is centred at ground level, metres, Y up, X across the crease and +Z toward the striker. Bounds are 0.228 × 0.729 × 0.038 m. The script checks bounds, geometry attribute counts and material colour round trips. Each mesh uses one solid sRGB input colour, with no texture, skeleton or animation clips. Bail movement is procedural. The separate wicket hit test in physics/match.ts uses ball-centre thresholds. No render geometry is used for collision.

