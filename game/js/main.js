/**
 * Главный модуль игры «Дефис на льду».
 * Связывает физику (physics.js), сцену (scene.js), героя (hero.js) и панель (ui.js).
 */
(function () {
  'use strict';

  const {createScene} = window.DefisScene;
  const {HERO_NAME} = window.DefisHero;
  var Physics = window.DefisPhysics;
  const UI = window.DefisUI;
  const title = HERO_NAME + ' на льду';
  document.getElementById('game-title').textContent = document.title = title;
  const canvas = document.getElementById('game-canvas');
  const sceneView = createScene(canvas);
  const heroAccusative = HERO_NAME + 'а';
  document.getElementById('btn-sandbox-reset').textContent = 'Вернуть ' + heroAccusative;

  var state = {
    scene: 'ice',        // 'ice' | 'slope'
    useKinematics: true, // Слой «Кинематика»
    useDynamics: false,  // Слой «Динамика»
    goalType: 'zone',    // 'zone' | 'edge' | 'guess'
    timeScale: 1,        // 1 | 0.5 | 0.25

    // Фаза: 'ready' | 'runup' | 'running' | 'paused' | 'finished'
    phase: 'ready',
    resumePhase: 'running',
    isLocked: false,

    params: {
      v0: 7.4,
      alphaDeg: 26,
      d: 8.0,
      mass: 2.0,
      muIce: 0.16,
      muSlope: 0.18,
      aIceManual: 1.6,
      aSlopeManual: 2.6
    },

    goalState: {
      zoneStart: 11.0,
      zoneEnd: 14.5,
      bestIceX: null,
      guessIceX: 10.0
    },

    hoverGuessIceX: null,

    plan: null,
    motion: null,
    simTime: 0,
    runupProgress: 0,
    animTime: 0,
    splashAge: null,
    strobePoints: [],
    graphSeries: [],
    prevGraphSeries: [],
    prevGraphBounds: { maxT: 0, maxX: 0, maxV: 0 },
    goalResult: null,
    lastViewport: null,
    ragdoll: null
  };

  // Физическая кукла работает в координатах сцены и имеет собственный шаг времени.
  var RIG_STEP = 1 / 120;
  var RIG_UNITS = 0.037;
  var RIG_PARTS = [
    ['pelvis',     0,      0.85,  0.55, 0.60, 0.67],
    ['head',       0,      1.69,  0.49, 0.74, 0.76],
    ['leftElbow', -0.64,   0.78,  0.13, 0.22, 1.04],
    ['leftHand',  -0.83,   0.56,  0.16, 0.26, 1.20],
    ['rightElbow', 0.65,   0.87,  0.13, 0.22, 1.04],
    ['rightHand',  0.85,   0.63,  0.16, 0.26, 1.20],
    ['leftBoot',  -0.31,   0.15,  0.145, 0.29, 1.13],
    ['rightBoot',  0.32,   0.15,  0.145, 0.29, 1.13]
  ];
  var RIG_LINKS = [
    ['pelvis', 'head', 1], ['pelvis', 'leftElbow', 0.92], ['pelvis', 'rightElbow', 0.92],
    ['head', 'leftElbow', 0.11], ['head', 'rightElbow', 0.11],
    ['leftElbow', 'leftHand', 0.98], ['rightElbow', 'rightHand', 0.98],
    ['pelvis', 'leftBoot', 0.97], ['pelvis', 'rightBoot', 0.97],
    ['leftBoot', 'rightBoot', 0.14]
  ];

  function createRagdoll(plan, scene) {
    var high = scene === 'slope' ? Physics.DEFAULTS.slopeMaxLength * Math.sin(plan.alpha) : 0;
    var slope = scene === 'slope' ? Math.tan(plan.alpha) : 0;
    var water = -plan.waterDrop;
    function floor(x) {
      return x < 0 ? Math.min(high, -x * slope) : 0;
    }

    var startX = scene === 'slope' ? -Math.min(5.8, plan.d * Math.cos(plan.alpha)) : 2.25;
    var nodes = {};
    var points = RIG_PARTS.map(function (part) {
      var x = startX + part[1];
      var y = floor(x) + part[2];
      var node = { x: x, y: y, px: x, py: y, radius: part[3], hit: part[4], weight: part[5] };
      nodes[part[0]] = node;
      return node;
    });
    var links = RIG_LINKS.map(function (entry) {
      var a = nodes[entry[0]];
      var b = nodes[entry[1]];
      var soft = entry[2];
      return { a: a, b: b, length: Math.hypot(a.x - b.x, a.y - b.y), stiffness: soft };
    });
    return {
      nodes: nodes, points: points, links: links, time: 0, carry: 0, grab: null,
      units: RIG_UNITS, paused: false, shore: plan.iceLength, water: water, slope: slope, high: high,
      floor: floor,
      groundAt: function (x) { return x <= plan.iceLength ? floor(x) : water; }
    };
  }

  function rigNodeAt(rig, point) {
    var result = null;
    var best = Infinity;
    rig.points.forEach(function (node) {
      var d = Math.hypot(node.x - point.x, node.y - point.y);
      if (d <= node.hit && d < best) {
        best = d;
        result = node;
      }
    });
    return result;
  }

  function collideRagdoll(rig, bounds, point, recordVelocity) {
    var x = Math.max(bounds.left + point.radius, Math.min(bounds.right - point.radius, point.x));
    point.x = x;
    point.y = Math.min(bounds.top - point.radius, point.y);
    var yGround;
    if (x <= rig.shore) {
      var slopeFace = x < 0 && -x * rig.slope < rig.high;
      yGround = rig.floor(x) + point.radius * (slopeFace ? Math.hypot(1, rig.slope) : 1);
    } else {
      yGround = rig.water - 2 + point.radius;
      if (x < rig.shore + point.radius && point.y < point.radius) {
        point.x = rig.shore + point.radius;
      }
    }
    if (point.y > yGround) return;

    if (recordVelocity) {
      var vx = point.x - point.px;
      var vy = point.y - point.py;
      var groundSlope = x < 0 && -x * rig.slope < rig.high ? -rig.slope : 0;
      var tangent = (vx + vy * groundSlope) / (1 + groundSlope * groundSlope);
      point.px = point.x - tangent * 0.965;
      point.py = yGround - tangent * groundSlope * 0.965 + Math.min(0, vy) * 0.10;
    }
    point.y = yGround;
  }

  function solveRagdoll(rig, bounds) {
    var held = rig.grab;
    rig.points.forEach(function (point) {
      var vx = point.x - point.px;
      var vy = point.y - point.py;
      point.px = point.x;
      point.py = point.y;
      if (held && held.node === point) {
        var dx = held.x - point.x;
        var dy = held.y - point.y;
        var factor = Math.min(1, 19 * RIG_STEP / (Math.hypot(dx, dy) || 1));
        point.x += dx * factor;
        point.y += dy * factor;
      } else {
        var immersion = point.x > rig.shore
          ? Math.max(0, Math.min(1, (rig.water + point.radius - point.y) / (2 * point.radius)))
          : 0;
        var drag = 0.993 - immersion * 0.071;
        point.x += vx * drag;
        point.y += vy * drag + (immersion * 20.4 - Physics.G) * RIG_STEP * RIG_STEP;
      }
    });

    for (var pass = 0; pass < 8; pass++) {
      rig.links.forEach(function (link) {
        var dx = link.b.x - link.a.x;
        var dy = link.b.y - link.a.y;
        var distance = Math.hypot(dx, dy);
        if (distance < 1e-6) return;
        var a = held && held.node === link.a ? 0 : link.a.weight;
        var b = held && held.node === link.b ? 0 : link.b.weight;
        var adjustment = (distance - link.length) * link.stiffness / (distance * (a + b));
        link.a.x += dx * adjustment * a;
        link.a.y += dy * adjustment * a;
        link.b.x -= dx * adjustment * b;
        link.b.y -= dy * adjustment * b;
      });
      rig.points.forEach(function (point) {
        collideRagdoll(rig, bounds, point, pass === 7 && (!held || held.node !== point));
      });
    }
  }

  function advanceRagdoll(rig, vp, dt) {
    if (rig.paused || !vp) return;
    rig.carry += dt;
    var bounds = vp.bounds;
    while (rig.carry >= RIG_STEP) {
      solveRagdoll(rig, bounds);
      rig.carry -= RIG_STEP;
      rig.time += RIG_STEP;
    }
  }

  function rebuildPlan() {
    state.plan = Physics.buildMotionPlan({
      scene: state.scene,
      useKinematics: state.useKinematics,
      useDynamics: state.useDynamics,
      v0: state.params.v0,
      alpha: (state.params.alphaDeg * Math.PI) / 180,
      d: state.params.d,
      mass: state.params.mass,
      muIce: state.params.muIce,
      muSlope: state.params.muSlope,
      aIceManual: state.params.aIceManual,
      aSlopeManual: state.params.aSlopeManual
    });

    if (state.phase === 'ready') {
      state.motion = Physics.getInitialState(state.plan);
    }
  }

  function savePreviousGraph() {
    if (state.graphSeries.length > 1 && state.plan) {
      state.prevGraphSeries = state.graphSeries.slice();
      state.prevGraphBounds = {
        maxT: state.plan.totalTime,
        maxX: state.plan.maxPathS,
        maxV: state.plan.maxSpeed
      };
    }
  }

  function resetRun(keepPreviousGraph) {
    if (keepPreviousGraph) {
      savePreviousGraph();
    }
    state.phase = 'ready';
    state.isLocked = false;
    state.simTime = 0;
    state.runupProgress = 0;
    state.splashAge = null;
    state.strobePoints = [];
    state.graphSeries = [];
    state.goalResult = null;
    rebuildPlan();
    updateCanvasCursor();
    ui.syncUI(state, false);
  }

  function startRun() {
    if (state.phase === 'paused') {
      state.phase = state.resumePhase;
      updateCanvasCursor();
      ui.syncUI(state, false);
      return;
    }

    if (state.phase === 'finished') {
      savePreviousGraph();
    }

    state.simTime = 0;
    state.runupProgress = 0;
    state.splashAge = null;
    state.strobePoints = [];
    state.graphSeries = [];
    state.goalResult = null;
    state.hoverGuessIceX = null;
    rebuildPlan();
    state.isLocked = true;

    if (state.scene === 'ice') {
      state.phase = 'runup';
      state.motion = Physics.getInitialState(state.plan);
    } else {
      state.phase = 'running';
      if (state.plan.isStuck) {
        state.motion = Physics.evaluateMotion(state.plan, 0);
        finishRun();
        return;
      }
      state.motion = Physics.evaluateMotion(state.plan, 0);
      state.strobePoints = Physics.getStrobePoints(state.plan, 0);
      state.graphSeries = Physics.sampleGraphSeries(state.plan, 0);
    }

    updateCanvasCursor();
    ui.syncUI(state, false);
  }

  function togglePause() {
    if (state.phase === 'running' || state.phase === 'runup') {
      state.resumePhase = state.phase;
      state.phase = 'paused';
      ui.syncUI(state, false);
    } else if (state.phase === 'paused') {
      state.phase = state.resumePhase;
      ui.syncUI(state, false);
    }
  }

  function finishRun() {
    state.phase = 'finished';
    state.isLocked = false;
    state.goalResult = Physics.evaluateGoal(state.plan, state.goalType, state.goalState);

    if (state.goalType === 'edge' && !state.plan.fallsInWater && !state.plan.isStuck) {
      if (state.goalState.bestIceX === null || state.plan.stopIceX > state.goalState.bestIceX) {
        state.goalState.bestIceX = state.plan.stopIceX;
      }
    }

    if (state.plan.fallsInWater) {
      state.splashAge = 0;
    }

    updateCanvasCursor();
    ui.syncUI(state, false);
  }

  function updateCanvasCursor() {
    if (state.ragdoll) {
      canvas.style.cursor = 'default';
      return;
    }
    var canPlaceFlag = state.goalType === 'guess' && (state.phase === 'ready' || state.phase === 'finished');
    canvas.style.cursor = canPlaceFlag ? 'crosshair' : 'default';
  }

  var ui = UI.initUI({
    onSceneChange: function (newScene) {
      if (state.scene === newScene) return;
      state.scene = newScene;
      state.prevGraphSeries = [];
      state.prevGraphBounds = { maxT: 0, maxX: 0, maxV: 0 };
      state.goalState.bestIceX = null;
      resetRun(false);
      if (state.ragdoll) resetRig();
      ui.syncUI(state, true);
    },
    onLayerToggle: function (layer) {
      var prevDynamics = state.useDynamics;
      var prevKinematics = state.useKinematics;

      if (layer === 'kinematics') {
        state.useKinematics = !state.useKinematics;
      } else if (layer === 'dynamics') {
        state.useDynamics = !state.useDynamics;
      }

      // Если переключение изменило способ расчёта ускорения (ручное vs через трение),
      // мягко возвращаемся в готовность, чтобы тело не «телепортировалось» на сцене.
      var modelChanged = (prevDynamics !== state.useDynamics) || (!state.useDynamics && prevKinematics !== state.useKinematics);
      if (modelChanged && state.phase !== 'ready') {
        resetRun(true);
      } else if (state.phase === 'ready') {
        rebuildPlan();
      }
      ui.syncUI(state, true);
    },
    onGoalChange: function (newGoal) {
      if (state.goalType === newGoal) return;
      state.goalType = newGoal;
      state.goalResult = null;
      state.hoverGuessIceX = null;
      updateCanvasCursor();
      ui.syncUI(state, false);
    },
    onSpeedChange: function (newSpeed) {
      state.timeScale = newSpeed;
      ui.syncUI(state, false);
    },
    onParamChange: function (key, value) {
      state.params[key] = value;
      if (state.phase === 'finished') {
        resetRun(true);
      } else {
        rebuildPlan();
      }
    },
    onStart: startRun,
    onPause: togglePause,
    onReset: function () {
      if (state.ragdoll) resetRig();
      else resetRun(true);
    },
    onSpaceKey: function () {
      if (state.ragdoll) {
        pauseRig();
        return;
      }
      if (state.phase === 'running' || state.phase === 'paused' || state.phase === 'runup') {
        togglePause();
      } else if (state.phase !== 'runup') {
        startRun();
      }
    }
  });

  var sandboxButton = document.getElementById('btn-sandbox');
  var sandboxPause = document.getElementById('btn-sandbox-pause');
  var sandboxReset = document.getElementById('btn-sandbox-reset');
  var sandboxHint = document.getElementById('sandbox-hint');
  var app = document.getElementById('game-app');

  function releaseRig() {
    var rig = state.ragdoll;
    if (!rig || !rig.grab) return;
    var id = rig.grab.pointer;
    rig.grab = null;
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    canvas.style.cursor = 'grab';
  }

  function resetRig() {
    releaseRig();
    state.ragdoll = createRagdoll(state.plan, state.scene);
    syncRigControls();
  }

  function syncRigControls() {
    var rig = state.ragdoll;
    app.classList.toggle('is-sandbox', Boolean(rig));
    sandboxButton.setAttribute('aria-pressed', String(Boolean(rig)));
    sandboxButton.textContent = rig ? 'К опытам' : 'Свободный режим';
    sandboxPause.textContent = rig && rig.paused ? 'Продолжить' : 'Пауза';
    sandboxHint.textContent = rig && rig.paused
      ? 'Пробел — продолжить · R — вернуть ' + heroAccusative
      : 'Тяни за руку, ногу или корпус. Пробел — пауза · R — вернуть ' + heroAccusative;
    updateCanvasCursor();
  }

  function pauseRig() {
    if (!state.ragdoll) return;
    releaseRig();
    state.ragdoll.paused = !state.ragdoll.paused;
    syncRigControls();
  }

  sandboxButton.addEventListener('click', function () {
    sandboxButton.blur();
    if (state.ragdoll) {
      releaseRig();
      state.ragdoll = null;
      syncRigControls();
    } else {
      resetRig();
    }
  });
  sandboxPause.addEventListener('click', function () {
    sandboxPause.blur();
    pauseRig();
  });
  sandboxReset.addEventListener('click', function () {
    sandboxReset.blur();
    resetRig();
  });

  function pointerWorld(e) {
    var rect = canvas.getBoundingClientRect();
    var vp = state.lastViewport;
    return vp.world(e.clientX - rect.left, e.clientY - rect.top);
  }

  canvas.addEventListener('pointerdown', function (e) {
    var rig = state.ragdoll;
    if (!rig || rig.paused || rig.grab || e.button !== 0 || !state.lastViewport) return;
    var p = pointerWorld(e);
    var node = rigNodeAt(rig, p);
    if (!node) return;
    e.preventDefault();
    rig.grab = { node: node, pointer: e.pointerId, x: node.x, y: node.y, dx: node.x - p.x, dy: node.y - p.y };
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = 'grabbing';
  });

  canvas.addEventListener('pointermove', function (e) {
    var rig = state.ragdoll;
    if (!rig || rig.paused || !state.lastViewport) return;
    var p = pointerWorld(e);
    if (rig.grab) {
      if (rig.grab.pointer !== e.pointerId) return;
      rig.grab.x = p.x + rig.grab.dx;
      rig.grab.y = p.y + rig.grab.dy;
    } else {
      canvas.style.cursor = rigNodeAt(rig, p) ? 'grab' : 'default';
    }
  });

  function endRigPointer(e) {
    if (state.ragdoll && state.ragdoll.grab && state.ragdoll.grab.pointer === e.pointerId) releaseRig();
  }
  canvas.addEventListener('pointerup', endRigPointer);
  canvas.addEventListener('pointercancel', endRigPointer);
  canvas.addEventListener('lostpointercapture', endRigPointer);

  // Предпросмотр и установка флажка прогноза на льду
  function getClampedIceXFromEvent(e) {
    if (!state.lastViewport) return null;
    var rect = canvas.getBoundingClientRect();
    return state.lastViewport.iceX(e.clientX - rect.left, e.clientY - rect.top, state.plan.iceLength);
  }

  canvas.addEventListener('mousemove', function (e) {
    if (state.ragdoll || state.goalType !== 'guess' || (state.phase !== 'ready' && state.phase !== 'finished')) {
      state.hoverGuessIceX = null;
      return;
    }
    state.hoverGuessIceX = getClampedIceXFromEvent(e);
  });

  canvas.addEventListener('mouseleave', function () {
    state.hoverGuessIceX = null;
  });

  canvas.addEventListener('click', function (e) {
    if (state.ragdoll || state.goalType !== 'guess') return;
    if (state.phase !== 'ready' && state.phase !== 'finished') return;
    var clamped = getClampedIceXFromEvent(e);
    if (clamped !== null) {
      state.goalState.guessIceX = clamped;
    }
  });

  const settings = document.getElementById('settings');
  const sliders = document.getElementById('sliders-container');
  settings.addEventListener('click', () => {
    sliders.hidden = !sliders.hidden;
    settings.setAttribute('aria-expanded', String(!sliders.hidden));
  });
  const menus = [...document.querySelectorAll('details')];
  document.addEventListener('click', event => {
    for (const menu of menus) {
      if (!menu.contains(event.target) || event.target.closest('button[data-goal]')) menu.open = false;
    }
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') menus.forEach(menu => menu.open = false);
  });
  const observer = new ResizeObserver(sceneView.resize);
  observer.observe(canvas);
  observer.observe(document.querySelector('.bar'));
  window.addEventListener('resize', sceneView.resize);

  var lastFrameTime = performance.now();

  function tick(now) {
    var realDt = Math.min(0.05, (now - lastFrameTime) / 1000);
    lastFrameTime = now;
    if (state.ragdoll ? !state.ragdoll.paused : state.phase !== 'paused') state.animTime += realDt;

    if (state.ragdoll) {
      advanceRagdoll(state.ragdoll, state.lastViewport, realDt);
    } else if (state.phase === 'runup') {
      state.runupProgress += realDt / 0.48;
      if (state.runupProgress >= 1) {
        state.runupProgress = 1;
        state.phase = 'running';
        state.simTime = 0;
        state.motion = Physics.evaluateMotion(state.plan, 0);
        state.strobePoints = Physics.getStrobePoints(state.plan, 0);
        state.graphSeries = Physics.sampleGraphSeries(state.plan, 0);
      }
    } else if (state.phase === 'running') {
      state.simTime += realDt * state.timeScale;
      if (state.simTime >= state.plan.totalTime) {
        state.simTime = state.plan.totalTime;
        state.motion = Physics.evaluateMotion(state.plan, state.simTime);
        state.strobePoints = Physics.getStrobePoints(state.plan, state.simTime);
        state.graphSeries = Physics.sampleGraphSeries(state.plan, state.simTime);
        finishRun();
      } else {
        state.motion = Physics.evaluateMotion(state.plan, state.simTime);
        state.strobePoints = Physics.getStrobePoints(state.plan, state.simTime);
        state.graphSeries = Physics.sampleGraphSeries(state.plan, state.simTime);
      }
    } else if (state.phase === 'finished' && state.splashAge !== null) {
      state.splashAge += realDt;
    }

    state.lastViewport = sceneView.render(state, realDt);
    requestAnimationFrame(tick);
  }

  rebuildPlan();
  updateCanvasCursor();
  ui.syncUI(state, true);
  sceneView.resize();
  state.lastViewport = sceneView.render(state, 0);
  document.querySelector("#load-state").hidden = true;
  requestAnimationFrame(tick);
})();
