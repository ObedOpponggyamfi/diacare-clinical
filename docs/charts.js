'use strict';
/* Reading scales and trend charts, drawn as SVG. Tap or drag on a chart to read any point. */
const Chart = {
  defs: {}, n: 0,
  col: { urgent: '#B42318', warn: '#B86A00', watch: '#2F6DB5', ok: '#1B6B3A', none: '#51666D' },
  // A ruled scale, like the column of a mercury sphygmomanometer laid flat.
  scale({ min, max, step, major, bands, marks, bar, col, fmt = String }) {
    const W = 340, x = v => 8 + (Math.min(max, Math.max(min, v)) - min) / (max - min) * (W - 16); let t = '';
    for (let v = min; v <= max + 1e-9; v += step) { const M = Math.abs(v / major - Math.round(v / major)) < 1e-6; t += `<line x1="${x(v)}" x2="${x(v)}" y1="24" y2="${M ? 34 : 29}" stroke="#8FA3A8" stroke-width="1"/>`; if (M) t += `<text x="${x(v)}" y="47" text-anchor="middle">${fmt(v)}</text>`; }
    return `<svg class="scale" viewBox="0 0 ${W} 50" role="img" aria-hidden="true"><rect x="8" y="8" width="${W - 16}" height="16" fill="#E6ECED"/>${(bands || []).map(([a, b]) => `<rect x="${x(a)}" y="8" width="${Math.max(0, x(b) - x(a))}" height="16" fill="#BFE0C9"/>`).join('')}
      ${bar ? `<rect x="${x(bar[0])}" y="11" width="${Math.max(4, x(bar[1]) - x(bar[0]))}" height="10" rx="4" fill="${col}"/>` : ''}${(marks || []).map(v => `<path d="M${x(v)} 26l-7-12a7 7 0 1 1 14 0z" transform="translate(0 -2)" fill="${col}" stroke="#fff" stroke-width="2"/>`).join('')}${t}</svg>`;
  },
  glucose(r, p) {
    const u = Cfg.get('unit') === 'mg/dL', k = u ? Clin.G : 1, T = Clin.targets(p), top = r.ctx === 'fasting' || r.ctx === 'before' ? T.fast : T.post, v = r.meter === 'hi' ? 99 : r.meter === 'lo' ? 0 : r.mmol;
    return Chart.scale({ min: u ? 20 : 1, max: u ? 380 : 21, step: u ? 20 : 1, major: u ? 80 : 4, bands: top === null ? [] : [[Cfg.ref('hypo') * k, top * k]], marks: [v * k], col: 'var(--glu)' });
  },
  bp(r, p) { const T = Clin.targets(p); return Chart.scale({ min: 40, max: 220, step: 10, major: 40, bands: T.sys === null ? [] : [[60, T.dia], [90, T.sys]], bar: [r.d, r.s], col: 'var(--bp)' }); },

  axis(pts, lo, hi, band, fmt, W, H, L, B) {
    const y = v => 8 + (hi - v) / (hi - lo) * (H - B - 8), t0 = +new Date(pts[0].x), t1 = +new Date(pts[pts.length - 1].x), x = d => t1 === t0 ? (L + W - 10) / 2 : L + 8 + (+new Date(d) - t0) / (t1 - t0) * (W - L - 22);
    const raw = (hi - lo) / 4, mag = 10 ** Math.floor(Math.log10(raw)), st = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw); let g = '';
    for (let v = Math.ceil(lo / st) * st; v <= hi + 1e-9; v += st) g += `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="#E3EAEB"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${fmt(v)}</text>`;
    const long = t1 - t0 > 330 * 864e5, f = d => new Date(d).toLocaleDateString('en-GB', long ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' });
    const b = (band || []).map(([a, c], i) => `<rect x="${L}" y="${y(Math.min(c, hi))}" width="${W - L}" height="${Math.max(0, y(Math.max(a, lo)) - y(Math.min(c, hi)))}" fill="${i ? '#E9F5ED' : '#CFE9D7'}"/>`).join('');
    const a0 = f(pts[0].x), a1 = f(pts[pts.length - 1].x);
    return { x, y, back: b + g + `<text x="${x(pts[0].x)}" y="${H - 6}" text-anchor="${t0 === t1 ? 'middle' : 'start'}">${a0}</text>${a0 !== a1 ? `<text x="${x(pts[pts.length - 1].x)}" y="${H - 6}" text-anchor="end">${a1}</text>` : ''}` };
  },
  wrap(id, svg, H, pts, label) { Chart.defs[id] = pts; return `<div class="chart" data-c="${id}"><svg class="ch" viewBox="0 0 340 ${H}" role="img" aria-label="${label}">${svg}<line class="hair" y1="4" y2="${H - 24}" stroke="#12262C" stroke-width="1" stroke-dasharray="3 3" visibility="hidden"/></svg><div class="cap">${pts[pts.length - 1].tip}</div></div>`; },
  line({ pts, band, col, fmt, minSpan = 4, label }) { // pts: x, y, lv, tip, oldest first
    const ys = pts.map(p => p.y).concat((band || []).flat()), pad = 0.08 * Math.max(minSpan, Math.max(...ys) - Math.min(...ys)); let lo = Math.max(0, Math.min(...ys) - pad), hi = Math.max(...ys) + pad;
    const H = 190, A = Chart.axis(pts, lo, hi, band, fmt, 340, H, 36, 24); pts.forEach(p => p.px = A.x(p.x));
    return Chart.wrap('c' + ++Chart.n, A.back + [0, 1].map(g => `<polyline points="${pts.filter(p => (p.g || 0) === g).map(p => `${p.px.toFixed(1)},${A.y(p.y).toFixed(1)}`).join(' ')}" fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round" ${g ? 'stroke-dasharray="5 4"' : ''}/>`).join('') + pts.map(p => p.lv === 'urgent' || p.lv === 'warn' || p.lv === 'watch' ? `<circle cx="${p.px}" cy="${A.y(p.y)}" r="${pts.length > 40 ? 3 : 4.5}" fill="${Chart.col[p.lv]}" stroke="#fff" stroke-width="${pts.length > 40 ? 1 : 2}"/>` : `<circle cx="${p.px}" cy="${A.y(p.y)}" r="${pts.length > 40 ? 2.5 : 4}" fill="${col}" stroke="#fff" stroke-width="${pts.length > 40 ? 1 : 2}"/>`).join(''), H, pts, label);
  },
  bars({ pts, target, label }) { // blood pressure: one bar from lower to upper number for each reading
    const lo = Math.min(50, ...pts.map(p => p.d)) - 5, hi = Math.max(150, ...pts.map(p => p.s)) + 8, H = 210, A = Chart.axis(pts, lo, hi, [], v => Math.round(v), 340, H, 36, 24), w = pts.length > 30 ? 3 : pts.length > 14 ? 5 : 8; pts.forEach(p => p.px = A.x(p.x));
    const T = target ? target.map(v => `<line x1="36" x2="340" y1="${A.y(v)}" y2="${A.y(v)}" stroke="#1B6B3A" stroke-width="1.5" stroke-dasharray="5 4"/>`).join('') : '';
    return Chart.wrap('c' + ++Chart.n, A.back + pts.map(p => `<rect x="${p.px - w / 2}" y="${A.y(p.s)}" width="${w}" height="${A.y(p.d) - A.y(p.s)}" rx="${Math.min(4, w / 2)}" fill="${p.lv === 'urgent' ? Chart.col.urgent : 'var(--bp)'}" ${p.lv === 'ok' ? 'opacity=".55"' : ''}/>`).join('') + T, H, pts, label);
  },
  cols({ pts, col = 'var(--deep2)', label, max }) { // simple counts or percentages
    const W = 340, H = 170, n = pts.length, m = max || Math.max(1, ...pts.map(p => p.y)), bw = W / n, y = v => 18 + (1 - v / m) * (H - 44); pts.forEach((p, i) => p.px = bw * (i + .5));
    return Chart.wrap('c' + ++Chart.n, `<line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" stroke="#8FA3A8"/>` + pts.map((p, i) => { const h = y(0) - y(p.y), w = Math.min(34, bw - 4), x = p.px - w / 2, r = Math.min(4, h); return (p.y ? `<path d="M${x} ${y(0)}v${-(h - r)}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - r}z" fill="${col}"/>` : '') + (n <= 8 || i === n - 1 || p.y === m ? `<text x="${p.px}" y="${y(p.y) - 5}" text-anchor="middle" style="fill:var(--ink);font-weight:650">${p.none ? '' : p.lab ?? p.y}</text>` : '') + (n <= 8 || i % 2 === (n - 1) % 2 ? `<text x="${p.px}" y="${H - 8}" text-anchor="middle">${p.k}</text>` : ''); }).join(''), H, pts, label);
  }
};
const chartPoint = e => {
  const c = e.target.closest?.('.chart'); if (!c || (e.type === 'pointermove' && !e.buttons)) return; const pts = Chart.defs[c.dataset.c], s = c.querySelector('svg'), b = s.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * 340;
  const p = pts.reduce((a, q) => Math.abs(q.px - x) < Math.abs(a.px - x) ? q : a), l = c.querySelector('.hair'); l.setAttribute('x1', p.px); l.setAttribute('x2', p.px); l.setAttribute('visibility', 'visible'); c.querySelector('.cap').innerHTML = p.tip;
};
document.addEventListener('pointerdown', chartPoint); document.addEventListener('pointermove', chartPoint);
