window.DefisOverlay = (function () {
  'use strict';
  function overlaps(a, b) {
    return a.x < b.r && a.r > b.x && a.y < b.b && a.b > b.y;
  }
  function bounds(x, y, w, h) {
    return { x, y, r: x + w, b: y + h };
  }
  function label(ctx, text, x, y, color) {
    ctx.font = 'italic 700 25px "Times New Roman", "Liberation Serif", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,.94)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }
  function line(ctx, a, b) {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  function graph(ctx, x, y, w, h, key, state) {
    ctx.fillStyle = 'rgba(248,253,250,.91)';
    ctx.strokeStyle = '#bfd6d1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();
    const l = x + 19,
      r = x + w - 12,
      t = y + 10,
      b = y + h - 15;
    for (let i = 1; i < 4; i++) {
      ctx.strokeStyle = '#dce9e4';
      line(ctx, { x: l + ((r - l) * i) / 4, y: t }, { x: l + ((r - l) * i) / 4, y: b });
      line(ctx, { x: l, y: t + ((b - t) * i) / 4 }, { x: r, y: t + ((b - t) * i) / 4 });
    }
    ctx.strokeStyle = '#6d8c89';
    line(ctx, { x: l, y: t }, { x: l, y: b });
    line(ctx, { x: l, y: b }, { x: r, y: b });
    ctx.fillStyle = '#2e5155';
    ctx.font = 'italic bold 13px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(key, l - 9, t + 1);
    ctx.fillText('t', r, b + 8);
    const p = state.plan,
      prev = state.prevGraphBounds;
    const maxT = Math.max(1, p.totalTime, prev.maxT) * 1.08;
    const maxY =
      (key === 'x' ? Math.max(1, p.maxPathS, prev.maxX) : Math.max(1, p.maxSpeed, prev.maxV)) * 1.1;
    function plot(series, previous) {
      if (!series.length) return;
      ctx.beginPath();
      ctx.strokeStyle = previous ? '#9aaead' : key === 'x' ? '#087c9a' : '#15825d';
      ctx.lineWidth = previous ? 2 : 2.7;
      ctx.setLineDash(previous ? [4, 3] : []);
      let px, py;
      series.forEach((pt, i) => {
        px = l + (pt.t / maxT) * (r - l);
        py = b - (pt[key] / maxY) * (b - t);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.setLineDash([]);
      if (!previous) {
        ctx.fillStyle = ctx.strokeStyle;
        ctx.beginPath();
        ctx.arc(px, py, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    plot(state.prevGraphSeries, true);
    plot(state.graphSeries, false);
  }
  function drawHUD(ctx, v, state, avoid, graphs, vectors) {
    ctx.clearRect(0, 0, v.width, v.height);
    const p = state.plan,
      m = state.motion,
      project = v.project,
      fixed = [];
    ctx.lineJoin = ctx.lineCap = 'round';
    if (state.scene === 'slope') {
      const z = 2.49,
        r = 3.3,
        origin = project(0, 0, z);
      ctx.strokeStyle = '#315766';
      ctx.lineWidth = 2.5;
      line(ctx, origin, project(-r, 0, z));
      line(ctx, origin, project(-r * Math.cos(p.alpha), r * Math.sin(p.alpha), z));
      ctx.beginPath();
      for (let i = 0; i <= 22; i++) {
        const a = (p.alpha * i) / 22,
          pt = project(-r * 0.77 * Math.cos(a), r * 0.77 * Math.sin(a), z);
        if (!i) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
      const pt = project(-r * 1.12 * Math.cos(p.alpha / 2), r * 1.12 * Math.sin(p.alpha / 2), z);
      label(ctx, 'α', pt.x, pt.y, '#244e5b');
      fixed.push(bounds(pt.x - 14, pt.y - 16, 28, 32));
    }
    if (state.goalType === 'guess' && state.phase === 'finished' && !p.fallsInWater && !p.isStuck) {
      ctx.strokeStyle = '#a73163';
      ctx.lineWidth = 3;
      ctx.setLineDash([5, 5]);
      line(ctx, project(state.goalState.guessIceX, 0.07, 0.7), project(p.stopIceX, 0.07, 0.7));
      ctx.setLineDash([]);
    }
    if (state.useKinematics) {
      const { x, y, width: w, height: h } = graphs;
      graph(ctx, x, y, (w - 6) / 2, h, 'x', state);
      graph(ctx, x + (w + 6) / 2, y, (w - 6) / 2, h, 'v', state);
    }
    if (!vectors) return;
    // Подписи векторов: обходим панели, графики, подпись угла, сами стрелки и друг друга.
    const taken = [...avoid, ...fixed];
    if (state.useKinematics) taken.push(bounds(graphs.x, graphs.y, graphs.width, graphs.height));
    for (const seg of vectors.segments()) {
      const a = project(seg.from.x, seg.from.y, seg.from.z),
        b = project(seg.tip.x, seg.tip.y, seg.tip.z);
      const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 10));
      for (let i = 0; i <= n; i++) {
        const x = a.x + ((b.x - a.x) * i) / n,
          y = a.y + ((b.y - a.y) * i) / n;
        taken.push(bounds(x - 6, y - 6, 12, 12));
      }
    }
    for (const item of vectors.labels()) {
      const tip = project(item.tip.x, item.tip.y, item.tip.z),
        back = project(item.tip.x - item.dir.x * 0.4, item.tip.y - item.dir.y * 0.4, item.tip.z);
      let ux = tip.x - back.x,
        uy = tip.y - back.y;
      const n = Math.hypot(ux, uy) || 1;
      ux /= n;
      uy /= n;
      const size = measureVector(ctx, item.spec);
      let best = null;
      // Подпись ставим за остриём так, чтобы её край был в нескольких пикселях от него.
      const reach = Math.abs(ux) * (size.w / 2 + 3) + Math.abs(uy) * size.h * 0.36;
      for (const gap of [6, 18, 32]) {
        for (const k of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4]) {
          const along = reach + gap;
          const x = tip.x + ux * along - uy * 22 * k,
            y = tip.y + uy * along + ux * 22 * k;
          const rect = bounds(x - size.w / 2 - 3, y - size.h / 2, size.w + 6, size.h);
          if (!taken.some((r) => overlaps(rect, r))) {
            best = { x, y, rect };
            break;
          }
        }
        if (best) break;
      }
      if (!best) {
        const x = tip.x + ux * (reach + 6),
          y = tip.y + uy * (reach + 6);
        best = { x, y, rect: bounds(x - size.w / 2, y - size.h / 2, size.w, size.h) };
      }
      taken.push(best.rect);
      ctx.globalAlpha = item.alpha;
      drawVector(ctx, item.spec, best.x, best.y);
      ctx.globalAlpha = 1;
    }
  }
  // Обозначение вектора по-учебному: курсивная буква, стрелка над ней, индекс прямым шрифтом.
  const MAIN = 'italic 700 25px "Times New Roman", "Liberation Serif", Georgia, serif',
    SUB = '600 15px "Times New Roman", "Liberation Serif", Georgia, serif';
  function measureVector(ctx, spec) {
    ctx.font = MAIN;
    let w = 0;
    for (const [t] of spec.parts) w += ctx.measureText(t).width;
    if (spec.sub) {
      ctx.font = SUB;
      w += ctx.measureText(spec.sub).width + 1;
    }
    return { w, h: 38 };
  }
  function ink(hex) {
    // Цвет текста темнее стрелки — читается на снегу и на воде.
    const c = parseInt(hex.slice(1), 16);
    const k = 0.72;
    return `rgb(${((c >> 16) & 255) * k | 0},${((c >> 8) & 255) * k | 0},${(c & 255) * k | 0})`;
  }
  function drawVector(ctx, spec, cx, cy) {
    const { w } = measureVector(ctx, spec);
    const color = ink(spec.color),
      halo = 'rgba(255,255,255,.94)';
    let x = cx - w / 2;
    const base = cy + 9;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = ctx.lineCap = 'round';
    const strokes = [];
    for (const [t, isVec] of spec.parts) {
      ctx.font = MAIN;
      const tw = ctx.measureText(t).width;
      ctx.lineWidth = 6;
      ctx.strokeStyle = halo;
      ctx.strokeText(t, x, base);
      if (isVec) {
        // Строчным буквам стрелка пониже, заглавным — повыше; лёгкий наклон под курсив.
        const tall = t === t.toUpperCase();
        const y = base - (tall ? 24 : 18);
        strokes.push([x + 2 + (tall ? 3 : 2), x + tw + (tall ? 3 : 1), y]);
      }
      x += tw;
    }
    if (spec.sub) {
      ctx.font = SUB;
      ctx.lineWidth = 5;
      ctx.strokeText(spec.sub, x + 1, base + 5);
    }
    for (const [x0, x1, y] of strokes) arrowOver(ctx, x0, x1, y, halo, 5.5);
    x = cx - w / 2;
    ctx.fillStyle = color;
    for (const [t] of spec.parts) {
      ctx.font = MAIN;
      ctx.fillText(t, x, base);
      x += ctx.measureText(t).width;
    }
    if (spec.sub) {
      ctx.font = SUB;
      ctx.fillText(spec.sub, x + 1, base + 5);
    }
    for (const [x0, x1, y] of strokes) arrowOver(ctx, x0, x1, y, color, 1.8);
  }
  function arrowOver(ctx, x0, x1, y, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
    ctx.moveTo(x1 - 5, y - 3.6);
    ctx.lineTo(x1 + 0.5, y);
    ctx.lineTo(x1 - 5, y + 3.6);
    ctx.stroke();
  }
  return { drawHUD };
})();
