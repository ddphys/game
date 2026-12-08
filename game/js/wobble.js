'use strict';
/**
 * Честная болтанка: маятник и пружинка с подвесом, который движется как угодно.
 * Без графики и DOM. Всё в плоскости движения (x — вдоль льда, y — вверх), СИ.
 *
 * Шаг делается по скачку скорости подвеса Δv за время dt. В системе подвеса груз
 * получает −Δv, а плавное ускорение a — это просто Δv = a·dt. Так одним правилом
 * учитываются и равноускоренное движение, и мгновенный поворот скорости у подножия горки.
 */
window.DefisWobble = (function () {
  const G = 9.8;
  const MAX_SUBSTEP = 1 / 240;

  /** Маятник: угол phi от вертикали вниз, phi > 0 — груз отклонён в сторону +x. */
  function createPendulum(length, damping) {
    return { l: length, c: damping, phi: 0, w: 0 };
  }

  function stepPendulum(p, dvx, dvy, dt) {
    const n = Math.max(1, Math.ceil(dt / MAX_SUBSTEP)),
      h = dt / n;
    for (let i = 0; i < n; i++) {
      // Касательная к дуге: t = (cos φ, sin φ); груз в системе подвеса получает −Δv.
      const c = Math.cos(p.phi),
        s = Math.sin(p.phi);
      p.w += (-(dvx * c + dvy * s) / n - G * s * h) / p.l;
      p.w *= Math.exp(-p.c * h);
      p.phi += p.w * h;
    }
  }

  /** Угол равновесия при постоянном ускорении подвеса (ax, ay): tg φ = −ax / (g + ay). */
  function equilibriumAngle(ax, ay) {
    return Math.atan2(-ax, G + ay);
  }

  /**
   * Пружинка: груз смещается вдоль оси (ux, uy) пружинки-подставки (помпон на макушке).
   * x'' = −ω²x − c·x' + (g⃗ − a⃗)·u.
   */
  function createSpring(omega, damping) {
    return { k: omega * omega, c: damping, x: 0, v: 0 };
  }

  function stepSpring(sp, dvx, dvy, ux, uy, dt) {
    const n = Math.max(1, Math.ceil(dt / MAX_SUBSTEP)),
      h = dt / n;
    const kick = -(dvx * ux + dvy * uy) / n,
      gravity = -G * uy;
    for (let i = 0; i < n; i++) {
      sp.v += kick + (gravity - sp.k * sp.x) * h;
      sp.v *= Math.exp(-sp.c * h);
      sp.x += sp.v * h;
    }
  }

  /**
   * Следит за точкой подвеса по её положению на кадрах и считает Δv.
   * Слишком большая скорость означает телепорт (сброс, смена сцены) — тогда пинка нет.
   */
  function createTracker(maxSpeed = 45) {
    return { x: 0, y: 0, vx: 0, vy: 0, ready: false, maxSpeed };
  }

  function track(tr, x, y, dt) {
    if (!(dt > 0)) return null;
    if (!tr.ready) {
      Object.assign(tr, { x, y, vx: 0, vy: 0, ready: 'pos' });
      return null;
    }
    const vx = (x - tr.x) / dt,
      vy = (y - tr.y) / dt;
    tr.x = x;
    tr.y = y;
    if (Math.hypot(vx, vy) > tr.maxSpeed) {
      tr.vx = tr.vy = 0;
      tr.ready = 'pos';
      return 'teleport';
    }
    if (tr.ready === 'pos') {
      // Вторая точка: скорость известна, скачка ещё нет.
      tr.vx = vx;
      tr.vy = vy;
      tr.ready = true;
      return null;
    }
    const dv = { x: vx - tr.vx, y: vy - tr.vy };
    tr.vx = vx;
    tr.vy = vy;
    return dv;
  }

  return { G, createPendulum, stepPendulum, equilibriumAngle, createSpring, stepSpring, createTracker, track };
})();
