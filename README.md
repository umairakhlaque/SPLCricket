# Solihull Premier League

First playable 3D quick match. Use Node 22.18+ and npm. Run `npm ci`, then `npm run dev` and open the printed URL. Use `npm test` for deterministic match checks and `npm run build` for type checking and the static dist folder. WebGL 2 is required.

## Controls

Choose Bat first or Bowl first from the illustrated menu. Match settings lets you change the teams and switch to manual timing. The opening artwork was generated with ImageGen for SPL and encoded as JPEG.

Batting defaults to assisted timing. Use A/D to steer the yellow arrow and J/K/L to select drive, loft or ramp before Space. In manual mode press Space first and play your shot as the timing line enters the stripes. The default cover drive scores four on the first delivery.

When bowling, use A/D for line and W/S for length. Z/X/V select seam, away or in. Set power using the slider or Q/E before Space. The displayed speed ranges from 90 to 150 km/h. Shift toggles full power. The opposing batter plays automatically. Fielding is automatic. C cycles cameras and G cycles resolution presets. Space skips a replay or advances from a result. R repeats a completed delivery. Exit discards the match.

## Scope

The current game covers two innings against a computer opponent. Runs between wickets use elapsed time. Ball flight, catches and articulated shapes are simplified. Split End Review shows two creases. Manual dives, dismissals by run-out or stumping, DRS, league play, network play, gamepads, audio, account services and WebGPU are pending.

## Asset record

Codex created the original procedural wicket for SPL using Three.js primitives. No third-party artwork or paid assets. No separate asset licence has been assigned. Run `node asset.mjs` to regenerate the serialized Three.js object and check the reimport. UUIDs regenerate on export. Source edits position three posts and two horizontal bails and update world matrices. The pivot is centred at ground level, metres, Y up, X across the crease and +Z toward the striker. Bounds are 0.228 × 0.729 × 0.038 m. The script checks bounds, geometry attribute counts and material colour round trips. Each mesh uses one solid sRGB input colour, with no texture, skeleton or animation clips. Bail movement is procedural. The separate wicket hit test in physics/match.ts uses ball-centre thresholds. No render geometry is used for collision.

