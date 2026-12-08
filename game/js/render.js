'use strict';
/**
 * Свой стилизованный рендер диорамы: «игрушечный макет» без EffectComposer.
 *
 * Кадр (качество «высокое» и «среднее»):
 *   1. Сцена → sceneRT (MSAA, глубина в текстуре).
 *   2. Уменьшенная копия → два прохода размытия по Гауссу (blurA/blurB, 1/4 размера).
 *   3. Итоговый проход на экран: контуры граней по глубине, тилт-шифт
 *      (смешивание резкой и размытой картинки по удалению от полосы фокуса),
 *      цветокоррекция (тёплые света, холодные тени), перевод в sRGB.
 *   4. Векторы и подписи рисуются после — поверх, в полном разрешении, чёткие.
 * «Низкое» качество рисует сцену прямо на экран, без постобработки.
 *
 * Автопереключатель: если средний кадр дольше ~19 мс несколько секунд подряд,
 * качество понижается (high → medium → low). Принудительно: ?quality=high|medium|low.
 *
 * bakeGroundMaps — карты сверху для воды и земли (пересчитываются при смене рельефа).
 */
window.DefisRender = (function (T) {
  const LEVELS = ['low', 'medium', 'high'];
  const SETTINGS = {
    high: { post: true, scale: 1, samples: 4, shadow: T.PCFSoftShadowMap },
    medium: { post: true, scale: 0.75, samples: 2, shadow: T.PCFShadowMap },
    low: { post: false, scale: 1, samples: 0, shadow: T.PCFShadowMap },
  };

  const fsCamera = new T.Camera();
  const fsGeometry = new T.BufferGeometry();
  fsGeometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  fsGeometry.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const FS_VERTEX = 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

  function pass(uniforms, fragmentShader) {
    const material = new T.ShaderMaterial({
      uniforms,
      vertexShader: FS_VERTEX,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
    });
    const scene = new T.Scene();
    const mesh = new T.Mesh(fsGeometry, material);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return {
      uniforms,
      render(renderer, target) {
        renderer.setRenderTarget(target);
        renderer.render(scene, fsCamera);
      },
    };
  }

  // Гаусс в 13 отсчётов; dir — шаг между отсчётами в долях текстуры.
  const BLUR_FRAGMENT = `
uniform sampler2D src;
uniform vec2 dir;
varying vec2 vUv;
void main() {
  vec4 sum = vec4(0.0);
  float total = 0.0;
  for (int i = -6; i <= 6; i++) {
    float w = exp(-float(i * i) / 18.0);
    sum += texture2D(src, vUv + dir * float(i)) * w;
    total += w;
  }
  gl_FragColor = sum / total;
}`;

  const DOWN_FRAGMENT = `
uniform sampler2D src;
uniform vec2 texel;
varying vec2 vUv;
void main() {
  gl_FragColor = 0.25 * (texture2D(src, vUv + texel * vec2(-1.0, -1.0)) + texture2D(src, vUv + texel * vec2(1.0, -1.0))
    + texture2D(src, vUv + texel * vec2(-1.0, 1.0)) + texture2D(src, vUv + texel * vec2(1.0, 1.0)));
}`;

  const COMPOSITE_FRAGMENT = `
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform sampler2D tBlur;
uniform vec2 texel;
uniform float near;
uniform float far;
uniform float pixelWorld;
uniform float edges;
uniform float focusY;
uniform float focusHalf;
uniform float focusRamp;
uniform float blurMax;
varying vec2 vUv;

float viewZ(vec2 uv) { return near + texture2D(tDepth, uv).x * (far - near); }

vec3 toSRGB(vec3 c) {
  c = max(c, 0.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

void main() {
  vec3 sharp = texture2D(tColor, vUv).rgb;
  // Контуры: лапласиан линейной глубины (камера ортографическая — на плоской грани он нулевой).
  float depth = texture2D(tDepth, vUv).x;
  float zc = near + depth * (far - near);
  float lap = (viewZ(vUv + vec2(texel.x, 0.0)) + viewZ(vUv - vec2(texel.x, 0.0))
             + viewZ(vUv + vec2(0.0, texel.y)) + viewZ(vUv - vec2(0.0, texel.y)) - 4.0 * zc) / pixelWorld;
  float silhouette = smoothstep(2.5, 7.0, lap);
  float crease = smoothstep(0.35, 1.1, abs(lap)) * (1.0 - smoothstep(2.5, 7.0, abs(lap)));
  float sky = step(0.99999, depth);
  sharp *= 1.0 - edges * (1.0 - sky) * max(0.42 * silhouette, 0.2 * crease);

  // Тилт-шифт: резкая полоса вокруг действия, к краям кадра — размытие.
  float away = abs(vUv.y - focusY);
  float tilt = blurMax * smoothstep(focusHalf, focusHalf + focusRamp, away);
  vec3 color = mix(sharp, texture2D(tBlur, vUv).rgb, tilt);

  // Цветокоррекция: холодные тени, тёплые света, мягкий S-контраст и чуть больше насыщенности.
  float lum = dot(color, vec3(0.2126, 0.7152, 0.0722));
  // Белый снег остаётся белым: тёплый сдвиг — только в средних тонах.
  vec3 cool = vec3(0.9, 0.97, 1.1), warm = vec3(1.05, 1.0, 0.92);
  vec3 tone = mix(cool, warm, smoothstep(0.04, 0.45, lum));
  color *= mix(tone, vec3(1.0), smoothstep(0.55, 0.95, lum));
  lum = dot(color, vec3(0.2126, 0.7152, 0.0722));
  color = mix(vec3(lum), color, 1.08);
  vec3 srgb = toSRGB(color);
  srgb = mix(srgb, srgb * srgb * (3.0 - 2.0 * srgb), 0.14);
  gl_FragColor = vec4(srgb, 1.0);
}`;

  function createPipeline(renderer) {
    const params = new URLSearchParams(location.search);
    const forced = LEVELS.includes(params.get('quality')) ? params.get('quality') : null;
    const floatOK = renderer.capabilities.isWebGL2 && renderer.extensions.has('EXT_color_buffer_float');
    let level = forced || 'high';
    let width = 1,
      height = 1,
      pixelRatio = 1;
    let sceneRT = null,
      blurA = null,
      blurB = null;

    const down = pass({ src: { value: null }, texel: { value: new T.Vector2() } }, DOWN_FRAGMENT);
    const blur = pass({ src: { value: null }, dir: { value: new T.Vector2() } }, BLUR_FRAGMENT);
    const composite = pass(
      {
        tColor: { value: null },
        tDepth: { value: null },
        tBlur: { value: null },
        texel: { value: new T.Vector2() },
        near: { value: 0.1 },
        far: { value: 100 },
        pixelWorld: { value: 0.02 },
        edges: { value: 1 },
        focusY: { value: 0.5 },
        focusHalf: { value: 0.2 },
        focusRamp: { value: 0.3 },
        blurMax: { value: 0.85 },
      },
      COMPOSITE_FRAGMENT,
    );

    function disposeTargets() {
      for (const rt of [sceneRT, blurA, blurB]) if (rt) rt.dispose();
      if (sceneRT) sceneRT.depthTexture.dispose();
      sceneRT = blurA = blurB = null;
    }
    function buildTargets() {
      disposeTargets();
      const set = SETTINGS[level];
      if (!set.post) return;
      const w = Math.max(1, Math.round(width * pixelRatio * set.scale)),
        h = Math.max(1, Math.round(height * pixelRatio * set.scale));
      sceneRT = new T.WebGLRenderTarget(w, h, {
        type: floatOK ? T.HalfFloatType : T.UnsignedByteType,
        samples: renderer.capabilities.isWebGL2 ? set.samples : 0,
        depthTexture: new T.DepthTexture(w, h),
      });
      sceneRT.depthTexture.minFilter = sceneRT.depthTexture.magFilter = T.NearestFilter;
      const qw = Math.max(1, Math.round(w / 4)),
        qh = Math.max(1, Math.round(h / 4));
      const opts = { type: floatOK ? T.HalfFloatType : T.UnsignedByteType, depthBuffer: false };
      blurA = new T.WebGLRenderTarget(qw, qh, opts);
      blurB = new T.WebGLRenderTarget(qw, qh, opts);
    }

    let sizeKey = '';
    function setSize(w, h, dpr) {
      // ResizeObserver зовёт часто; цели пересоздаём, только если что-то поменялось.
      const key = [w, h, dpr, level].join();
      if (key === sizeKey) return;
      sizeKey = key;
      width = w;
      height = h;
      pixelRatio = dpr;
      renderer.setPixelRatio(level === 'low' ? Math.min(1, dpr) : dpr);
      renderer.setSize(w, h, false);
      buildTargets();
    }

    function applyLevel() {
      const set = SETTINGS[level];
      if (renderer.shadowMap.type !== set.shadow) {
        renderer.shadowMap.type = set.shadow;
        renderer.shadowMap.needsUpdate = true;
      }
      setSize(width, height, pixelRatio);
    }

    // Автопереключатель: только вниз, с запасом, чтобы качество не прыгало туда-обратно.
    // Время кадра меряем сами: dt игры ограничен сверху и не годится.
    let slowTime = 0,
      warm = 0,
      lastNow = 0;
    function monitor() {
      const now = performance.now(),
        real = (now - lastNow) / 1000;
      lastNow = now;
      if (forced || !(real > 0) || real > 0.5) return; // фоновая вкладка и паузы не в счёт
      warm += real;
      if (warm < 2) return; // первые секунды — компиляция шейдеров
      slowTime = real > 0.019 ? slowTime + real : Math.max(0, slowTime - real * 0.5);
      if (slowTime > 2 && level !== 'low') {
        level = LEVELS[LEVELS.indexOf(level) - 1];
        slowTime = 0;
        warm = 0;
        applyLevel();
      }
    }

    /**
     * frame: { focusY (0..1 снизу вверх), pixelWorld (метров на пиксель экрана) }.
     * После вызова на экране готовая картинка, буфер глубины экрана свободен.
     */
    function render(scene, camera, dt, frame) {
      if (dt > 0) monitor();
      if (!SETTINGS[level].post) {
        renderer.setRenderTarget(null);
        renderer.clear();
        renderer.render(scene, camera);
        return;
      }
      renderer.setRenderTarget(sceneRT);
      renderer.clear();
      renderer.render(scene, camera);

      const w = sceneRT.width,
        h = sceneRT.height;
      down.uniforms.src.value = sceneRT.texture;
      down.uniforms.texel.value.set(1 / w, 1 / h);
      down.render(renderer, blurA);
      // Два прохода с растущим шагом: широкое мягкое пятно без зубцов.
      for (const spread of [1, 1.8]) {
        blur.uniforms.src.value = blurA.texture;
        blur.uniforms.dir.value.set(spread / blurA.width, 0);
        blur.render(renderer, blurB);
        blur.uniforms.src.value = blurB.texture;
        blur.uniforms.dir.value.set(0, spread / blurA.height);
        blur.render(renderer, blurA);
      }

      const u = composite.uniforms;
      u.tColor.value = sceneRT.texture;
      u.tDepth.value = sceneRT.depthTexture;
      u.tBlur.value = blurA.texture;
      // Отсчёты контура — через 1 пиксель итоговой картинки (на HiDPI контур остаётся тонким).
      const px = Math.max(1, (w / width) * 0.75);
      u.texel.value.set(px / w, px / h);
      u.near.value = camera.near;
      u.far.value = camera.far;
      u.pixelWorld.value = (frame.pixelWorld * width) / w * px;
      u.focusY.value = frame.focusY;
      u.focusHalf.value = frame.focusHalf ?? 0.2;
      u.focusRamp.value = frame.focusRamp ?? 0.32;
      u.blurMax.value = frame.blurMax ?? 0.9;
      composite.render(renderer, null);
    }

    applyLevel();
    return {
      setSize,
      render,
      get level() {
        return level;
      },
      info: () => ({ level, forced: !!forced, halfFloat: floatOK, size: sceneRT ? [sceneRT.width, sceneRT.height] : null }),
    };
  }

  // ---------------------------------------------------------------------------
  // Карты сверху: R — суша выше воды (размыта широко: мелководье и пена),
  // G — высота поверхности (размыта слегка: контактное затенение земли).
  const MAP_VERTEX = `
#include <common>
uniform vec4 bounds;
uniform vec2 range;
varying float vY;
void main() {
  #include <begin_vertex>
  vec4 wp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    wp = instanceMatrix * wp;
  #endif
  wp = modelMatrix * wp;
  vY = wp.y;
  vec2 uv = (wp.xz - bounds.xy) / bounds.zw;
  float depth = 1.0 - 2.0 * clamp((wp.y - range.x) / range.y, 0.0, 1.0);
  gl_Position = vec4(uv * 2.0 - 1.0, depth, 1.0);
}`;
  const MAP_FRAGMENT = `
uniform vec2 range;
uniform float water;
varying float vY;
void main() {
  gl_FragColor = vec4(step(water + 0.02, vY), clamp((vY - range.x) / range.y, 0.0, 1.0), 0.0, 1.0);
}`;
  let maps = null;
  function bakeGroundMaps(renderer, scene, ground, waterY) {
    const u = ground.uniforms;
    if (!maps) {
      const opts = { type: T.UnsignedByteType, depthBuffer: false };
      maps = {
        raw: new T.WebGLRenderTarget(512, 256, { type: T.UnsignedByteType }),
        tmp: new T.WebGLRenderTarget(512, 256, opts),
        shore: new T.WebGLRenderTarget(512, 256, opts),
        height: new T.WebGLRenderTarget(512, 256, opts),
        material: new T.ShaderMaterial({
          uniforms: { bounds: u.groundBounds, range: u.groundRange, water: { value: 0 } },
          vertexShader: MAP_VERTEX,
          fragmentShader: MAP_FRAGMENT,
          side: T.DoubleSide,
        }),
        camera: new T.OrthographicCamera(-1e4, 1e4, 1e4, -1e4, -1e4, 1e4),
        copy: pass({ src: { value: null }, dir: { value: new T.Vector2() } }, BLUR_FRAGMENT),
      };
      maps.camera.layers.set(1);
    }
    maps.material.uniforms.water.value = waterY;
    const saved = {
      target: renderer.getRenderTarget(),
      background: scene.background,
      fog: scene.fog,
      override: scene.overrideMaterial,
      clear: renderer.getClearColor(new T.Color()),
      alpha: renderer.getClearAlpha(),
      shadows: renderer.shadowMap.autoUpdate,
    };
    scene.background = null;
    scene.fog = null;
    scene.overrideMaterial = maps.material;
    renderer.shadowMap.autoUpdate = false;
    const r = u.groundRange.value;
    renderer.setClearColor(new T.Color(0, (waterY - r.x) / r.y, 0), 1);
    renderer.setRenderTarget(maps.raw);
    renderer.clear();
    renderer.render(scene, maps.camera);
    Object.assign(scene, { background: saved.background, fog: saved.fog, overrideMaterial: saved.override });
    renderer.setClearColor(saved.clear, saved.alpha);
    renderer.shadowMap.autoUpdate = saved.shadows;
    // Шаг 1 текселя ≈ 0,18 м; σ отсчёта = 3 шага.
    function chain(out, spreads) {
      let src = maps.raw;
      for (const s of spreads) {
        maps.copy.uniforms.src.value = src.texture;
        maps.copy.uniforms.dir.value.set(s / 512, 0);
        maps.copy.render(renderer, maps.tmp);
        maps.copy.uniforms.src.value = maps.tmp.texture;
        maps.copy.uniforms.dir.value.set(0, s / 256);
        maps.copy.render(renderer, out);
        src = out;
      }
    }
    chain(maps.height, [0.9]);
    chain(maps.shore, [2, 2.6]);
    renderer.setRenderTarget(saved.target);
    u.groundHeight.value = maps.height.texture;
    u.groundShore.value = maps.shore.texture;
    u.groundReady.value = 1;
  }

  return { createPipeline, bakeGroundMaps };
})(THREE);
