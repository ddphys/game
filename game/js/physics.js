/**
 * Физический модуль игры «Дефис на льду».
 * Содержит только формулы и расчёт кусочно-равноускоренного движения,
 * без зависимостей от DOM и Canvas.
 */
(function (root) {
  'use strict';

  var G = 9.8; // Ускорение свободного падения, м/с²
  var EPS = 1e-9;

  // Геометрия сцен и значения по умолчанию (в метрах и безразмерных коэффициентах)
  var DEFAULTS = {
    iceLength: 20,        // Длина горизонтального ледяного участка, м
    waterDrop: 2.6,       // Высота обрыва от льда до поверхности воды, м
    slopeMaxLength: 13,   // Максимальная длина склона, м
    muIceDefault: 0.16,   // Трение на льду по умолчанию (когда оба слоя выключены)
    muSlopeDefault: 0.18, // Трение на горке по умолчанию (когда оба слоя выключены)
    strobeInterval: 0.5   // Интервал стробоскопа, с
  };

  /**
   * Вычисляет модуль ускорения торможения на горизонтальном льду (|a| > 0).
   */
  function getIceDeceleration(params) {
    if (params.useDynamics) {
      return Math.max(0.01, params.muIce) * G;
    }
    if (params.useKinematics) {
      return Math.max(0.05, params.aIceManual);
    }
    return DEFAULTS.muIceDefault * G;
  }

  /**
   * Вычисляет ускорение на наклонной горке и признак покоя (tg α ≤ μ₁).
   * Возвращает { a1, isStuck, muSlope }.
   */
  function getSlopeAcceleration(params) {
    var alpha = params.alpha;
    var muSlope;

    if (params.useDynamics) {
      muSlope = Math.max(0, params.muSlope);
    } else if (params.useKinematics) {
      var aManual = Math.max(0, params.aSlopeManual);
      return {
        a1: aManual,
        isStuck: aManual <= EPS,
        muSlope: 0
      };
    } else {
      muSlope = DEFAULTS.muSlopeDefault;
    }

    // Условие покоя на наклонной плоскости: tg(α) ≤ μ₁
    if (Math.tan(alpha) <= muSlope + EPS) {
      return {
        a1: 0,
        isStuck: true,
        muSlope: muSlope
      };
    }

    var a1 = G * (Math.sin(alpha) - muSlope * Math.cos(alpha));
    if (a1 <= EPS) {
      return {
        a1: 0,
        isStuck: true,
        muSlope: muSlope
      };
    }

    return {
      a1: a1,
      isStuck: false,
      muSlope: muSlope
    };
  }

  /**
   * Строит точный план кусочно-равноускоренного движения для сцены 1 или сцены 2.
   * Масса (params.mass) сохраняется только для расчёта сил и не влияет на кинематику.
   */
  function buildMotionPlan(rawParams) {
    var params = {
      scene: rawParams.scene || 'ice', // 'ice' | 'slope'
      useKinematics: Boolean(rawParams.useKinematics),
      useDynamics: Boolean(rawParams.useDynamics),
      v0: rawParams.v0 !== undefined ? rawParams.v0 : 7.5,
      alpha: rawParams.alpha !== undefined ? rawParams.alpha : (25 * Math.PI / 180),
      d: rawParams.d !== undefined ? rawParams.d : 8,
      mass: rawParams.mass !== undefined ? rawParams.mass : 2.0,
      muIce: rawParams.muIce !== undefined ? rawParams.muIce : DEFAULTS.muIceDefault,
      muSlope: rawParams.muSlope !== undefined ? rawParams.muSlope : DEFAULTS.muSlopeDefault,
      aIceManual: rawParams.aIceManual !== undefined ? rawParams.aIceManual : 1.6,
      aSlopeManual: rawParams.aSlopeManual !== undefined ? rawParams.aSlopeManual : 2.5,
      iceLength: rawParams.iceLength !== undefined ? rawParams.iceLength : DEFAULTS.iceLength,
      waterDrop: rawParams.waterDrop !== undefined ? rawParams.waterDrop : DEFAULTS.waterDrop
    };

    var L = params.iceLength;
    var H = params.waterDrop;
    var aIceMag = getIceDeceleration(params);
    var muIceEffective = aIceMag / G;
    var tFall = Math.sqrt((2 * H) / G);

    if (params.scene === 'ice') {
      var v0 = Math.max(0, params.v0);
      var sStop = (v0 * v0) / (2 * aIceMag);
      var tStop = v0 / aIceMag;
      var fallsInWater = sStop > L + EPS;

      var tIceEnd;
      var vEdge = 0;
      var stopIceX = null;
      var splashX = null;
      var totalTime;
      var maxSpeed = v0;
      var maxPathS;

      if (!fallsInWater) {
        tIceEnd = tStop;
        stopIceX = sStop;
        totalTime = tStop;
        maxPathS = sStop;
      } else {
        // Точное решение v0 * t - 0.5 * aIceMag * t^2 = L
        var disc = Math.max(0, v0 * v0 - 2 * aIceMag * L);
        vEdge = Math.sqrt(disc);
        tIceEnd = (v0 - vEdge) / aIceMag;
        splashX = L + vEdge * tFall;
        totalTime = tIceEnd + tFall;
        maxSpeed = Math.max(v0, Math.hypot(vEdge, G * tFall));
        maxPathS = splashX;
      }

      return {
        scene: 'ice',
        params: params,
        isStuck: v0 <= EPS,
        alpha: 0,
        d: 0,
        a1: 0,
        v1: v0,
        tSlopeEnd: 0,
        a2: -aIceMag,
        aIceMag: aIceMag,
        muSlopeEffective: 0,
        muIceEffective: muIceEffective,
        sIceStopTheoretical: sStop,
        tIceStopTheoretical: tStop,
        fallsInWater: fallsInWater,
        tIceEnd: tIceEnd,
        vEdge: vEdge,
        tFall: fallsInWater ? tFall : 0,
        stopIceX: stopIceX,
        splashX: splashX,
        totalTime: totalTime,
        maxPathS: maxPathS,
        maxSpeed: maxSpeed,
        iceLength: L,
        waterDrop: H
      };
    }

    // Сцена 2: «Горка и лёд»
    var slopeInfo = getSlopeAcceleration(params);
    var d = Math.max(0.5, params.d);
    var alpha = params.alpha;

    if (slopeInfo.isStuck) {
      return {
        scene: 'slope',
        params: params,
        isStuck: true,
        alpha: alpha,
        d: d,
        a1: 0,
        v1: 0,
        tSlopeEnd: 0,
        a2: -aIceMag,
        aIceMag: aIceMag,
        muSlopeEffective: slopeInfo.muSlope,
        muIceEffective: muIceEffective,
        sIceStopTheoretical: 0,
        tIceStopTheoretical: 0,
        fallsInWater: false,
        tIceEnd: 0,
        vEdge: 0,
        tFall: 0,
        stopIceX: null,
        splashX: null,
        totalTime: 0,
        maxPathS: 0,
        maxSpeed: 0,
        iceLength: L,
        waterDrop: H
      };
    }

    var a1 = slopeInfo.a1;
    var tSlopeEnd = Math.sqrt((2 * d) / a1);
    var v1 = Math.sqrt(2 * a1 * d);

    var sIceStop = (v1 * v1) / (2 * aIceMag);
    var tIceStop = v1 / aIceMag;
    var slopeFalls = sIceStop > L + EPS;

    var tIceDuration;
    var vEdgeSlope = 0;
    var stopIceXSlope = null;
    var splashXSlope = null;
    var totalTimeSlope;
    var maxSpeedSlope = v1;
    var maxPathSSlope;

    if (!slopeFalls) {
      tIceDuration = tIceStop;
      stopIceXSlope = sIceStop;
      totalTimeSlope = tSlopeEnd + tIceDuration;
      maxPathSSlope = d + sIceStop;
    } else {
      var disc2 = Math.max(0, v1 * v1 - 2 * aIceMag * L);
      vEdgeSlope = Math.sqrt(disc2);
      tIceDuration = (v1 - vEdgeSlope) / aIceMag;
      splashXSlope = L + vEdgeSlope * tFall;
      totalTimeSlope = tSlopeEnd + tIceDuration + tFall;
      maxSpeedSlope = Math.max(v1, Math.hypot(vEdgeSlope, G * tFall));
      maxPathSSlope = d + splashXSlope;
    }

    return {
      scene: 'slope',
      params: params,
      isStuck: false,
      alpha: alpha,
      d: d,
      a1: a1,
      v1: v1,
      tSlopeEnd: tSlopeEnd,
      a2: -aIceMag,
      aIceMag: aIceMag,
      muSlopeEffective: slopeInfo.muSlope,
      muIceEffective: muIceEffective,
      sIceStopTheoretical: sIceStop,
      tIceStopTheoretical: tIceStop,
      fallsInWater: slopeFalls,
      tIceEnd: tSlopeEnd + tIceDuration,
      vEdge: vEdgeSlope,
      tFall: slopeFalls ? tFall : 0,
      stopIceX: stopIceXSlope,
      splashX: splashXSlope,
      totalTime: totalTimeSlope,
      maxPathS: maxPathSSlope,
      maxSpeed: maxSpeedSlope,
      iceLength: L,
      waterDrop: H
    };
  }

  /**
   * Вычисляет силы (в ньютонах) и их единичные направления в мировых координатах (x вправо, y вверх).
   */
  function computeForces(plan, phase) {
    var m = plan.params.mass;
    var mg = m * G;
    var alpha = plan.alpha;

    if (phase === 'fall' || phase === 'splashed') {
      return {
        mg: mg,
        N: 0,
        fTr: 0,
        nDirX: 0,
        nDirY: 1,
        fTrDirX: -1,
        fTrDirY: 0
      };
    }

    if (phase === 'slope' || phase === 'stuck' || phase === 'ready_slope') {
      var cosA = Math.cos(alpha);
      var sinA = Math.sin(alpha);
      var N = mg * cosA;
      var fTr = plan.isStuck ? (mg * sinA) : (plan.muSlopeEffective * N);
      return {
        mg: mg,
        N: N,
        fTr: fTr,
        nDirX: sinA,
        nDirY: cosA,
        fTrDirX: -cosA,
        fTrDirY: sinA
      };
    }

    if (phase === 'ice') {
      return {
        mg: mg,
        N: mg,
        fTr: plan.muIceEffective * mg,
        nDirX: 0,
        nDirY: 1,
        fTrDirX: -1,
        fTrDirY: 0
      };
    }

    // Остановка или ожидание на ровном льду
    return {
      mg: mg,
      N: mg,
      fTr: 0,
      nDirX: 0,
      nDirY: 1,
      fTrDirX: -1,
      fTrDirY: 0
    };
  }

  /**
   * Возвращает состояние тела в начальный момент до запуска (режим настройки).
   */
  function getInitialState(plan) {
    if (plan.scene === 'ice') {
      return {
        t: 0,
        phase: 'ready_ice',
        worldX: 0,
        worldY: 0,
        pathS: 0,
        iceX: 0,
        vx: 0,
        vy: 0,
        speed: 0,
        ax: 0,
        ay: 0,
        aTangential: 0,
        tiltAngle: 0,
        forces: computeForces(plan, 'ready_ice')
      };
    }

    var cosA = Math.cos(plan.alpha);
    var sinA = Math.sin(plan.alpha);
    return {
      t: 0,
      phase: 'ready_slope',
      worldX: -plan.d * cosA,
      worldY: plan.d * sinA,
      pathS: 0,
      iceX: -plan.d,
      vx: 0,
      vy: 0,
      speed: 0,
      ax: 0,
      ay: 0,
      aTangential: 0,
      tiltAngle: -plan.alpha,
      forces: computeForces(plan, 'ready_slope')
    };
  }

  /**
   * Точный расчёт положения, скорости, ускорения и сил в момент времени t >= 0.
   * Без пошагового интегрирования и без накопления ошибки.
   */
  function evaluateMotion(plan, tRaw) {
    var t = Math.max(0, tRaw);

    if (plan.isStuck) {
      var st = getInitialState(plan);
      st.t = t;
      st.phase = 'stuck';
      st.forces = computeForces(plan, 'stuck');
      return st;
    }

    // Участок 1 (сцена 2): равноускоренный спуск по горке
    if (plan.scene === 'slope' && t < plan.tSlopeEnd) {
      var sSlope = 0.5 * plan.a1 * t * t;
      var vSlope = plan.a1 * t;
      var rem = plan.d - sSlope;
      var cosA = Math.cos(plan.alpha);
      var sinA = Math.sin(plan.alpha);

      return {
        t: t,
        phase: 'slope',
        worldX: -rem * cosA,
        worldY: rem * sinA,
        pathS: sSlope,
        iceX: -rem,
        vx: vSlope * cosA,
        vy: -vSlope * sinA,
        speed: vSlope,
        ax: plan.a1 * cosA,
        ay: -plan.a1 * sinA,
        aTangential: plan.a1,
        tiltAngle: -plan.alpha,
        forces: computeForces(plan, 'slope')
      };
    }

    // Участок 2: равнозамедленное торможение на льду
    if (t < plan.tIceEnd) {
      var dtIce = t - plan.tSlopeEnd;
      var xIce = plan.v1 * dtIce - 0.5 * plan.aIceMag * dtIce * dtIce;
      var vIce = Math.max(0, plan.v1 - plan.aIceMag * dtIce);

      return {
        t: t,
        phase: 'ice',
        worldX: xIce,
        worldY: 0,
        pathS: plan.d + xIce,
        iceX: xIce,
        vx: vIce,
        vy: 0,
        speed: vIce,
        ax: -plan.aIceMag,
        ay: 0,
        aTangential: -plan.aIceMag,
        tiltAngle: 0,
        forces: computeForces(plan, 'ice')
      };
    }

    // Остановка на льду
    if (!plan.fallsInWater) {
      return {
        t: plan.totalTime,
        phase: 'stopped',
        worldX: plan.stopIceX,
        worldY: 0,
        pathS: plan.d + plan.stopIceX,
        iceX: plan.stopIceX,
        vx: 0,
        vy: 0,
        speed: 0,
        ax: 0,
        ay: 0,
        aTangential: 0,
        tiltAngle: 0,
        forces: computeForces(plan, 'stopped')
      };
    }

    // Участок 3: горизонтальный бросок с края льда до поверхности воды
    if (t < plan.totalTime) {
      var dtFall = t - plan.tIceEnd;
      var xFall = plan.iceLength + plan.vEdge * dtFall;
      var yFall = -0.5 * G * dtFall * dtFall;
      var vyFall = -G * dtFall;
      var speedFall = Math.hypot(plan.vEdge, vyFall);
      var tiltFall = Math.atan2(vyFall, Math.max(0.1, plan.vEdge));

      return {
        t: t,
        phase: 'fall',
        worldX: xFall,
        worldY: yFall,
        pathS: plan.d + xFall,
        iceX: xFall,
        vx: plan.vEdge,
        vy: vyFall,
        speed: speedFall,
        ax: 0,
        ay: -G,
        aTangential: 0,
        tiltAngle: tiltFall,
        forces: computeForces(plan, 'fall')
      };
    }

    // Всплеск в воде
    return {
      t: plan.totalTime,
      phase: 'splashed',
      worldX: plan.splashX,
      worldY: -plan.waterDrop,
      pathS: plan.d + plan.splashX,
      iceX: plan.splashX,
      vx: 0,
      vy: 0,
      speed: 0,
      ax: 0,
      ay: 0,
      aTangential: 0,
      tiltAngle: 0,
      forces: computeForces(plan, 'splashed')
    };
  }

  /**
   * Возвращает массив точных стробоскопических точек через равные интервалы времени.
   */
  function getStrobePoints(plan, currentTime, interval) {
    var dt = interval || DEFAULTS.strobeInterval;
    if (plan.isStuck || currentTime < 0) {
      return [];
    }
    var limit = Math.min(currentTime, plan.totalTime);
    var points = [];
    for (var k = 0; ; k++) {
      var tk = k * dt;
      if (tk > limit + EPS) {
        break;
      }
      var st = evaluateMotion(plan, tk);
      points.push({
        t: tk,
        worldX: st.worldX,
        worldY: st.worldY,
        tiltAngle: st.tiltAngle,
        phase: st.phase
      });
    }
    return points;
  }

  /**
   * Формирует массив точек для графиков x(t) и v(t) от 0 до currentTime.
   * Включает точные узлы смены участков (переход с горки на лёд, вылет с обрыва).
   */
  function sampleGraphSeries(plan, currentTime, step) {
    if (plan.isStuck) {
      return [{ t: 0, x: 0, v: 0 }];
    }
    var dt = step || 0.04;
    var limit = Math.min(Math.max(0, currentTime), plan.totalTime);
    var times = [0];

    for (var t = dt; t < limit - EPS; t += dt) {
      times.push(t);
    }
    if (plan.tSlopeEnd > EPS && plan.tSlopeEnd < limit - EPS) {
      times.push(plan.tSlopeEnd);
    }
    if (plan.tIceEnd > EPS && plan.tIceEnd < limit - EPS) {
      times.push(plan.tIceEnd);
    }
    if (limit > EPS) {
      times.push(limit);
    }

    times.sort(function (a, b) { return a - b; });

    var result = [];
    for (var i = 0; i < times.length; i++) {
      if (i > 0 && Math.abs(times[i] - times[i - 1]) < 1e-6) {
        continue;
      }
      var st = evaluateMotion(plan, times[i]);
      result.push({
        t: times[i],
        x: st.pathS,
        v: st.speed
      });
    }
    return result;
  }

  /**
   * Оценка результата для выбранной игровой цели.
   */
  function evaluateGoal(plan, goalType, goalState) {
    if (plan.isStuck) {
      return {
        outcome: 'stuck',
        label: 'Не едет!',
        heroMood: 'stuck',
        distanceToTarget: null
      };
    }

    if (plan.fallsInWater) {
      return {
        outcome: 'water',
        label: 'Буль!',
        heroMood: 'water',
        distanceToTarget: null
      };
    }

    var stopX = plan.stopIceX;

    if (goalType === 'zone') {
      var zStart = goalState.zoneStart;
      var zEnd = goalState.zoneEnd;
      if (stopX >= zStart && stopX <= zEnd) {
        return {
          outcome: 'win',
          label: 'Есть!',
          heroMood: 'celebrate',
          distanceToTarget: 0
        };
      }
      var distZone = stopX < zStart ? (zStart - stopX) : (stopX - zEnd);
      if (distZone <= 2.2) {
        return {
          outcome: 'close',
          label: 'Почти!',
          heroMood: 'slip',
          distanceToTarget: distZone
        };
      }
      return {
        outcome: 'miss',
        label: 'Мимо!',
        heroMood: 'miss',
        distanceToTarget: distZone
      };
    }

    if (goalType === 'edge') {
      var prevBest = goalState.bestIceX;
      var isNewBest = prevBest === null || stopX > prevBest + 0.05;
      var nearEdge = (plan.iceLength - stopX) <= 2.5;
      if (nearEdge || isNewBest) {
        return {
          outcome: 'win',
          label: nearEdge ? 'Есть!' : 'Новый флажок!',
          heroMood: 'celebrate',
          distanceToTarget: plan.iceLength - stopX
        };
      }
      return {
        outcome: 'close',
        label: 'Почти!',
        heroMood: 'slip',
        distanceToTarget: plan.iceLength - stopX
      };
    }

    // Цель «Угадай и проверь»
    var guessX = goalState.guessIceX;
    if (guessX === null || guessX === undefined) {
      return {
        outcome: 'close',
        label: 'Поставь флажок!',
        heroMood: 'idle',
        distanceToTarget: null
      };
    }
    var diff = Math.abs(stopX - guessX);
    if (diff <= 1.2) {
      return {
        outcome: 'win',
        label: 'Есть!',
        heroMood: 'celebrate',
        distanceToTarget: diff
      };
    }
    if (diff <= 2.8) {
      return {
        outcome: 'close',
        label: 'Почти!',
        heroMood: 'slip',
        distanceToTarget: diff
      };
    }
    return {
      outcome: 'miss',
      label: 'Мимо!',
      heroMood: 'miss',
      distanceToTarget: diff
    };
  }

  var api = {
    G: G,
    DEFAULTS: DEFAULTS,
    getIceDeceleration: getIceDeceleration,
    getSlopeAcceleration: getSlopeAcceleration,
    buildMotionPlan: buildMotionPlan,
    computeForces: computeForces,
    getInitialState: getInitialState,
    evaluateMotion: evaluateMotion,
    getStrobePoints: getStrobePoints,
    sampleGraphSeries: sampleGraphSeries,
    evaluateGoal: evaluateGoal
  };

  root.DefisPhysics = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
