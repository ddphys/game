# Defis on Ice v3 • A low-poly 3D diorama in Three.js

2026-12-08. ChatGPT, **port v2 to 3D** while preserving all logic and physics. The owner supplies v2 as a single file, `defis-na-ldu-ragdoll.html`. This brief is self-contained. Repository access is optional.

## Game

This browser sandbox teaches mechanics for the Unified State Exam (EGE). Teachers project it in class and students play independently. The star is **Defis**, a funny, round character. Students change conditions, start the motion and watch what happens. Each run has a goal.

Check every decision against these principles.

1. **Make body physics funny.** Let Defis slip, tumble, fall and splash into the water.
2. **Make physics hands-on.** Students change conditions and immediately see the result.
3. **Give every action a goal.**
4. **Keep the physics accurate.** School formulas must determine the center of mass, velocity and timing exactly. Wobbling limbs, body and hat, and comic tumbles are cosmetic and must never change the answer.

## Preserve from v2

- Keep `DefisPhysics` from the attachment separate and independent of graphics. Preserve `buildMotionPlan`, `evaluateMotion`, `computeForces`, `getStrobePoints`, `sampleGraphSeries` and `evaluateGoal`. Keep all formulas, defaults and scene geometry in meters unchanged.
- **Ice** (`Лёд`). Defis pushes a puck with a stick. **Hill** (`Горка`). Defis rides a sled downhill onto the ice. In both scenes the ice ends in a drop into water.
- Kinematics (`Кинематика`) and Dynamics (`Динамика`) toggle independently in any combination. Keep Momentum (`Импульс`) and Energy (`Энергия`) disabled and marked “coming soon” (`скоро`).
- Kinematics shows v and a arrows, strobe positions at equal time intervals, and x(t) and v(t) graphs with the previous run faintly visible. With Dynamics off, players set accelerations with sliders.
- Dynamics shows mg, N and Fтр arrows and sliders for mass, slope and ice friction, and angle. Mass changes the arrows without changing motion. For tg α ≤ μ, the sled stays still and Defis shrugs.
- Keep Hit the zone (`Попади в зону`), Stay out of the water (`Не упади в воду`) and Predict and check (`Угадай и проверь`). Click the ice to place a prediction flag. Keep Defis's reactions and the messages `Есть!`, `Почти!`, `Мимо!` and `Буль!`.
- Keep ×1, ×0.5 and ×0.25 speeds, Start (`Запуск`), Pause (`Пауза`), Reset (`Сброс`), Space and R.
- In Free mode (`Свободный режим`), drag Defis by an arm, leg or torso with the mouse for ragdoll motion. Keep the restore button (`Вернуть Дефиса`).
- **No numbers on the scene.** Omit values and numbered ticks. Use only arrows, letters, grids and graphs. Label sliders “less / more” (`меньше / больше`) without numbers.
- Keep the interface in Russian and the name `Дефис` in one constant.

## Main goal

Use the **visual style** of Poly Bridge as a reference. The low-poly 3D scene should look like a toy diorama.

### Technology

- Pin the **Three.js** version. You may use a CDN via an import map. Use one HTML file or several files.
- Use any libraries you genuinely need, including cannon-es or Rapier for cosmetic ragdoll physics, GSAP for animation and Three.js post-processing.
- Any ready-made models and assets are allowed. Build an original Defis from primitives.
- Support GitHub Pages and a school laptop browser with integrated graphics. Target 60 fps, shadow maps of 1024–2048 and `pixelRatio` at most 2.

### Scene

- View the scene from above and to one side, about 25–35° above the horizon, showing tops and sides. Keep motion in one plane (x along the ice, y up). View it obliquely. Follow the body smoothly with little rotation.
- Set the ice, hill and shore on an island surrounded by water. Expose layers of soil and rock in cross-section.
- Use one directional sun casting soft shadows from all objects, plus soft diffuse light. Use flat shading and keep the look stylized.
- Use the same clean, saturated palette in both scenes. Combine turquoise water, white and blue snow, translucent blue ice, warm sandy brown earth, dark green firs and a soft sky gradient.
- Favor a few large, legible shapes. Place 5–10 firs, a couple of rocks and a cabin or bench by the shore. Keep attention on Defis.
- Add gentle low-poly waves and a splash on impact.

### Defis in 3D

- Make the soft orange teardrop body the brightest spot. Give Defis big eyes, a hyphen mouth, a blue knit hat with a yellow dash stripe and pom-pom, and short arms and legs.
- Make Defis **larger than in v2**, about 1/8 of the screen height so the back row can see. Visual size must not affect physics.
- Use springy lag in the body, hat and pom-pom during acceleration and braking, squash and stretch, a tumble and a splash. Keep the body's center exactly at the point returned by `evaluateMotion`.
- Retain all v2 animations. Idle, run up and swing the stick, ride the sled while holding the hat on steep slopes, slip, celebrate, miss, look sad at the water, swim and react to a stuck sled.

### Arrows and graphs

- Draw thick, distinctively colored v, a, mg, N and Fтр arrows with letter labels in the plane of motion, **always above the scene**. You may project scene points onto a 2D overlay. Prevent arrows from overlapping Defis or each other, a problem on the v2 hill.
- Use translucent copies of the puck or sled on the ice as strobe marks.
- Draw a large arc labeled α at the foot of the hill.
- Overlay compact x(t) and v(t) graph cards.

### Interface

Use a full-screen scene with compact translucent panels over it. The white panels took up a third of the screen in v2. Put sliders in a slide-out panel or one row at the bottom. Use large buttons and fonts for projection.

## Checks

In `tests.html` or a test section, pass every v1 physics check.

- Stopping distance and time are v₀²/(2μg) and v₀/(μg).
- Downhill acceleration is a = g(sin α − μ cos α).
- For tg α ≤ μ, the body stays still and Fтр = mg sin α.
- Speed at the bottom is √(2a₁d).
- Mass has no effect on motion.
- The body falls into water if the stopping distance exceeds the length of the ice.

Check that the browser console has no errors. Before delivery, verify the following.

- [ ] Both scenes share the same toy diorama style with shadows.
- [ ] Defis is large, bright and funny in motion. The body's center follows the formulas exactly.
- [ ] Every Kinematics and Dynamics combination behaves as in v2.
- [ ] Arrows appear over the scene without overlapping Defis.
- [ ] Goals, slow motion and Free mode work.
- [ ] No numbers appear anywhere in the scene.
- [ ] A typical laptop runs at 60 fps.

## Delivery

Return **each file in full** in a separate code block with the path above it. Never use “rest unchanged” shortcuts. End with a list of completed work, simplifications, libraries and assets used, and their sources.
