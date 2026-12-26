# Defis on Ice v4 polish brief

For ChatGPT. Use `game/` in [ddphys/game](https://github.com/ddphys/game/tree/main/game) or the archive the owner may supply. Open `game/index.html` to play and `game/tests.html` to check physics.

This Three.js browser game teaches mechanics for the Unified State Exam (EGE). It looks like a low-poly 3D diorama in the style of Poly Bridge. Defis makes accurate physics funny. Students explore by doing, and every action has a goal. Formulas determine the exact position of the body's center. Wobble is purely visual.

## Preserve

- Keep all formulas and values in `js/physics.js`.
- Keep `js/vectors.js` and the vector labels in `js/hud.js`, including scale, appearance and placement.
- Limit camera edits in `js/scene.js` to the changes below.
- Keep the interface in Russian and the scene free of numbers.

## Changes

1. Give the sky a light, soft gradient. Make mountains lighter and more colorful without gray haze. Keep Defis the brightest spot.
2. Zoom toward the point under the cursor when scrolling. Limit panning so the island stays on screen.
3. Make Defis tumble and splash down after going over the edge, wobble visibly with a springy body, hat and pom-pom during acceleration and braking, and slip on the ice with arms flailing.
4. Liven up the splash with spray, ripples and Defis bobbing back up.
5. Use the same italic serif font as the vector labels for the x(t) and v(t) graph axes.

## Checks

- `tests.html` passes 17 of 17 tests. The console shows no errors.
- Check both scenes, every combination of Kinematics and Dynamics, all three goals and ×1, ×0.5 and ×0.25 speeds.
- Verify 60 fps on a typical laptop.

## Delivery

Give each changed file in full in a separate code block with its path above it. End with a list of completed work and anything that failed.
