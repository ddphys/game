'use strict';
/**
 * Векторы v, a, mg, N, Fтр — объёмные low-poly стрелки в плоскости движения.
 * Рисуются отдельным проходом поверх сцены (не прячутся за предметами),
 * длины строго пропорциональны величинам: масштабы постоянные, чтобы
 * стрелки можно было сравнивать между запусками и между собой.
 */
window.DefisVectors = (function (T) {
  // Метров сцены на единицу величины.
  const SCALE = { force: 0.16, v: 0.36, a: 0.8 };
  const MAX_LEN = 9;
  const SPEC = {
    mg: { color: '#e5483f', parts: [['m', false], ['g', true]] },
    N: { color: '#2d7fdc', parts: [['N', true]] },
    F: { color: '#f2911b', parts: [['F', true]], sub: 'тр' },
    v: { color: '#1fa36c', parts: [['v', true]] },
    a: { color: '#9150d6', parts: [['a', true]] },
  };
  const SHAFT_R = 0.105,
    HEAD_R = 0.3,
    HEAD_H = 0.68,
    RIM = 0.038;

  function shade(hex, k) {
    return new T.Color(hex).multiplyScalar(k);
  }

  function createVectors() {
    const scene = new T.Scene();
    scene.add(new T.HemisphereLight('#ffffff', '#8a7a6c', 1.9));
    const key = new T.DirectionalLight('#fff4e2', 1.6);
    key.position.set(-6, 14, 18);
    scene.add(key);

    // Общие геометрии: единичная длина вдоль +Y, основание в нуле.
    const shaftGeo = new T.CylinderGeometry(SHAFT_R, SHAFT_R, 1, 8, 1).translate(0, 0.5, 0);
    const shaftRim = new T.CylinderGeometry(SHAFT_R + RIM, SHAFT_R + RIM, 1, 8, 1).translate(0, 0.5, 0);
    const headGeo = new T.ConeGeometry(HEAD_R, HEAD_H, 10, 1).translate(0, HEAD_H / 2, 0);
    const headRim = new T.ConeGeometry(HEAD_R + RIM * 1.6, HEAD_H + RIM * 3.2, 10, 1).translate(
      0,
      HEAD_H / 2 - RIM * 0.9,
      0,
    );
    const capGeo = new T.SphereGeometry(SHAFT_R, 8, 6);
    const capRim = new T.SphereGeometry(SHAFT_R + RIM, 8, 6);
    // Значок центра масс: шарик, раскрашенный четвертями (тёмная — светлая).
    const dotGeo = new T.IcosahedronGeometry(0.19, 2).toNonIndexed();
    {
      const pos = dotGeo.attributes.position,
        colors = [];
      const dark = new T.Color('#203c48'),
        light = new T.Color('#fff6dc');
      for (let i = 0; i < pos.count; i += 3) {
        const cx = pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2),
          cy = pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2);
        const c = cx * cy > 0 ? dark : light;
        for (let k = 0; k < 3; k++) colors.push(c.r, c.g, c.b);
      }
      dotGeo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    }
    const dotRim = new T.IcosahedronGeometry(0.19 + RIM * 1.2, 2);

    function materials(hex) {
      const body = new T.MeshStandardMaterial({
        color: hex,
        emissive: shade(hex, 0.22),
        roughness: 0.5,
        metalness: 0,
        flatShading: true,
        transparent: true,
      });
      const rim = new T.MeshBasicMaterial({ color: shade(hex, 0.42), side: T.BackSide, transparent: true });
      return { body, rim };
    }

    function piece(parent, geo, rimGeo, mat) {
      const rim = new T.Mesh(rimGeo, mat.rim);
      const body = new T.Mesh(geo, mat.body);
      rim.renderOrder = 0;
      body.renderOrder = 1;
      parent.add(rim, body);
      return [rim, body];
    }

    function makeArrow(name) {
      const spec = SPEC[name];
      const mat = materials(spec.color);
      const root = new T.Group();
      const shaft = new T.Group(),
        head = new T.Group();
      piece(shaft, shaftGeo, shaftRim, mat);
      piece(root, capGeo, capRim, mat);
      piece(head, headGeo, headRim, mat);
      root.add(shaft, head);
      root.visible = false;
      scene.add(root);
      return { name, spec, mat, root, shaft, head, shown: 0, len: 0, tip: new T.Vector3(), dir: new T.Vector2() };
    }

    function makeDot(com) {
      const mat = materials('#203c48');
      if (com) {
        mat.body.color.set('#ffffff');
        mat.body.emissive.set('#3a3a3a');
        mat.body.vertexColors = true;
      }
      const root = new T.Group();
      piece(root, dotGeo, dotRim, mat);
      if (!com) root.scale.setScalar(0.6);
      root.visible = false;
      scene.add(root);
      return { root, mat, shown: 0 };
    }

    const arrows = { mg: makeArrow('mg'), N: makeArrow('N'), F: makeArrow('F'), v: makeArrow('v'), a: makeArrow('a') };
    const dots = [makeDot(true), makeDot(false), makeDot(false)];

    function fade(item, target, dt) {
      // Появление с лёгкой пружинкой; длина при этом остаётся честной.
      item.shown += (target - item.shown) * (1 - Math.exp(-dt * 14));
      if (Math.abs(target - item.shown) < 0.002) item.shown = target;
      const o = Math.min(1, item.shown * 1.4);
      item.mat.body.opacity = item.mat.rim.opacity = o;
      item.root.visible = item.shown > 0.01;
      return item.shown;
    }

    function place(arrow, from, dx, dy, value, scale, dt, on) {
      let len = Math.min(MAX_LEN, value * scale);
      const n = Math.hypot(dx, dy);
      const visible = on && len > 0.06 && n > 1e-6;
      const k = fade(arrow, visible ? 1 : 0, dt);
      if (!arrow.root.visible) return;
      if (visible) {
        arrow.ux = dx / n;
        arrow.uy = dy / n;
        arrow.len = len;
      }
      len = arrow.len;
      // Короткая стрелка — меньше наконечник, но не тоньше древко.
      const hs = Math.min(1, len / (HEAD_H * 2.1));
      // Кинематические стрелки чуть тоньше силовых: другой род величин.
      const thin = arrow.name === 'v' || arrow.name === 'a' ? 0.8 : 1;
      const pop = 0.75 + 0.25 * k;
      arrow.root.position.copy(from);
      arrow.root.rotation.set(0, 0, Math.atan2(arrow.uy, arrow.ux) - Math.PI / 2);
      arrow.root.scale.setScalar(pop);
      const shaftLen = Math.max(0.001, len / pop - HEAD_H * hs * 0.92);
      arrow.shaft.scale.set(thin, shaftLen, thin);
      arrow.head.position.y = shaftLen - HEAD_H * hs * 0.05;
      arrow.head.scale.set(Math.max(0.55, hs) * thin, hs, Math.max(0.55, hs) * thin);
      arrow.tip.set(from.x + arrow.ux * len, from.y + arrow.uy * len, from.z);
      arrow.dir.set(arrow.ux, arrow.uy);
    }

    const origin = new T.Vector3(),
      upper = new T.Vector3(),
      aFrom = new T.Vector3();

    function update(s, dt) {
      const m = s.motion;
      const alive = m && m.phase !== 'splashed';
      const dyn = alive && s.useDynamics,
        kin = alive && s.useKinematics;
      if (alive) {
        // Точка приложения — центр тела (шайба или Дефис на санках).
        const tilt = m.tiltAngle || 0;
        const nx = -Math.sin(tilt),
          ny = Math.cos(tilt);
        const lift = s.scene === 'ice' ? 0.125 : 1.25;
        origin.set(m.worldX + nx * lift, m.worldY + ny * lift, 0);
        // При включённой динамике v и a уходят с центра, чтобы не слиться с силами:
        // у шайбы — на точку над ней, у санок — вниз, к полозьям (над головой Дефиса тесно).
        const up = dyn ? (s.scene === 'ice' ? 1.25 : -0.95) : 0;
        upper.set(origin.x + nx * up, origin.y + ny * up, 0);
        // Если a смотрит туда же, куда v, сдвигаем её параллельно, чтобы стрелки не легли друг на друга.
        const sameWay = m.speed > 0.05 && m.vx * m.ax + m.vy * m.ay > 0.95 * m.speed * Math.hypot(m.ax, m.ay);
        const shift = sameWay ? (dyn && s.scene !== 'ice' ? 0.55 : 0.85) : 0;
        aFrom.set(upper.x + nx * shift, upper.y + ny * shift, 0);
        const f = m.forces;
        place(arrows.mg, origin, 0, -1, f.mg, SCALE.force, dt, dyn);
        place(arrows.N, origin, f.nDirX, f.nDirY, f.N, SCALE.force, dt, dyn);
        place(arrows.F, origin, f.fTrDirX, f.fTrDirY, f.fTr, SCALE.force, dt, dyn);
        place(arrows.v, upper, m.vx, m.vy, m.speed, SCALE.v, dt, kin);
        place(arrows.a, aFrom, m.ax, m.ay, Math.hypot(m.ax, m.ay), SCALE.a, dt, kin);
        dots[0].root.position.copy(origin);
        dots[1].root.position.copy(upper);
        dots[2].root.position.copy(aFrom);
      } else {
        for (const a of Object.values(arrows)) place(a, origin, 0, 1, 0, 1, dt, false);
      }
      fade(dots[0], dyn || (kin && !dyn) ? 1 : 0, dt);
      fade(dots[1], kin && dyn ? 1 : 0, dt);
      fade(dots[2], kin && arrows.a.root.visible && aFrom.distanceTo(upper) > 0.01 ? 1 : 0, dt);
    }

    function render(renderer, camera) {
      renderer.clearDepth();
      renderer.render(scene, camera);
    }

    // Данные для подписей: остриё в мире и направление стрелки.
    function labels() {
      return Object.values(arrows)
        .filter((a) => a.root.visible && a.shown > 0.4)
        .map((a) => ({ spec: a.spec, tip: a.tip, dir: a.dir, alpha: Math.min(1, a.shown) }));
    }

    function segments() {
      return Object.values(arrows)
        .filter((a) => a.root.visible)
        .map((a) => ({ from: a.root.position, tip: a.tip }));
    }

    return { update, render, labels, segments };
  }

  return { createVectors, SCALE };
})(THREE);
