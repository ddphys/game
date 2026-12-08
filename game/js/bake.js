'use strict';
/**
 * Запекание статичных моделей диорамы.
 *
 * bakeStatic(root) сливает все непрозрачные меши группы в одну геометрию
 * (один вызов отрисовки) и считает для каждой вершины мягкое затенение (AO):
 * из вершины пускаются лучи по полусфере, доля перекрытых лучей с мягким
 * спадом по расстоянию — это и есть затенение. Лучи идут по равномерной
 * сетке ячеек, поэтому на остров уходит несколько десятков миллисекунд.
 *
 * Затенение хранится в отдельном атрибуте `ao`. Материал гасит им
 * рассеянный свет целиком, а прямой солнечный — наполовину: углы, низ
 * стволов и ярусы ёлок темнеют, но освещённая сторона остаётся яркой.
 * Контактное затенение земли (под деревьями и домиком) добавляет карта
 * высот сверху — см. DefisRender.bakeGroundMaps.
 */
window.DefisBake = (function (T) {
  const RADIUS = 1.35; // дальность лучей, м
  const CELL = 0.45; // ячейка сетки ускорения, м
  const DIRS = hemisphere(20);

  // Направления с косинусным весом в локальном базисе (z — нормаль).
  function hemisphere(n) {
    const out = [];
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const r = Math.sqrt((i + 0.5) / n),
        phi = i * golden;
      out.push([r * Math.cos(phi), r * Math.sin(phi), Math.sqrt(1 - r * r)]);
    }
    return out;
  }

  // Все непрозрачные меши в одну неиндексированную геометрию: позиция, цвет, нормаль грани.
  function collect(root) {
    root.updateWorldMatrix(true, true);
    const inverse = root.matrixWorld.clone().invert();
    const parts = [],
      remove = [];
    const m = new T.Matrix4(),
      im = new T.Matrix4(),
      v = new T.Vector3(),
      color = new T.Color();
    root.traverse((obj) => {
      if (!obj.isMesh || obj.material.transparent || obj.userData.noBake) return;
      const geo = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry;
      const pos = geo.attributes.position,
        col = geo.attributes.color;
      const count = obj.isInstancedMesh ? obj.count : 1;
      for (let k = 0; k < count; k++) {
        m.multiplyMatrices(inverse, obj.matrixWorld);
        if (obj.isInstancedMesh) m.multiply(obj.getMatrixAt(k, im) || im);
        const flip = m.determinant() < 0;
        const p = new Float32Array(pos.count * 3),
          c = new Float32Array(pos.count * 3);
        const base = obj.material.color || color.set(1, 1, 1);
        for (let i = 0; i < pos.count; i++) {
          // При отражении меняем обход треугольника, чтобы нормаль смотрела наружу.
          const src = flip ? i - (i % 3) + [0, 2, 1][i % 3] : i;
          v.fromBufferAttribute(pos, src).applyMatrix4(m);
          p.set([v.x, v.y, v.z], i * 3);
          if (col) c.set([col.getX(src) * base.r, col.getY(src) * base.g, col.getZ(src) * base.b], i * 3);
          else c.set([base.r, base.g, base.b], i * 3);
        }
        parts.push({ p, c });
      }
      if (geo !== obj.geometry) geo.dispose();
      remove.push(obj);
    });
    let n = 0;
    for (const part of parts) n += part.p.length;
    const position = new Float32Array(n),
      colors = new Float32Array(n);
    let o = 0;
    for (const part of parts) {
      position.set(part.p, o);
      colors.set(part.c, o);
      o += part.p.length;
    }
    return { position, colors, remove };
  }

  // Равномерная сетка: для каждой ячейки — список треугольников, задевающих её габарит.
  function buildGrid(pos) {
    const triCount = pos.length / 9;
    const min = [Infinity, Infinity, Infinity],
      max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < pos.length; i += 3)
      for (let a = 0; a < 3; a++) {
        min[a] = Math.min(min[a], pos[i + a]);
        max[a] = Math.max(max[a], pos[i + a]);
      }
    const dims = min.map((lo, a) => Math.max(1, Math.ceil((max[a] - lo) / CELL) + 1));
    const cellOf = (x, a) => Math.min(dims[a] - 1, Math.max(0, Math.floor((x - min[a]) / CELL)));
    const ranges = new Int32Array(triCount * 6);
    const counts = new Int32Array(dims[0] * dims[1] * dims[2] + 1);
    for (let t = 0; t < triCount; t++) {
      for (let a = 0; a < 3; a++) {
        const i = t * 9 + a;
        const lo = Math.min(pos[i], pos[i + 3], pos[i + 6]),
          hi = Math.max(pos[i], pos[i + 3], pos[i + 6]);
        ranges[t * 6 + a] = cellOf(lo, a);
        ranges[t * 6 + 3 + a] = cellOf(hi, a);
      }
      forCells(t, (c) => counts[c + 1]++);
    }
    for (let c = 1; c < counts.length; c++) counts[c] += counts[c - 1];
    const fill = counts.slice(0, -1),
      items = new Int32Array(counts[counts.length - 1]);
    for (let t = 0; t < triCount; t++) forCells(t, (c) => (items[fill[c]++] = t));
    function forCells(t, fn) {
      const r = t * 6;
      for (let z = ranges[r + 2]; z <= ranges[r + 5]; z++)
        for (let y = ranges[r + 1]; y <= ranges[r + 4]; y++)
          for (let x = ranges[r]; x <= ranges[r + 3]; x++) fn(x + dims[0] * (y + dims[1] * z));
    }
    return { min, dims, starts: counts, items, stamp: new Int32Array(triCount), ray: 0 };
  }

  // Ближайшее пересечение луча (o, d) с треугольниками сетки на отрезке [0, RADIUS].
  function cast(grid, pos, ox, oy, oz, dx, dy, dz) {
    const { min, dims, starts, items, stamp } = grid;
    const ray = ++grid.ray;
    const o = [ox, oy, oz],
      d = [dx, dy, dz];
    const cell = [0, 0, 0],
      step = [0, 0, 0],
      tMax = [0, 0, 0],
      tDelta = [0, 0, 0];
    for (let a = 0; a < 3; a++) {
      const c = Math.floor((o[a] - min[a]) / CELL);
      if (c < 0 || c >= dims[a]) {
        // Начало вне сетки бывает только у вершин на её границе — прижимаем.
        cell[a] = Math.min(dims[a] - 1, Math.max(0, c));
      } else cell[a] = c;
      step[a] = d[a] > 0 ? 1 : -1;
      const edge = min[a] + (cell[a] + (d[a] > 0 ? 1 : 0)) * CELL;
      tMax[a] = d[a] !== 0 ? (edge - o[a]) / d[a] : Infinity;
      tDelta[a] = d[a] !== 0 ? CELL / Math.abs(d[a]) : Infinity;
    }
    let best = RADIUS,
      tCell = 0;
    while (tCell < best) {
      const id = cell[0] + dims[0] * (cell[1] + dims[1] * cell[2]);
      for (let k = starts[id]; k < starts[id + 1]; k++) {
        const t = items[k];
        if (stamp[t] === ray) continue;
        stamp[t] = ray;
        const hit = intersect(pos, t * 9, ox, oy, oz, dx, dy, dz);
        if (hit > 0 && hit < best) best = hit;
      }
      const a = tMax[0] < tMax[1] ? (tMax[0] < tMax[2] ? 0 : 2) : tMax[1] < tMax[2] ? 1 : 2;
      tCell = tMax[a];
      cell[a] += step[a];
      if (cell[a] < 0 || cell[a] >= dims[a]) break;
      tMax[a] += tDelta[a];
    }
    return best;
  }

  // Мёллер — Трумбор, обе стороны треугольника.
  function intersect(p, i, ox, oy, oz, dx, dy, dz) {
    const e1x = p[i + 3] - p[i],
      e1y = p[i + 4] - p[i + 1],
      e1z = p[i + 5] - p[i + 2];
    const e2x = p[i + 6] - p[i],
      e2y = p[i + 7] - p[i + 1],
      e2z = p[i + 8] - p[i + 2];
    const px = dy * e2z - dz * e2y,
      py = dz * e2x - dx * e2z,
      pz = dx * e2y - dy * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-9) return -1;
    const inv = 1 / det;
    const tx = ox - p[i],
      ty = oy - p[i + 1],
      tz = oz - p[i + 2];
    const u = (tx * px + ty * py + tz * pz) * inv;
    if (u < 0 || u > 1) return -1;
    const qx = ty * e1z - tz * e1y,
      qy = tz * e1x - tx * e1z,
      qz = tx * e1y - ty * e1x;
    const v = (dx * qx + dy * qy + dz * qz) * inv;
    if (v < 0 || u + v > 1) return -1;
    return (e2x * qx + e2y * qy + e2z * qz) * inv;
  }

  function computeAO(pos) {
    const grid = buildGrid(pos);
    const ao = new Float32Array(pos.length / 3);
    const cache = new Map();
    for (let t = 0; t < pos.length / 9; t++) {
      const i = t * 9;
      // Нормаль грани и базис вокруг неё.
      const ax = pos[i + 3] - pos[i],
        ay = pos[i + 4] - pos[i + 1],
        az = pos[i + 5] - pos[i + 2];
      const bx = pos[i + 6] - pos[i],
        by = pos[i + 7] - pos[i + 1],
        bz = pos[i + 8] - pos[i + 2];
      let nx = ay * bz - az * by,
        ny = az * bx - ax * bz,
        nz = ax * by - ay * bx;
      const len = Math.hypot(nx, ny, nz);
      if (len < 1e-12) {
        ao[t * 3] = ao[t * 3 + 1] = ao[t * 3 + 2] = 1;
        continue;
      }
      nx /= len;
      ny /= len;
      nz /= len;
      // Касательные: любой вектор, не параллельный нормали.
      let ux = Math.abs(ny) < 0.9 ? -nz : 0,
        uy = Math.abs(ny) < 0.9 ? 0 : nz,
        uz = Math.abs(ny) < 0.9 ? nx : -ny;
      const ul = Math.hypot(ux, uy, uz);
      ux /= ul;
      uy /= ul;
      uz /= ul;
      const wx = ny * uz - nz * uy,
        wy = nz * ux - nx * uz,
        wz = nx * uy - ny * ux;
      for (let k = 0; k < 3; k++) {
        const j = i + k * 3;
        // Одинаковые вершины одной ориентации (соседние грани ящика) считаем один раз.
        const key =
          Math.round(pos[j] * 200) + ',' + Math.round(pos[j + 1] * 200) + ',' + Math.round(pos[j + 2] * 200) +
          ',' + Math.round(nx * 20) + ',' + Math.round(ny * 20) + ',' + Math.round(nz * 20);
        let value = cache.get(key);
        if (value === undefined) {
          // Чуть внутрь грани и над ней: луч из самого ребра цеплял бы соседнюю грань.
          const cx = (pos[i] + pos[i + 3] + pos[i + 6]) / 3,
            cy = (pos[i + 1] + pos[i + 4] + pos[i + 7]) / 3,
            cz = (pos[i + 2] + pos[i + 5] + pos[i + 8]) / 3;
          const ox = pos[j] + (cx - pos[j]) * 0.04 + nx * 0.006,
            oy = pos[j + 1] + (cy - pos[j + 1]) * 0.04 + ny * 0.006,
            oz = pos[j + 2] + (cz - pos[j + 2]) * 0.04 + nz * 0.006;
          let occ = 0;
          for (const [x, y, z] of DIRS) {
            const dx = ux * x + wx * y + nx * z,
              dy = uy * x + wy * y + ny * z,
              dz = uz * x + wz * y + nz * z;
            const hit = cast(grid, pos, ox, oy, oz, dx, dy, dz);
            if (hit < RADIUS) {
              const f = hit / RADIUS;
              occ += 1 - f * f;
            }
          }
          value = 1 - occ / DIRS.length;
          cache.set(key, value);
        }
        ao[t * 3 + k] = value;
      }
    }
    return ao;
  }

  let material = null;
  function staticMaterial() {
    if (material) return material;
    const ground = window.DefisModels.ground;
    material = new T.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.86,
      side: T.DoubleSide,
    });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, ground.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute float ao;\nvarying float vAO;\nvarying vec3 vGroundPos;',
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvAO = ao;\nvGroundPos = (modelMatrix * vec4(transformed, 1.0)).xyz;',
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying float vAO;
varying vec3 vGroundPos;
uniform sampler2D groundHeight;
uniform vec4 groundBounds;
uniform vec2 groundRange;
uniform float groundReady;`,
        )
        .replace(
          '#include <aomap_fragment>',
          `{
  // Вершинное AO и контактное затенение от размытой карты высот сверху.
  vec2 guv = (vGroundPos.xz - groundBounds.xy) / groundBounds.zw;
  float around = texture2D(groundHeight, guv).g * groundRange.y + groundRange.x;
  float contact = groundReady * smoothstep(0.0, 1.0, (around - vGroundPos.y) / 1.1);
  float occ = mix(1.0, vAO, 0.55) * (1.0 - 0.34 * contact);
  reflectedLight.indirectDiffuse *= occ;
  reflectedLight.directDiffuse *= mix(1.0, occ, 0.25);
}`,
        );
    };
    material.customProgramCacheKey = () => 'defis-static-ao';
    return material;
  }

  /**
   * Сливает статичные меши группы в один меш с запечённым AO. Возвращает новый меш.
   * withAO = false — затенение пока единичное; досчитать позже через bakeAO(mesh)
   * (так ползунок рельефа не подтормаживает: AO считается, когда его отпустили).
   */
  function bakeStatic(root, withAO = true) {
    const t0 = performance.now();
    const { position, colors, remove } = collect(root);
    for (const obj of remove) obj.removeFromParent();
    // Пустые группы-обёртки после слияния не нужны.
    for (const child of [...root.children]) if (child.isGroup && !hasMesh(child)) child.removeFromParent();
    const ao = withAO ? computeAO(position) : new Float32Array(position.length / 3).fill(1);
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(position, 3));
    geo.setAttribute('color', new T.BufferAttribute(colors, 3));
    geo.setAttribute('ao', new T.BufferAttribute(ao, 1));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const merged = new T.Mesh(geo, staticMaterial());
    merged.castShadow = merged.receiveShadow = true;
    merged.userData.baked = true;
    root.add(merged);
    root.userData.bakeMs = performance.now() - t0;
    return merged;
  }
  function bakeAO(merged) {
    const attr = merged.geometry.getAttribute('ao');
    attr.array.set(computeAO(merged.geometry.getAttribute('position').array));
    attr.needsUpdate = true;
  }
  function hasMesh(obj) {
    let found = false;
    obj.traverse((o) => (found = found || o.isMesh));
    return found;
  }

  return { bakeStatic, bakeAO };
})(THREE);
