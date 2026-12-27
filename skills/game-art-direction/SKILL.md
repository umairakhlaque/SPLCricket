---
name: game-art-direction
description: Improve the visible quality and readability of a playable game or interactive simulator. Use for lighting, materials, environments, camera, character movement, animation contacts, interface clarity or requests to make a game feel more polished or realistic. Inspect matched gameplay views before and after changes.
---

# Game Art Direction

Start by naming what the player must see at gameplay speed. Protect that signal while improving the scene. Keep the game's intended visual style, platform and frame budget.

## Establish the target

- Run the latest playable version where possible. Note the target device, resolution, camera behavior and the user's reference. Derive a short visual brief in terms of silhouette, scale, value, palette, surface response and movement.
- Capture a normal opening, a close interaction, a fast turn and the busiest playable moment when relevant. Save camera, time of day, seed or replay, resolution and settings so they can be repeated. If a build is inaccessible, use supplied footage and label any proposed changes as untested.
- Look at the captures at play size, then as thumbnails. Identify the first place your eye goes. Check whether the intended target is readable without relying on color alone. Watch motion at normal speed before stepping frames.
- Rank the two biggest problems by how often they occur and how strongly they affect player decisions. Fix the larger one in the live scene first. For planning or critique only, explain the change and how to verify it.

## Choose a visible intervention

Use [the inspection guide](references/shot-checks.md) for specific fixes. Work in this order unless evidence points elsewhere.

1. Composition and scale. Adjust the playable camera, silhouette, foreground occlusion, ground contact and world scale. Test tight corners, wide screens and the smallest supported view.
2. Lighting and materials. Identify a source for the key light. Separate foreground, action and distance. Give adjacent materials distinct roughness and detail at the distance actually seen. Check highlights on moving objects and shadow stability in motion.
3. Anatomy and movement. Align rigs, pivots and contact points. Compare stride to travel speed. Inspect hands on props, feet on slopes and changes of direction. Check blend frames before revising entire clips.
4. Feedback and interface. A successful action should cause an immediate, localized response. Limit competing effects. Give essential status a persistent shape or label. Check small text, input prompts, motion reduction and contrast.
5. Final presentation. Inspect temporal shimmer, particle density, camera lag and changes in exposure at speed. Profile the worst scene in the target build.

Prefer what is already installed or licensed. Consider authored geometry, procedural generation, Blender, cleared assets, capture or specialist help when they solve an observed problem. State the benefit, terms, cost and practical alternative before any purchase. Keep a record of asset origins and transformations. Preserve originals and work on a recoverable copy.

## Verify the improvement

Match the same action, framing, time and settings. Compare before and after views and moving footage. Retest the most demanding scene. Keep changes that help the player's view and stay within budget. If a costly effect hides the action or stutters, simplify it and repeat. Check that the improved view occurs through ordinary play.

Return the strongest matched comparison, one sentence about the improvement, the playable build or changed files, and any measured performance tradeoff. Label a staged view or offline render explicitly. Keep observed results distinct from artistic judgment.
