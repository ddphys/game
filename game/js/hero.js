'use strict';
window.DefisHero = (function (T, { ball, box, mesh, group }) {
  const HERO_NAME = 'Дефис';
  const up = new T.Vector3(0, 1, 0);
  const jointGeo = new T.CylinderGeometry(1, 1, 1, 8);
  const v = (x, y, z = 0) => new T.Vector3(x, y, z);
  function fitLink(mesh, a, b, r) {
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    const dir = new T.Vector3().subVectors(b, a);
    mesh.scale.set(r, Math.max(0.001, dir.length()), r);
    if (dir.lengthSq() > 1e-8) mesh.quaternion.setFromUnitVectors(up, dir.normalize());
  }
  const blush = new T.MeshStandardMaterial({ color: '#ff7a6b', roughness: 0.9, transparent: true, opacity: 0.55 });
  function makeHero(scene) {
    const root = group(scene),
      pose = group(root),
      face = group(pose);
    const belly = ball(pose, '#fd7526', 0, 0, 0, 0.69, 0.78, 0.54);
    const crown = ball(face, '#ff8937', 0, 0, 0, 0.51, 0.5, 0.48);
    crown.scale.x = 0.55;
    // Большие круглые глаза смотрят чуть вверх: так взгляд открытый и любопытный.
    const pupils = [];
    for (const side of [-1, 1]) {
      ball(face, '#fffdf2', side * 0.215, 0.07, 0.42, 0.205, 0.255, 0.11);
      const pupil = group(face);
      pupil.position.set(side * 0.2 + 0.03, 0.09, 0.515);
      ball(pupil, '#152e39', 0, 0, 0, 0.105, 0.135, 0.05);
      ball(pupil, '#ffffff', 0.035, 0.05, 0.045, 0.038, 0.045, 0.02);
      ball(pupil, '#ffffff', -0.03, -0.045, 0.045, 0.016, 0.018, 0.01);
      pupils.push(pupil);
      // Румянец
      ball(face, '#ff6f61', side * 0.36, -0.12, 0.36, 0.1, 0.06, 0.05).material = blush;
    }
    // Рот: в покое — чёрточка-«дефис» с приподнятыми уголками (лёгкая улыбка).
    const mouth = group(face);
    mouth.position.set(0.01, -0.15, 0.5);
    const smile = mesh(mouth, new T.TorusGeometry(0.15, 0.028, 6, 14, Math.PI * 0.55), '#60362c');
    smile.rotation.z = Math.PI + Math.PI * 0.225;
    smile.position.y = 0.13;
    const openMouth = ball(mouth, '#5a2a22', 0, -0.02, 0, 0.11, 0.1, 0.04);
    const hat = group(face);
    hat.position.y = 0.34;
    ball(hat, '#236797', 0, 0.19, -0.012, 0.552, 0.45, 0.48);
    const brim = mesh(hat, new T.CylinderGeometry(0.57, 0.55, 0.18, 14), '#194e7a', 0, 0.05, 0, 1, 1, 0.91);
    for (let i = 0; i < 14; i++) {
      const a = (i * Math.PI) / 7;
      box(brim, '#3173a4', 0.55 * Math.cos(a), 0, 0.55 * Math.sin(a), 0.034, 0.16, 0.033);
    }
    box(hat, '#ffd65e', 0.03, 0.06, 0.53, 0.32, 0.085, 0.05);
    const pom = ball(hat, '#ffd054', -0.07, 0.66, -0.02, 0.18, 0.18, 0.17);
    const limbs = [-1, 1].map(() => {
      const parts = [0, 1, 2].map((k) => mesh(pose, jointGeo, k === 2 ? '#763f2a' : '#f87c31'));
      return {
        parts,
        hand: ball(pose, '#ffab50', 0, 0, 0, 0.18, 0.19, 0.16),
        boot: ball(pose, '#305973', 0, 0, 0, 0.24, 0.156, 0.25),
      };
    });
    const stick = group(pose);
    box(stick, '#925c36', 0.24, -0.31, 0.09, 0.094, 0.98, 0.11).rotation.z = 0.43;
    box(stick, '#273f4b', 0.68, -0.73, 0.09, 0.59, 0.14, 0.16).rotation.z = 0.08;
    const spring = { angle: 0, rate: 0 };
    let previousMode = '';
    return function update(state, dt) {
      const m = state.motion,
        ice = state.scene === 'ice',
        swim = !ice && m.phase === 'splashed';
      const phase = state.phase === 'paused' ? state.resumePhase : state.phase;
      let mode = ice ? 'idle' : 'sled';
      if (phase === 'finished') mode = swim ? 'swim' : state.goalResult?.heroMood || 'idle';
      else if (phase === 'runup') mode = 'run';
      else if (ice && state.simTime > 0 && state.simTime < 0.75) mode = 'slip';
      const t = state.animTime,
        beat = Math.sin(t * 5),
        run = state.runupProgress;
      root.rotation.set(0, 0, 0);
      pose.rotation.set(0, 0, 0);
      root.scale.setScalar(1.34);
      if (ice)
        root.position.set(
          mode === 'run' ? -2.65 + 1.56 * run : state.phase === 'ready' ? -2.3 : -1.09,
          0,
          0.02,
        );
      else {
        root.position.set(m.worldX, m.worldY, 0);
        root.rotation.z =
          m.phase === 'fall'
            ? (-Math.PI * 2 * (state.simTime - state.plan.tIceEnd)) / state.plan.tFall
            : m.tiltAngle;
      }
      const lift = swim ? -0.91 + 0.05 * beat : ice ? 0 : 0.41;
      pose.position.set(0, lift, 0);
      const paused = state.phase === 'paused';
      if (previousMode !== mode && mode === 'idle') spring.angle = spring.rate = 0;
      previousMode = mode;
      let lean = 0;
      if (mode === 'slip') lean = 0.34 * Math.sin(t * 12);
      if (mode === 'run') lean = -0.21;
      if (mode === 'miss') lean = 0.2;
      if (mode === 'sled') lean = T.MathUtils.clamp(m.ax * 0.035, -0.18, 0.21);
      if (!paused) {
        const step = Math.min(0.03, dt);
        spring.rate += ((lean - spring.angle) * 78 - spring.rate * 9) * step;
        spring.angle += spring.rate * step;
      }
      const squash = 1 + 0.018 * beat + (mode === 'celebrate' ? 0.09 * Math.sin(t * 10) : 0);
      pose.scale.set(1 / squash, squash, 1);
      pose.rotation.z = spring.angle;
      const jump = mode === 'celebrate' ? 0.22 * Math.abs(Math.sin(t * 5)) : 0;
      const pelvis = v(0, 0.82 + jump),
        head = v(0.025, 1.44 + jump, 0.02);
      belly.position.copy(pelvis).lerp(head, 0.23);
      belly.rotation.z = -Math.atan2(head.x - pelvis.x, head.y - pelvis.y);
      belly.scale.y = 0.75;
      face.position.copy(head);
      face.rotation.z = mode === 'water' || mode === 'miss' ? -0.17 : mode === 'stuck' ? 0.13 * beat : 0;
      // Настроение рта: радость — широкая улыбка, промах — уголки вниз, вода и скольжение — «о!».
      const sad = mode === 'miss' || mode === 'water';
      const oh = mode === 'swim' || mode === 'slip' || mode === 'run';
      smile.visible = !oh;
      openMouth.visible = oh;
      mouth.rotation.z = sad ? Math.PI : 0;
      mouth.position.y = sad ? -0.2 : -0.15;
      const wide = mode === 'celebrate' ? 1.45 : sad ? 0.8 : 1;
      mouth.scale.set(wide, mode === 'celebrate' ? 1.4 : 1, 1);
      for (const pupil of pupils) {
        pupil.position.y = sad ? 0.04 : 0.09 + 0.01 * beat;
        pupil.scale.setScalar(mode === 'celebrate' || oh ? 1.12 : 1);
      }
      hat.rotation.z = -spring.angle * 0.8 + 0.042 * beat;
      pom.position.x = -0.07 + spring.rate * 0.044 + 0.028 * beat;
      stick.visible = ice && state.phase !== 'finished';
      for (const [i, side] of [-1, 1].entries()) {
        const limb = limbs[i];
        let elbow, hand, foot;
        const shoulder = pelvis.clone().lerp(head, 0.49);
        shoulder.x += side * 0.43;
        {
          let arm = 0.05 * beat,
            walk = 0;
          if (mode === 'run') {
            walk = side * Math.sin(run * 12);
            arm = side * 0.4 * Math.cos(run * 5);
          }
          if (mode === 'celebrate') arm = 0.94 + 0.14 * beat;
          if (mode === 'slip' || mode === 'swim') arm = 0.48 + side * 0.39 * Math.sin(t * 8);
          if (mode === 'stuck') arm = 0.37 + 0.19 * beat;
          if (mode === 'water' || mode === 'miss') arm = -0.15;
          const holdHat =
            mode === 'sled' && side === 1 && m.phase === 'slope' && state.params.alphaDeg > 26;
          elbow = v(side * 0.69, 0.98 + arm * 0.8 + jump, 0.03);
          hand = holdHat
            ? v(0.47, 1.83, 0.18)
            : v(side * (0.78 - 0.19 * arm), 0.8 + arm * 1.24 + jump, 0.2);
          foot = v(side * 0.34 + walk * 0.16, 0.15 + Math.max(0, walk * 0.23) + jump, 0.13);
        }
        fitLink(limb.parts[0], shoulder, elbow, 0.099);
        fitLink(limb.parts[1], elbow, hand, 0.092);
        fitLink(limb.parts[2], pelvis, foot, 0.108);
        limb.hand.position.copy(hand);
        limb.boot.position.copy(foot);
        if (i === 1) {
          stick.position.copy(hand);
          stick.rotation.z = mode === 'run' ? -1.35 * (1 - run) - 0.6 : -0.22;
        }
      }
      return root;
    };
  }
  return { HERO_NAME, makeHero };
})(THREE, DefisModels);
