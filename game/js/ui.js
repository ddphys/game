/**
 * Модуль пользовательского интерфейса:
 * переключатели сцен, разделов физики, целей, скорости времени и ползунков.
 * Ползунки без числовых значений — только подписи «меньше / больше».
 */
(function (root) {
  'use strict';

  function initUI(callbacks) {
    var refs = {
      btnSceneIce: document.getElementById('btn-scene-ice'),
      btnSceneSlope: document.getElementById('btn-scene-slope'),

      toggleKinematics: document.getElementById('toggle-kinematics'),
      toggleDynamics: document.getElementById('toggle-dynamics'),

      goalButtons: document.querySelectorAll('[data-goal]'),
      speedButtons: document.querySelectorAll('[data-speed]'),

      btnStart: document.getElementById('btn-start'),
      btnPause: document.getElementById('btn-pause'),
      btnReset: document.getElementById('btn-reset'),

      slidersContainer: document.getElementById('sliders-container'),
      goalHint: document.getElementById('goal-hint'),
      goalResult: document.getElementById('goal-result')
    };

    // Снимаем фокус с кнопок после клика, чтобы Пробел не срабатывал дважды
    function bindClick(el, fn) {
      el.addEventListener('click', function () {
        el.blur();
        fn();
      });
    }

    bindClick(refs.btnSceneIce, function () { callbacks.onSceneChange('ice'); });
    bindClick(refs.btnSceneSlope, function () { callbacks.onSceneChange('slope'); });
    bindClick(refs.toggleKinematics, function () { callbacks.onLayerToggle('kinematics'); });
    bindClick(refs.toggleDynamics, function () { callbacks.onLayerToggle('dynamics'); });

    refs.goalButtons.forEach(function (btn) {
      bindClick(btn, function () {
        callbacks.onGoalChange(btn.getAttribute('data-goal'));
      });
    });

    refs.speedButtons.forEach(function (btn) {
      bindClick(btn, function () {
        callbacks.onSpeedChange(parseFloat(btn.getAttribute('data-speed')));
      });
    });

    bindClick(refs.btnStart, callbacks.onStart);
    bindClick(refs.btnPause, callbacks.onPause);
    bindClick(refs.btnReset, callbacks.onReset);

    // Горячие клавиши: Пробел — запуск/пауза, R — сброс
    window.addEventListener('keydown', function (e) {
      if (e.code === 'Space') {
        e.preventDefault();
        callbacks.onSpaceKey();
      } else if (e.code === 'KeyR') {
        if (e.target && e.target.tagName === 'TEXTAREA') return;
        e.preventDefault();
        callbacks.onReset();
      }
    });

    function buildSliders(state) {
      var list = getSliderDefinitions(state);
      refs.slidersContainer.innerHTML = '';

      list.forEach(function (def) {
        var wrap = document.createElement('div');
        wrap.className = 'slider-card';

        var label = document.createElement('label');
        label.className = 'slider-title';
        label.textContent = def.label;
        label.setAttribute('for', 'slider-' + def.key);

        var row = document.createElement('div');
        row.className = 'slider-row';

        var minSpan = document.createElement('span');
        minSpan.className = 'slider-end';
        minSpan.textContent = 'меньше';

        var input = document.createElement('input');
        input.type = 'range';
        input.id = 'slider-' + def.key;
        input.min = String(def.min);
        input.max = String(def.max);
        input.step = String(def.step);
        input.value = String(state.params[def.key]);
        input.disabled = state.isLocked;

        input.addEventListener('input', function () {
          callbacks.onParamChange(def.key, parseFloat(input.value));
        });

        var maxSpan = document.createElement('span');
        maxSpan.className = 'slider-end';
        maxSpan.textContent = 'больше';

        row.appendChild(minSpan);
        row.appendChild(input);
        row.appendChild(maxSpan);

        wrap.appendChild(label);
        wrap.appendChild(row);
        refs.slidersContainer.appendChild(wrap);
      });
    }

    function syncUI(state, rebuildSliders) {
      refs.btnSceneIce.classList.toggle('active', state.scene === 'ice');
      refs.btnSceneSlope.classList.toggle('active', state.scene === 'slope');

      refs.toggleKinematics.classList.toggle('active', state.useKinematics);
      refs.toggleKinematics.setAttribute('aria-pressed', String(state.useKinematics));

      refs.toggleDynamics.classList.toggle('active', state.useDynamics);
      refs.toggleDynamics.setAttribute('aria-pressed', String(state.useDynamics));

      refs.goalButtons.forEach(function (btn) {
        btn.classList.toggle('active', btn.getAttribute('data-goal') === state.goalType);
      });

      refs.speedButtons.forEach(function (btn) {
        var sp = parseFloat(btn.getAttribute('data-speed'));
        btn.classList.toggle('active', Math.abs(sp - state.timeScale) < 1e-6);
      });

      document.querySelector('#current-goal').textContent = document.querySelector('[data-goal].active').textContent;
      for (const btn of [...refs.goalButtons, ...refs.speedButtons, refs.btnSceneIce, refs.btnSceneSlope]) {
        btn.setAttribute('aria-pressed', String(btn.classList.contains('active')));
      }
      var isMoving = state.phase === 'runup' || state.phase === 'running';
      var isPaused = state.phase === 'paused';
      refs.btnStart.disabled = isMoving;
      refs.btnStart.textContent = isPaused ? 'Продолжить' : 'Запуск';
      refs.btnPause.disabled = !(isMoving || isPaused);
      refs.btnPause.textContent = isPaused ? 'Продолжить' : 'Пауза';

      if (rebuildSliders) {
        buildSliders(state);
      } else {
        var inputs = refs.slidersContainer.querySelectorAll('input[type="range"]');
        inputs.forEach(function (inp) {
          inp.disabled = state.isLocked;
        });
      }

      var result = state.phase === 'finished' ? state.goalResult : null;
      var resultLabel = result ? result.label : '';
      if (refs.goalResult.textContent !== resultLabel) {
        refs.goalResult.textContent = resultLabel;
      }
      refs.goalResult.dataset.outcome = result ? result.outcome : '';

      if (state.goalType === 'zone') {
        refs.goalHint.textContent = 'Остановись внутри зелёной зоны на льду.';
      } else if (state.goalType === 'edge') {
        refs.goalHint.textContent = 'Проедь как можно дальше и не упади в воду.';
      } else {
        refs.goalHint.textContent = 'Нажми на лёд, чтобы поставить флажок прогноза, и запусти!';
      }
    }

    return {
      syncUI: syncUI
    };
  }

  function getSliderDefinitions(state) {
    var sliders = [];

    if (state.scene === 'ice') {
      sliders.push({
        key: 'v0',
        label: 'Скорость толчка',
        min: 3.0,
        max: 12.5,
        step: 0.1
      });

      if (state.useDynamics) {
        sliders.push({
          key: 'mass',
          label: 'Масса шайбы',
          min: 0.5,
          max: 5.0,
          step: 0.1
        });
        sliders.push({
          key: 'muIce',
          label: 'Трение на льду',
          min: 0.06,
          max: 0.36,
          step: 0.01
        });
      } else if (state.useKinematics) {
        sliders.push({
          key: 'aIceManual',
          label: 'Торможение на льду',
          min: 0.6,
          max: 3.6,
          step: 0.05
        });
      }
    } else {
      sliders.push({
        key: 'alphaDeg',
        label: 'Угол наклона горки',
        min: 8,
        max: 42,
        step: 0.5
      });
      sliders.push({
        key: 'd',
        label: 'Старт на горке',
        min: 2.5,
        max: 12.0,
        step: 0.2
      });

      if (state.useDynamics) {
        sliders.push({
          key: 'mass',
          label: 'Масса санок',
          min: 0.5,
          max: 5.0,
          step: 0.1
        });
        sliders.push({
          key: 'muSlope',
          label: 'Трение на горке',
          min: 0.05,
          max: 0.55,
          step: 0.01
        });
        sliders.push({
          key: 'muIce',
          label: 'Трение на льду',
          min: 0.06,
          max: 0.36,
          step: 0.01
        });
      } else if (state.useKinematics) {
        sliders.push({
          key: 'aSlopeManual',
          label: 'Ускорение на горке',
          min: 0.5,
          max: 5.8,
          step: 0.1
        });
        sliders.push({
          key: 'aIceManual',
          label: 'Торможение на льду',
          min: 0.6,
          max: 3.6,
          step: 0.05
        });
      }
    }

    return sliders;
  }

  root.DefisUI = {
    initUI: initUI
  };
})(typeof window !== 'undefined' ? window : globalThis);
