window.DefisModels = (function (T) {
  'use strict';

  const materials = new Map();
  const boxGeo = new T.BoxGeometry();
  const ballGeo = new T.SphereGeometry(1, 12, 9);
  const rockGeo = new T.IcosahedronGeometry(1, 0);
  const pineGeo = new T.ConeGeometry(1, 1, 7);
  const discGeo = new T.CylinderGeometry(1, 1, 1, 16);
  // Общие карты сверху (их рисует DefisRender.bakeGroundMaps): берег для воды и высоты для AO земли.
  // groundBounds — (minX, minZ, ширина, глубина) области карты, groundRange — (minY, диапазон высот).
  const ground = {
    uniforms: {
      groundShore: { value: null },
      groundHeight: { value: null },
      groundBounds: { value: new T.Vector4(-46, -30, 100, 44) },
      groundRange: { value: new T.Vector2(-4, 14) },
      groundReady: { value: 0 },
    },
  };
  function mat(color) {
    if (!materials.has(color))
      materials.set(color, new T.MeshStandardMaterial({ color, flatShading: true, roughness: 0.84 }));
    return materials.get(color);
  }
  function group(parent) {
    const obj = new T.Group();
    parent.add(obj);
    return obj;
  }
  function mesh(parent, geo, color, x = 0, y = 0, z = 0, w = 1, h = 1, d = 1) {
    const obj = new T.Mesh(geo, color.isMaterial ? color : mat(color));
    obj.position.set(x, y, z);
    obj.scale.set(w, h, d);
    obj.castShadow = obj.receiveShadow = true;
    parent.add(obj);
    return obj;
  }
  function box(parent, color, x, y, z, w, h, d) {
    return mesh(parent, boxGeo, color, x, y, z, w, h, d);
  }
  function ball(parent, color, x, y, z, w, h, d) {
    return mesh(parent, ballGeo, color, x, y, z, w, h, d);
  }
  function puck(parent, material) {
    return mesh(parent, discGeo, material || '#193047', 0, 0.125, 0, 0.48, 0.25, 0.48);
  }
  function sled(parent, material) {
    const g = group(parent);
    for (const side of [-0.45, 0.45]) {
      box(g, material || '#273d4a', 0, 0.1, side, 1.96, 0.15, 0.12);
      box(g, material || '#273d4a', 1.02, 0.22, side, 0.44, 0.14, 0.12).rotation.z = 0.59;
      for (const x of [-0.55, 0.55]) box(g, material || '#955638', x, 0.27, side, 0.15, 0.38, 0.15);
    }
    for (const z of [-0.36, 0, 0.36]) box(g, material || '#da8050', -0.03, 0.49, z, 1.85, 0.17, 0.32);
    return g;
  }

  // A convex outline in x,z with a separately faceted band between each elevation.
  function stratum(parent, outline, top, bottom, topColor, sideColors) {
    const pos = [],
      col = [];
    const center = outline.reduce(
      (a, p) => [a[0] + p[0] / outline.length, a[1] + p[1] / outline.length],
      [0, 0],
    );
    function triangle(a, b, c, color) {
      const s = new T.Color(color);
      pos.push(...a, ...b, ...c);
      for (let k = 0; k < 3; k++) col.push(s.r, s.g, s.b);
    }
    for (let i = 0; i < outline.length; i++) {
      const [x, z] = outline[i],
        [u, v] = outline[(i + 1) % outline.length];
      const a = [x, top(x, z), z],
        b = [u, top(u, v), v],
        c = [x, bottom(x, z), z],
        e = [u, bottom(u, v), v];
      triangle([center[0], top(...center), center[1]], b, a, topColor);
      triangle(a, b, e, sideColors[i % sideColors.length]);
      triangle(a, e, c, sideColors[(i + 1) % sideColors.length]);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    return mesh(
      parent,
      geo,
      new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide }),
    );
  }
  function buildIsland(parent, plan) {
    const g = group(parent),
      L = plan.iceLength,
      end = -DefisPhysics.DEFAULTS.slopeMaxLength * Math.cos(plan.alpha);
    const left = plan.scene === 'slope' ? end : -5.2;
    const outline = [
      [left - 2, -4],
      [left + 1, -6],
      [8, -6.3],
      [L - 2, -4.9],
      [L, -2.7],
      [L, 2.4],
      [L - 1.3, 3.8],
      [10, 4.2],
      [1, 3.8],
      [left - 1, 3.4],
      [left - 2, 1.5],
    ];
    const uneven = (x, z) => -1.25 + 0.14 * Math.sin(x * 0.61 + z * 0.8);
    stratum(g, outline, uneven, () => -3.4, '#ae7754', ['#856b65', '#aa8067', '#936c55', '#b98a68']);
    stratum(g, outline, () => -0.34, uneven, '#ecc491', ['#e2ab73', '#c8956e', '#e6b686']);
    stratum(
      g,
      outline,
      () => -0.04,
      () => -0.34,
      '#d7f6ff',
      ['#76c6d7', '#9cdae7', '#b9eef1'],
    );
    const ice = mat('#acdfec');
    ice.roughness = 0.36;
    ice.transparent = true;
    ice.opacity = 0.9;
    box(g, ice, (left + L) / 2, -0.045, 0, L - left, 0.09, 4.6);
    for (const [x, z, angle] of [
      [left + 1.6, 1.63, 0.3],
      [3, -1.49, -0.25],
      [8.4, 1.62, 0.19],
      [17.6, -1.47, -0.16],
    ]) {
      const crack = group(g);
      crack.position.set(x, 0.014, z);
      crack.rotation.y = angle;
      box(crack, '#d6f1f4', 0, 0, 0, 0.89, 0.009, 0.042);
      box(crack, '#d6f1f4', 0.69, 0, -0.063, 0.55, 0.009, 0.034).rotation.y = 0.23;
      box(crack, '#d6f1f4', 0.12, 0, 0.093, 0.4, 0.009, 0.027).rotation.y = -0.48;
    }
    // The track surface runs exactly from the top of the incline to x=0.
    if (plan.scene === 'slope') {
      const rise = -end * Math.tan(plan.alpha);
      const ramp = [
        [end, -2.35],
        [0, -2.35],
        [0, 2.35],
        [end, 2.35],
      ];
      const surface = (x) => -x * Math.tan(plan.alpha);
      const seam = (x) => surface(x) * 0.36 - 0.12;
      stratum(g, ramp, seam, () => -0.17, '#b18c75', ['#a47a60', '#b58569', '#b09176']);
      stratum(g, ramp, (x) => surface(x) - 0.14, seam, '#d5a878', ['#ddb281', '#d1a278', '#dbad7d']);
      stratum(g, ramp, surface, (x) => surface(x) - 0.14, '#d9f4fc', ['#85ccdf', '#bbebf4']);
      stratum(
        g,
        [
          [end - 1.8, -2.35],
          [end, -2.35],
          [end, 2.35],
          [end - 1.8, 2.35],
        ],
        () => rise,
        () => -0.15,
        '#e4f7fa',
        ['#ba947b', '#d1ab8a'],
      );
    }
    // Dark sleepers under the snow give the miniature cabin a visible foundation.
    const cabin = group(g);
    cabin.position.set(left + 5, -0.02, -4.95);
    cabin.rotation.y = -0.18;
    box(cabin, '#7f6858', 0, 0.15, 0, 2.85, 0.3, 1.95);
    box(cabin, '#be7856', 0, 0.93, 0, 2.55, 1.52, 1.65);
    for (const side of [-1, 1]) {
      const roof = box(cabin, '#e3f4ee', 0, 1.99, side * 0.51, 3.08, 0.19, 1.36);
      roof.rotation.x = side * 0.48;
    }
    box(cabin, '#5c5855', -0.69, 2.16, -0.33, 0.29, 1.02, 0.34);
    box(cabin, '#6c4c40', -0.54, 0.72, 0.84, 0.58, 1.14, 0.07);
    box(cabin, '#554d45', 0.63, 1.08, 0.85, 0.78, 0.7, 0.08);
    box(cabin, '#ffda84', 0.63, 1.08, 0.908, 0.62, 0.52, 0.05);
    box(cabin, '#83583f', 0.63, 1.08, 0.95, 0.06, 0.52, 0.03);
    const sites = [
      [left - 0.5, -3.2, 1.05],
      [left + 1.9, -4.8, 0.78],
      [left + 8, -5.1, 1.0],
      [7.3, -5.2, 0.78],
      [10.5, -4.65, 0.97],
      [16.8, -3.85, 0.72],
    ];
    for (const [x, z, s] of sites) {
      const tree = group(g);
      tree.position.set(x, 0, z);
      tree.scale.setScalar(s);
      box(tree, '#895f48', 0, 0.63, 0, 0.33, 1.26, 0.32);
      for (let k = 0; k < 3; k++) {
        const r = 1.03 - k * 0.23,
          y = 1.34 + k * 0.72;
        mesh(tree, pineGeo, ['#215d51', '#327762', '#458c70'][k], 0, y, 0, r, 1.8 - k * 0.18, r);
        mesh(tree, pineGeo, '#dbeee8', 0, y + 0.31, 0, r * 0.67, 1.14 - k * 0.13, r * 0.67);
      }
    }
    for (const [x, z, s] of [
      [left + 1, 2.75, 0.62],
      [13, -4, 0.83],
      [14.1, -4.2, 0.47],
    ]) {
      mesh(g, rockGeo, '#81979a', x, 0.22, z, s, s * 0.83, s * 0.77);
      mesh(g, rockGeo, '#e1f2ed', x, 0.45 * s + 0.12, z, s * 0.84, s * 0.46, s * 0.69);
    }
    for (let x = 1; x < L; x += 2) box(g, '#e2f5f4', x, 0.009, 2.04, 0.055, 0.016, 0.27);
    return g;
  }
  // Batch static repetitions so each geometry/material pair needs a single draw call.
  function batchStatic(root) {
    root.updateWorldMatrix(true, true);
    const inverse = root.matrixWorld.clone().invert(),
      buckets = new Map();
    root.traverse((obj) => {
      if (!obj.isMesh) return;
      const key = obj.geometry.uuid + obj.material.uuid;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(obj);
    });
    for (const list of buckets.values()) {
      if (list.length < 2) continue;
      const first = list[0],
        batched = new T.InstancedMesh(first.geometry, first.material, list.length);
      list.forEach((obj, i) => {
        batched.setMatrixAt(i, new T.Matrix4().multiplyMatrices(inverse, obj.matrixWorld));
        obj.removeFromParent();
      });
      batched.castShadow = batched.receiveShadow = true;
      root.add(batched);
    }
  }
  function disposeIsland(root) {
    root.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      // Материал запечённого меша общий для всех островов — освобождаем только геометрию.
      if (o.userData.baked) o.geometry.dispose();
      else if (o.geometry?.getAttribute('color')) {
        o.geometry.dispose();
        o.material.dispose();
      }
    });
    root.removeFromParent();
  }
  function makeLake(scene) {
    const geo = new T.PlaneGeometry(180, 70, 90, 35);
    geo.rotateX(-Math.PI / 2);
    const verts = geo.attributes.position;
    for (let i = 0; i < verts.count; i++) {
      verts.setX(i, verts.getX(i) + 0.48 * Math.sin(i * 8.91));
      verts.setZ(i, verts.getZ(i) + 0.46 * Math.cos(i * 3.82));
    }
    const shades = [];
    for (let i = 0; i < verts.count; i++) {
      const k = 0.96 + 0.04 * Math.sin(i * 15.23);
      shades.push(k, k, k);
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(shades, 3));
    const material = new T.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      flatShading: true,
      roughness: 0.42,
      metalness: 0.04,
    });
    const time = { value: 0 };
    const tint = (hex) => ({ value: new T.Color(hex) });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, ground.uniforms, {
        waveTime: time,
        deepColor: tint('#1e93ad'),
        shallowColor: tint('#5fdccf'),
        rimColor: tint('#c4f6ea'),
        foamColor: tint('#f6fffc'),
      });
      shader.vertexShader =
        'uniform float waveTime;\nvarying vec2 vLakeXZ;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
transformed.y += .082*sin(position.x*.8+waveTime*1.6+position.z*.58)+.065*cos(position.z*1.1-waveTime);
vLakeXZ = (modelMatrix * vec4(transformed, 1.0)).xz;`,
        );
      // Вода по карте берега: land = 0,5 у самой кромки и спадает к 0 вдали.
      // Мелко — светлая бирюза, глубоко — насыщенная; у кромки светлая полоса и пена.
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform float waveTime;
uniform sampler2D groundShore;
uniform vec4 groundBounds;
uniform vec3 deepColor, shallowColor, rimColor, foamColor;
varying vec2 vLakeXZ;
float shoreLand() { return texture2D(groundShore, (vLakeXZ - groundBounds.xy) / groundBounds.zw).r; }`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
float land = shoreLand();
diffuseColor.rgb *= mix(deepColor, shallowColor, smoothstep(0.0, 0.42, land));`,
        )
        .replace(
          '#include <opaque_fragment>',
          `#include <opaque_fragment>
{
  float wobble = sin(vLakeXZ.x * 1.9 + waveTime * 1.3) * sin(vLakeXZ.y * 2.4 - waveTime * 0.9);
  float rim = smoothstep(0.2, 0.42, land);
  float foam = smoothstep(0.415, 0.44, land + 0.025 * wobble);
  // Полосы прибоя бегут к берегу и тают на глубине.
  float surf = smoothstep(0.82, 0.97, sin(land * 46.0 - waveTime * 1.7 + wobble))
             * smoothstep(0.1, 0.3, land) * (1.0 - foam);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, rimColor, 0.4 * rim);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, foamColor, max(0.92 * foam, 0.45 * surf));
}`,
        );
    };
    material.customProgramCacheKey = () => 'defis-lake';
    const lake = mesh(scene, geo, material, 5, -2.6, 18);
    lake.castShadow = false;
    const foam = group(scene);
    for (let i = 0; i < 49; i++) {
      const x = -22 + ((i * 13.73) % 63),
        z = -14 + ((i * 7.413) % 31);
      if (x > -15 && x < 21 && z > -7 && z < 4.6) continue;
      const w = 0.34 + 0.7 * Math.abs(Math.sin(8 * i));
      const fleck = box(foam, '#a9e6e4', x, -2.48, z, w, 0.014, 0.075);
      fleck.rotation.y = 0.14 * Math.sin(i);
      fleck.castShadow = false;
    }
    batchStatic(foam);

    return { lake, time };
  }
  // Дальние горы: светлые и мягкие, без резких теней — фон не спорит с героем.
  function backdrop(scene) {
    const g = group(scene);
    // Воздушная перспектива: свет и тени гор наполовину растворены в дымке неба.
    const haze = { value: new T.Color('#cfe4ec') };
    const far = new Map();
    const farMat = (color) => {
      if (far.has(color)) return far.get(color);
      const m = new T.MeshStandardMaterial({ color, flatShading: true, roughness: 0.9 });
      m.onBeforeCompile = (shader) => {
        shader.uniforms.haze = haze;
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform vec3 haze;')
          .replace(
            '#include <opaque_fragment>',
            '#include <opaque_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, haze, 0.42);',
          );
      };
      m.customProgramCacheKey = () => 'defis-far';
      far.set(color, m);
      return m;
    };
    for (const [x, z, w, h, c] of [
      [-25, -18, 12, 4.6, '#7fa9bd'],
      [-9, -20, 14, 3.8, '#93b8c6'],
      [1, -21, 10, 4.4, '#84abbe'],
      [20, -20, 14, 3.9, '#96b9c6'],
      [35, -18, 13, 4.4, '#8bb1c2'],
    ]) {
      mesh(g, pineGeo, farMat(c), x, h / 2 - 3, z, w, h, w * 0.52);
      // Шапка чуть шире горы: при той же крутизне склоны совпадали и мерцали (z-fighting).
      mesh(g, pineGeo, farMat('#eef5f3'), x, h * 0.8 - 3, z, w * 0.44, h * 0.4, w * 0.52 * 0.44);
    }
    g.traverse((o) => {
      o.castShadow = false;
      o.receiveShadow = false;
    });
    return g;
  }
  return {
    mesh,
    group,
    box,
    ball,
    buildIsland,
    batchStatic,
    disposeIsland,
    makeLake,
    backdrop,
    puck,
    sled,
    ground,
  };
})(THREE);
