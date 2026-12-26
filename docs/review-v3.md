# Version 3 review and Claude's revisions

2026-12-08. ChatGPT Astra built v3 from the [v3 brief](task-v3-threejs.md). The code is in [`game/`](../game/).

## How close are we?

The target is a low-poly diorama in the style of Poly Bridge that meets the [project principles](concept.md#project-principles).

| Criterion | Rating | Findings |
| --- | --- | --- |
| Accurate physics | 95% | The v2 module carried over unchanged. All 17 tests passed. |
| Diorama style | 75% | Cutaway island, shadows and turquoise water. The background looks washed out and the gray mountains compete with Defis. |
| Funny character | 60% | Fixed the gloomy expression. Still too little wobbling, tumbling and slapstick. |
| Hands-on physics | 80% | Layers, sliders, graphs and strobe marks work. See the vector changes below. |
| Purposeful actions | 70% | All three goals work. No sequence of tasks or increasing difficulty yet. |

Overall, about 75%. The foundations are in place. The game needs polish and livelier reactions.

## Claude's changes

- **Vectors.** Flat 2D arrows looked cheap and detached from the object. Dark outlines now frame solid low-poly arrows drawn over the scene in the plane of motion. Lengths are strictly proportional to magnitudes. Forces act at the center of mass (◐). Labels use an italic letter with an arrow above and an upright subscript for Fтр. They avoid arrows, panels and one another.
- **Camera.** Drag to rotate, scroll to zoom and right-drag to pan. Model (`Макет`) and Side (`Сбоку`) buttons switch views. The textbook side view preserves arrow lengths with almost no distortion. During experiments the camera follows the object and zooms in.
- **Hill strobe.** Overlapping sled ghosts looked like a glitch. Marks on the slope replaced them.
- **Face.** Defis has big eyes with highlights, a smile, rosy cheeks and a mouth that changes with mood.
- **Free mode** was removed at the owner's request.
- The page title is Defis on Ice (`Дефис на льду`).

## Remaining work

Another AI can take the [v4 brief](task-v4.md).

- Brighten the mountains and sky, increase saturation and reduce gray.
- Zoom toward the cursor instead of the center. Limit panning to keep the model in view.
- Add funnier falls, a tumbling motion, a wobbling hat and pom-pom, and slipping.
- Make splashes and spray more vivid.
- Match graph axis labels to the textbook font used for vectors.

**Open design question.** On the hill, force arrows start at the center of mass and partly cover Defis, as in textbooks. If that gets in the way, consider making Defis translucent with Dynamics on or moving the forces to a separate diagram.
