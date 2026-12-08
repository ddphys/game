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
    lastViewport: null
  };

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
    var canPlaceFlag = state.goalType === 'guess' && (state.phase === 'ready' || state.phase === 'finished');
    canvas.style.cursor = canPlaceFlag ? 'crosshair' : '';
  }

  var ui = UI.initUI({
    onSceneChange: function (newScene) {
      if (state.scene === newScene) return;
      state.scene = newScene;
      state.prevGraphSeries = [];
      state.prevGraphBounds = { maxT: 0, maxX: 0, maxV: 0 };
      state.goalState.bestIceX = null;
      resetRun(false);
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
      resetRun(true);
    },
    onSpaceKey: function () {
      if (state.phase === 'running' || state.phase === 'paused' || state.phase === 'runup') {
        togglePause();
      } else if (state.phase !== 'runup') {
        startRun();
      }
    }
  });

  // Предпросмотр и установка флажка прогноза на льду
  function getClampedIceXFromEvent(e) {
    if (!state.lastViewport) return null;
    var rect = canvas.getBoundingClientRect();
    return state.lastViewport.iceX(e.clientX - rect.left, e.clientY - rect.top, state.plan.iceLength);
  }

  canvas.addEventListener('mousemove', function (e) {
    if (state.goalType !== 'guess' || (state.phase !== 'ready' && state.phase !== 'finished')) {
      state.hoverGuessIceX = null;
      return;
    }
    state.hoverGuessIceX = getClampedIceXFromEvent(e);
  });

  canvas.addEventListener('mouseleave', function () {
    state.hoverGuessIceX = null;
  });

  canvas.addEventListener('click', function (e) {
    if (state.goalType !== 'guess') return;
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
    if (state.phase !== 'paused') state.animTime += realDt;

    if (state.phase === 'runup') {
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
