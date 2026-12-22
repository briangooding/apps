// One measure over time, one axis, one color. The full figures sit in a table next to it.
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (text != null) e.textContent = text; return e; };

// Real distance between dates, so a missing year shows as a wider gap instead of vanishing.
const when = (label) => { const m = /(\d{4})(?:-(\d{2}))?/.exec(label); const q = /Q([1-4])/i.exec(label); return m ? +m[1] + (m[2] ? (+m[2] - 1) / 12 : q ? (q[1] - 1) / 4 : 0) : null; };

export function trend(title, points) {
  const pts = points.map((p, i) => ({ ...p, t: when(p.label), i })).filter((p) => p.value != null);
  // Too few points, or values that could not be read as numbers: the table alone is more honest.
  if (pts.length < 3 || pts.length !== points.length || pts.some((p) => p.t == null) || new Set(pts.map((p) => p.t)).size !== pts.length) return null;
  pts.sort((a, b) => a.t - b.t);
  const W = 340; const H = 170; const L = 14; const R = 14; const T = 30; const B = 28;
  const lo = Math.min(...pts.map((p) => p.value)); const hi = Math.max(...pts.map((p) => p.value));
  const pad = (hi - lo) * 0.12 || Math.abs(hi) * 0.1 || 1;
  const x = (t) => L + ((t - pts[0].t) / (pts.at(-1).t - pts[0].t)) * (W - L - R);
  const y = (v) => H - B - ((v - lo + pad) / (hi - lo + 2 * pad)) * (H - T - B);
  const first = pts[0]; const last = pts.at(-1);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', tabindex: '0', 'aria-label': `${title}, from ${first.text} in ${first.label} to ${last.text} in ${last.label}. Use the arrow keys to read each point.` });
  svg.append(el('line', { x1: L, x2: W - R, y1: H - B, y2: H - B, class: 'axis' }));
  if (lo < 0 && hi > 0) svg.append(el('line', { x1: L, x2: W - R, y1: y(0), y2: y(0), class: 'axis' }));
  const guide = el('line', { y1: T - 8, y2: H - B, class: 'guide', visibility: 'hidden' });
  svg.append(guide, el('polyline', { points: pts.map((p) => `${x(p.t).toFixed(1)},${y(p.value).toFixed(1)}`).join(' '), class: 'line' }));
  const dots = pts.map((p) => el('circle', { cx: x(p.t), cy: y(p.value), r: 4, class: 'dot-mark' }));
  svg.append(...dots, el('text', { x: L, y: H - 8 }, first.label), el('text', { x: W - R, y: H - 8, 'text-anchor': 'end' }, last.label));
  const out = document.createElement('p'); out.className = 'readout'; out.setAttribute('aria-live', 'polite');
  let at = pts.length - 1;
  const show = (i, active = true) => {
    at = Math.max(0, Math.min(pts.length - 1, i));
    out.textContent = `${pts[at].label}: ${pts[at].text}`;
    dots.forEach((d, n) => d.setAttribute('r', active && n === at ? 6 : 4));
    guide.setAttribute('x1', x(pts[at].t)); guide.setAttribute('x2', x(pts[at].t)); guide.setAttribute('visibility', active ? 'visible' : 'hidden');
  };
  const near = (e) => { const b = svg.getBoundingClientRect(); const px = ((e.clientX - b.left) / b.width) * W; show(pts.reduce((best, p, i) => (Math.abs(x(p.t) - px) < Math.abs(x(pts[best].t) - px) ? i : best), 0)); };
  svg.addEventListener('pointermove', near); svg.addEventListener('pointerdown', near);
  svg.addEventListener('pointerleave', () => show(pts.length - 1, false));
  svg.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); show(at + (e.key === 'ArrowRight' ? 1 : -1)); } });
  const note = document.createElement('p'); note.className = 'hint'; note.textContent = `Range shown: ${pts.find((p) => p.value === lo).text} to ${pts.find((p) => p.value === hi).text}. The scale does not start at zero.`;
  show(pts.length - 1, false);
  const wrap = document.createElement('div'); wrap.className = 'chartwrap'; wrap.append(out, svg, note);
  return wrap;
}
