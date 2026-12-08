'use strict';
/**
 * Дефис — главный герой. Цельная low-poly модель со скелетом (SkinnedMesh), всё строится кодом:
 * в UMD-сборке Three.js нет загрузчиков, а игра открывается с file://.
 *
 * Устройство:
 * - тело-капля, ручки и ножки — одна сетка: конечности «вытянуты» из тела, как при ручном моделировании;
 * - кости: таз → грудь → голова (сжатие, наклоны, запаздывание) и по три кости на каждую конечность;
 *   руки и ноги ставятся решателем IK по целевым точкам, поэтому поза задаётся точками «куда тянуться»;
 * - шапка — отдельная сетка со своей цепочкой костей, болтается на пружинах вместе с помпоном;
 * - лицо (глаза, веки, рот, румянец) — дочерние объекты кости головы.
 *
 * Корень героя стоит ровно в точке из физики (на горке — точка санок) и масштабирован как раньше;
 * вся анимация живёт внутри корня и на физику не влияет.
 */
window.DefisHero = (function (T) {
  const HERO_NAME = 'Дефис';
  const SCALE = 1.34;
  const TAU = Math.PI * 2;
  const { clamp, lerp } = T.MathUtils;
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const smooth = (a, b, x) => {
    const k = clamp((x - a) / (b - a), 0, 1);
    return k * k * (3 - 2 * k);
  };

  // ---------- Палитра: Дефис — самое тёплое и яркое пятно в холодной сцене ----------
  const COLOR = {
    body: '#ff7417',
    hand: '#ff9a3c',
    boot: '#21506f',
    hat: '#2a6fa8',
    cuff: '#225e91',
    dash: '#ffd23f',
    pom: '#ffd84f',
    eye: '#fffdf5',
    pupil: '#132430',
    mouth: '#4a1810',
    tongue: '#ff6b7a',
    blush: '#ff4f6a',
    tear: '#8fe3ff',
    shaft: '#c07a3e',
    tape: '#23343e',
  };
  const flat = (color, extra) =>
    new T.MeshStandardMaterial(Object.assign({ color, flatShading: true, roughness: 0.74 }, extra));

  // ---------- Тело: профиль капли (высота, радиус) снизу вверх ----------
  const KZ = 0.86; // тело чуть сплюснуто спереди назад
  const PROFILE = [
    [0.33, 0],
    [0.345, 0.24],
    [0.39, 0.44],
    [0.47, 0.585],
    [0.59, 0.685],
    [0.75, 0.745],
    [0.93, 0.765],
    [1.11, 0.745],
    [1.29, 0.69],
    [1.47, 0.61],
    [1.63, 0.5],
    [1.76, 0.375],
    [1.85, 0.21],
    [1.89, 0],
  ];
  const SEG = 16;
  function radiusAt(y) {
    for (let i = 1; i < PROFILE.length; i++) {
      const [y0, r0] = PROFILE[i - 1],
        [y1, r1] = PROFILE[i];
      if (y <= y1) return lerp(r0, r1, clamp((y - y0) / (y1 - y0), 0, 1));
    }
    return 0;
  }
  // Передняя поверхность тела: z(x, y) и нормаль — для лица.
  const surfZ = (x, y) => {
    const r = radiusAt(y) * Math.cos(Math.PI / SEG); // грань лежит чуть глубже вершин
    return KZ * Math.sqrt(Math.max(0, r * r - x * x));
  };
  function surfNormal(x, y) {
    const e = 0.01;
    const dx = (surfZ(x + e, y) - surfZ(x - e, y)) / (2 * e),
      dy = (surfZ(x, y + e) - surfZ(x, y - e)) / (2 * e);
    return V(-dx, -dy, 1).normalize();
  }

  // ---------- Скелет ----------
  const BONE = { hips: 0, chest: 1, head: 2 };
  const ARM = [3, 6]; // +0 плечо, +1 предплечье, +2 кисть; [левая, правая]
  const LEG = [9, 12]; // +0 бедро, +1 голень, +2 стопа
  const SIDES = [-1, 1];
  const HIPS_Y = 0.36, // таз у самого низа: сжатие идёт от опоры
    CHEST_Y = 0.7,
    HEAD_Y = 0.98;
  const ARM_L1 = 0.4,
    ARM_L2 = 0.26,
    HAND_OFF = 0.1;
  const LEG_L1 = 0.22,
    LEG_L2 = 0.16;
  const SHOULDER = V(0.54, 1.11, 0);
  const ARM_DIR = V(Math.cos(-0.26), Math.sin(-0.26), 0);
  const ARM_POLE = V(0, -0.35, -0.6).normalize();
  const LEG_DIR = V(0.18, -1, 0.06).normalize();
  const TOE_OUT = 0.28;
  const mirror = (v, side) => V(v.x * side, v.y, v.z);

  const bodyWeights = (y) => {
    const hips = 1 - smooth(0.5, 0.8, y),
      head = smooth(0.84, 1.06, y);
    return [
      [BONE.hips, hips],
      [BONE.chest, Math.max(0, 1 - hips - head)],
      [BONE.head, head],
    ];
  };

  // ---------- Построитель сетки с весами костей ----------
  function Builder() {
    const pos = [],
      wts = [],
      tris = [];
    const ab = V(),
      ac = V(),
      n = V(),
      g = V();
    return {
      pos,
      vert(p, w) {
        pos.push(p.clone());
        wts.push(w);
        return pos.length - 1;
      },
      // Треугольник сам разворачивается наружу относительно точки ref внутри тела.
      tri(a, b, c, m, ref) {
        if (a === b || b === c || a === c) return;
        const A = pos[a];
        n.crossVectors(ab.subVectors(pos[b], A), ac.subVectors(pos[c], A));
        g.copy(A).add(pos[b]).add(pos[c]).divideScalar(3).sub(ref);
        tris.push(n.dot(g) >= 0 ? [a, b, c, m] : [a, c, b, m]);
      },
      quad(a, b, c, d, m, ref) {
        this.tri(a, b, c, m, ref);
        this.tri(a, c, d, m, ref);
      },
      geometry(skinned = true) {
        const geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.Float32BufferAttribute(pos.flatMap((p) => [p.x, p.y, p.z]), 3));
        if (skinned) {
          const si = [],
            sw = [];
          for (const w of wts) {
            const list = w
              .filter((e) => e[1] > 1e-4)
              .sort((p, q) => q[1] - p[1])
              .slice(0, 4);
            const sum = list.reduce((s, e) => s + e[1], 0);
            for (let k = 0; k < 4; k++) {
              si.push(list[k] ? list[k][0] : 0);
              sw.push(list[k] ? list[k][1] / sum : 0);
            }
          }
          geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(si, 4));
          geo.setAttribute('skinWeight', new T.Float32BufferAttribute(sw, 4));
        }
        tris.sort((p, q) => p[3] - q[3]);
        const index = [];
        let start = 0;
        tris.forEach((t, i) => {
          index.push(t[0], t[1], t[2]);
          if (i === tris.length - 1 || tris[i + 1][3] !== t[3]) {
            geo.addGroup(start * 3, (i + 1 - start) * 3, t[3]);
            start = i + 1;
          }
        });
        geo.setIndex(index);
        geo.computeVertexNormals();
        return geo;
      },
    };
  }

  // Трубка, вытянутая из отверстия в теле: кольца идут вдоль оси, углы вершин совпадают с краем
  // отверстия, поэтому переход тело → конечность получается без скруток.
  function tube(b, loop, spec) {
    const { o, d, U, W } = spec;
    const lc = V();
    loop.forEach((i) => lc.add(b.pos[i]));
    lc.divideScalar(loop.length);
    const ang = loop.map((i) => {
      const p = b.pos[i].clone().sub(lc);
      return Math.atan2(p.dot(W), p.dot(U));
    });
    let prev = loop,
      prevC = lc;
    const at = (s, fwd) => o.clone().addScaledVector(d, s).addScaledVector(W, fwd || 0);
    const floor = (p) => {
      if (spec.floor != null) p.y = Math.max(p.y, spec.floor);
      return p;
    };
    spec.rings.forEach((r, k) => {
      const c = at(r.s, r.fwd);
      const cur = ang.map((a) =>
        b.vert(
          floor(
            c
              .clone()
              .addScaledVector(U, Math.cos(a) * r.ru)
              .addScaledVector(W, Math.sin(a) * (r.rv || r.ru)),
          ),
          r.w,
        ),
      );
      const ref = prevC.clone().add(c).multiplyScalar(0.5);
      if (k === 0) ref.addScaledVector(d, -0.25);
      for (let m = 0; m < cur.length; m++) {
        const m2 = (m + 1) % cur.length;
        b.quad(prev[m], prev[m2], cur[m2], cur[m], r.m, ref);
      }
      prev = cur;
      prevC = c;
    });
    const cap = b.vert(floor(at(spec.cap.s, spec.cap.fwd)), spec.cap.w);
    const ref = prevC.clone().addScaledVector(d, -0.12);
    for (let m = 0; m < prev.length; m++) b.tri(prev[m], prev[(m + 1) % prev.length], cap, spec.cap.m, ref);
  }

  // Материалы тела: 0 — тело, 1 — ладошки, 2 — ботинки.
  function buildBody() {
    const b = Builder();
    const N = PROFILE.length - 1;
    const ring = [];
    for (let i = 0; i <= N; i++) {
      const [y, r] = PROFILE[i];
      if (i === 0 || i === N) {
        ring.push(new Array(SEG).fill(b.vert(V(0, y, 0), bodyWeights(y))));
        continue;
      }
      const row = [];
      for (let j = 0; j < SEG; j++) {
        const a = (j / SEG) * TAU;
        row.push(b.vert(V(r * Math.cos(a), y, KZ * r * Math.sin(a)), bodyWeights(y)));
      }
      ring.push(row);
    }
    // Отверстия 2×2 грани под конечности: руки сбоку, ножки снизу чуть впереди.
    const patches = [
      { kind: 'arm', side: -1, ci: 7, cj: SEG / 2 },
      { kind: 'arm', side: 1, ci: 7, cj: 0 },
      { kind: 'leg', side: -1, ci: 2, cj: SEG / 2 - 1 },
      { kind: 'leg', side: 1, ci: 2, cj: 1 },
    ];
    const J = (j) => (j + SEG) % SEG;
    const hole = new Set();
    for (const p of patches)
      for (const di of [-1, 0]) for (const dj of [-1, 0]) hole.add(p.ci + di + ',' + J(p.cj + dj));
    const ref = V(0, 1.1, 0);
    for (let i = 0; i < N; i++)
      for (let j = 0; j < SEG; j++) {
        if (hole.has(i + ',' + j)) continue;
        b.quad(ring[i][j], ring[i][J(j + 1)], ring[i + 1][J(j + 1)], ring[i + 1][j], 0, ref);
      }
    for (const p of patches) {
      const { ci, cj, side } = p;
      const loop = [
        ring[ci - 1][J(cj - 1)],
        ring[ci - 1][cj],
        ring[ci - 1][J(cj + 1)],
        ring[ci][J(cj + 1)],
        ring[ci + 1][J(cj + 1)],
        ring[ci + 1][cj],
        ring[ci + 1][J(cj - 1)],
        ring[ci][J(cj - 1)],
      ];
      // Край отверстия стягиваем к окружности: плечо и бедро получаются круглыми и плавными.
      const C = b.pos[ring[ci][cj]];
      const tu = b.pos[ring[ci + 1][cj]].clone().sub(b.pos[ring[ci - 1][cj]]).normalize();
      const tv = b.pos[ring[ci][J(cj + 1)]].clone().sub(b.pos[ring[ci][J(cj - 1)]]);
      const nrm = V().crossVectors(tv, tu).normalize();
      if (nrm.dot(V(C.x, C.y - 1.1, C.z)) < 0) nrm.negate();
      tv.crossVectors(nrm, tu).normalize();
      const rho = p.kind === 'arm' ? 0.16 : 0.16;
      for (const i of loop) {
        const q = b.pos[i].clone().sub(C);
        const a = Math.atan2(q.dot(tv), q.dot(tu));
        const target = C.clone()
          .addScaledVector(tu, Math.cos(a) * rho)
          .addScaledVector(tv, Math.sin(a) * rho)
          .addScaledVector(nrm, -0.02);
        b.pos[i].lerp(target, 0.75);
      }
      if (p.kind === 'arm') {
        const a0 = ARM[side < 0 ? 0 : 1];
        const d = mirror(ARM_DIR, side);
        const U = V(0, 1, 0).addScaledVector(d, -d.y).normalize();
        const w = (pairs) => pairs.map(([bone, wt]) => [bone === 'h' ? BONE.head : a0 + bone, wt]);
        const ringsA = [
          [0.25, 0.14, [['h', 0.55], [0, 0.45]]],
          [0.31, 0.115, [['h', 0.15], [0, 0.85]]],
          [0.36, 0.104, [[0, 1]]],
          [0.4, 0.1, [[0, 0.5], [1, 0.5]]],
          [0.45, 0.097, [[1, 1]]],
          [0.54, 0.093, [[1, 1]]],
          [0.62, 0.088, [[1, 0.55], [2, 0.45]]],
        ].map(([s, r, ww]) => ({ s, ru: r, w: w(ww), m: 0 }));
        const ringsH = [
          [0.67, 0.12],
          [0.72, 0.148],
          [0.78, 0.158],
          [0.84, 0.135],
          [0.885, 0.08],
        ].map(([s, r]) => ({ s, ru: r, rv: r * 0.9, w: w([[2, 1]]), m: 1 }));
        tube(b, loop, {
          o: mirror(SHOULDER, side),
          d,
          U,
          W: V(0, 0, 1),
          rings: ringsA.concat(ringsH),
          cap: { s: 0.905, w: w([[2, 1]]), m: 1 },
        });
      } else {
        const l0 = LEG[side < 0 ? 0 : 1];
        const d = mirror(LEG_DIR, side);
        const toe = V(side * Math.sin(TOE_OUT), 0, Math.cos(TOE_OUT));
        const W = toe.clone().addScaledVector(d, -toe.dot(d)).normalize();
        const U = V().crossVectors(W, d).normalize();
        const lc = V();
        loop.forEach((i) => lc.add(b.pos[i]));
        lc.divideScalar(loop.length);
        const o = lc.clone().addScaledVector(d, -0.1);
        p.hip = o;
        const w = (pairs) => pairs.map(([bone, wt]) => [bone === 'h' ? BONE.hips : l0 + bone, wt]);
        const rings = [
          { s: 0.16, ru: 0.15, w: w([['h', 0.5], [0, 0.5]]), m: 0 },
          { s: 0.2, ru: 0.135, w: w([['h', 0.1], [0, 0.9]]), m: 0 },
          { s: 0.235, ru: 0.128, w: w([[0, 0.5], [1, 0.5]]), m: 0 },
          { s: 0.28, ru: 0.122, w: w([[1, 1]]), m: 0 },
          { s: 0.33, ru: 0.118, w: w([[1, 0.6], [2, 0.4]]), m: 0 },
          // Ботинок: кольца смещаются вперёд и вытягиваются, подошва плоская.
          { s: 0.35, ru: 0.145, w: w([[2, 1]]), m: 2, fwd: 0.01 },
          { s: 0.38, ru: 0.16, rv: 0.17, w: w([[2, 1]]), m: 2, fwd: 0.025 },
          { s: 0.42, ru: 0.17, rv: 0.21, w: w([[2, 1]]), m: 2, fwd: 0.06 },
          { s: 0.47, ru: 0.17, rv: 0.225, w: w([[2, 1]]), m: 2, fwd: 0.085 },
          { s: 0.52, ru: 0.14, rv: 0.19, w: w([[2, 1]]), m: 2, fwd: 0.085 },
        ];
        tube(b, loop, { o, d, U, W, rings, cap: { s: 0.54, fwd: 0.07, w: w([[2, 1]]), m: 2 }, floor: 0 });
      }
    }
    return { geo: b.geometry(), hips: patches.filter((p) => p.kind === 'leg').map((p) => p.hip) };
  }

  // ---------- Шапка: отворот с «резинкой», жёлтое тире, макушка на костях и помпон ----------
  const HAT_KZ = 0.9;
  function lathe(b, rings, segs, m, weightFn, ref, rib, arc) {
    const rows = rings.map(([y, r]) => {
      const row = [];
      const n = arc ? segs + 1 : segs;
      for (let j = 0; j < n; j++) {
        const a = arc ? lerp(arc[0], arc[1], j / segs) : (j / segs) * TAU;
        const rr = r * (rib && j % 2 ? 1 - rib : 1);
        row.push(r === 0 ? null : b.vert(V(rr * Math.cos(a), y, HAT_KZ * rr * Math.sin(a)), weightFn(y)));
      }
      return { row, y };
    });
    const n = arc ? segs : segs;
    for (let i = 0; i + 1 < rows.length; i++) {
      const A = rows[i].row,
        B2 = rows[i + 1].row;
      for (let j = 0; j < n; j++) {
        const j2 = arc ? j + 1 : (j + 1) % segs;
        if (A[j] === null || B2[j] === null) {
          const pole = A[j] === null ? rows[i] : rows[i + 1];
          if (!pole.pv) pole.pv = b.vert(V(0, pole.y, 0), weightFn(pole.y));
          if (A[j] === null) b.tri(pole.pv, B2[j], B2[j2], m, ref);
          else b.tri(A[j], A[j2], pole.pv, m, ref);
        } else b.quad(A[j], A[j2], B2[j2], B2[j], m, ref);
      }
    }
    return rows;
  }

  // ---------- Решатель IK для двух звеньев ----------
  const m4 = new T.Matrix4();
  const tA = V(),
    tB = V(),
    tC = V(),
    tD = V(),
    tE = V();
  function frameQuat(X, Y, q) {
    tE.crossVectors(X, Y);
    m4.makeBasis(X, Y, tE);
    return q.setFromRotationMatrix(m4);
  }
  // Ставит две кости (и третью — кисть/стопу — в конец), возвращает конец цепочки в out.
  function solveLimb(b1, b2, b3, S, target, L1, L2, pole, maxStretch, out) {
    const dir = tA.subVectors(target, S);
    let d = dir.length();
    dir.divideScalar(d || 1);
    const k = clamp(d / ((L1 + L2) * 0.999), 1, maxStretch);
    const l1 = L1 * k,
      l2 = L2 * k;
    d = clamp(d, Math.abs(l1 - l2) + 1e-3, (l1 + l2) * 0.999);
    const p = tB.copy(pole).addScaledVector(dir, -pole.dot(dir));
    if (p.lengthSq() < 1e-6) p.set(0, 0, -1).addScaledVector(dir, dir.z);
    p.normalize();
    const a = (l1 * l1 + d * d - l2 * l2) / (2 * d),
      h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const E = tC.copy(S).addScaledVector(dir, a).addScaledVector(p, h);
    out.copy(S).addScaledVector(dir, d);
    const n = tD.crossVectors(dir, p).normalize();
    b1.position.copy(S);
    frameQuat(n, tE.subVectors(E, S).normalize().clone(), b1.quaternion);
    b1.scale.set(1, k, 1);
    b2.position.copy(E);
    frameQuat(n, tE.subVectors(out, E).normalize().clone(), b2.quaternion);
    b2.scale.set(1, k, 1);
    if (b3) {
      b3.position.copy(out);
      b3.quaternion.copy(b2.quaternion);
    }
    return out;
  }
  function footQuat(up, toe, q) {
    const Y = tA.copy(up).normalize();
    const Z = tB.copy(toe).addScaledVector(Y, -toe.dot(Y)).normalize();
    const X = tC.crossVectors(Y, Z);
    m4.makeBasis(X, Y, Z);
    return q.setFromRotationMatrix(m4);
  }

  // ---------- Пружины для запаздывания ----------
  const spring = () => ({ x: 0, v: 0 });
  function spr(s, target, force, h, k, c) {
    s.v += (k * (target - s.x) - c * s.v + force) * h;
    s.x += s.v * h;
  }

  // ---------- Поза: числа и тройки чисел, которые можно плавно смешивать ----------
  function basePose() {
    return {
      lift: 0,
      yaw: 0,
      lean: 0,
      hipsY: 0,
      sq: 1,
      bodyPitch: 0,
      bodyRoll: 0,
      headPitch: 0,
      headRoll: 0,
      headYaw: 0,
      hand: [
        [-0.78, 0.66, 0.16],
        [0.78, 0.66, 0.16],
      ],
      elbow: [
        [-0.2, -0.35, -0.6],
        [0.2, -0.35, -0.6],
      ],
      foot: [
        [-0.4, 0.13, 0.16],
        [0.4, 0.13, 0.16],
      ],
      toe: [-TOE_OUT, TOE_OUT],
      tip: [0, 0],
      look: [0, 0],
      pupil: 1,
      lidU: 0.1,
      lidL: 0,
      lidTilt: 0,
      mouthW: 1,
      curl: 0.55,
      grin: 0,
      oh: 0,
      blush: 0.45,
      tear: 0,
      stickA: 0.3,
      hatHold: 0,
      blink: 1,
    };
  }
  function mixInto(out, a, b, k) {
    for (const key in a) {
      const x = a[key],
        y = b[key];
      if (Array.isArray(x)) {
        if (!out[key]) out[key] = JSON.parse(JSON.stringify(x));
        mixInto(out[key], x, y, k);
      } else out[key] = x + (y - x) * k;
    }
    return out;
  }
  const clonePose = (p) => JSON.parse(JSON.stringify(p));

  const SIT_LIFT = 0.1; // сидит на санках: низ тела на сиденье
  const STAND_LIFT = 0.43; // стоит на санках: подошвы на сиденье

  // ---------- Настроения и движения ----------
  // Все точки — в системе тела (герой смотрит на +z, вверх +y, до масштаба 1.34).
  function forwardOf(yaw) {
    return [Math.cos(yaw), 0, Math.sin(yaw)];
  }
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

  const POSES = {
    idle(P, c) {
      const br = Math.sin(c.t * 2.1);
      P.sq = 1 + 0.022 * br;
      P.hipsY = 0.01 * br;
      P.yaw = 0.16;
      P.headRoll = 0.05 * Math.sin(c.t * 0.8);
      P.look = [0.3 + 0.55 * Math.sin(c.t * 0.5), 0.1];
      P.hand[0] = [-0.8, 0.68 + 0.02 * br, 0.14];
      P.hand[1] = [0.76, 0.66 + 0.015 * br, 0.34];
      P.stickA = 0.36 + 0.04 * Math.sin(c.t * 1.3);
    },
    watch(P, c) {
      POSES.idle(P, c);
      P.lean = -0.06;
      P.look = [1, -0.1];
      P.curl = 0.35;
      P.oh = 0.3;
      P.hand[0] = [-0.74, 0.9 + 0.05 * Math.sin(c.t * 6), 0.3];
    },
    run(P, c) {
      const p = c.run,
        ph = p * TAU * 2.2;
      const wind = smooth(0.42, 0.78, p),
        strike = smooth(0.8, 1, p);
      P.yaw = 0.42 + 0.2 * wind - 0.38 * strike;
      P.lean = -0.2 + 0.1 * wind - 0.16 * strike;
      P.hipsY = 0.035 * Math.abs(Math.cos(ph)) - 0.02;
      P.sq = 1 + 0.035 * Math.cos(2 * ph);
      const f = forwardOf(P.yaw);
      for (const k of [0, 1]) {
        const a = ph + k * Math.PI;
        P.foot[k] = add([SIDES[k] * 0.38, 0.13 + Math.max(0, Math.cos(a)) * 0.12, 0.14], f, Math.sin(a) * 0.16);
        P.toe[k] = SIDES[k] * TOE_OUT + 0.6;
        P.tip[k] = -0.35 * Math.max(0, Math.cos(a));
      }
      P.hand[0] = add([-0.78, 0.8 + 0.06 * Math.cos(ph), 0.12], f, -Math.sin(ph) * 0.24);
      // Клюшка: несёт низко → замах за плечо → удар по шайбе в конце разбега.
      P.stickA = lerp(lerp(0.5, -2.0, wind), 0.62, strike);
      P.hand[1] = [
        lerp(lerp(0.76, 0.56, wind), 0.86, strike),
        lerp(lerp(0.68, 1.5, wind), 0.62, strike),
        lerp(lerp(0.34, 0.5, wind), 0.4, strike),
      ];
      P.elbow[1] = [lerp(0.3, 0.9, wind), -0.2, -0.6];
      P.look = [1, -0.45];
      P.lidU = 0.32;
      P.curl = 0.1;
      P.oh = 0.25 + 0.2 * wind;
      P.blush = 0.6;
    },
    slip(P, c) {
      const t = c.t,
        w = Math.sin(t * 10.5);
      P.yaw = 0.22;
      P.lean = 0.2 * w;
      P.hipsY = -0.03 + 0.02 * Math.sin(t * 21);
      P.foot[0] = [-0.39 - 0.12 * Math.max(0, w), 0.13 + 0.06 * Math.max(0, -w), 0.12 + 0.08 * w];
      P.foot[1] = [0.41 + 0.14 * Math.max(0, -w), 0.13 + 0.07 * Math.max(0, w), 0.14 - 0.08 * w];
      P.tip = [0.3 * Math.max(0, -w), 0.3 * Math.max(0, w)];
      for (const k of [0, 1]) {
        const a = t * 9 + k * 2.2;
        P.hand[k] = [SIDES[k] * (0.72 + 0.16 * Math.abs(Math.cos(a))), 1.2 + 0.42 * Math.sin(a), 0.22];
        P.elbow[k] = [SIDES[k], -0.2, -0.3];
      }
      if (c.stick) {
        const s = smooth(0, 0.2, c.sim);
        P.stickA = lerp(0.62, 1.75, s);
        P.hand[1] = [lerp(0.86, 0.95, s), lerp(0.62, 1.2, s) + 0.08 * w, 0.36];
      }
      P.look = [0.4 * Math.sin(t * 5), 0.35];
      P.pupil = 0.78;
      P.lidU = 0;
      P.oh = 0.85;
      P.curl = 0;
      P.blush = 0.7;
    },
    celebrate(P, c) {
      const per = 0.62,
        u = (c.t % per) / per;
      const ground = u < 0.22;
      const k = ground ? Math.sin((Math.PI * u) / 0.22) : 0;
      const air = ground ? 0 : (u - 0.22) / 0.78;
      P.lift += 0.3 * 4 * air * (1 - air);
      P.sq = 1 - 0.13 * k + 0.1 * Math.max(0, 1 - 3 * air) * (ground ? 0 : 1);
      P.hipsY = -0.04 * k;
      P.yaw = 0.25 * Math.sin(c.t * 2.5);
      for (const kk of [0, 1]) {
        const s = SIDES[kk];
        P.hand[kk] = [s * (0.6 + 0.06 * Math.sin(c.t * 13 + kk)), 1.98 + 0.07 * Math.sin(c.t * 13 + kk * 2), 0.16];
        P.elbow[kk] = [s, 0, -0.35];
        P.foot[kk][1] += 0.05 * air;
        P.tip[kk] = -0.25 * (ground ? 0 : 1);
      }
      P.grin = 1;
      P.curl = 0.3;
      P.lidL = 0.32;
      P.lidU = 0.08;
      P.blush = 1;
      P.pupil = 1.12;
      P.look = [0, 0.2];
      P.blink = 0;
    },
    miss(P, c) {
      const f = c.t * 8.5;
      for (const k of [0, 1]) {
        const s = SIDES[k];
        P.hand[k] = [s * 0.76, 1.28 + 0.34 * Math.sin(f + k * Math.PI), 0.24];
        P.elbow[k] = [s, -0.4, -0.3];
        P.foot[k][1] += 0.06 * Math.max(0, Math.sin(f / 2 + k * Math.PI));
      }
      P.lean = 0.05 * Math.sin(f / 2);
      P.headRoll = -0.08;
      P.yaw = 0.2;
      P.curl = -0.85;
      P.grin = 0.3;
      P.lidU = 0.33;
      P.lidTilt = 0.32;
      P.look = [0.85, -0.1];
      P.blush = 0.3;
    },
    water(P, c) {
      const u = (c.t % 3.2) / 3.2,
        sigh = Math.sin(Math.PI * smooth(0, 0.45, u)) * (u < 0.45 ? 1 : 0);
      P.sq = 0.95 + 0.04 * sigh;
      P.hipsY = -0.03;
      P.bodyPitch = 0.12;
      P.headPitch = 0.16;
      P.headRoll = -0.12;
      P.yaw = 0.35;
      // Ручки повисли, плечи опущены; на вздохе тело чуть приподнимается.
      P.hand[0] = [-0.74, 0.5 + 0.05 * sigh, 0.02];
      P.hand[1] = [0.72, 0.5 + 0.05 * sigh, 0.08];
      P.elbow = [
        [-0.3, -0.2, -1],
        [0.3, -0.2, -1],
      ];
      P.lidU = 0.45;
      P.lidTilt = 0.5;
      P.curl = -0.9;
      P.mouthW = 0.75;
      P.look = [0.55, -0.6];
      P.blush = 0.2;
      P.tear = 1;
    },
    swim(P, c) {
      const t = c.t;
      P.lift = -0.91 + 0.05 * Math.sin(t * 4);
      for (const k of [0, 1]) {
        const a = t * 7 + k * Math.PI,
          s = SIDES[k];
        P.hand[k] = [s * (0.58 + 0.12 * Math.cos(a)), 0.98 + 0.1 * Math.sin(a), 0.32 + 0.18 * Math.cos(a)];
        P.elbow[k] = [s, -0.2, -0.4];
        P.foot[k] = [s * 0.3, 0.15 + 0.08 * Math.sin(t * 12 + k * Math.PI), 0.08];
        P.tip[k] = 0.4;
      }
      P.oh = 0.6;
      P.lidU = 0.05;
      P.pupil = 1.1;
      P.look = [0, 0.3];
      P.blush = 0.55;
      P.curl = 0.2;
    },
    sled(P, c) {
      P.lift = SIT_LIFT;
      P.yaw = 0.5;
      P.hipsY = 0.008 * Math.sin(c.t * 37);
      const f = forwardOf(P.yaw);
      for (const k of [0, 1]) {
        const s = SIDES[k];
        P.foot[k] = add([s * 0.27, 0.36, 0.2], f, 0.3);
        P.toe[k] = s * 0.2 + 0.5;
        P.tip[k] = -0.5;
        P.hand[k] = add([s * 0.66, 0.5, 0.26], f, 0.06);
        P.elbow[k] = [s, -0.3, -0.5];
      }
      P.hatHold = c.holdHat ? 1 : 0;
      P.grin = 0.6;
      P.curl = 0.3;
      P.lidU = 0;
      P.pupil = 1.08;
      P.blush = 0.75;
      P.look = [0.75, -0.15];
      if (c.fall) {
        for (const k of [0, 1]) {
          const s = SIDES[k];
          P.hand[k] = [s * (0.68 + 0.14 * Math.sin(c.t * 15 + k)), 1.78 + 0.16 * Math.cos(c.t * 13 + k), 0.2];
          P.elbow[k] = [s, 0, -0.3];
          P.foot[k] = [s * 0.42, 0.22 + 0.1 * Math.sin(c.t * 16 + k * 3), 0.25];
        }
        P.hatHold = 0;
        P.grin = 0;
        P.oh = 1;
        P.pupil = 0.75;
        P.look = [0, 0.4];
      }
    },
    stuck(P, c) {
      POSES.sled(P, c);
      const rock = Math.sin(c.t * 6);
      P.hatHold = 0;
      P.lean = -0.1 - 0.09 * rock;
      P.sq = 1 - 0.035 * rock;
      for (const k of [0, 1]) {
        const s = SIDES[k];
        P.hand[k] = [s * 0.62, 0.42 + 0.06 * rock, -0.05];
        P.elbow[k] = [s, 0.3, -0.5];
      }
      P.grin = 0;
      P.oh = 0;
      P.curl = -0.15;
      P.mouthW = 1.25;
      P.lidU = 0.42;
      P.lidL = 0.3;
      P.lidTilt = -0.35;
      P.tear = 2; // капля пота
      P.blush = 1;
      P.headRoll = 0.06 * rock;
      P.look = [0, 0];
      P.blink = 0;
    },
  };

  // ---------- Сборка героя ----------
  function makeHero(scene) {
    const root = new T.Group(),
      pose = new T.Group();
    pose.rotation.order = 'ZYX';
    scene.add(root);
    root.add(pose);

    const { geo, hips: hipRest } = buildBody();
    // Двусторонние: при сильном сгибе плеча грань может перевернуться — пусть видна складка, а не дыра.
    const bodyMats = [
      flat(COLOR.body, { emissive: '#ff4d00', emissiveIntensity: 0.13, side: T.DoubleSide }),
      flat(COLOR.hand, { emissive: '#ff5a00', emissiveIntensity: 0.08, side: T.DoubleSide }),
      flat(COLOR.boot, { roughness: 0.6, side: T.DoubleSide }),
    ];
    const body = new T.SkinnedMesh(geo, bodyMats);
    body.castShadow = body.receiveShadow = true;
    body.frustumCulled = false;
    pose.add(body);

    // Кости: таз → грудь → голова; конечности — отдельные кости, их ставит IK.
    const bones = [];
    const mk = (parent, x, y, z) => {
      const bn = new T.Bone();
      bn.position.set(x, y, z);
      parent.add(bn);
      bones.push(bn);
      return bn;
    };
    const hips = mk(body, 0, HIPS_Y, 0),
      chest = mk(hips, 0, CHEST_Y - HIPS_Y, 0),
      head = mk(chest, 0, HEAD_Y - CHEST_Y, 0);
    const limb = (n) => [0, 1, 2].slice(0, n).map(() => mk(body, 0, 0, 0));
    const arms = [limb(3), limb(3)],
      legs = [limb(3), limb(3)];
    const armPole = [0, 1].map((k) => mirror(ARM_POLE, SIDES[k]));
    // Привязочная поза: руки прямые вдоль ARM_DIR, ножки прямые вдоль LEG_DIR.
    for (const k of [0, 1]) {
      const s = SIDES[k];
      const S = mirror(SHOULDER, s),
        d = mirror(ARM_DIR, s);
      const n = V().crossVectors(d, armPole[k].clone().addScaledVector(d, -armPole[k].dot(d)).normalize()).normalize();
      const q = frameQuat(n, d, new T.Quaternion());
      arms[k].forEach((bn, i) => {
        bn.position.copy(S).addScaledVector(d, [0, ARM_L1, ARM_L1 + ARM_L2][i]);
        bn.quaternion.copy(q);
      });
      const H = hipRest[k],
        dl = mirror(LEG_DIR, s);
      const lp = V(s * 0.25, 0, 1);
      const nl = V().crossVectors(dl, lp.addScaledVector(dl, -lp.dot(dl)).normalize()).normalize();
      const ql = frameQuat(nl, dl, new T.Quaternion());
      legs[k].forEach((bn, i) => {
        bn.position.copy(H).addScaledVector(dl, [0, LEG_L1, LEG_L1 + LEG_L2][i]);
        bn.quaternion.copy(ql);
      });
      footQuat(V(0, 1, 0), V(s * Math.sin(TOE_OUT), 0, Math.cos(TOE_OUT)), legs[k][2].quaternion);
    }
    const shoulderLocal = [0, 1].map((k) => mirror(SHOULDER, SIDES[k]).sub(V(0, HEAD_Y, 0)));
    const hipLocal = hipRest.map((h) => h.clone().sub(V(0, HIPS_Y, 0)));

    // ---- Шапка ----
    const headLocal = (x, y, z) => V(x, y - HEAD_Y, z);
    const cuffB = Builder();
    const cuffRef = V(0, 1.6, 0);
    lathe(
      cuffB,
      [
        [1.54, 0.58],
        [1.575, 0.62],
        [1.76, 0.6],
        [1.795, 0.56],
        [1.795, 0.46],
      ],
      32,
      0,
      () => [[0, 1]],
      cuffRef,
      0.035,
    );
    const cuff = new T.Mesh(cuffB.geometry(false), flat(COLOR.cuff));
    cuff.position.y = -HEAD_Y;
    // Тире: выпуклая жёлтая полоска спереди на отвороте.
    const dashB = Builder();
    lathe(
      dashB,
      [
        [1.625, 0.6],
        [1.635, 0.645],
        [1.715, 0.645],
        [1.725, 0.6],
      ],
      6,
      0,
      () => [[0, 1]],
      V(0, 1.67, 0),
      0,
      [Math.PI / 2 - 0.42, Math.PI / 2 + 0.42],
    );
    const dash = new T.Mesh(dashB.geometry(false), flat(COLOR.dash, { emissive: '#ffb000', emissiveIntensity: 0.15 }));
    dash.position.y = -HEAD_Y;
    // Торцы тире
    for (const a of [Math.PI / 2 - 0.42, Math.PI / 2 + 0.42]) {
      const capG = new T.BoxGeometry(0.012, 0.08, 0.04);
      const capM = new T.Mesh(capG, dash.material);
      capM.position.set(0.625 * Math.cos(a), 1.675 - HEAD_Y, HAT_KZ * 0.625 * Math.sin(a));
      capM.rotation.y = -a + Math.PI / 2;
      head.add(capM);
    }
    head.add(cuff, dash);

    const hatBones = [];
    const hb0 = new T.Bone();
    hb0.position.set(0, 1.74 - HEAD_Y, 0);
    head.add(hb0);
    const hb1 = new T.Bone();
    hb1.position.set(0, 0.14, 0);
    hb0.add(hb1);
    const hb2 = new T.Bone();
    hb2.position.set(0, 0.14, 0);
    hb1.add(hb2);
    hatBones.push(hb0, hb1, hb2);
    const domeB = Builder();
    const hatW = (y) => {
      const a = smooth(1.8, 1.92, y),
        b2 = smooth(1.95, 2.08, y);
      return [
        [0, 1 - a],
        [1, a - b2],
        [2, b2],
      ];
    };
    lathe(
      domeB,
      [
        [1.72, 0.56],
        [1.84, 0.58],
        [1.95, 0.53],
        [2.04, 0.43],
        [2.11, 0.3],
        [2.155, 0.16],
        [2.175, 0],
      ],
      24,
      0,
      hatW,
      V(0, 1.88, 0),
      0.03,
    );
    const dome = new T.SkinnedMesh(domeB.geometry(), flat(COLOR.hat));
    dome.frustumCulled = false;
    body.add(dome);
    const pomPivot = new T.Group();
    pomPivot.position.set(0, 0.03, 0);
    hb2.add(pomPivot);
    const pomGeo = new T.IcosahedronGeometry(0.2, 1);
    {
      // Немного «пушистости»: вершины чуть смещены, грани неровные.
      const p = pomGeo.attributes.position,
        tmp = V();
      for (let i = 0; i < p.count; i++) {
        tmp.fromBufferAttribute(p, i);
        const n = Math.sin(tmp.x * 47 + tmp.y * 31) * Math.cos(tmp.z * 37 - tmp.y * 11);
        tmp.multiplyScalar(1 + 0.08 * n);
        p.setXYZ(i, tmp.x, tmp.y, tmp.z);
      }
      pomGeo.computeVertexNormals();
    }
    const pom = new T.Mesh(pomGeo, flat(COLOR.pom, { emissive: '#ffb000', emissiveIntensity: 0.12 }));
    pom.position.y = 0.17;
    pomPivot.add(pom);
    for (const o of [cuff, dash, dome, pom]) o.castShadow = o.receiveShadow = true;

    // ---- Лицо ----
    function onSurface(obj, x, y, inset) {
      const n = surfNormal(x, y);
      obj.position.copy(headLocal(x, y, surfZ(x, y))).addScaledVector(n, -inset);
      obj.quaternion.setFromUnitVectors(V(0, 0, 1), n);
      head.add(obj);
      return obj;
    }
    const smoothMat = (color, extra) =>
      new T.MeshStandardMaterial(Object.assign({ color, roughness: 0.32 }, extra));
    const eyeGeo = new T.SphereGeometry(1, 28, 20),
      dotGeo = new T.SphereGeometry(1, 12, 8);
    const lidUGeo = new T.SphereGeometry(1, 16, 6, 0, TAU, 0, Math.PI * 0.6);
    const lidLGeo = new T.SphereGeometry(1, 16, 6, 0, TAU, Math.PI * 0.4, Math.PI * 0.6);
    const EYE = { x: 0.225, y: 1.28, rx: 0.205, ry: 0.25, rz: 0.125 };
    const eyeMat = smoothMat(COLOR.eye),
      pupilMat = smoothMat(COLOR.pupil, { roughness: 0.2 }),
      glintMat = new T.MeshBasicMaterial({ color: '#ffffff' }),
      lidMat = flat(COLOR.body, { emissive: '#ff4d00', emissiveIntensity: 0.13 });
    const eyes = [0, 1].map((k) => {
      const s = SIDES[k];
      const g = onSurface(new T.Group(), s * EYE.x, EYE.y, 0.045);
      const white = new T.Mesh(eyeGeo, eyeMat);
      white.scale.set(EYE.rx, EYE.ry, EYE.rz);
      const pupil = new T.Group();
      const iris = new T.Mesh(eyeGeo, pupilMat);
      iris.scale.set(0.126, 0.158, 0.042);
      const g1 = new T.Mesh(dotGeo, glintMat);
      g1.scale.set(0.028, 0.032, 0.012);
      g1.position.set(0.031, 0.046, 0.032);
      const g2 = new T.Mesh(dotGeo, glintMat);
      g2.scale.set(0.013, 0.015, 0.008);
      g2.position.set(-0.029, -0.044, 0.032);
      pupil.add(iris, g1, g2);
      // Веко поворачивается внутри «растянутого» пространства глаза и всегда лежит на его поверхности.
      const lidPivot = new T.Group(),
        lidShape = new T.Group();
      lidShape.scale.set(EYE.rx * 1.07, EYE.ry * 1.07, EYE.rz * 1.24);
      const upPivot = new T.Group(),
        loPivot = new T.Group();
      // Сначала закрытие (вокруг x), затем наклон (вокруг оси взгляда) — оба внутри пространства глаза.
      upPivot.rotation.order = loPivot.rotation.order = 'ZYX';
      upPivot.add(new T.Mesh(lidUGeo, lidMat));
      loPivot.add(new T.Mesh(lidLGeo, lidMat));
      lidShape.add(upPivot, loPivot);
      lidPivot.add(lidShape);
      g.add(white, pupil, lidPivot);
      return { g, pupil, upPivot, loPivot, lidPivot, s };
    });
    // Рот: «дефис» — тонкая трубка, изгиб которой меняется по настроению; под ним открытый рот и язык.
    const MOUTH_Y = 1.02;
    const mouth = onSurface(new T.Group(), 0, MOUTH_Y, -0.004);
    const LINE_N = 12,
      LINE_R = 6;
    const lineGeo = new T.BufferGeometry();
    lineGeo.setAttribute('position', new T.Float32BufferAttribute(new Float32Array((LINE_N + 1) * LINE_R * 3), 3));
    {
      const idx = [];
      for (let i = 0; i < LINE_N; i++)
        for (let r = 0; r < LINE_R; r++) {
          const a = i * LINE_R + r,
            b2 = i * LINE_R + ((r + 1) % LINE_R),
            c2 = a + LINE_R,
            d2 = b2 + LINE_R;
          idx.push(a, c2, b2, b2, c2, d2);
        }
      lineGeo.setIndex(idx);
    }
    const mouthMat = new T.MeshBasicMaterial({ color: COLOR.mouth, side: T.DoubleSide });
    const line = new T.Mesh(lineGeo, mouthMat);
    line.frustumCulled = false;
    const open = new T.Mesh(dotGeo, mouthMat);
    const tongue = new T.Mesh(dotGeo, new T.MeshBasicMaterial({ color: COLOR.tongue }));
    const ohMouth = new T.Mesh(dotGeo, mouthMat);
    mouth.add(line, open, tongue, ohMouth);
    const z0 = surfZ(0, MOUTH_Y);
    function shapeMouth(w, curl, oh) {
      const pos = lineGeo.attributes.position;
      const half = 0.11 * w * (1 - 0.85 * oh);
      const power = curl > 0 ? 3 : 2;
      let v = 0;
      for (let i = 0; i <= LINE_N; i++) {
        const u = -1 + (2 * i) / LINE_N;
        const x = half * u,
          y = curl * 0.06 * Math.pow(Math.abs(u), power),
          z = surfZ(x, MOUTH_Y + y) - z0;
        const r = 0.026 * (1 - 0.35 * u * u);
        for (let k = 0; k < LINE_R; k++) {
          const a = (k / LINE_R) * TAU;
          pos.setXYZ(v++, x, y + Math.cos(a) * r, z + Math.sin(a) * r * 0.6);
        }
      }
      pos.needsUpdate = true;
      line.visible = half > 0.012;
    }
    const blushMat = new T.MeshBasicMaterial({ color: COLOR.blush, transparent: true, opacity: 0.4, depthWrite: false });
    const blushes = SIDES.map((s) => {
      const m = onSurface(new T.Mesh(new T.CircleGeometry(0.075, 12), blushMat), s * 0.41, 1.04, -0.008);
      m.scale.set(1.15, 0.7, 1);
      return m;
    });
    const tear = new T.Mesh(dotGeo, smoothMat(COLOR.tear, { transparent: true, opacity: 0.9 }));
    tear.scale.set(0.028, 0.04, 0.02);
    head.add(tear);

    // ---- Клюшка ----
    const stick = new T.Group();
    const shaftMat = flat(COLOR.shaft),
      tapeMat = flat(COLOR.tape);
    const shaft = new T.Mesh(new T.BoxGeometry(0.055, 0.98, 0.055), shaftMat);
    shaft.position.y = -0.34;
    const grip = new T.Mesh(new T.BoxGeometry(0.068, 0.16, 0.068), tapeMat);
    grip.position.y = 0.08;
    const blade = new T.Mesh(new T.BoxGeometry(0.36, 0.1, 0.05), tapeMat);
    blade.position.set(0.14, -0.84, 0);
    blade.rotation.z = -0.3;
    stick.add(shaft, grip, blade);
    stick.traverse((o) => (o.castShadow = true));
    pose.add(stick);

    // Привязка скелетов (в привязочной позе).
    root.updateMatrixWorld(true);
    body.bind(new T.Skeleton(bones));
    dome.bind(new T.Skeleton(hatBones));
    for (const o of [line, open, tongue, ohMouth, tear, ...blushes]) o.castShadow = false;

    // ---- Полупрозрачность (на горке при включённой «Динамике»: стрелки сил приложены к санкам) ----
    // Двухпроходная схема без артефактов сортировки: сначала каждая часть героя пишет только глубину,
    // затем рисуется цветом поверх ровно этой глубины. Видна лишь ближняя к камере поверхность:
    // внутренние грани, задняя половина глаз и макушка под шапкой не просвечивают, контуры рендера сохраняются.
    const ghost = { k: 0, parts: [] };
    // Лицо остаётся почти непрозрачным: так Дефис читается, даже когда сквозь тело видны санки и стрелки.
    const faceMats = [eyeMat, pupilMat, glintMat, mouthMat, tongue.material];
    {
      const depthMat = new T.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: 1 });
      const meshes = [];
      root.traverse((o) => {
        if (o.isMesh && !blushes.includes(o)) meshes.push(o);
      });
      for (const o of meshes) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        let twin;
        if (o.isSkinnedMesh) {
          twin = new T.SkinnedMesh(o.geometry, depthMat);
          twin.bind(o.skeleton, o.bindMatrix);
        } else twin = new T.Mesh(o.geometry, depthMat);
        twin.frustumCulled = false;
        twin.visible = false;
        twin.renderOrder = 20;
        twin.position.copy(o.position);
        twin.quaternion.copy(o.quaternion);
        twin.scale.copy(o.scale);
        o.parent.add(twin);
        ghost.parts.push({ o, twin, mats, base: mats.map((m) => ({ transparent: m.transparent, opacity: m.opacity, depthWrite: m.depthWrite, side: m.side })) });
      }
      depthMat.transparent = true; // в общий список полупрозрачных, раньше цветного прохода (renderOrder 20 < 21)
    }
    function setGhost(k) {
      ghost.k = k;
      const on = k > 0.01;
      for (const p of ghost.parts) {
        p.twin.visible = on && p.o.visible;
        if (on) {
          p.twin.position.copy(p.o.position);
          p.twin.quaternion.copy(p.o.quaternion);
          p.twin.scale.copy(p.o.scale);
        }
        p.o.renderOrder = on ? 21 : 0;
        p.mats.forEach((m, i) => {
          const b = p.base[i];
          const tr = on || b.transparent;
          if (m.transparent !== tr) m.needsUpdate = true;
          m.transparent = tr;
          m.opacity = b.opacity * (1 - (faceMats.includes(m) ? 0.05 : 0.38) * k);
          m.depthWrite = on ? false : b.depthWrite;
          if (bodyMats.includes(m)) m.side = on ? T.FrontSide : b.side;
        });
      }
    }

    // ---------- Состояние анимации ----------
    const dyn = {
      lean: spring(),
      sq: spring(),
      headX: spring(),
      headZ: spring(),
      hat: [0, 1, 2].map(() => ({ x: spring(), z: spring() })),
      pom: { x: spring(), z: spring() },
    };
    const track = { p: V(), v: V(), a: V(), ok: false };
    let clock = 0,
      mode = '',
      from = null,
      fade = 1;
    const out = basePose();
    const mHead = new T.Matrix4(),
      qInv = new T.Quaternion();
    const S = V(),
      Tg = V(),
      endP = V(),
      pole = V(),
      upV = V(),
      toeV = V(),
      tmp = V(),
      aRoot = V(),
      vRoot = V(),
      gRoot = V(),
      aMesh = V(),
      gMesh = V(),
      vMesh = V(),
      hatSide = V();

    function measure(h, refLocal) {
      root.updateMatrixWorld(true);
      const p = refLocal.applyMatrix4(root.matrixWorld);
      if (!track.ok || h <= 0 || p.distanceTo(track.p) > 1.5) {
        track.p.copy(p);
        track.v.set(0, 0, 0);
        track.a.set(0, 0, 0);
        track.ok = true;
        return;
      }
      const v = tmp.subVectors(p, track.p).divideScalar(h);
      const a = v.clone().sub(track.v).divideScalar(h);
      if (a.length() > 40) a.setLength(40);
      track.a.lerp(a, Math.min(1, h * 25));
      track.v.copy(v);
      track.p.copy(p);
    }

    return function update(state, dt) {
      const m = state.motion,
        ice = state.scene === 'ice',
        swim = !ice && m.phase === 'splashed';
      const paused = state.phase === 'paused';
      const phase = paused ? state.resumePhase : state.phase;
      let next = ice ? 'idle' : 'sled';
      if (phase === 'finished') next = swim ? 'swim' : state.goalResult?.heroMood || 'idle';
      else if (phase === 'runup') next = 'run';
      else if (ice && state.simTime > 0 && state.simTime < 0.75) next = 'slip';
      else if (ice && phase === 'running') next = 'watch';
      // В замедлении герой тоже движется медленнее, чтобы не обгонять шайбу и санки.
      const speed = phase === 'running' ? state.timeScale || 1 : 1;
      const h = paused ? 0 : Math.min(dt, 0.05) * speed;
      clock += h;

      // Корень — строго в точке из физики (как в прежней версии).
      root.rotation.set(0, 0, 0);
      root.scale.setScalar(SCALE);
      if (ice) {
        const run = state.runupProgress;
        root.position.set(next === 'run' ? -2.65 + 1.56 * run : state.phase === 'ready' ? -2.3 : -1.09, 0, 0.02);
      } else {
        root.position.set(m.worldX, m.worldY, 0);
        root.rotation.z =
          m.phase === 'fall'
            ? (-Math.PI * 2 * (state.simTime - state.plan.tIceEnd)) / state.plan.tFall
            : m.tiltAngle;
      }

      // Поза настроения и плавный переход от предыдущей.
      if (next !== mode) {
        from = mode ? clonePose(out) : null;
        fade = from ? 0 : 1;
        mode = next;
      }
      const P = basePose();
      const ctx = {
        t: clock,
        run: state.runupProgress,
        sim: state.simTime,
        stick: ice && state.phase !== 'finished',
        fall: m.phase === 'fall',
        holdHat: m.phase === 'slope' && state.params.alphaDeg > 26,
      };
      (POSES[mode] || POSES.idle)(P, ctx);
      if (!ice && !swim && phase === 'finished' && mode !== 'stuck') P.lift += STAND_LIFT;
      fade = Math.min(1, fade + h / 0.22);
      if (from && fade < 1) mixInto(out, from, P, smooth(0, 1, fade));
      else mixInto(out, P, P, 0);
      const Q = out;

      // Пружины: тело, голова, шапка и помпон запаздывают за движением корня.
      pose.position.set(0, Q.lift, 0);
      measure(h, V(0, Q.lift + 1.1, 0));
      if (h > 0) {
        qInv.copy(root.quaternion).invert();
        aRoot.copy(track.a).applyQuaternion(qInv);
        vRoot.copy(track.v).applyQuaternion(qInv);
        gRoot.set(0, -1, 0).applyQuaternion(qInv);
        const cy = Math.cos(-Q.yaw),
          sy = Math.sin(-Q.yaw);
        const toMesh = (src, dst) => dst.set(src.x * cy + src.z * sy, src.y, -src.x * sy + src.z * cy);
        toMesh(aRoot, aMesh);
        toMesh(gRoot, gMesh);
        toMesh(vRoot, vMesh);
        const hold = Q.hatHold;
        const n = Math.ceil(h / (1 / 120)),
          hs = h / n;
        for (let i = 0; i < n; i++) {
          spr(dyn.lean, 0, aRoot.x * 2.4, hs, 70, 7.5);
          spr(dyn.sq, 0, -aRoot.y * 1.6, hs, 170, 9);
          spr(dyn.headZ, 0, aMesh.x * 1.3, hs, 48, 4.6);
          spr(dyn.headX, 0, -aMesh.z * 1.3, hs, 48, 4.6);
          dyn.hat.forEach((hb, k) => {
            const kk = [60, 42, 28][k] * (1 + 2 * hold),
              cc = [4.6, 3.4, 2.3][k] * (1 + hold),
              g = [1, 1.35, 1.75][k] * (1 - 0.7 * hold);
            const wind = clamp(vMesh.x * 0.04, -0.3, 0.3) * (k / 2) * (1 - hold);
            spr(hb.z, wind, aMesh.x * g - gMesh.x * 7 * g, hs, kk, cc);
            spr(hb.x, 0, -aMesh.z * g + gMesh.z * 7 * g, hs, kk, cc);
          });
          spr(dyn.pom.z, 0, aMesh.x * 2.2 - gMesh.x * 9, hs, 22, 1.7);
          spr(dyn.pom.x, 0, -aMesh.z * 2.2 + gMesh.z * 9, hs, 22, 1.7);
        }
        for (const s of [dyn.lean, dyn.headX, dyn.headZ]) s.x = clamp(s.x, -0.35, 0.35);
        dyn.sq.x = clamp(dyn.sq.x, -0.18, 0.18);
        for (const hb of dyn.hat) (hb.x.x = clamp(hb.x.x, -0.5, 0.5)), (hb.z.x = clamp(hb.z.x, -0.5, 0.5));
      }
      pose.rotation.set(0, Q.yaw, Q.lean + dyn.lean.x);

      // Тело: таз (сжатие от опоры), грудь, голова.
      const sq = Q.sq * (1 + dyn.sq.x);
      hips.position.set(0, HIPS_Y + Q.hipsY, 0);
      hips.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
      hips.rotation.set(Q.bodyPitch * 0.4, 0, Q.bodyRoll * 0.4);
      chest.rotation.set(Q.bodyPitch * 0.6, 0, Q.bodyRoll * 0.6);
      head.rotation.set(Q.headPitch + dyn.headX.x, Q.headYaw, Q.headRoll + dyn.headZ.x);
      hips.updateMatrix();
      chest.updateMatrix();
      head.updateMatrix();
      mHead.multiplyMatrices(hips.matrix, chest.matrix).multiply(head.matrix);

      // Руки: IK к точкам-целям (центр ладошки); правая может придерживать шапку.
      for (const k of [0, 1]) {
        S.copy(shoulderLocal[k]).applyMatrix4(mHead);
        Tg.fromArray(Q.hand[k]);
        if (k === 1 && Q.hatHold > 0.001) {
          hatSide.set(0.48, 1.92 - HEAD_Y, 0.22).applyMatrix4(mHead);
          Tg.lerp(hatSide, Q.hatHold);
        }
        tmp.subVectors(Tg, S).normalize();
        Tg.addScaledVector(tmp, -HAND_OFF);
        pole.fromArray(Q.elbow[k]).normalize();
        solveLimb(arms[k][0], arms[k][1], arms[k][2], S, Tg, ARM_L1, ARM_L2, pole, 1.3, endP);
        if (k === 1) {
          stick.visible = ice && state.phase !== 'finished';
          tmp.set(0, 1, 0).applyQuaternion(arms[1][1].quaternion);
          stick.position.copy(endP).addScaledVector(tmp, HAND_OFF);
          stick.rotation.set(0, 0, Q.stickA);
        }
      }
      // Ножки: IK к щиколоткам, стопа держит заданный наклон и разворот носка.
      for (const k of [0, 1]) {
        S.copy(hipLocal[k]).applyMatrix4(hips.matrix);
        Tg.fromArray(Q.foot[k]);
        pole.set(SIDES[k] * 0.25, 0, 1);
        solveLimb(legs[k][0], legs[k][1], null, S, Tg, LEG_L1, LEG_L2, pole, 1.15, endP);
        const foot = legs[k][2];
        foot.position.copy(endP);
        toeV.set(Math.sin(Q.toe[k]), 0, Math.cos(Q.toe[k]));
        upV.set(0, 1, 0);
        tmp.crossVectors(upV, toeV).normalize();
        upV.applyAxisAngle(tmp, Q.tip[k]);
        toeV.applyAxisAngle(tmp, Q.tip[k]);
        footQuat(upV, toeV, foot.quaternion);
      }
      // Шапка и помпон.
      dyn.hat.forEach((hb, k) => hatBones[k].rotation.set(hb.x.x, 0, hb.z.x));
      pomPivot.rotation.set(dyn.pom.x.x, 0, dyn.pom.z.x);

      // Лицо.
      const blinkU = (clock + 0.7) % 3.6;
      const blink = Q.blink * (blinkU < 0.14 ? Math.sin((Math.PI * blinkU) / 0.14) : 0);
      const lidU = Math.max(Q.lidU, blink);
      for (const e of eyes) {
        const lx = clamp(Q.look[0], -1, 1) * 0.05,
          ly = clamp(Q.look[1], -1, 1) * 0.055;
        const zz = EYE.rz * Math.sqrt(Math.max(0, 1 - (lx / EYE.rx) ** 2 - (ly / EYE.ry) ** 2));
        e.pupil.position.set(lx, ly, zz - 0.026);
        e.pupil.scale.setScalar(Q.pupil);
        e.upPivot.rotation.x = lidU < 0.01 ? -2.2 : lerp(-1.75, 1.2, lidU);
        e.loPivot.rotation.x = Q.lidL < 0.01 ? 2.2 : lerp(1.75, -1.1, Q.lidL);
        e.upPivot.rotation.z = -e.s * Q.lidTilt;
        e.loPivot.rotation.z = -0.5 * e.s * Q.lidTilt;
      }
      shapeMouth(Q.mouthW, Q.curl, Q.oh);
      open.visible = Q.grin > 0.02;
      open.scale.set(0.105 * Q.mouthW * (0.4 + 0.6 * Q.grin), 0.09 * Q.grin, 0.035);
      open.position.set(0, -0.08 * Q.grin, -0.012);
      tongue.visible = Q.grin > 0.3;
      tongue.scale.set(0.05 * Q.grin, 0.028 * Q.grin, 0.02);
      tongue.position.set(0, -0.125 * Q.grin, 0.006);
      ohMouth.visible = Q.oh > 0.02;
      ohMouth.scale.set(0.062 * Q.oh, 0.076 * Q.oh, 0.03);
      ohMouth.position.set(0, -0.01, -0.006);
      blushMat.opacity = 0.18 + 0.42 * Q.blush;
      tear.visible = Q.tear > 0.5;
      if (Q.tear > 1.5) {
        // Пот от натуги: капля у виска.
        const u = (clock % 1.2) / 1.2;
        tear.position.set(0.47, 1.5 - 0.12 * u - HEAD_Y, surfZ(0.47, 1.5 - 0.12 * u) + 0.01);
        tear.scale.set(0.035, 0.05, 0.025);
      } else if (tear.visible) {
        const u = (clock % 1.6) / 1.6;
        tear.position.set(0.34 + 0.03 * u, 1.07 - 0.2 * u - HEAD_Y, surfZ(0.35, 1.07 - 0.2 * u) + 0.02);
        tear.scale.set(0.028, 0.04, 0.02).multiplyScalar(u < 0.1 ? u * 10 : 1);
      }
      // Плавное включение полупрозрачности (≈0,3 с).
      const ghostTarget = !ice && state.useDynamics ? 1 : 0;
      let gk = ghost.k + (ghostTarget - ghost.k) * (dt > 0 ? Math.min(1, dt * 7) : 1);
      if (Math.abs(ghostTarget - gk) < 0.01) gk = ghostTarget;
      if (gk > 0 || ghost.k > 0) setGhost(gk);
      return root;
    };
  }
  return { HERO_NAME, makeHero };
})(THREE);
