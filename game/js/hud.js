window.DefisOverlay = (function () {
  'use strict';
  function overlaps(a, b) {
    return a.x < b.r && a.r > b.x && a.y < b.b && a.b > b.y;
  }
  function bounds(x, y, w, h) {
    return { x, y, r: x + w, b: y + h };
  }
  function label(ctx, text, x, y, color) {
    ctx.font = 'bold italic 17px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#f6fcfa';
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
  function drawHUD(ctx, v, state, avoid, heroBox, graphs) {
    ctx.clearRect(0, 0, v.width, v.height);
    if (state.ragdoll) return;
    const p = state.plan,
      m = state.motion,
      project = v.project;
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
    if (m.phase === 'splashed') return;
    const pt = project(m.worldX, m.worldY, 0),
      f = m.forces;
    const blockers = [...avoid, heroBox, bounds(pt.x - 18, pt.y - 14, 36, 28)];
    if (state.useKinematics) blockers.push(bounds(graphs.x, graphs.y, graphs.width, graphs.height));
    function arrow(symbol, dx, dy, value, color, pref) {
      if (value < 0.015) return;
      const q = project(m.worldX + dx, m.worldY + dy, 0),
        angle = Math.atan2(q.y - pt.y, q.x - pt.x);
      const ux = Math.cos(angle),
        uy = Math.sin(angle);
      const len = value,
        tip = Math.min(10, len * 0.44);
      // Search parallel translations of the same physical vector. Each reserved
      // rectangle includes shaft, arrowhead and label, as well as all earlier arrows.
      let best = null,
        score = Infinity;
      for (let radius = 34; radius < Math.max(v.width, v.height); radius += 22) {
        for (let i = 0; i < 16; i++) {
          const a = pref + (i * Math.PI) / 8;
          const cx = pt.x + radius * Math.cos(a),
            cy = pt.y + radius * Math.sin(a);
          const x = cx - (ux * len) / 2,
            y = cy - (uy * len) / 2,
            ex = x + ux * len,
            ey = y + uy * len;
          const lx = ex + ux * 12,
            ly = ey + uy * 12;
          const left = Math.min(x - 5, ex - 6, lx - 17),
            top = Math.min(y - 5, ey - 6, ly - 11);
          const rect = {
            x: left,
            y: top,
            r: Math.max(x + 5, ex + 6, lx + 17),
            b: Math.max(y + 5, ey + 6, ly + 11),
          };
          if (rect.x < 4 || rect.r > v.width - 4 || rect.y < 4 || rect.b > v.height - 4) continue;
          const collisions = blockers.reduce((n, b) => n + (overlaps(rect, b) ? 1 : 0), 0);
          const cost = collisions * 10000 + radius + i * 0.3;
          if (cost < score) {
            best = { x, y, ex, ey, lx, ly, rect };
            score = cost;
          }
        }
        if (best && score < 10000) break;
      }
      if (!best) return;
      const { x, y, ex, ey, lx, ly, rect } = best;
      blockers.push(rect);
      ctx.strokeStyle = '#f9fcf3';
      ctx.lineWidth = 7;
      line(ctx, { x, y }, { x: ex, y: ey });
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      line(ctx, { x, y }, { x: ex, y: ey });
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(ex + ux, ey + uy);
      ctx.lineTo(ex - ux * tip - uy * tip * 0.5, ey - uy * tip + ux * tip * 0.5);
      ctx.lineTo(ex - ux * tip + uy * tip * 0.5, ey - uy * tip - ux * tip * 0.5);
      ctx.fill();
      label(ctx, symbol, lx, ly, color);
    }
    if (state.useDynamics) {
      arrow('mg', 0, -1, f.mg * 2.2, '#bc3844', 1.3);
      arrow('N', f.nDirX, f.nDirY, f.N * 2.2, '#2364a6', -0.8);
      arrow('Fтр', f.fTrDirX, f.fTrDirY, f.fTr * 2.2, '#a7590b', 2.8);
    }
    if (state.useKinematics) {
      arrow('v', m.vx, m.vy, m.speed * 7, '#19724c', -0.4);
      arrow('a', m.ax, m.ay, Math.hypot(m.ax, m.ay) * 8, '#803c9e', -2.5);
    }
  }
  return { drawHUD };
})();
