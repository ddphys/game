'use strict';
window.DefisScene = (function (
  T,
  { mesh, group, box, ball, buildIsland, batchStatic, disposeIsland, makeLake, backdrop, puck, sled, ground },
  { makeHero },
  { drawHUD },
  { createVectors },
  { createPipeline, bakeGroundMaps },
  { bakeStatic, bakeAO },
) {
  function createScene(canvas) {
    const renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.setClearColor('#dcecea', 1);
    renderer.autoClear = false;
    const pipeline = createPipeline(renderer);
    const vectors = createVectors();
    const scene = new T.Scene(),
      camera = new T.OrthographicCamera(-20, 20, 12, -12, 0.1, 180);
    // Небо — мягкий вертикальный градиент на весь кадр; дымка у горизонта того же цвета.
    scene.background = skyTexture();
    scene.fog = new T.Fog('#dcecec', 54, 108);
    // Тёплое солнце и холодный рассеянный свет неба: тени получаются голубоватыми.
    const sun = new T.DirectionalLight('#ffe7c7', 2.45);
    sun.position.set(-5, 23, 12);
    sun.target.position.set(6, 0, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 16, bottom: -16, near: 0.2, far: 70 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = 0.025;
    sun.shadow.bias = -0.00022;
    scene.add(sun, sun.target, new T.HemisphereLight('#d8ecff', '#b59a84', 1.9));
    const { lake, time } = makeLake(scene);
    // Слой 1 — то, что попадает на карты сверху (берег и высоты): остров и горы.
    backdrop(scene).traverse((o) => o.layers.enable(1));
    const actor = group(scene),
      puckModel = puck(actor),
      sledModel = sled(actor);
    batchStatic(sledModel);
    const animateHero = makeHero(scene);
    const zone = group(scene);
    const zoneMat = new T.MeshBasicMaterial({
      color: '#66c995',
      transparent: true,
      opacity: 0.61,
      depthWrite: false,
    });
    const strip = box(zone, zoneMat, 0, 0.018, 0, 1, 0.022, 4.25);
    strip.castShadow = false;
    const posts = [];
    for (let i = 0; i < 4; i++) {
      const post = group(zone);
      box(post, '#2d7960', 0, 0.23, 0, 0.12, 0.46, 0.12);
      box(post, '#ffe7a4', 0, 0.51, 0, 0.16, 0.15, 0.16);
      posts.push(post);
    }
    function flag(color, opacity) {
      const g = group(scene);
      const fabric = new T.MeshStandardMaterial({
        color,
        flatShading: true,
        transparent: opacity < 1,
        opacity,
        side: T.DoubleSide,
      });
      const pole = new T.MeshStandardMaterial({ color: '#594e42', transparent: opacity < 1, opacity });
      box(g, pole, 0, 0.73, 0, 0.068, 1.46, 0.068);
      const geo = new T.BufferGeometry();
      geo.setAttribute(
        'position',
        new T.Float32BufferAttribute([0, 1.45, 0, 0.78, 1.21, 0.06, 0, 1.02, 0], 3),
      );
      geo.computeVertexNormals();
      mesh(g, geo, fabric);
      return g;
    }
    const guess = flag('#cc3b67', 1),
      preview = flag('#cc3b67', 0.39),
      best = flag('#df8a28', 1);
    function mark(obj, x, visible) {
      obj.visible = visible && x != null;
      if (obj.visible) obj.position.set(x, 0.035, -0.8);
    }
    const ghosts = { ice: [], slope: [] };
    const ghostMat = new T.MeshBasicMaterial({
      color: '#456e94',
      transparent: true,
      opacity: 0.29,
      depthWrite: false,
    });
    const strobeMat = new T.MeshStandardMaterial({ color: '#2f5f8f', flatShading: true });
    const strobeRim = new T.MeshBasicMaterial({ color: '#f4fbff' });
    function updateGhosts(s) {
      for (const [key, pool] of Object.entries(ghosts)) {
        const n = key === s.scene && s.useKinematics ? s.strobePoints.length : 0;
        while (pool.length < n) {
          const g = group(scene);
          if (key === 'ice') puck(g, ghostMat);
          else {
            // На горке стробоскоп — метки на склоне: призраки санок налезали бы друг на друга.
            const dot = mesh(g, new T.CylinderGeometry(0.2, 0.2, 0.05, 10), strobeMat);
            dot.position.y = 0.03;
            const rim = mesh(g, new T.CylinderGeometry(0.27, 0.27, 0.03, 10), strobeRim);
            rim.position.y = 0.02;
          }
          g.traverse((o) => (o.castShadow = false));
          pool.push(g);
        }
        pool.forEach((g, i) => {
          const pt = s.strobePoints[i];
          g.visible = i < n;
          if (g.visible) {
            g.position.set(pt.worldX, pt.worldY + 0.018, 0);
            g.rotation.z = pt.tiltAngle;
          }
        });
      }
    }
    const drops = Array.from({ length: 14 }, () => ball(scene, '#b2f4f0', 0, 0, 0, 0.13, 0.23, 0.13));
    const ring = mesh(scene, new T.TorusGeometry(1, 0.035, 5, 32), '#c2f7f4');
    ring.rotation.x = Math.PI / 2;
    ring.castShadow = false;
    const hud = document.querySelector('#hud'),
      ctx = hud.getContext('2d');
    const graphBox = document.querySelector('#graphs'),
      bar = document.querySelector('.bar'),
      footer = document.querySelector('footer');
    const tools = document.querySelector('.tools');
    let width = 1,
      height = 1,
      island,
      terrainKey = '',
      lookX = 8,
      lookY = 0.3,
      half = 12,
      framed = false;
    const temp = new T.Vector3(),
      ray = new T.Raycaster(),
      mouse = new T.Vector2();
    const xy = new T.Plane(new T.Vector3(0, 0, 1), 0),
      icePlane = new T.Plane(new T.Vector3(0, 1, 0), 0);
    const project = (x, y, z = 0) => {
      temp.set(x, y, z).project(camera);
      return { x: ((temp.x + 1) * width) / 2, y: ((1 - temp.y) * height) / 2 };
    };
    function intersect(px, py, plane) {
      mouse.set((2 * px) / width - 1, 1 - (2 * py) / height);
      ray.setFromCamera(mouse, camera);
      // Пересекаем всю прямую взгляда, а не луч: у ортокамеры при сильном повороте и отдалении
      // начало луча оказывается за плоскостью, и луч её «не видит».
      const { origin, direction } = ray.ray;
      const den = plane.normal.dot(direction);
      if (Math.abs(den) < 1e-6) return null;
      const t = -plane.distanceToPoint(origin) / den;
      temp.copy(origin).addScaledVector(direction, t);
      return { x: temp.x, y: temp.y, z: temp.z };
    }
    const viewport = {
      project,
      get width() {
        return width;
      },
      get height() {
        return height;
      },
      world: (x, y) => intersect(x, y, xy),
      iceX: (x, y, L) => {
        let p = intersect(x, y, icePlane);
        // В виде сбоку плоскость льда видна ребром — берём точку в плоскости движения у поверхности.
        if (!p || Math.abs(p.z) > 2.3) {
          p = intersect(x, y, xy);
          if (p && Math.abs(p.y) > 1.6) p = null;
        }
        return p && p.x >= 0 && p.x <= L ? T.MathUtils.clamp(p.x, 0.8, L - 0.5) : null;
      },
    };
    function resize() {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      pipeline.setSize(width, height, dpr);
      hud.width = Math.round(width * dpr);
      hud.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      document.documentElement.style.setProperty('--tools-y', bar.offsetTop + bar.offsetHeight + 7 + 'px');
    }
    // Камера-орбита: мышь вращает макет, колесо приближает, правая кнопка (или Shift) сдвигает.
    // Сама камера во время опыта следует за телом и слегка наезжает.
    const ORBIT_R = Math.hypot(6, 24, 42);
    const VIEWS = {
      model: { yaw: Math.atan2(6, 42), pitch: Math.asin(24 / ORBIT_R) },
      side: { yaw: 0, pitch: 0.1 }, // почти сбоку: искажение длин меньше 1 %
    };
    const view = { yaw: VIEWS.model.yaw, pitch: VIEWS.model.pitch, zoom: 1, panX: 0, panY: 0 };
    const aim = { ...view, name: 'model' };
    const viewButtons = {
      model: document.querySelector('#btn-view-model'),
      side: document.querySelector('#btn-view-side'),
    };
    function setView(name) {
      Object.assign(aim, VIEWS[name], { zoom: 1, panX: 0, panY: 0, name });
      syncViewButtons();
    }
    function syncViewButtons() {
      for (const [name, btn] of Object.entries(viewButtons)) {
        if (btn) btn.classList.toggle('active', aim.name === name);
      }
    }
    for (const [name, btn] of Object.entries(viewButtons)) {
      btn?.addEventListener('click', () => {
        btn.blur();
        setView(name);
      });
    }
    let drag = null,
      dragged = false;
    canvas.addEventListener('pointerdown', (e) => {
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey, moved: false };
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 5) return;
      if (!drag.moved) {
        drag.moved = true;
        canvas.setPointerCapture(e.pointerId);
        canvas.classList.add('is-dragging');
      }
      drag.x = e.clientX;
      drag.y = e.clientY;
      if (drag.pan) {
        const k = (2 * half) / height;
        aim.panX -= dx * k * Math.cos(view.yaw);
        aim.panY += dy * k;
      } else {
        aim.yaw = T.MathUtils.clamp(aim.yaw - dx * 0.006, -1.15, 1.15);
        aim.pitch = T.MathUtils.clamp(aim.pitch + dy * 0.005, 0, 1.25);
      }
      aim.name = 'custom';
      syncViewButtons();
    });
    function endDrag(e) {
      if (!drag || drag.id !== e.pointerId) return;
      dragged = drag.moved;
      drag = null;
      canvas.classList.remove('is-dragging');
    }
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    // Щелчок после перетаскивания не ставит флажок прогноза.
    canvas.addEventListener(
      'click',
      (e) => {
        if (dragged) e.stopImmediatePropagation();
        dragged = false;
      },
      true,
    );
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('dblclick', () => setView('model'));
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        aim.zoom = T.MathUtils.clamp(aim.zoom * Math.exp(e.deltaY * 0.0012), 0.4, 1.8);
        if (aim.name !== 'custom' && aim.zoom !== 1) {
          aim.name = 'custom';
          syncViewButtons();
        }
      },
      { passive: false },
    );
    let follow = 0,
      focusY = 0.5,
      lastRebuild = -1e9,
      aoTimer = 0;
    function render(s, dt) {
      const p = s.plan,
        m = s.motion,
        slope = s.scene === 'slope';
      const key = s.scene + ':' + p.alpha + ':' + p.iceLength;
      if (terrainKey !== key) {
        if (island) disposeIsland(island);
        island = buildIsland(scene, p);
        // Пока тянут ползунок, остров перестраивается часто — AO досчитываем после паузы.
        const now = performance.now(),
          busy = now - lastRebuild < 400;
        lastRebuild = now;
        const merged = bakeStatic(island, !busy);
        clearTimeout(aoTimer);
        if (busy) aoTimer = setTimeout(() => merged.parent && bakeAO(merged), 300);
        island.traverse((o) => o.layers.enable(1));
        bakeGroundMaps(renderer, scene, ground, -p.waterDrop);
        terrainKey = key;
        framed = false;
      }
      const end = slope ? -DefisPhysics.DEFAULTS.slopeMaxLength * Math.cos(p.alpha) : -5.2;
      const phase = s.phase === 'paused' ? s.resumePhase : s.phase;
      const pan = (phase === 'running' || phase === 'finished');
      const base = (p.iceLength + end) / 2;
      let targetX = base,
        targetY = slope ? 1.5 + 0.32 * Math.max(0, p.d * Math.sin(p.alpha) - 3.5) : 0.35;
      let span = p.iceLength - end + 8;
      if (pan) {
        const over = Math.max(0, m.worldX - p.iceLength);
        targetX += 0.38 * (m.worldX - base) + 0.2 * over;
        targetY += 0.17 * m.worldY;
        if (s.phase === 'finished' && !slope) {
          span = Math.max(span, m.worldX + 10);
          targetX = (m.worldX - 2) / 2;
        }
      }
      // Reserve vertical room for controls on wide projector screens.
      const targetHalf = Math.max(slope ? 9.7 : 8.8, (span * height) / width / 2);
      const mix = framed ? 1 - Math.exp(-dt * 4.7) : 1;
      // Во время опыта камера плотнее держит тело и чуть наезжает, после — отъезжает к обзору.
      const moving = phase === 'running' || phase === 'runup';
      follow += ((moving ? 1 : 0) - follow) * (1 - Math.exp(-dt * (moving ? 2.2 : 1.1)));
      if (follow > 0.001 && m.phase !== 'splashed') {
        const bodyX = slope || s.phase !== 'ready' ? m.worldX : targetX;
        targetX += (bodyX - targetX) * 0.6 * follow;
        targetY += (m.worldY + 1 - targetY) * 0.45 * follow;
      }
      lookX += (targetX - lookX) * mix;
      lookY += (targetY - lookY) * mix;
      half += (targetHalf * (1 - 0.3 * follow) - half) * mix;
      framed = true;
      const turn = 1 - Math.exp(-dt * 10);
      for (const k of ['yaw', 'pitch', 'zoom', 'panX', 'panY']) view[k] += (aim[k] - view[k]) * turn;
      // Лёгкий доворот вслед движению; в покое камера неподвижна, чтобы ничего не дрожало.
      const yaw = view.yaw + (aim.name === 'side' ? 0 : 0.1 * follow),
        pitch = view.pitch - (aim.name === 'side' ? 0 : 0.06 * follow);
      const cx = lookX + view.panX,
        cy = lookY + view.panY;
      camera.position.set(
        cx + ORBIT_R * Math.sin(yaw) * Math.cos(pitch),
        cy + ORBIT_R * Math.sin(pitch),
        ORBIT_R * Math.cos(yaw) * Math.cos(pitch),
      );
      camera.lookAt(cx, cy, 0);
      const halfView = half * view.zoom;
      const aspect = width / height;
      Object.assign(camera, { left: -halfView * aspect, right: halfView * aspect, top: halfView, bottom: -halfView });
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      const lowerLeft = viewport.world(10, height / 2),
        upperRight = viewport.world(width - 10, bar.offsetHeight + 25);
      // Если угол экрана не попал в плоскость сцены, оставляем прежние границы, а не роняем кадр.
      if (lowerLeft && upperRight)
        viewport.bounds = { left: Math.max(end - 1.5, lowerLeft.x), right: upperRight.x, top: upperRight.y };
      time.value = s.animTime;
      lake.position.y = -p.waterDrop;
      actor.visible = m.phase !== 'splashed';
      actor.position.set(m.worldX, m.worldY, 0);
      actor.rotation.z = m.tiltAngle;
      puckModel.visible = !slope;
      sledModel.visible = slope;
      puckModel.scale.y = 0.25 * (s.useDynamics ? 0.82 + s.params.mass * 0.084 : 1);
      animateHero(s, dt);
      const zoneMode = s.goalType === 'zone';
      zone.visible = zoneMode || s.goalType === 'edge';
      const start = zoneMode ? s.goalState.zoneStart : p.iceLength - 1.5,
        endX = zoneMode ? s.goalState.zoneEnd : p.iceLength - 0.03;
      strip.position.x = (start + endX) / 2;
      strip.scale.x = endX - start;
      zoneMat.color.set(zoneMode ? '#4ac587' : '#edac51');
      posts.forEach((post, i) => {
        post.visible = zoneMode;
        post.position.set(i % 2 ? endX : start, 0, i < 2 ? -2.11 : 2.11);
      });
      mark(guess, s.goalState.guessIceX, s.goalType === 'guess');
      mark(
        preview,
        s.hoverGuessIceX,
        s.goalType === 'guess' && (s.phase === 'ready' || s.phase === 'finished'),
      );
      mark(best, s.goalState.bestIceX, s.goalType === 'edge');
      updateGhosts(s);
      const age = s.splashAge;
      drops.forEach((drop, i) => {
        drop.visible = age !== null && age < 0.81;
        if (!drop.visible) return;
        const a = i * 2.4,
          r = age * (1.5 + (i % 4) * 0.6),
          h = age * (4 + (i % 3) * 0.55) - 6 * age * age;
        drop.position.set(p.splashX + Math.cos(a) * r, -p.waterDrop + h, Math.sin(a) * r);
      });
      ring.visible = age !== null && age < 1.4;
      if (ring.visible) {
        ring.position.set(p.splashX, -p.waterDrop + 0.11, 0);
        ring.scale.setScalar(0.25 + age * 1.5);
      }
      // Полоса резкости тилт-шифта следует за телом (плавно, без рывков).
      const body = project(m.worldX, m.worldY + 0.6);
      const bodyY = T.MathUtils.clamp(0.5 + 0.6 * (0.5 - body.y / height), 0.38, 0.62);
      focusY = framed && dt > 0 ? focusY + (bodyY - focusY) * (1 - Math.exp(-dt * 3)) : bodyY;
      pipeline.render(scene, camera, dt, {
        focusY,
        pixelWorld: (camera.top - camera.bottom) / height,
        focusHalf: aim.name === 'side' ? 0.3 : 0.24,
      });
      vectors.update(s, dt);
      vectors.render(renderer, camera);
      const graphs = graphBox.getBoundingClientRect();
      const avoid = [bar, footer, tools, ...document.querySelectorAll('details[open] .menu')].map((el) => {
        const b = el.getBoundingClientRect();
        return { x: b.left, y: b.top, r: b.right, b: b.bottom };
      });
      drawHUD(ctx, viewport, s, avoid, graphs, vectors);
      return viewport;
    }
    window.DefisRenderInfo = () => ({ ...pipeline.info(), bakeMs: island?.userData.bakeMs });
    return { resize, render };
  }
  function skyTexture() {
    const c = document.createElement('canvas');
    c.width = 2;
    c.height = 256;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#8cc6dd');
    grad.addColorStop(0.45, '#c6e2e6');
    grad.addColorStop(0.75, '#e6f1ec');
    grad.addColorStop(1, '#f1efe2');
    g.fillStyle = grad;
    g.fillRect(0, 0, 2, 256);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }
  return { createScene };
})(THREE, DefisModels, DefisHero, DefisOverlay, DefisVectors, DefisRender, DefisBake);
