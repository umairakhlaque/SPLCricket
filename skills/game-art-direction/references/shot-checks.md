# Matched gameplay checks

Record the camera, action, game state, target resolution and device. Change one group of variables at a time. Compare motion as well as stills.

| Symptom | First experiment | Pass condition |
| --- | --- | --- |
| A football floats outside the hand | Put a contact marker on the palm and ball surface. Inspect approach, catch, carry and release. Adjust attachment timing and elbow limits. | No visible gap while held. The ball travels independently on release. |
| A wet road looks like a mirror | Break the roughness into asphalt, damp areas and puddles. Check exposure while leaving a bright tunnel. | Lane edges and brake lights remain readable at the fastest corner. |
| A rolling ball disappears on wood | Broaden the light source and soften board highlights. Keep a tight reflection and a contact shadow on the ball. | The player follows the ball near a rail and distinguishes holes from shadows. |
| A settlement feels like a model | Compare doors, steps and people to a shared height reference. Vary roof silhouettes and arrange wear along paths. | A person could plausibly enter the nearest door. The route stays visible from street level. |
| An avatar skates in turns | Track the planted foot in world coordinates through the contact interval. Match animation speed to travel or use root motion consistently. | The planted foot stays on the ground and the body turns over it without a snap. |
| A capture animation hides the next move | Store the player camera before the cut. Ease back and redraw legal targets only when the turn is ready. | Normal and skipped playback give the same next position and active player. |

## Asset handoff

Export one representative asset through the full pipeline. Verify units, up axis, orientation, pivot, texture color space, normals, UVs, material slots, rig bind pose and clip ranges after import. Test at normal viewing distance before baking the whole set. Confirm collision separately from the render mesh. Record source, author, license, edits and intended use.

## Keep a comparison small

Use this note for each pass.

- Scene, replay or input path and timestamps
- Problem visible to the player
- Single change and why it should help
- Same view before and after
- Timing on the same device and graphics settings
- Decision to keep, revise or revert and the visible reason
