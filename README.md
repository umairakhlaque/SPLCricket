# Solihull Premier League

First playable 3D quick match. Use Node 22.18+ and npm. Run `npm ci`, then `npm run dev` and open the printed URL. Use `npm test` for deterministic match checks and `npm run build` for type checking and the static dist folder. WebGL 2 is required.

## Controls

Choose two teams and who bats first. Space starts each ball. A/D change the batting angle before the run-up. Press J for a drive, K to loft or L for a reverse-direction ground shot just before the timing line reaches the right edge. Default seed 42 starts with a yorker. Aim at 31° and press J about 2.15 seconds after Space to score four. Leave it to see a wicket.

When bowling, use A/D for line and W/S for length before Space. Z/X/V select seam, away or in. Shift toggles effort. The opposing batter plays automatically. Fielding is automatic. C cycles cameras and G cycles resolution presets. Space skips a replay or advances from a result. R repeats a completed delivery. Exit discards the match.

## Scope

The current game covers two innings against a computer opponent. Runs between wickets use elapsed time. Ball flight, catches and articulated shapes are simplified. Split End Review shows two creases. Manual dives, dismissals by run-out or stumping, DRS, league play, network play, gamepads, audio, account services and WebGPU are pending.

## Asset record

Codex created the original procedural wicket for SPL using Three.js primitives. No third-party artwork or paid assets. No separate asset licence has been assigned. Run `node asset.mjs` to regenerate the serialized Three.js object and check the reimport. UUIDs regenerate on export. Source edits position three posts and two horizontal bails and update world matrices. The pivot is centred at ground level, metres, Y up, X across the crease and +Z toward the striker. Bounds are 0.228 × 0.729 × 0.038 m. The script checks bounds, geometry attribute counts and material colour round trips. Each mesh uses one solid sRGB input colour, with no texture, skeleton or animation clips. Bail movement is procedural. The separate wicket hit test in physics/match.ts uses ball-centre thresholds. No render geometry is used for collision.

