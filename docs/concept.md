# Mechanics game concept (draft)

The owner has made the core decisions below. The next step in this plan is a prototype.

## One-sentence pitch

A playful classroom browser sandbox puts a funny round character into mechanics scenarios from the Unified State Exam (EGE), with independent layers for kinematics, dynamics, momentum and energy.

<a name="философия-проекта"></a>

## Project principles

The owner set these principles on 2026-12-07. Check every game decision against them.

1. **The star is a character with funny physics.** Defis obeys the laws of mechanics while slipping, tumbling, falling and splashing into water. Aim for the hilarious falls in *Are We There Yet?*
2. **Let students get their hands on physics.** Students change conditions and immediately see the motion. Give them someone to help. The “body of mass m” is Defis.
3. **Give every action a goal.** Even in a sandbox, players try to hit a target, avoid falling, get downhill faster or hold on.
4. **Keep physics accurate.** School formulas determine the center of mass, velocity and timing exactly. Wobbling limbs, body and hat, and tumbles during falls are purely visual. They never change the answer.
5. **Turn exam preparation into curiosity.** Start with EGE scenarios and questions. Offer optional challenges beyond the school syllabus.

## Owner decisions (2026-12-07)

| Topic | Decision |
| --- | --- |
| Players | Students in class. The teacher demonstrates the game. Its own goal lets students play independently. |
| Platform | Desktop browser. Since 2026-12-08, any engine or library is allowed. Version 3 uses Three.js. |
| Format | For now, a goal-driven sandbox without set problems or numerical answers. Try several goals and choose after testing. |
| Character | Start with one funny character. Design others later. |
| Modes | Toggle each topic independently in any combination. |
| Points, stars and competition | Unnecessary for now. |
| Prototype | A puck on ice and an inclined plane. |
| Publication | GitHub Pages. |
| Numbers in the scene | None for now. Use arrows and graphs only. |
| Name | Defis (spelled with `е` in Russian), after the owner's site ddefis. |
| Mascot for ddefis | Deferred for later consideration. |
| V3 developer (2026-12-08) | ChatGPT Astra using the [v3 brief](task-v3-threejs.md) and the same review cycle. |
| Art direction (2026-12-08) | Use Poly Bridge as a visual reference for a low-poly 3D diorama with lighting, shadows and saturated colors. |

## Work sequence

1. Catalog EGE mechanics scenarios. Expand the first edition below over time.
2. Prototype a sandbox with a puck on ice, an inclined plane, Kinematics and Dynamics toggles, one character and several goals.
3. Choose the goal format after a classroom trial.
4. Design the other characters.
5. Add scenes from the catalog and introduce momentum and energy.

<a name="персонажи"></a>

## Characters

The owner likes the funny round figures in *Are We There Yet?* (Steam) and *Fall Guys*, and the animals in a similar game, probably *Party Animals*. Design original characters with the same appeal. Use soft round forms, large heads, simple expressions and funny falls.

**Defis**, the first character for the prototype, follows the [project principles](#project-principles). A round, gender-neutral figure has a teardrop body, big eyes, short arms and legs, and a hat or scarf. Defis runs up to push the puck, slips on the ice, flails when the puck misses and celebrates a hit. Draw everything in code using SVG or canvas, without images.

Defis means “hyphen.” Put a dash on the hat or scarf and make the resting mouth a short line. A hyphen connects words. Defis connects branches of physics, starting with kinematics and dynamics.

**Mascot for ddefis (deferred).** The site and game could share Defis. Consider separately how the character reads at icon or avatar size and which poses suit different site sections, such as explaining, looking surprised, making a mistake and celebrating.

**Later ideas**

- A girl and a boy.
- Round characters with different colors and accessories.
- Animals suited to the scene. A penguin slides on ice, a calm capybara serves as a reference body, a raccoon throws and catches, and a squirrel jumps and throws.

## Layer toggles

Each topic adds quantities, arrows, graphs and controls when enabled. Hide disabled layers. Allow any combination.

| Toggle | Scene layer | Controls |
| --- | --- | --- |
| Kinematics | Velocity and acceleration arrows, a trail marked at equal time intervals, x(t) and v(t) graphs | Initial velocity, acceleration |
| Dynamics | Force arrows for gravity, normal force and friction | Mass, friction coefficient, slope angle |
| Momentum | Momentum arrow and values before and after impact | Second puck's mass once collisions are available |
| Energy | Kinetic and potential energy bars, work done by friction | Starting height |

With Kinematics alone, the player sets acceleration. With both Kinematics and Dynamics, forces determine acceleration. The same scene connects two explanations of motion.

## Scenario catalog (first edition)

### Kinematics

- Uniform motion. Two approaching trains, cars chasing each other, x(t) graphs.
- Constant acceleration. A car speeding up, braking cars, pucks slowing on ice, sleds, v(t) graphs and distance during the nth second.
- Free fall. A drop from a height, an upward throw and a stone dropped into a well with sound.
- Horizontal launches. Off a table, off a cliff or from a bridge toward a target.
- Angled launches. A basketball shot, a projectile and a long jump.
- Circular motion. A carousel, a wheel, centripetal acceleration, period and frequency.
- Relative motion. A boat crossing a river, an escalator, walking through a train car and raindrops on a window.

### Dynamics

- Horizontal surfaces with friction. A puck, a crate and a crate pulled by a rope at an angle.
- Inclined planes. A block sliding down, at rest, pulled up or given an initial uphill speed.
- Connected bodies. Two blocks on a string, a block on a table connected over a pulley to a hanging mass, and an Atwood machine.
- Apparent weight and g-forces. An elevator accelerating and braking, a swing at its lowest point.
- Circular motion. Friction in a turning car, convex and concave bridges, a vertical loop, a puck on a spinning disc and a conical pendulum.
- Springs. Hooke's law, extension under load and two springs.
- Gravitation. An orbiting satellite, circular orbital speed near the surface and weight on another planet.

### Momentum

- Inelastic collisions. Coupling train cars, a bullet lodging in a block and a snowball landing in a cart.
- Elastic collisions. Billiard balls and one puck striking another.
- Recoil and propulsion. Firing a cannon, jumping from a boat or cart, and a rocket.
- A projectile breaking into fragments.

### Energy

- Hill and ski jump. Speed at the bottom and height reached.
- Pendulum. Speed at the lowest point and string tension.
- Spring gun. Ball speed and height reached.
- Work done by friction. A puck on ice and a sled beyond the hill.
- Power. Lifting a load and driving uphill.

### Combined problems (EGE Part 2)

- A ballistic pendulum with a bullet striking a suspended block (momentum and energy).
- A puck sliding downhill and up a movable ramp (momentum and energy).
- A body moving from an incline onto rough ice (dynamics and energy).
- A ball on a string completing a vertical loop. What starting height keeps the string taut? (Circular dynamics and energy.)
- A spring launching a block onto a rough surface.

### Related EGE topics for later

- Statics. Levers, torque and ladder equilibrium.
- Hydrostatics. Buoyancy and floating bodies.
- Oscillations. Spring and simple pendulums.

## Sandbox goals

Keep set problems and numerical answers out for now. Implement several goals in the prototype and let players switch between them.

1. **Hit the zone.** Adjust push speed or starting height on the hill so the puck stops in a marked area on the ice.
2. **Stay on the ice.** Get the puck as far as possible without falling into water. Give Defis a funny reaction if it falls.
3. **Predict, then run.** Place a flag where the puck should stop, then watch the simulation. Use a marker without numbers.
4. **Hold on the hill.** Adjust angle or friction so the block stays put or slides exactly to a mark.
5. **Delivery.** Pass the puck to a friend at the far end of the ice. Stop it beside them.

Once there are set problems, consider an obstacle course where each obstacle is a scene with a goal.

## Possible future levels

The prototype only needs a sandbox with goals.

**How can you make it happen?** Students choose which controls to adjust to get the desired behavior.

- Get Defis downhill as fast as possible using angle, friction and starting position.
- Maximize acceleration or point it as close to vertically downward as possible.
- With Dynamics on, find the threshold angle (tg α = μ). The sled stays at rest at or below this angle and starts sliding only above it (tg α > μ).
- Stop the sled right at the edge of the ice.

**What changes?** Predict whether each quantity increases, decreases or stays the same, as in the EGE. Answer first, then check in the scene.

- Increase the slope angle. What happens to acceleration, normal force, kinetic friction and descent time?
- Increase Defis's mass. What happens to acceleration, friction and distance traveled on ice?
- Reduce the ice friction coefficient. What happens to stopping time and distance?
- Double the puck's initial speed. By what factor does stopping distance change?

**Optional challenges beyond the syllabus**

- Which hill shape gives the fastest descent, straight, convex or concave? Explore the brachistochrone.
- Ride down a movable hill that rolls away as Defis descends.
- From what height can Defis complete a vertical loop without falling?
- Connect several bodies with strings and pulleys so a load reaches its target.

**Ideas from the [references](references.md)**

- **Spot the mistake.** Find where Defis breaks the laws of physics by hovering over a cliff or sliding faster when heavier.
- **Make a meme.** Caption a frame of Defis after a funny failure.
- Call frictionless mode “Spherical Defis in a vacuum.”

## Prototype

- **Puck on ice.** Defis pushes a puck and friction slows it.
- **Hill and ice.** Defis rides a sled down a rough hill that levels out onto ice in one scene.
- **Layers.** Kinematics and Dynamics first. Add Momentum and Energy in the next version.
- **Character.** One round figure.
- **Goals.** Offer 2–3 of the goals above in a menu.

**Technology for this prototype.** Use one HTML page with JavaScript and canvas or SVG. No game engine or build step. Calculate constant-acceleration motion on each segment using mechanics formulas so the results match school physics exactly. Use only arrows and graphs on the scene for now. Publish from the public repository via GitHub Pages (still disabled at this stage). Double-click the file to run locally.

**Developer and review cycle.** Gemini writes the entire prototype from the [brief](prototype-task.md). Gemini can only read public pages and has no GitHub access, so the brief stands alone.

1. Gemini gives the files to the owner.
2. The owner tests the game personally, then passes the files to Claude.
3. Claude reviews the code and physics and records feedback.
4. Use feedback from the owner and Claude to prompt Gemini for revisions. Repeat until the version is satisfactory.
5. Claude adds the finished version to the repository and enables GitHub Pages.

**Out of scope for the prototype.** Set problems, points, saving, multiple characters and phones.

## Open questions

None. Awaiting the prototype files from Gemini.
