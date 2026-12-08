'use strict';
window.DefisScene = (function (
  T,
  { mesh, group, box, ball, buildIsland, batchStatic, disposeIsland, makeLake, backdrop, puck, sled },
  { makeHero },
  { drawHUD },
) {
  function createScene(canvas) {
    const renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.setClearColor(0, 0);
    const scene = new T.Scene(),
      camera = new T.OrthographicCamera(-20, 20, 12, -12, 0.1, 180);
    scene.fog = new T.Fog('#c4ddde', 52, 93);
    const sun = new T.DirectionalLight('#fff1d7', 2.25);
    sun.position.set(-5, 23, 12);
    sun.target.position.set(6, 0, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 16, bottom: -16, near: 0.2, far: 70 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = 0.025;
    sun.shadow.bias = -0.00022;
    scene.add(sun, sun.target, new T.HemisphereLight('#f1fcff', '#ba9b80', 1.85));
    const { lake, time } = makeLake(scene);
    backdrop(scene);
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
    function updateGhosts(s) {
      for (const [key, pool] of Object.entries(ghosts)) {
        const n = key === s.scene && s.useKinematics && !s.ragdoll ? s.strobePoints.length : 0;
        while (pool.length < n) {
          const g = group(scene);
          if (key === 'ice') puck(g, ghostMat);
          else {
            box(g, ghostMat, 0, 0.34, 0, 1.82, 0.16, 0.86);
            for (const z of [-0.45, 0.45]) box(g, ghostMat, 0, 0.09, z, 1.98, 0.13, 0.1);
            batchStatic(g);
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
      const p = ray.ray.intersectPlane(plane, temp);
      return p ? { x: p.x, y: p.y, z: p.z } : null;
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
        const p = intersect(x, y, icePlane);
        return p && p.x >= 0 && p.x <= L && Math.abs(p.z) <= 2.3
          ? T.MathUtils.clamp(p.x, 0.8, L - 0.5)
          : null;
      },
    };
    function resize() {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      hud.width = Math.round(width * dpr);
      hud.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      document.documentElement.style.setProperty('--tools-y', bar.offsetTop + bar.offsetHeight + 7 + 'px');
    }
    const cameraOffset = new T.Vector3(6, 24, 42);
    function render(s, dt) {
      const p = s.plan,
        m = s.motion,
        rig = s.ragdoll,
        slope = s.scene === 'slope';
      const key = s.scene + ':' + p.alpha + ':' + p.iceLength;
      if (terrainKey !== key) {
        if (island) disposeIsland(island);
        island = buildIsland(scene, p);
        batchStatic(island);
        terrainKey = key;
        framed = false;
      }
      const end = slope ? -DefisPhysics.DEFAULTS.slopeMaxLength * Math.cos(p.alpha) : -5.2;
      const phase = s.phase === 'paused' ? s.resumePhase : s.phase;
      const pan = !rig && (phase === 'running' || phase === 'finished');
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
      if (rig) {
        targetX = base + 1.5;
        span += 5;
      }
      // Reserve vertical room for controls on wide projector screens.
      const targetHalf = Math.max(slope ? 9.7 : 8.8, (span * height) / width / 2);
      const mix = framed ? 1 - Math.exp(-dt * 4.7) : 1;
      lookX += (targetX - lookX) * mix;
      lookY += (targetY - lookY) * mix;
      half += (targetHalf - half) * mix;
      framed = true;
      camera.position.set(lookX + cameraOffset.x, lookY + cameraOffset.y, cameraOffset.z);
      camera.lookAt(lookX, lookY, 0);
      const aspect = width / height;
      Object.assign(camera, { left: -half * aspect, right: half * aspect, top: half, bottom: -half });
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      const lowerLeft = viewport.world(10, height / 2),
        upperRight = viewport.world(width - 10, bar.offsetHeight + 25);
      viewport.bounds = { left: Math.max(end - 1.5, lowerLeft.x), right: upperRight.x, top: upperRight.y };
      time.value = s.animTime;
      lake.position.y = -p.waterDrop;
      actor.visible = !rig && m.phase !== 'splashed';
      actor.position.set(m.worldX, m.worldY, 0);
      actor.rotation.z = m.tiltAngle;
      puckModel.visible = !slope;
      sledModel.visible = slope;
      puckModel.scale.y = 0.25 * (s.useDynamics ? 0.82 + s.params.mass * 0.084 : 1);
      const hero = animateHero(s, dt);
      const zoneMode = s.goalType === 'zone';
      zone.visible = !rig && (zoneMode || s.goalType === 'edge');
      const start = zoneMode ? s.goalState.zoneStart : p.iceLength - 1.5,
        endX = zoneMode ? s.goalState.zoneEnd : p.iceLength - 0.03;
      strip.position.x = (start + endX) / 2;
      strip.scale.x = endX - start;
      zoneMat.color.set(zoneMode ? '#4ac587' : '#edac51');
      posts.forEach((post, i) => {
        post.visible = zoneMode;
        post.position.set(i % 2 ? endX : start, 0, i < 2 ? -2.11 : 2.11);
      });
      mark(guess, s.goalState.guessIceX, !rig && s.goalType === 'guess');
      mark(
        preview,
        s.hoverGuessIceX,
        !rig && s.goalType === 'guess' && (s.phase === 'ready' || s.phase === 'finished'),
      );
      mark(best, s.goalState.bestIceX, !rig && s.goalType === 'edge');
      updateGhosts(s);
      const age = s.splashAge;
      drops.forEach((drop, i) => {
        drop.visible = !rig && age !== null && age < 0.81;
        if (!drop.visible) return;
        const a = i * 2.4,
          r = age * (1.5 + (i % 4) * 0.6),
          h = age * (4 + (i % 3) * 0.55) - 6 * age * age;
        drop.position.set(p.splashX + Math.cos(a) * r, -p.waterDrop + h, Math.sin(a) * r);
      });
      ring.visible = !rig && age !== null && age < 1.4;
      if (ring.visible) {
        ring.position.set(p.splashX, -p.waterDrop + 0.11, 0);
        ring.scale.setScalar(0.25 + age * 1.5);
      }
      renderer.render(scene, camera);
      if (rig) {
        ctx.clearRect(0, 0, width, height);
        return viewport;
      }
      const graphs = graphBox.getBoundingClientRect();
      const avoid = [bar, footer, tools, ...document.querySelectorAll('details[open] .menu')].map((el) => {
        const b = el.getBoundingClientRect();
        return { x: b.left, y: b.top, r: b.right, b: b.bottom };
      });
      const foot = project(hero.position.x, hero.position.y, 0),
        ppm = height / (2 * half);
      const heroBox = {
        x: foot.x - ppm * 1.39,
        r: foot.x + ppm * 1.74,
        y: foot.y - ppm * 3.48,
        b: foot.y + ppm * 0.38,
      };
      if (m.phase === 'fall' && slope) {
        heroBox.b += ppm * 3;
        heroBox.x -= ppm * 2;
        heroBox.r += ppm * 2;
      }
      drawHUD(ctx, viewport, s, avoid, heroBox, graphs);
      return viewport;
    }
    return { resize, render };
  }
  return { createScene };
})(THREE, DefisModels, DefisHero, DefisOverlay);
