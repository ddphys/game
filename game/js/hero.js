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
  function makeHero(scene) {
    const root = group(scene),
      pose = group(root),
      face = group(pose);
    const belly = ball(pose, '#fd7526', 0, 0, 0, 0.69, 0.78, 0.54);
    const crown = ball(face, '#ff8937', 0, 0, 0, 0.51, 0.5, 0.48);
    crown.scale.x = 0.55;
    for (const side of [-1, 1]) {
      ball(face, '#fff8dc', side * 0.227, 0.11, 0.411, 0.177, 0.208, 0.105);
      ball(face, '#152e39', side * 0.227 + 0.035, 0.107, 0.51, 0.087, 0.119, 0.048);
      ball(face, '#ffffff', side * 0.227 + 0.055, 0.157, 0.55, 0.023, 0.031, 0.015);
    }
    const mouth = box(face, '#60362c', 0.015, -0.138, 0.495, 0.268, 0.06, 0.044);
    const hat = group(face);
    hat.position.y = 0.26;
    ball(hat, '#236797', 0, 0.19, -0.012, 0.552, 0.45, 0.48);
    const brim = mesh(hat, new T.CylinderGeometry(0.57, 0.55, 0.18, 14), '#194e7a', 0, 0.05, 0, 1, 1, 0.91);
    for (let i = 0; i < 14; i++) {
      const a = (i * Math.PI) / 7;
      box(brim, '#3173a4', 0.55 * Math.cos(a), 0, 0.55 * Math.sin(a), 0.034, 0.16, 0.033);
    }
    box(hat, '#ffd65e', 0.045, 0.058, 0.504, 0.267, 0.077, 0.037);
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
        rig = state.ragdoll,
        ice = state.scene === 'ice',
        swim = !ice && m.phase === 'splashed';
      const phase = state.phase === 'paused' ? state.resumePhase : state.phase;
      let mode = ice ? 'idle' : 'sled';
      if (rig) mode = 'rag';
      else if (phase === 'finished') mode = swim ? 'swim' : state.goalResult?.heroMood || 'idle';
      else if (phase === 'runup') mode = 'run';
      else if (ice && state.simTime > 0 && state.simTime < 0.75) mode = 'slip';
      const t = rig ? rig.time : state.animTime,
        beat = Math.sin(t * 5),
        run = state.runupProgress;
      root.rotation.set(0, 0, 0);
      pose.rotation.set(0, 0, 0);
      root.scale.setScalar(rig ? 1 : 1.34);
      if (rig) root.position.set(0, 0, 0);
      else if (ice)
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
      const lift = rig ? 0 : swim ? -0.91 + 0.05 * beat : ice ? 0 : 0.41;
      pose.position.set(0, lift, 0);
      const paused = rig ? rig.paused : state.phase === 'paused';
      if (previousMode !== mode && (mode === 'idle' || mode === 'rag')) spring.angle = spring.rate = 0;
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
      const squash = rig ? 1 : 1 + 0.018 * beat + (mode === 'celebrate' ? 0.09 * Math.sin(t * 10) : 0);
      pose.scale.set(1 / squash, squash, 1);
      pose.rotation.z = rig ? 0 : spring.angle;
      const jump = mode === 'celebrate' ? 0.22 * Math.abs(Math.sin(t * 5)) : 0;
      let pelvis = v(0, 0.82 + jump),
        head = v(0.025, 1.44 + jump, 0.02);
      if (rig) {
        const p = rig.nodes.pelvis,
          h = rig.nodes.head;
        pelvis = v(p.x, p.y);
        head = v(h.x, h.y);
      }
      belly.position.copy(pelvis).lerp(head, 0.23);
      belly.rotation.z = -Math.atan2(head.x - pelvis.x, head.y - pelvis.y);
      belly.scale.y = rig ? Math.max(0.59, pelvis.distanceTo(head) * 0.85) : 0.75;
      face.position.copy(head);
      face.rotation.z = rig
        ? belly.rotation.z
        : mode === 'water' || mode === 'miss'
          ? -0.17
          : mode === 'stuck'
            ? 0.13 * beat
            : 0;
      mouth.rotation.z = mode === 'miss' || mode === 'water' ? -0.23 : 0;
      mouth.scale.y = mode === 'swim' ? 0.135 : 0.06;
      hat.rotation.z = -spring.angle * 0.8 + (rig ? 0 : 0.042 * beat);
      pom.position.x = -0.07 + spring.rate * 0.044 + 0.028 * beat;
      stick.visible = ice && !rig && state.phase !== 'finished';
      for (const [i, side] of [-1, 1].entries()) {
        const limb = limbs[i],
          prefix = i ? 'right' : 'left';
        let elbow, hand, foot;
        const shoulder = pelvis.clone().lerp(head, 0.49);
        shoulder.x += side * 0.43;
        if (rig) {
          const n = rig.nodes;
          elbow = v(n[prefix + 'Elbow'].x, n[prefix + 'Elbow'].y, 0.03);
          hand = v(n[prefix + 'Hand'].x, n[prefix + 'Hand'].y, 0.08);
          foot = v(n[prefix + 'Boot'].x, n[prefix + 'Boot'].y, 0.1);
        } else {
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
