# Defis on Ice prototype brief

Gemini, use this self-contained brief without repository access. The owner will pass the finished files on for review and revision.

## Game

Build a browser game that teaches mechanics for the Unified State Exam (EGE). Teachers can project it in class and students can play independently. Start with a **sandbox without set problems**. Students change conditions, start the motion and watch what happens. Every run has a goal.

**Defis** is a funny, round character. Kinematics and Dynamics each add a layer of arrows, graphs and sliders.

## Technical requirements

- Use only HTML, CSS and plain JavaScript. No frameworks, libraries, build step, npm or online resources such as CDNs, fonts or linked images.
- Use classic `<script src="...">` tags. Avoid ES modules so double-clicking `index.html` works from disk over `file://`.
- Use relative paths throughout for publication in a GitHub Pages subfolder.
- Draw with Canvas 2D. Account for `devicePixelRatio` to keep high-density displays sharp.
- Target a 16:9 computer screen or projector and resize the scene with the window. No phone support needed.
- Use a Russian interface with buttons and fonts large enough for the back row.
- Draw Defis, ice, hill and water in code. No external images.
- Write code comments in Russian. Separate physics from drawing.

## Files

```text
prototype/
  index.html     Markup and script tags
  style.css      Panel and button styles
  js/physics.js  Formulas and motion only, no drawing or DOM
  js/hero.js     Defis drawing and animation
  js/scene.js    Scenes, arrows, trail and graphs
  js/ui.js       Panel, toggles, sliders, buttons and goal selection
  js/main.js     Game loop, state and integration
  tests.html     Check physics.js formulas and show green/red results on the page
  README.md      How to run the game and find each component
```

Add files if needed. Keep the physics in `physics.js`.

## Scenes

### 1. Puck on ice

A long ice sheet ends in a drop into water on the right. Defis stands beside the puck on the left. On Start (`Запуск`), Defis takes a run-up and pushes the puck with a hockey stick or hand. Friction slows the sliding puck.

- Set initial speed v₀ with the push speed slider (`Скорость толчка`).
- Acceleration is constant. Use a = −μg with Dynamics on, or a = −aₖ from the slider with only Kinematics on.
- The puck stops after t = v₀/|a|, having traveled s = v₀²/(2|a|).
- If s exceeds the length of the ice, the puck goes over the edge. Model a horizontal launch until it hits the water, then show a splash.

### 2. Hill and ice

A rough slope on the left, such as a snowy hill, blends smoothly into level ice ending above water on the right. Defis sits on a sled on the slope. On Start, Defis and the sled descend as one body.

- Sliders set slope angle α and starting position (distance d along the slope).
- On the slope, a₁ = g(sin α − μ₁ cos α), where μ₁ is the slope friction coefficient.
- If tg α ≤ μ₁, the sled **stays put**. Defis squirms and shrugs. Static friction equals mg sin α and points uphill.
- At the bottom, retain speed v₁ = √(2a₁d) and turn the velocity along the ice. Assume a smooth, lossless transition.
- On the ice, a₂ = −μ₂g, where μ₂ is the ice friction coefficient. Continue as in scene 1, including the fall into water.

### Motion

Use constant acceleration on each segment. Calculate position and velocity from the start of that segment with s = v₀t + at²/2 and v = v₀ + at. Solve stopping and transition times exactly. Do not use a physics engine or stepwise integration that accumulates error.

Use g = 9.8 m/s², meters throughout and one pixel scale. Apply the time multiplier under Controls for slow motion.

## Physics layers

Put four toggles at the top of the panel. Kinematics (`Кинематика`) and Dynamics (`Динамика`) work independently in any combination. Show Momentum (`Импульс`) and Energy (`Энергия`) disabled with a “coming soon” tooltip (`скоро`).

**Kinematics on**

- Draw distinct colored velocity and acceleration arrows labeled v and a at the moving body.
- Mark positions at equal time intervals (e.g. 0.5 s). The strobe dots bunch up as the body slows.
- Plot x(t) and v(t) live in a corner. Keep the previous run faintly visible for comparison.
- With Dynamics off, let players set ice deceleration and downhill acceleration with sliders.

**Dynamics on**

- Draw labeled force arrows on the body for gravity mg, normal force N and friction Fтр. Keep lengths proportional to forces.
- Add sliders for mass, separate slope and ice friction coefficients, and slope angle in scene 2.
- Derive acceleration from forces. Disable manual acceleration. Mass must change arrow lengths without changing motion. This lesson is essential.

**Both off.** Use default friction and hide arrows and graphs.

**No numbers in the scene yet.** Omit speed and force values and numbered axis ticks. Show only arrows, letter labels, grids and graphs. Use “less / more” (`меньше / больше`) on sliders without values.

## Goals menu

1. **Hit the zone** (`Попади в зону`). Stop inside the colored area on the ice.
2. **Stay out of the water** (`Не упади в воду`). Go as far as possible without falling. Mark the best attempt with a flag on the ice.
3. **Predict and check** (`Угадай и проверь`). Before starting, place a flag on the ice at the predicted stop. Show how close it was after the body stops.

Skip points, stars and leaderboards. Show the result through Defis's reaction and a short message such as “Got it!” (`Есть!`), “Almost!” (`Почти!`) or “Splash!” (`Буль!`).

## Defis

Draw a bright, friendly, slightly clumsy cartoon character with the soft round shapes of a playful platformer. Give Defis a teardrop body, big eyes, short arms and legs, a knit hat with a dash stripe and a hyphen mouth at rest.

**Playful body physics is the main attraction.** The springy body and hat lag and wobble during acceleration and braking. Defis tumbles and lands with a comic splat. Keep these effects cosmetic. The body's center must follow the Motion formulas exactly.

Animate smoothly in code.

- Idle by swaying, blinking and occasionally looking around.
- Run up and push the puck in scene 1.
- Ride the sled in scene 2 and hold the hat on steep slopes.
- Slip and struggle comically to balance.
- Jump for joy on success.
- Wave both arms and clutch the head on a miss.
- Splash when Defis falls in (scene 2) or the puck hits water (scene 1). Defis resurfaces or looks on sadly, respectively.
- Squirm and shrug if the sled stays put.

Store the name `Дефис` (spelled with `е`) in one constant.

## Controls

- Buttons for Start (`Запуск`), Reset (`Сброс`) and Pause (`Пауза`).
- Time scales of ×1, ×0.5 and ×0.25 for classroom analysis.
- Switch between Ice (`Лёд`) and Hill (`Горка`).
- Space starts or pauses. R resets.
- Lock sliders during motion. After stopping, allow changes and another run.

## Tests (`tests.html`)

Double-click to run the `physics.js` checks and display the list of results.

- Ice stopping distance and time match v₀²/(2μg) and v₀/(μg).
- Downhill acceleration is g(sin α − μ cos α).
- The body stays still for tg α ≤ μ.
- Speed at the bottom is √(2a₁d).
- Mass has no effect on motion.
- Detect a fall into water when stopping distance exceeds ice length.

## Exclusions

Leave out set problems, numerical answers, points, saving, audio, mobile support and extra characters. Never load anything from the internet.

## Delivery

Return **each file in full** in its own code block with the path above it (e.g. `prototype/js/physics.js`). Never use “rest unchanged” shortcuts. End with a short list of completed work, simplifications and anything that failed.

## Before delivery

- [ ] Double-clicking `index.html` works without console errors.
- [ ] Both scenes work, switch and reset.
- [ ] All four Kinematics and Dynamics combinations behave as specified.
- [ ] The sled stays still for tg α ≤ μ.
- [ ] Mass changes arrows without changing motion.
- [ ] ×0.25 works. Graphs and strobe marks match the motion.
- [ ] All three goals work and Defis reacts.
- [ ] No numbers appear anywhere in the scene.
- [ ] All `tests.html` checks pass.
