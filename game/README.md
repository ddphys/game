# Defis on Ice

A 3D mechanics game for the classroom. Unzip the archive and open `index.html` in a WebGL browser. The game folder contains all dependencies. For GitHub Pages, put its contents at the root of the published directory. No build is required.

## Run an experiment

Select Ice (`Лёд`) to push a puck or Hill (`Горка`) to ride a sled downhill. Toggle Kinematics and Dynamics independently in Physics Layers (`Слои физики`). Settings shows the parameters available for that combination. Choose ×1, ×0.5 or ×0.25 to control time.

Try any of three goals. Stop in the green zone, beat your best distance without going over the edge, or click the ice to predict where you'll stop. Faint dashed lines let you compare two runs of the same scene. The x(t) graph uses the original model's `pathS`, measured from the start.

Press Space to start, pause or resume. Press R to reset.

## Camera

Drag to rotate the diorama, right-drag or Shift-drag to pan, and scroll to zoom. Double-click or select Model (`Макет`) to restore the initial view. Side (`Сбоку`) gives a textbook side view with less than 1% distortion in arrow lengths. During a run the camera follows the moving object and zooms in slightly.

## Vectors

The v, a, mg, N and Fтр arrows are solid low-poly models in the plane of motion (`js/vectors.js`). A separate pass draws them over the scene after post-processing so they stay sharp and visible. Each scale is fixed and lengths are strictly proportional to magnitudes. Forces act at the center of mass (◐). With both layers on, v and a move up for the puck and down to the runners for the sled. Labels use textbook notation, an italic letter with an arrow above it.

## Physics and visuals

`js/physics.js` contains the original `DefisPhysics` module from the supplied v2. The puck and sled are anchored at `worldX` and `worldY`. Tilt, tumbling and deformation use local model coordinates. On ice, Defis stays near the point of impact while the camera follows the puck.

Open `tests.html` separately, even offline, to check braking and descent formulas, equilibrium, mass effects, the exact edge condition, flight, strobe marks, graphs and goals.

## Rendering and quality

A custom pipeline (`js/render.js` and `js/bake.js`) gives the diorama a toy model look. It works over `file://` without EffectComposer.

- **Ambient occlusion (AO).** When terrain changes, static island models merge into one mesh. Rays cast over a hemisphere at each vertex shade the tiers of fir branches, tree bases and cabin corners. While you drag the terrain slider, the calculation waits for a pause to finish.
- **Overhead maps.** Each terrain change renders the island and mountains from above into two small maps. The land mask gives the water a turquoise gradient from shallow to deep, a bright rim, foam and bands of surf near shore. The height map darkens snow around trees and the cabin, and the cliff near the water.
- **Post-processing.** The scene renders to a separate antialiased buffer with depth. The final pass adds fine edge outlines, tilt-shift blur at the top and bottom with the focus band tracking the object, and color grading. Shadows are cool, midtones warm and white snow stays white.
- **Sky and mountains.** A soft vertical gradient fills the sky. Lower mountains fade almost halfway into the haze to keep attention on Defis.

| Quality | Features |
| --- | --- |
| High | Full post-processing, full-size buffer, 4× antialiasing, soft shadows |
| Medium | Full post-processing, 75% buffer size, 2× antialiasing, simpler shadows |
| Low | No post-processing, pixel ratio 1, AO and water retained |

The game starts on High. If frame times exceed 19 ms for about two consecutive seconds, quality drops one level. It never rises automatically, to prevent flicker. Set `index.html?quality=high`, `medium` or `low` to lock a level and disable automatic switching.

## Graphics, libraries and sources

- Three.js 0.160.1 (MIT). Includes the classic browser build and license file. [Build on jsDelivr](https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.min.js) · [License](https://cdn.jsdelivr.net/npm/three@0.160.1/LICENSE)
- Three.js primitives form Defis, the sled, hockey stick, island, cabin, trees and mountains. All materials are procedural. No third-party models, images or fonts.
- The conditions, mechanics and original physics come from the supplied v2 HTML. [Version 3 brief](https://github.com/ddphys/game/blob/main/docs/task-v3-threejs.md)

## Simplifications

A vertex shader animates waves. Droplets and a ring form the splash. Graphs and vector labels use a 2D overlay. Shadows use one 1024 × 1024 map. Pixel ratio is capped at 1.5. Only static island models get baked AO. Defis, the puck and the sled receive regular shadows. Frame rate depends on hardware and resolution. 60 fps on integrated graphics remains unverified.
