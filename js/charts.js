'use strict';
/* Inline SVG: Task 1 charts, floor plans, trend lines, infographics. */
(() => {
  const { h, s } = App.ui, L = Logic;
  const colour = i => 'var(--c' + (i % 8 + 1) + ')';
  const DASH = ['', '7 4', '2 4', '10 3 2 3', '4 2', '12 5'];
  const num = v => Number(v).toLocaleString('en-GB');
  const legend = names => h('div', { class: 'legend' }, names.map((n, i) => h('span', {}, h('i', { style: { '--k': colour(i) } }), n)));
  /* wrap to lines of about n characters */
  function wrap(text, n) {
    const out = [''];
    String(text).split(' ').forEach(w => { const cur = out[out.length - 1]; if (cur && (cur + ' ' + w).length > n) out.push(w); else out[out.length - 1] = cur ? cur + ' ' + w : w; });
    return out;
  }
  function axes(c) {
    const small = window.innerWidth < 700, W = small ? 360 : 640, H = small ? 300 : 360, fs = 12;
    const all = c.series.flatMap(x => x.values).map(Number), sc = L.niceScale(Math.min(...all), Math.max(...all), 5);
    const left = 20 + Math.max(...sc.ticks.map(t => num(t).length)) * 7 + (c.yLabel ? 16 : 0);
    const slot = (W - left - 10) / c.categories.length, chars = Math.max(3, Math.floor(slot / 6.4));
    const turn = c.categories.some(k => String(k).split(' ').some(w => w.length > chars));
    const lines = turn ? 1 : Math.max(...c.categories.map(k => wrap(k, chars).length));
    const longest = Math.min(22, Math.max(...c.categories.map(k => String(k).length)));
    const foot = (turn ? 16 + longest * 4.6 : 10 + lines * 14) + (c.xLabel ? 20 : 0), top = 12, base = H - foot;
    const y = v => base - (v - sc.min) / (sc.max - sc.min) * (base - top);
    const g = s('g', {});
    sc.ticks.forEach(t => g.append(s('line', { x1: left, x2: W - 10, y1: y(t), y2: y(t), stroke: 'var(--line)', 'stroke-width': t === 0 ? 1.5 : .7 }), s('text', { x: left - 7, y: y(t) + 4, 'text-anchor': 'end', 'font-size': fs, class: 'soft' }, num(t))));
    c.categories.forEach((k, i) => {
      const x = left + slot * (i + .5);
      if (turn) { const t = String(k); g.append(s('text', { x, y: base + 14, 'text-anchor': 'end', 'font-size': fs, transform: `rotate(-38 ${x} ${base + 14})` }, t.length > 22 ? t.slice(0, 21) + '…' : t)); }
      else g.append(s('text', { x, y: base + 16, 'text-anchor': 'middle', 'font-size': fs }, wrap(k, chars).map((t, j) => s('tspan', { x, dy: j ? 14 : 0 }, t))));
    });
    if (c.yLabel) g.append(s('text', { x: 0, y: 0, 'font-size': fs, 'text-anchor': 'middle', class: 'soft', transform: `translate(12 ${(top + base) / 2}) rotate(-90)` }, c.yLabel));
    if (c.xLabel) g.append(s('text', { x: left + (W - left) / 2, y: H - 4, 'font-size': fs, 'text-anchor': 'middle', class: 'soft' }, c.xLabel));
    return { W, H, left, slot, y, g, zero: y(Math.max(0, sc.min)) };
  }
  const describe = c => L.chartText(c).replace('Chart data: ', '');
  const draw = {
    bar(c) {
      const a = axes(c), pad = a.slot * .14, w = (a.slot - pad * 2) / c.series.length;
      c.series.forEach((x, k) => x.values.forEach((v, i) => { const y = a.y(v); a.g.append(s('rect', { x: a.left + a.slot * i + pad + w * k + .5, y: Math.min(y, a.zero), width: Math.max(1, w - 1), height: Math.max(.5, Math.abs(a.zero - y)), fill: colour(k), rx: 1.5 })); }));
      return s('svg', { viewBox: `0 0 ${a.W} ${a.H}`, role: 'img', 'aria-label': describe(c) }, a.g);
    },
    line(c) {
      const a = axes(c);
      c.series.forEach((x, k) => {
        const pts = x.values.map((v, i) => [a.left + a.slot * (i + .5), a.y(v)]);
        a.g.append(s('polyline', { points: pts.map(p => p.join(',')).join(' '), fill: 'none', stroke: colour(k), 'stroke-width': 2.5, 'stroke-dasharray': DASH[k % DASH.length] || null, 'stroke-linejoin': 'round' }));
        pts.forEach(p => a.g.append(s('circle', { cx: p[0], cy: p[1], r: 3.5, fill: colour(k) })));
      });
      return s('svg', { viewBox: `0 0 ${a.W} ${a.H}`, role: 'img', 'aria-label': describe(c) }, a.g);
    },
    pie(c) {
      return h('div', { class: 'pies' }, c.series.map(x => {
        const sum = x.values.reduce((p, q) => p + Number(q), 0) || 1; let at = -Math.PI / 2;
        const g = s('svg', { viewBox: '0 0 220 232', role: 'img', 'aria-label': x.name + ': ' + c.categories.map((k, i) => k + ' ' + x.values[i]).join(', ') });
        x.values.forEach((v, i) => {
          const part = v / sum, to = at + part * 2 * Math.PI, mid = (at + to) / 2, p = (r, t) => (110 + r * Math.cos(t)).toFixed(2) + ' ' + (110 + r * Math.sin(t)).toFixed(2);
          if (v > 0) g.append(part > .999 ? s('circle', { cx: 110, cy: 110, r: 78, fill: colour(i) }) : s('path', { d: `M110 110L${p(78, at)}A78 78 0 ${part > .5 ? 1 : 0} 1 ${p(78, to)}Z`, fill: colour(i), stroke: 'var(--surface)', 'stroke-width': 1.5 }));
          const lab = p(94, mid).split(' ');
          if (v > 0) g.append(s('text', { x: lab[0], y: Number(lab[1]) + 4, 'text-anchor': 'middle', 'font-size': 12.5 }, num(v) + (/%|per ?cent/i.test(c.unit || '%') ? '%' : '')));
          at = to;
        });
        g.append(s('text', { x: 110, y: 227, 'text-anchor': 'middle', 'font-size': 14, 'font-weight': 600 }, x.name));
        return g;
      }));
    },
    table: c => h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, c.xLabel || ''), c.series.map(x => h('th', { scope: 'col' }, x.name)))), h('tbody', {}, c.categories.map((k, i) => h('tr', {}, h('th', { scope: 'row' }, k), c.series.map(x => h('td', { class: 'num' }, num(x.values[i]))))))))
  };
  const charts = {
    task1(c) {
      if (!c || !draw[c.type]) return null;
      const names = c.type === 'pie' ? c.categories : c.series.map(x => x.name);
      return h('figure', { class: 'chart card' }, h('figcaption', {}, c.title, c.unit && !String(c.title).includes(c.unit) ? ' (' + c.unit + ')' : ''), draw[c.type](c), c.type === 'table' || (names.length < 2) ? null : legend(names));
    },
    plan(f) {
      if (!f || !Array.isArray(f.shapes)) return null;
      const W = Number(f.w) || 100, H = Number(f.h) || 70, u = W / 100;
      const g = s('svg', { viewBox: `${-1 * u} ${-1 * u} ${W + 2 * u} ${H + 2 * u}`, role: 'img', 'aria-label': (f.title || 'Plan') + '. ' + f.shapes.map(x => x.label ? 'Letter ' + x.label : x.name).join(', ') });
      g.append(s('rect', { x: 0, y: 0, width: W, height: H, fill: 'none', stroke: 'var(--muted)', 'stroke-width': .6 * u }));
      const laid = L.planText(f);
      laid.forEach(x => g.append(s('rect', { x: x.x, y: x.y, width: x.w, height: x.h, fill: x.label ? 'var(--tint-3)' : 'var(--fill)', stroke: 'var(--muted)', 'stroke-width': .35 * u })));
      laid.forEach(x => g.append(s('text', { x: x.cx, y: x.cy - (x.lines.length - 1) * x.fs * .55 + x.fs * .35, 'text-anchor': 'middle', 'font-size': x.fs, 'font-weight': x.label ? 700 : 400 }, x.lines.map((t, i) => s('tspan', { x: x.cx, dy: i ? x.fs * 1.1 : 0 }, t)))));
      return h('figure', { class: 'chart card plan-fig' }, f.title ? h('figcaption', {}, f.title) : null, g, f.notes ? h('p', { class: 'sub' }, f.notes) : null);
    },
    /* one skill's band over exams, with the target as a dashed line */
    trend(values, target, label) {
      const W = 300, H = 52, pts = values.map((v, i) => [i, v]).filter(p => L.isBand(p[1]));
      const lo = Math.min(4, ...pts.map(p => p[1])), y = v => H - 6 - (v - lo) / (9 - lo) * (H - 12), x = i => values.length < 2 ? W / 2 : 8 + i * (W - 16) / (values.length - 1);
      const g = s('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': label + ' estimated bands, oldest first: ' + (pts.map(p => p[1]).join(', ') || 'none yet') + '. Target ' + target });
      g.append(s('line', { x1: 0, x2: W, y1: y(target), y2: y(target), stroke: 'var(--muted)', 'stroke-dasharray': '4 4', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' }));
      if (pts.length > 1) g.append(s('polyline', { points: pts.map(p => x(p[0]) + ',' + y(p[1])).join(' '), fill: 'none', stroke: 'var(--tint)', 'stroke-width': 2.5, 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' }));
      pts.forEach(p => g.append(s('path', { d: `M${x(p[0])} ${y(p[1])}h.01`, stroke: 'var(--tint)', 'stroke-width': 8, 'stroke-linecap': 'round', 'vector-effect': 'non-scaling-stroke' })));
      return g;
    },
    split(title, items) {
      const sum = items.reduce((a, x) => a + (Number(x.value) || 0), 0) || 1;
      return h('figure', { class: 'info' }, title ? h('figcaption', {}, title) : null,
        h('div', { class: 'splitbar', 'aria-hidden': 'true' }, items.map((x, i) => h('span', { style: { flex: (Number(x.value) || 0) + ' 0 0', '--k': colour(i) } }, (Number(x.value) || 0) / sum > .07 ? String(x.value) : ''))),
        h('ul', { class: 'key' }, items.map((x, i) => h('li', {}, h('i', { style: { '--k': colour(i) } }), h('span', {}, h('b', {}, x.label), x.note ? h('span', { class: 'sub', style: { display: 'block' } }, x.note) : null), h('span', { class: 'num sub' }, x.show || x.value)))));
    },
    info(b) {
      const items = b.items || [];
      if (b.kind === 'split') return charts.split(b.title, items);
      const body = b.kind === 'steps' ? h('ol', { class: 'flow' }, items.map((x, i) => h('li', {}, h('i', { 'aria-hidden': 'true' }, i + 1), h('div', {}, h('b', {}, x.label), x.note ? h('p', { class: 'sub' }, x.note) : null))))
        : b.kind === 'stack' ? h('div', { class: 'layers' }, items.map((x, i) => h('div', { style: { '--mix': 8 + (i % 2) * 8 + '%' } }, h('b', {}, x.label), x.value ? h('span', { class: 'sub' }, '  ' + x.value) : null, x.note ? h('p', { class: 'sub' }, x.note) : null)))
          : h('div', { class: 'pairs' }, items.map(x => h('div', {}, h('p', {}, x.label), h('p', {}, x.note))));
      return h('figure', { class: 'info' }, b.title ? h('figcaption', {}, b.title) : null, body);
    },
    badge(got) {
      return s('svg', { viewBox: '0 0 56 56', 'aria-hidden': 'true' },
        s('path', { d: 'M20 34l-5 18 13-6 13 6-5-18', fill: got ? 'var(--tint-3)' : 'none', stroke: got ? 'none' : 'var(--line)', 'stroke-width': 1.5 }),
        s('circle', { cx: 28, cy: 22, r: 19, fill: got ? 'var(--tint)' : 'var(--surface)', stroke: got ? 'none' : 'var(--line)', 'stroke-width': 2 }),
        got ? s('path', { d: 'M20 22l6 6 11-12', fill: 'none', stroke: 'var(--tint-ink)', 'stroke-width': 3.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }) : null);
    }
  };
  App.charts = charts;
})();
