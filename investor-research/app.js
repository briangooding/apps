import { AGENTS, TYPES, DEPTHS, FORMATS, LOOKBACKS, subjectOf, optionsOf, relevantNotes } from './agents.js';
import { MODELS, createClaude } from './claude.js';
import { createEngine, newRun, toRule, age, localDay, datesDiffer, toNumber } from './engine.js';
import { DEMO_BRIEF, DEMO_QUICK, demoClient } from './demo.js';
import { toMarkdown, toCsv, toXlsx, tableXlsx } from './export.js';
import { trend } from './chart.js';
import * as store from './store.js';

const { setting, apiKey } = store;
const main = document.getElementById('main');
const $ = (id) => document.getElementById(id);
const state = { runs: [], rules: [], notes: [], formats: [], running: null, stop: null, saved: true };

// Every piece of text goes in as text, never as HTML, so nothing from a web page can run here.
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && !['list', 'form'].includes(k) && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter((x) => x != null && x !== false));
  return el;
}
const fill = (el, ...kids) => el.replaceChildren(...kids.flat(9).filter((x) => x != null && x !== false));
const show = (...kids) => fill(main, ...kids);
const say = (t) => { $('live').textContent = t; };
const money = (n) => `$${n.toFixed(2)}`;
const stamp = (iso) => { const d = new Date(iso); return `${localDay(d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const safeLink = (url) => (/^https?:\/\//i.test(url) ? url : null);
const field = (label, hint, input) => h('label', { class: 'field' }, h('span', { class: 'label' }, label), hint && h('span', { class: 'hint' }, hint), input);
// A part of a page that stays closed until it is wanted. What was opened stays open when the page redraws.
const opened = new Set();
const fold = (key, title, kids, { open, id, cls } = {}) => h('details', { class: `fold ${cls || ''}`, id, open: open || opened.has(key), ontoggle: (e) => { if (e.target.open) opened.add(key); else opened.delete(key); } }, h('summary', {}, h('h2', {}, title)), kids);
const limitInput = (value) => h('input', { name: 'limit', type: 'number', min: '0.5', step: '0.5', inputmode: 'decimal', value: String(value) });
// Opens the closed options around a field, so a problem in it can be seen and fixed.
const reveal = (el) => { const d = el.closest('details'); if (d) d.open = true; el.focus(); };
const select = (id, options, value) => h('select', { id }, Object.entries(options).map(([k, o]) => h('option', { value: k, selected: k === value }, o.label || o)));

async function save(run) {
  try {
    await store.put('runs', run);
    state.saved = true;
  } catch { state.saved = false; }
  const i = state.runs.findIndex((r) => r.id === run.id);
  if (i < 0) state.runs.unshift(run); else state.runs[i] = run;
}
async function keep(kind, item) {
  const i = state[kind].findIndex((r) => r.id === item.id);
  if (i < 0) state[kind].push(item); else state[kind][i] = item;
  try { await store.put(kind, item); } catch { state.saved = false; }
}
async function drop(kind, id) { state[kind] = state[kind].filter((x) => x.id !== id); try { await store.remove(kind, id); } catch { state.saved = false; } }
const saveRule = (rule) => keep('rules', rule);

function engineFor(run, onUpdate) {
  const abort = new AbortController();
  state.stop = () => abort.abort(new DOMException('Stopped', 'AbortError'));
  const client = run.demo ? demoClient() : createClaude({
    apiKey: apiKey.get(), signal: abort.signal, collectModel: 'claude-sonnet-5-6',
    thinkModel: setting.get('model', 'claude-sonnet-5-6'), onCost: (c) => { run.cost += c; },
  });
  // Sample rules stay in the sample, so made-up feedback never steers real research.
  const same = (x) => !!x.demo === !!run.demo;
  return createEngine({ client, rules: state.rules.filter(same), notes: state.notes.filter(same), library: state.runs, save, onUpdate });
}

let wake;
async function work(run, action) {
  if (state.running) { say('Another run is in progress. Wait for it to finish or stop it.'); return; }
  if (!run.demo && !apiKey.get()) { setting.set('after-key', run.id); location.hash = 'settings'; return; }
  state.running = run.id;
  // Phones suspend a page when the screen locks, which would cut the run short.
  try { wake = await navigator.wakeLock?.request('screen'); } catch { /* optional */ }
  const refresh = () => { if (location.hash === `#run/${run.id}`) viewRun(run); };
  try {
    await action(engineFor(run, refresh), run);
  } finally {
    state.running = null;
    wake?.release().catch(() => {});
    refresh();
    say(run.status === 'done' ? 'The report is ready.' : run.message || '');
  }
}
const start = (run) => { save(run); location.hash = `run/${run.id}`; work(run, (e) => e.execute(run)); };

/* ---------- New research ---------- */
const formatPicker = (id, value) => {
  const own = h('textarea', { rows: '3', maxlength: '1500', placeholder: 'For example: a table of revenue, margin and debt by year, then three bullets on what changed' });
  const name = h('input', { type: 'text', maxlength: '60', placeholder: 'Name, if you want to save it' });
  const more = h('div', { hidden: true }, field('Describe your format', 'Sections, tables, order, length', own), field('Save it as', 'Optional. It will appear in this list next time', name));
  const pick = h('select', { onchange: () => { more.hidden = pick.value !== 'own'; } });
  for (const [k, f] of Object.entries(FORMATS)) pick.append(h('option', { value: k, selected: k === value }, id === 'full' && k === 'best' ? 'Standard report only' : f.label));
  for (const f of state.formats) pick.append(h('option', { value: f.id, selected: f.id === value }, `Yours: ${f.name}`));
  pick.append(h('option', { value: 'own' }, 'Describe my own'));
  return { el: [field('Format', id === 'full' ? 'Adds a version in your layout above the standard report' : 'How you want the answer laid out', pick), more],
    async read() {
      if (pick.value !== 'own') { const saved = state.formats.find((f) => f.id === pick.value); return { formatText: saved ? saved.text : FORMATS[pick.value].text, format: pick.value }; }
      const text = own.value.trim();
      if (text && name.value.trim()) { const f = { id: crypto.randomUUID(), name: name.value.trim(), text, createdAt: new Date().toISOString() }; await keep('formats', f); return { formatText: text, format: f.id }; }
      return { formatText: text, format: 'best' };
    } };
};
const typeChips = (type, onchange) => h('fieldset', { class: 'field' }, h('legend', { class: 'label' }, 'What are you looking at?'),
  h('div', { class: 'types' }, Object.entries(TYPES).map(([k, t]) => h('label', { class: 'chip' }, h('input', { type: 'radio', name: 'type', value: k, checked: k === type, onchange: () => onchange?.(k) }), h('span', {}, t.label)))));
const lookback = (value) => field('Look back', 'Puts today next to the past', h('select', { name: 'lookback' }, Object.entries(LOOKBACKS).map(([k, l]) => h('option', { value: k, selected: k === String(value) }, l))));
const modeTabs = (on) => h('nav', { class: 'modes', 'aria-label': 'Kind of research' }, [['ask', 'Quick answer'], ['full', 'Full report']].map(([k, l]) => h('a', { href: `#${k === 'ask' ? 'new' : 'full'}`, 'aria-current': k === on ? 'page' : null }, l)));
const COST_NOTE = 'You pay Anthropic for what research uses. No new step starts once the spending limit is reached. The sample is free and made up.';
const buttons = (main_, sample) => h('div', { class: 'actions' }, h('button', { type: 'submit', class: 'primary' }, main_), h('button', { type: 'button', class: 'link', onclick: sample }, 'Try the free sample'));
const recall = () => { try { return JSON.parse(setting.get('last', '{}')); } catch { return {}; } };

function viewAsk() {
  const last = recall();
  const format = formatPicker('ask', last.askFormat || 'best');
  const error = h('p', { class: 'error', role: 'alert' });
  const form = h('form', { novalidate: true, autocomplete: 'off', onsubmit: async (e) => {
    e.preventDefault();
    const get = (n) => form.elements[n].value.trim();
    const limit = Number(get('limit'));
    error.textContent = '';
    if (!get('question')) { error.textContent = 'Type a question first.'; form.elements.question.focus(); return; }
    if (!(limit > 0)) { error.textContent = 'Enter a spending limit above zero.'; reveal(form.elements.limit); return; }
    const f = await format.read();
    const brief = { mode: 'quick', type: get('type'), question: get('question'), compare: get('compare'), lookback: get('lookback'), formatText: f.formatText };
    setting.set('last', JSON.stringify({ ...last, type: brief.type, lookback: brief.lookback, askLimit: limit, askFormat: f.format }));
    start(newRun(brief, { limit }));
  } },
  field('Your question', null, h('textarea', { name: 'question', rows: '4', maxlength: '1500', placeholder: 'For example: is its debt high next to its past and its rivals?' })),
  field('Compare these (optional)', 'Up to 5, one per line', h('textarea', { name: 'compare', rows: '3', maxlength: '600' })),
  h('details', { class: 'more' }, h('summary', {}, 'More options'),
    typeChips(last.type in TYPES ? last.type : 'public'),
    lookback(last.lookback ?? 5), format.el,
    field('Spending limit (US$)', null, limitInput(last.askLimit || 1))),
  error,
  buttons('Get my answer', () => start(newRun(DEMO_QUICK, { demo: true }))),
  h('p', { class: 'hint' }, COST_NOTE));
  show(h('h1', {}, 'Ask your analyst'), modeTabs('ask'), h('p', { class: 'lead' }, 'A fast, sourced answer. Use a full report before a big decision.'), form);
}

function viewNew() {
  const last = recall();
  const format = formatPicker('full', last.fullFormat || 'best');
  const dataBox = h('div', { class: 'chips', id: 'data' });
  const fillData = (type) => dataBox.replaceChildren(...TYPES[type].data.map((d) => h('label', { class: 'chip' }, h('input', { type: 'checkbox', name: 'data', value: d, checked: true }), h('span', {}, d))));
  const type = last.type in TYPES ? last.type : 'public';
  fillData(type);
  const error = h('p', { class: 'error', role: 'alert' });
  const get = (n) => form.elements[n].value.trim();
  const form = h('form', { novalidate: true, autocomplete: 'off', onsubmit: async (e) => {
    e.preventDefault();
    const brief = { compare: get('compare'), lookback: get('lookback'), type: get('type'), company: get('company'), ticker: get('ticker'), industry: get('industry'), geography: get('geography'), decision: get('decision'), horizon: get('horizon'), questions: get('questions'), depth: get('depth'),
      data: [...form.querySelectorAll('[name=data]:checked')].map((x) => x.value) };
    const limit = Number(get('limit'));
    error.textContent = '';
    if (!subjectOf(brief)) { error.textContent = 'Enter a company or an industry, so the agents know what to search for.'; form.elements.company.focus(); return; }
    if (!brief.data.length) { error.textContent = 'Tick at least one kind of data to collect.'; reveal(form.querySelector('[name=data]')); return; }
    if (!(limit > 0)) { error.textContent = 'Enter a spending limit above zero.'; reveal(form.elements.limit); return; }
    const f = await format.read();
    brief.formatText = f.formatText;
    setting.set('last', JSON.stringify({ ...last, fullFormat: f.format, lookback: brief.lookback, type: brief.type, horizon: brief.horizon, depth: brief.depth, limit }));
    start(newRun(brief, { limit }));
  } },
  typeChips(type, fillData),
  field('Company', 'Leave empty to research a whole industry', h('input', { name: 'company', type: 'text', maxlength: '120' })),
  field('Industry or market', null, h('input', { name: 'industry', type: 'text', maxlength: '160', placeholder: 'For example: industrial water pumps' })),
  field('What decision are you making?', null, h('textarea', { name: 'decision', rows: '3', maxlength: '800' })),
  h('details', { class: 'more' }, h('summary', {}, 'More options'),
    field('Website or ticker', 'Avoids mixing up similar names', h('input', { name: 'ticker', type: 'text', maxlength: '120' })),
    field('Place', null, h('input', { name: 'geography', type: 'text', maxlength: '120', placeholder: 'Country, state or city' })),
    h('fieldset', { class: 'field' }, h('legend', { class: 'label' }, 'Data to collect'), dataBox),
    field('Compare with', 'One per line. If empty, the agents pick close alternatives', h('textarea', { name: 'compare', rows: '3', maxlength: '600' })),
    lookback(last.lookback ?? 5), format.el,
    field('Your own questions', 'One per line', h('textarea', { name: 'questions', rows: '3', maxlength: '2000' })),
    field('Time horizon', null, h('select', { name: 'horizon' }, ['Under 1 year', '1 to 3 years', '3 to 5 years', 'Over 5 years'].map((x) => h('option', { selected: x === (last.horizon || '3 to 5 years') }, x)))),
    field('Depth', null, h('select', { name: 'depth' }, Object.entries(DEPTHS).map(([k, d]) => h('option', { value: k, selected: k === (last.depth || 'quick') }, `${d.label}: ${d.note}`)))),
    field('Spending limit (US$)', null, limitInput(last.limit || 3))),
  error,
  buttons('Start research', () => start(newRun(DEMO_BRIEF, { demo: true }))),
  h('p', { class: 'hint' }, COST_NOTE));
  show(h('h1', {}, 'What do you need to decide?'), modeTabs('full'), h('p', { class: 'lead' }, 'Agents collect sourced facts, argue both sides, then check the work.'), form,
    fold('agents', 'Meet the agents', h('ol', { class: 'spaced' }, Object.values(AGENTS).map((a) => h('li', {}, h('b', {}, a.name), `: ${a.job}.`)))));
}

/* ---------- Reports list ---------- */
function viewReports() {
  const runs = [...state.runs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const words = { done: 'Ready', running: 'Running', ready: 'Not started', paused: 'Paused', stopped: 'Stopped' };
  show(h('h1', {}, 'Reports'), runs.length ? h('ul', { class: 'rows' }, runs.map((r) => h('li', {},
    h('a', { href: `#run/${r.id}` }, h('b', {}, subjectOf(r.brief)), h('span', { class: 'hint' }, `${r.brief.mode === 'quick' ? 'Quick answer' : 'Full report'}, ${TYPES[r.brief.type].label.toLowerCase()}. ${words[r.status]}. Version ${r.version}. ${stamp(r.updatedAt)}`)),
    h('button', { type: 'button', class: 'quiet', disabled: state.running === r.id, 'aria-label': `Delete the report on ${subjectOf(r.brief)}`, onclick: async () => {
      if (!confirm(`Delete the report on ${subjectOf(r.brief)}? This cannot be undone.`)) return;
      await store.remove('runs', r.id); state.runs = state.runs.filter((x) => x.id !== r.id); viewReports();
    } }, 'Delete')))) : h('p', { class: 'lead' }, 'No reports yet. ', h('a', { href: '#new' }, 'Start one'), ' or try the free sample.'));
}

/* ---------- One run ---------- */
const GOOD = ['Useful', 'Right level of detail', 'Strong source'];
const BAD = ['Wrong or outdated', 'Weak source', 'Not relevant', 'Too vague', 'I disagree'];

function rate(run, id, name) {
  const box = h('div', { class: 'rate' });
  let open = false;
  const change = (patch) => {
    run.feedback[id] = { ...(run.feedback[id] || {}), ...patch };
    if (!run.feedback[id].vote && !run.feedback[id].note) delete run.feedback[id];
    save(run); countRatings(run);
  };
  const draw = (focus) => {
    const fb = run.feedback[id] || {};
    const vote = (v, label) => h('button', { type: 'button', class: `vote ${v}`, 'aria-pressed': String(fb.vote === v), 'aria-label': `${label}: ${name}`, onclick: () => { change(fb.vote === v ? { vote: '', reasons: [], note: '' } : { vote: v, reasons: [] }); draw(v); } }, label);
    if (!open && !fb.vote && !fb.note) {
      fill(box, h('button', { type: 'button', class: 'link', 'aria-expanded': 'false', 'aria-label': `Rate or add a note: ${name}`, onclick: () => { open = true; draw('up'); } }, 'Rate or note'));
      return;
    }
    fill(box, vote('up', 'Helpful'), vote('down', 'Not helpful'), h('button', { type: 'button', class: 'vote', 'aria-label': `Add a note on: ${name}`, onclick: () => noteOn(run, name, box) }, 'Add note'));
    if (fb.vote) {
      box.append(h('div', { class: 'why' },
        h('div', { class: 'chips' }, (fb.vote === 'up' ? GOOD : BAD).map((x) => h('label', { class: 'chip small' }, h('input', { type: 'checkbox', checked: (fb.reasons || []).includes(x), onchange: (e) => { const set = new Set(run.feedback[id]?.reasons || []); if (e.target.checked) set.add(x); else set.delete(x); change({ reasons: [...set] }); } }), h('span', {}, x)))),
        h('input', { type: 'text', maxlength: '400', placeholder: 'Say more (optional)', 'aria-label': `Comment on ${name}`, value: fb.note || '', onchange: (e) => change({ note: e.target.value.trim() }) })));
    }
    if (focus) box.querySelector(`.vote.${focus}`).focus();
  };
  draw();
  return box;
}
function countRatings(run) {
  const n = Object.values(run.feedback).filter((f) => f.vote || f.note).length;
  const el = $('rated'); if (el) el.textContent = n ? `${n} rating${n === 1 ? '' : 's'} so far.` : 'No ratings yet.';
  const b = $('teach'); if (b) b.disabled = !n;
}

/* ---------- The investor's own notes ---------- */
const nameOf = (run) => run.brief.company || optionsOf(run.brief)[0] || run.brief.industry || subjectOf(run.brief).slice(0, 80);
function noteForm(run, about, done) {
  const text = h('textarea', { rows: '3', maxlength: '1500', 'aria-label': 'Your note' });
  const names = [...new Set([nameOf(run), ...optionsOf(run.brief)])];
  const where = h('select', { 'aria-label': 'What this note is about' }, names.map((n) => h('option', { value: n }, `Remember for ${n}`)), h('option', { value: '' }, 'Remember for all my research'));
  return h('div', { class: 'noteform' }, text, where, h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary', onclick: async () => {
    if (!text.value.trim()) { text.focus(); return; }
    await keep('notes', { id: `N${crypto.randomUUID().slice(0, 8)}`, text: text.value.trim(), about, subject: where.value, scope: where.value ? 'subject' : 'all', createdAt: new Date().toISOString(), run: run.id, demo: !!run.demo });
    say('Note saved.'); drawNotes(run); done?.();
  } }, 'Save note'), done && h('button', { type: 'button', onclick: done }, 'Cancel')));
}
function noteOn(run, name, box) {
  if (box.querySelector('.noteform')) return;
  const f = noteForm(run, name, () => f.remove());
  box.append(f); f.querySelector('textarea').focus();
}
const noteItem = (n, after) => h('li', {}, h('p', {}, n.text), h('p', { class: 'hint' }, `${stamp(n.createdAt)}. ${n.scope === 'all' ? 'All research' : n.subject}${n.about ? `, on "${n.about}"` : ''}. ${n.demo ? 'Sample only. ' : ''}`),
  h('button', { type: 'button', class: 'quiet', 'aria-label': `Delete note: ${n.text.slice(0, 60)}`, onclick: async () => { if (!confirm('Delete this note? This cannot be undone.')) return; await drop('notes', n.id); after(); } }, 'Delete note'));
function drawNotes(run) {
  const el = $('notes'); if (!el) return;
  const mine = relevantNotes(state.notes.filter((n) => !!n.demo === !!run.demo), run.brief).reverse();
  fill(el, h('p', { class: 'hint' }, 'Later research on the same names reads these and says whether the evidence backs them. The agents treat them as your opinion, never as fact.'),
    mine.length > 0 && h('ul', { class: 'points' }, mine.map((n) => noteItem(n, () => drawNotes(run)))), noteForm(run, ''));
}
const notesPanel = (run) => fold(`${run.id}-notes`, 'Your notes', h('div', { id: 'notes' }), { cls: 'noprint' });

/* ---------- Answers, tables and trends ---------- */
const oddNote = (x) => (x.unsourced ? h('span', { class: 'odd' }, 'No source given.') : x.odd?.length ? h('span', { class: 'odd' }, `Not in the cited facts: ${x.odd.join(', ')}. Worked out by the agent, so check it.`) : null);
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const tableTools = (run, name, columns, rows) => h('button', { type: 'button', class: 'quiet noprint', onclick: () => download(`${name.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}.xlsx`, tableXlsx(run, columns, rows), XLSX) }, 'Download table (Excel)');
const grid = (label, columns, rows) => h('div', { class: 'scroll', tabindex: '0', role: 'region', 'aria-label': label }, h('table', {}, h('thead', {}, h('tr', {}, columns.map((c) => h('th', { scope: 'col' }, c)))), h('tbody', {}, rows)));

function trendBlock(run, title, unit, points, reading) {
  const chart = trend(title, points.map((p) => ({ label: p.period, text: p.value, value: toNumber(p.value) })));
  const rows = points.map((p) => h('tr', {}, h('th', { scope: 'row' }, p.period), h('td', {}, p.value, ' ', cites(run, p.finding_ids), oddNote(p))));
  const table = grid(title, ['Period', unit || 'Value'], rows);
  return h('div', { class: 'trend' }, title && h('h3', {}, title), chart, chart ? h('details', {}, h('summary', {}, 'Show the figures'), table) : table, reading && h('p', {}, reading));
}

function result(run, r) {
  return h('div', { class: 'result' }, h('p', { class: 'headline' }, r.answer), h('p', {}, cites(run, r.answer_finding_ids), oddNote(r)),
    r.blocks.map((b) => {
      if (b.type === 'heading') return h('h3', { class: 'blockhead' }, b.text);
      if (b.type === 'paragraph') return h('p', {}, b.text, ' ', cites(run, b.finding_ids), oddNote(b));
      if (b.type === 'bullets') return h('ul', { class: 'spaced' }, b.items.map((i) => h('li', {}, i.text, ' ', cites(run, i.finding_ids), oddNote(i))));
      if (b.type === 'trend') return trendBlock(run, b.text || b.columns[1], b.columns[1], b.rows.map((x) => ({ ...x, period: x.cells[0], value: x.cells[1] })));
      return h('div', {}, b.text && h('h3', {}, b.text), grid(b.text || 'Table', [...b.columns, 'Facts'], b.rows.map((x) => h('tr', {}, x.cells.map((c, i) => h(i ? 'td' : 'th', i ? {} : { scope: 'row' }, c)), h('td', {}, cites(run, x.finding_ids), oddNote(x))))), tableTools(run, b.text || 'table', b.columns, b.rows.map((x) => x.cells)));
    }),
    r.caveats.length > 0 && [h('h3', { class: 'blockhead' }, 'Keep in mind'), h('ul', { class: 'spaced' }, r.caveats.map((c) => h('li', {}, c)))]);
}

function historyPart(run, r) {
  if (!r.history?.length && !r.precedents?.length) return null;
  return fold(`${run.id}-history`, 'Then and now', [h('p', { class: 'hint' }, 'What happened before. It does not show what will happen next.'),
    h('div', { class: 'trends' }, r.history.map((s) => h('div', {}, trendBlock(run, s.title, s.unit, s.points, s.reading), flagsFor(run, s.id), rate(run, s.id, s.title)))),
    r.precedents.length > 0 && h('div', { class: 'block' }, h('h3', {}, 'Has this happened before?'), h('ol', { class: 'points' }, r.precedents.map((p) => h('li', {}, h('h3', {}, p.title), h('p', {}, p.detail, ' ', cites(run, p.finding_ids)), flagsFor(run, p.id), rate(run, p.id, p.title)))))]);
}
function comparisonPart(run, r) {
  if (!r.comparison?.length) return null;
  const columns = ['Measure', ...r.options];
  return fold(`${run.id}-compare`, 'Next to the alternatives', [h('p', {}, r.relative_view, ' ', cites(run, r.relative_finding_ids)),
    grid('Comparison', columns, r.comparison.map((x) => h('tr', {}, h('th', { scope: 'row' }, x.title, datesDiffer(x.cells) && h('span', { class: 'odd' }, 'Dates differ by over a year')), x.cells.map((c) => h('td', {}, c.value ? [h('b', {}, c.value), h('span', { class: 'hint' }, `${c.as_of || 'No date'} `, cites(run, c.finding_ids))] : h('span', { class: 'hint' }, 'Not found')))))),
    tableTools(run, 'comparison', [...columns, 'As of'], r.comparison.map((x) => [x.title, ...x.cells.map((c) => c.value || 'Not found'), x.cells.map((c) => c.as_of || 'no date').join('; ')])),
    h('ul', { class: 'spaced' }, r.comparison.map((x) => h('li', {}, h('b', {}, `${x.title}: `), x.reading, flagsFor(run, x.id), rate(run, x.id, x.title))))]);
}
function commentaryPart(run, r) {
  if (!r.commentary?.length) return null;
  const words = { supported: 'The evidence supports this', challenged: 'The evidence goes against this', 'not settled': 'Not settled by the evidence' };
  return h('section', {}, h('h2', {}, 'Your past notes, checked'), h('ul', { class: 'points' }, r.commentary.map((c) => { const n = run.notesUsed.find((x) => x.id === c.note_id); return h('li', {}, h('p', {}, h('b', {}, `You wrote on ${n.createdAt.slice(0, 10)}: `), n.text), h('p', {}, h('b', {}, `${words[c.verdict]}. `), c.detail, ' ', cites(run, c.finding_ids))); })));
}

/* ---------- Follow-up questions ---------- */
function askPanel(run) {
  const panel = h('section', { class: 'box noprint', id: 'ask' });
  const draw = (problem = '', kept = {}) => {
    const q = h('textarea', { rows: '2', maxlength: '1500' }, kept.question || '');
    const format = formatPicker('ask', 'best');
    const search = h('input', { type: 'checkbox', checked: kept.search ?? true });
    const go = async (raise) => {
      if (!q.value.trim()) { q.focus(); return; }
      if (state.running) { say('Another run is in progress.'); return; }
      if (!run.demo && !apiKey.get()) { location.hash = 'settings'; return; }
      if (raise) run.limit = Math.ceil(run.cost) + 1;
      const wanted = { question: q.value.trim(), search: search.checked };
      const f = await format.read();
      state.running = run.id;
      fill(panel, h('h2', {}, 'Ask your analyst'), h('p', { role: 'status' }, wanted.search ? 'Searching, then writing your answer.' : 'Writing your answer from the facts already collected.'), h('div', { class: 'actions' }, h('button', { type: 'button', onclick: () => state.stop?.() }, 'Stop')));
      try {
        await engineFor(run, () => {}).ask(run, { ...wanted, format: f.formatText });
        state.running = null;
        if (location.hash === `#run/${run.id}`) { viewRun(run); $(`answer-${run.answers.length}`).scrollIntoView({ block: 'start' }); say('Your answer is ready.'); }
      } catch (e) { state.running = null; draw(e.name === 'AbortError' ? 'Stopped.' : e.message, wanted); }
    };
    fill(panel, h('h2', {}, 'Ask your analyst'), field('Question', 'For example: how did it do in the last downturn?', q),
      h('details', { class: 'more' }, h('summary', {}, 'More options'), format.el,
        h('label', { class: 'check' }, search, h('span', {}, 'Search for new facts. Untick for a faster, cheaper answer from the facts already here.'))),
      problem && h('p', { class: 'error', role: 'alert' }, problem),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary', onclick: () => go() }, 'Ask'), !run.demo && run.cost >= run.limit && h('button', { type: 'button', onclick: () => go(true) }, `Raise limit to ${money(Math.ceil(run.cost) + 1)} and ask`)));
  };
  draw();
  return panel;
}
const answersPart = (run) => (run.answers || []).map((a, i) => h('section', { id: `answer-${i + 1}` }, h('h2', {}, a.question), h('p', { class: 'hint' }, `Asked ${stamp(a.date)}. Not checked by the Skeptic.`), result(run, a.result)));

const factsPart = (run) => fold(`${run.id}-sources`, `Sources (${run.findings.length} facts)`, h('ol', { class: 'facts' }, run.findings.map((f) => h('li', { id: f.id, tabindex: '-1' },
  h('b', {}, `${f.id} `), f.claim, f.value && `: ${f.value}`, h('span', { class: 'hint' }, `${f.as_of || 'No date'}${f.use !== 'history' && age(f.as_of) === 'old' ? ', over 12 months old' : ''}. ${f.source_type}. ${f.earlier ? `From your report of ${f.earlier}. ` : ''}`, safeLink(f.source_url) ? h('a', { href: f.source_url, target: '_blank', rel: 'noopener noreferrer' }, f.source_title || f.source_url) : f.source_title), rate(run, f.id, f.id)))), { id: 'sources' });
const takeAway = (run) => h('section', { class: 'noprint' }, h('h2', {}, 'Take it with you'), h('div', { class: 'actions' },
  h('button', { type: 'button', onclick: () => { document.querySelectorAll('main details').forEach((d) => { d.open = true; }); print(); } }, 'Print or save as PDF'),
  h('button', { type: 'button', onclick: () => download(fileName(run, 'xlsx'), toXlsx(run), XLSX) }, 'Download Excel'),
  h('button', { type: 'button', onclick: () => download(fileName(run, 'md'), toMarkdown(run), 'text/markdown') }, 'Download text'),
  h('button', { type: 'button', onclick: () => download(fileName(run, 'csv'), toCsv(run), 'text/csv') }, 'Download facts (CSV)')));
const DISCLAIMER = 'Research aid, not investment advice. AI agents can misread sources, so open the source before relying on a figure.';

function trustNotes(run) {
  const fresh = run.findings.filter((f) => f.use !== 'history');
  const old = fresh.filter((f) => age(f.as_of) === 'old').length;
  const undated = fresh.filter((f) => age(f.as_of) === 'undated').length;
  const earlier = run.findings.filter((f) => f.earlier).length;
  const failed = run.tasks.filter((t) => t.status === 'failed');
  const removed = run.report?.removed;
  return [
    old && `${old} current fact${old === 1 ? ' is' : 's are'} more than 12 months old.`,
    undated && `${undated} fact${undated === 1 ? ' has' : 's have'} no date.`,
    earlier && `${earlier} fact${earlier === 1 ? ' comes' : 's come'} from your earlier reports.`,
    run.dropped && `${run.dropped} claim${run.dropped === 1 ? ' was' : 's were'} left out because the link did not match a page the search returned.`,
    removed && `${removed} item${removed === 1 ? ' was' : 's were'} removed because no cited fact backed ${removed === 1 ? 'it' : 'them'}.`,
    failed.length && `Not covered, because the search failed: ${failed.map((t) => t.title).join(', ')}.`,
    run.notFound.length && `Not found: ${run.notFound.slice(0, 6).join('; ')}.`,
  ].filter(Boolean);
}

function viewAnswer(run, head) {
  const notes = trustNotes(run);
  show(head, h('h1', { class: 'question' }, run.result.title), h('p', { class: 'hint' }, `Quick answer. Version ${run.version}. ${stamp(run.updatedAt)}. ${run.findings.length} sourced facts${run.demo ? '' : `, about ${money(run.cost)}`}.`),
    h('p', {}, h('b', {}, 'You asked: '), run.brief.question), result(run, run.result), rate(run, 'result', 'this answer'),
    notes.length > 0 && h('section', {}, h('h2', {}, 'How far to trust this'), h('p', {}, 'Quick answers skip the Skeptic. The app only checked that links and figures match the facts collected.'), h('ul', { class: 'spaced' }, notes.map((n) => h('li', {}, n)))),
    answersPart(run), askPanel(run), notesPanel(run), factsPart(run), feedbackPanel(run), takeAway(run), earlierVersions(run), h('p', { class: 'hint' }, DISCLAIMER));
}
const earlierVersions = (run) => run.history.length > 0 && fold(`${run.id}-versions`, 'Earlier versions', run.history.map((v) => h('div', {}, h('h3', {}, `Version ${v.version}, ${stamp(v.date)}`), v.report ? [h('p', {}, v.report.headline), h('p', { class: 'hint' }, `Case for: ${v.report.bull.map((x) => x.title).join('; ')}. Case against: ${v.report.bear.map((x) => x.title).join('; ')}.`)] : h('p', {}, v.result.answer))));

const cites = (run, ids) => h('span', { class: 'cites' }, ids.map((id) => { const f = run.findings.find((x) => x.id === id); return f && h('a', { href: `#${id}`, title: f.claim, onclick: (e) => { e.preventDefault(); $('sources').open = true; const row = $(id); row.scrollIntoView({ block: 'center' }); row.focus(); } }, id); }));
const flagsFor = (run, id) => (run.audit?.flags || []).filter((f) => f.item_id === id).map((f) => h('p', { class: 'flag' }, h('b', {}, f.severity === 'serious' ? 'Skeptic, serious: ' : 'Skeptic, minor: '), f.problem));

function points(run, title, list, cls, empty) {
  return h('section', { class: `side ${cls || ''}` }, h('h2', {}, title), list.length ? h('ol', { class: 'points' }, list.map((i) => h('li', {},
    h('h3', {}, i.title), i.strength && h('span', { class: `strength ${i.strength}` }, `${i.strength} evidence`), h('p', {}, i.detail, ' ', i.finding_ids && cites(run, i.finding_ids)), flagsFor(run, i.id), rate(run, i.id, i.title)))) : h('p', { class: 'hint' }, empty || 'Nothing found.'));
}
const plain = (title, list, note) => (list.length ? h('div', { class: 'block' }, h('h3', {}, title), note && h('p', { class: 'hint' }, note), h('ol', { class: 'spaced' }, list.map((i) => h('li', {}, h('b', {}, i.title), h('br'), i.detail)))) : null);

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
const fileName = (run, ext) => `${subjectOf(run.brief).replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 60).replace(/^-|-$/g, '').toLowerCase()}-v${run.version}-${localDay(new Date(run.updatedAt))}.${ext}`;

function progress(run) {
  const live = state.running === run.id;
  const mark = { done: 'Done', failed: 'Failed', waiting: 'Waiting' };
  const doing = (run.active || []).map((a) => `${AGENTS[a.agent].name}: ${a.text}`);
  return h('section', { class: 'box' },
    h('h2', {}, live ? 'Agents at work' : 'Run paused'),
    live ? h('p', {}, doing.join(' | ') || 'Starting') : h('p', { class: 'error' }, run.message || 'This run stopped before it finished. Finished steps are kept.'),
    h('p', { class: 'hint' }, `${run.findings.length} sourced facts. ${run.searches} searches. ${run.demo ? 'Free sample.' : `About ${money(run.cost)} of your ${money(run.limit)} limit.`}`),
    run.tasks && h('ul', { class: 'tasks' }, run.tasks.map((t) => { const now = (run.active || []).some((a) => a.agent === 'collector' && a.text === t.title); return h('li', {}, h('span', { class: `dot ${now ? 'now' : t.status}` }, now ? 'Searching' : mark[t.status]), h('span', {}, h('b', {}, t.title), h('span', { class: 'hint' }, t.error || t.why))); })),
    h('div', { class: 'actions' }, live
      ? h('button', { type: 'button', onclick: () => state.stop?.() }, 'Stop')
      : [h('button', { type: 'button', class: 'primary', onclick: () => work(run, (e) => e.execute(run)) }, 'Continue'),
        run.cost >= run.limit && !run.demo && h('button', { type: 'button', onclick: () => { run.limit = Math.ceil(run.cost) + 2; work(run, (e) => e.execute(run)); } }, `Raise limit to ${money(Math.ceil(run.cost) + 2)} and continue`)]),
    live && !run.demo && h('p', { class: 'hint' }, 'Keep this page open and the screen on. If it stops, press Continue and it picks up from the last finished step.'));
}

function viewRun(run, keepScroll = true) {
  const y = scrollY;
  const head = [run.demo && h('p', { class: 'sample' }, 'Sample. The company and every fact here are made up.'), !state.saved && h('p', { class: 'error' }, 'This browser is not letting the app save. Download the report before you leave.')];
  const ready = run.status === 'done' && (run.report || run.result);
  if (ready && !run.report) { viewAnswer(run, head); countRatings(run); drawNotes(run); scrollTo(0, keepScroll ? y : 0); return; }
  if (!ready) {
    show(head, h('h1', {}, subjectOf(run.brief)), run.brief.decision && h('p', { class: 'lead' }, run.brief.decision), progress(run));
    if (run.report && state.running !== run.id) main.append(h('p', { class: 'hint' }, 'The draft exists but the Skeptic has not checked it yet. Press Continue.'));
    if (keepScroll) scrollTo(0, y);
    return;
  }
  const r = run.report;
  const notes = trustNotes(run);
  show(head,
    h('h1', {}, subjectOf(run.brief)),
    h('p', { class: 'hint' }, `${TYPES[run.brief.type].label}. Version ${run.version}. ${stamp(run.updatedAt)}. ${run.findings.length} sourced facts${run.demo ? '' : `, about ${money(run.cost)}`}.`),
    h('p', { class: 'headline' }, r.headline),
    h('p', {}, r.summary, ' ', cites(run, r.summary_finding_ids)),
    h('p', { class: 'confidence' }, h('b', {}, `Confidence: ${r.confidence}. `), r.confidence_reason),
    run.result && h('section', {}, h('h2', {}, 'In your format'), result(run, run.result)),
    commentaryPart(run, r),
    r.metrics.length > 0 && h('section', {}, h('h2', {}, 'Key figures'), h('dl', { class: 'metrics' }, r.metrics.map((m) => h('div', {}, h('dt', {}, m.name), h('dd', {}, m.value), h('dd', { class: 'hint' }, `As of ${m.as_of || 'unknown date'} `, cites(run, m.finding_ids)), flagsFor(run, m.id))))),
    h('div', { class: 'ledger' }, points(run, 'Case for', r.bull, 'for', 'The evidence did not support a case for.'), points(run, 'Case against', r.bear, 'against', 'No case against was found. Treat that as a gap, not as good news.')),
    r.red_flags.length > 0 && points(run, 'Red flags', r.red_flags, 'against'),
    historyPart(run, r),
    comparisonPart(run, r),
    r.checklist.length + r.would_change.length + r.unknowns.length > 0 && fold(`${run.id}-next`, 'Next checks', [
      plain('Before committing money', r.checklist, 'Most important first.'),
      plain('What would change the view', r.would_change),
      plain('Still unknown', r.unknowns)]),
    h('section', {}, h('h2', {}, 'How far to trust this'), h('p', {}, run.audit.balance), notes.length > 0 && h('ul', { class: 'spaced' }, notes.map((n) => h('li', {}, n))), run.contradictions.length > 0 && [h('h3', {}, 'Sources that disagree'), h('ul', { class: 'spaced' }, run.contradictions.map((c) => h('li', {}, c.text, ' ', cites(run, c.finding_ids))))]),
    answersPart(run), askPanel(run), notesPanel(run), factsPart(run), feedbackPanel(run), takeAway(run), earlierVersions(run),
    h('p', { class: 'hint' }, DISCLAIMER));
  countRatings(run);
  drawNotes(run);
  scrollTo(0, keepScroll ? y : 0);
}

function feedbackPanel(run) {
  const panel = h('div', { id: 'feedback' });
  const busy = (text) => fill(panel, h('p', { role: 'status' }, text));
  const ask = async (answers) => {
    if (state.running) return;
    if (!run.demo && !apiKey.get()) { location.hash = 'settings'; return; }
    state.running = run.id;
    busy('The Coach is reading your ratings.');
    let problem = '';
    try { await engineFor(run, () => {}).coach(run, answers); } catch (e) { problem = e.message; }
    state.running = null;
    draw(problem);
    panel.scrollIntoView({ block: 'start' });
  };
  const update = () => work(run, (e) => { scrollTo(0, 0); return e.revise(run); });
  function draw(problem) {
    const c = run.coaching;
    const overall = run.feedback.overall?.note || '';
    if (!c) {
      const used = run.rulesUsed.length;
      fill(panel,
        h('p', {}, 'Press Rate or note under any point above. The Coach turns your ratings into rules, and you approve each one before any agent uses it.'),
        field('Anything missing from the whole report?', null, h('textarea', { rows: '2', maxlength: '1000', onchange: (e) => { const note = e.target.value.trim(); if (note) run.feedback.overall = { note }; else delete run.feedback.overall; save(run); countRatings(run); }, oninput: (e) => { $('teach').disabled = !e.target.value.trim() && !Object.keys(run.feedback).length; } }, overall)),
        h('p', { class: 'hint', id: 'rated' }), used > 0 && h('p', { class: 'hint' }, `This report already followed ${used} rule${used === 1 ? '' : 's'} learned from you.`),
        problem && h('p', { class: 'error', role: 'alert' }, problem),
        h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary', id: 'teach', onclick: () => ask([]) }, 'Send my ratings to the Coach')));
      if (panel.isConnected) countRatings(run);
      return;
    }
    const answers = c.questions.map((q) => ({ question: q.question, answer: '' }));
    fill(panel, h('h3', {}, 'What the Coach learned'),
      c.questions.length > 0 && h('div', {}, h('h3', {}, 'Quick question first'), c.questions.map((q, i) => field(q.question, q.why, h('input', { type: 'text', maxlength: '400', onchange: (e) => { answers[i].answer = e.target.value.trim(); } }))), h('div', { class: 'actions' }, h('button', { type: 'button', onclick: () => ask(answers) }, 'Send answer'))),
      c.rules.length > 0 ? [h('h3', {}, 'Proposed rules'), h('p', { class: 'hint' }, 'Edit the wording if you like. Nothing changes until you press Keep.'), h('ol', { class: 'points' }, c.rules.map((p) => proposal(run, p)))] : h('p', {}, 'No new rules came out of these ratings.'),
      c.declined.length > 0 && [h('h3', {}, 'Not turned into a rule'), h('ul', { class: 'spaced' }, c.declined.map((d) => h('li', {}, h('b', {}, `${d.feedback}. `), d.reason)))],
      h('h3', {}, 'Use this feedback now'), h('p', {}, c.follow_ups.length ? `An update will also research: ${c.follow_ups.slice(0, 2).map((t) => t.title).join(', ')}.` : 'An update rewrites the brief with your feedback and checks it again. The current version is kept.'),
      problem && h('p', { class: 'error', role: 'alert' }, problem),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary', onclick: update }, 'Update this report'), h('button', { type: 'button', onclick: () => { run.coaching = null; save(run); draw(); } }, 'Change my ratings')));
  }
  draw();
  return fold(`${run.id}-teach`, 'Teach the agents', panel, { open: !!run.coaching, cls: 'noprint' });
}

const scopeName = (scope, type, subject) => ({ all: 'all research', type: `every ${TYPES[type]?.label.toLowerCase()} report`, subject: `${subject} only` }[scope]);
function proposal(run, p) {
  const li = h('li');
  const text = h('textarea', { rows: '4', maxlength: '400', 'aria-label': 'Rule wording' }, p.text);
  const scope = h('select', { 'aria-label': 'Where this rule applies' }, ['subject', 'type', 'all'].map((s) => h('option', { value: s, selected: s === p.scope }, `For ${scopeName(s, run.brief.type, subjectOf(run.brief))}`)));
  const who = p.kind === 'block_site' ? `Stop using ${p.domain}` : p.agent === 'all' ? 'All agents' : AGENTS[p.agent].name;
  const settle = async (state2) => { p.state = state2; await save(run); draw(); };
  const draw = () => {
    if (p.state) { fill(li, h('p', {}, h('b', {}, p.state === 'kept' ? 'Kept: ' : 'Skipped: '), p.text)); return; }
    fill(li, h('h3', {}, who), h('p', { class: 'hint' }, p.reason), text, scope, h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'primary', onclick: async () => { if (!text.value.trim()) return; p.text = text.value.trim(); p.scope = scope.value; await saveRule(toRule(p, run)); await settle('kept'); say('Rule kept.'); } }, 'Keep'),
      h('button', { type: 'button', onclick: () => settle('skipped') }, 'Skip')));
  };
  draw();
  return li;
}

/* ---------- Memory: notes, formats and rules ---------- */
function viewLearned() {
  show(h('h1', {}, 'What your analyst remembers'),
    h('section', {}, h('h2', {}, 'Your notes'), h('p', {}, 'New research on the same names reads these, then says whether the evidence backs them.'), state.notes.length ? h('ul', { class: 'points' }, [...state.notes].reverse().map((n) => noteItem(n, viewLearned))) : h('p', { class: 'hint' }, 'None yet. Press Add note on any point in a report.')),
    h('section', {}, h('h2', {}, 'Your formats'), state.formats.length ? h('ul', { class: 'points' }, state.formats.map((f) => { const t = h('textarea', { rows: '3', maxlength: '1500', 'aria-label': `Format ${f.name}`, onchange: () => { if (t.value.trim()) { f.text = t.value.trim(); keep('formats', f); say('Format saved.'); } } }, f.text); return h('li', {}, h('h3', {}, f.name), t, h('button', { type: 'button', class: 'quiet', onclick: async () => { if (!confirm(`Delete the format ${f.name}?`)) return; await drop('formats', f.id); viewLearned(); } }, 'Delete format')); })) : h('p', { class: 'hint' }, 'None yet. When you ask a question, choose Describe my own under Format and give it a name.')),
    h('h2', { class: 'block' }, 'Rules learned from your ratings'),
    h('p', { class: 'lead' }, 'Every new run follows the rules that are switched on. Turn one off to see whether it was helping.'),
    state.rules.length ? h('ol', { class: 'points' }, [...state.rules].reverse().map((r) => h('li', {},
      h('h3', {}, r.kind === 'block_site' ? `Never use ${r.domain}` : r.text), h('p', { class: 'hint' }, `${r.agent === 'all' ? 'All agents' : AGENTS[r.agent].name}. Applies to ${scopeName(r.scope, r.scope === 'type' ? r.scopeValue : 'public', r.from)}. Kept ${stamp(r.createdAt)}. ${r.demo ? 'Sample rule: it only affects the sample.' : ''}`), h('p', { class: 'hint' }, `Why: ${r.reason}`),
      h('div', { class: 'actions' }, h('label', { class: 'chip small' }, h('input', { type: 'checkbox', checked: r.enabled, onchange: (e) => { r.enabled = e.target.checked; saveRule(r); } }), h('span', {}, 'On')),
        h('button', { type: 'button', class: 'quiet', onclick: async () => { if (!confirm('Delete this rule? This cannot be undone.')) return; await drop('rules', r.id); viewLearned(); } }, 'Delete'))))) : h('p', {}, 'Nothing yet. Rate the points in a report, then send your ratings to the Coach.'),
    fold('limits', 'What feedback cannot change', h('p', {}, 'The agents will not hide a risk, skip a source or push you toward a conclusion, even if a rule asks them to. If ratings could remove bad news, the reports would slowly turn into what you want to hear.')));
}

/* ---------- Settings ---------- */
function viewSettings() {
  const key = h('input', { type: 'password', id: 'key', autocomplete: 'off', spellcheck: false, placeholder: apiKey.get() ? 'A key is set. Paste a new one to replace it' : 'Paste your key' });
  const remember = h('input', { type: 'checkbox', checked: apiKey.remembered() });
  const note = h('p', { role: 'status', class: 'hint' }, apiKey.get() ? 'A key is set.' : 'No key is set.');
  const model = select('model', MODELS, setting.get('model', 'claude-sonnet-5-6'));
  model.addEventListener('change', () => setting.set('model', model.value));
  const file = h('input', { type: 'file', accept: 'application/json', id: 'restore' });
  const backupNote = h('p', { role: 'status', class: 'hint' });
  file.addEventListener('change', async () => {
    try {
      const data = JSON.parse(await file.files[0].text());
      if (data.app !== 'investor-research' || !Array.isArray(data.runs) || !Array.isArray(data.rules)) throw new Error();
      for (const r of data.runs) if (r.id && r.brief?.type in TYPES && Array.isArray(r.findings)) await store.put('runs', r);
      for (const r of data.rules) if (r.id && typeof r.text === 'string') await store.put('rules', r);
      for (const k of ['notes', 'formats']) for (const r of data[k] || []) if (r.id && typeof r.text === 'string') await store.put(k, r);
      await load();
      backupNote.textContent = `Restored. You now have ${state.runs.length} reports, ${state.notes.length} notes and ${state.rules.length} rules.`;
    } catch { backupNote.textContent = 'That file is not a backup from this app. Choose a file made with Download backup.'; }
  });
  show(h('h1', {}, 'Settings'),
    h('section', {}, h('h2', {}, 'Claude API key'),
      h('p', {}, 'Real research needs a key from the ', h('a', { href: 'https://platform.claude.com/settings/keys', target: '_blank', rel: 'noopener noreferrer' }, 'Claude Console'), '. It goes straight from this browser to Anthropic. The app has no server that could see it.'),
      field('API key', null, key), h('label', { class: 'check' }, remember, h('span', {}, 'Remember it on this device. Without this, the key is forgotten when you close the tab.')),
      h('p', { class: 'hint' }, 'Tip: make a key just for this app and set a monthly spend limit in the Console, so a lost phone cannot run up a bill.'),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary', onclick: () => {
        const v = key.value.trim() || apiKey.get();
        if (!v) { note.textContent = 'Paste a key first.'; return; }
        apiKey.set(v, remember.checked); key.value = ''; note.textContent = remember.checked ? 'Saved on this device.' : 'Saved until you close this tab.';
        const waiting = state.runs.find((r) => r.id === setting.get('after-key'));
        setting.set('after-key', '');
        if (waiting && !waiting.report && !waiting.result) { location.hash = `run/${waiting.id}`; work(waiting, (e) => e.execute(waiting)); }
      } }, 'Save key'), h('button', { type: 'button', onclick: () => { apiKey.set('', false); remember.checked = false; note.textContent = 'Key removed.'; } }, 'Remove key')), note),
    h('section', {}, h('h2', {}, 'Model for planning and analysis'), field('Model', 'Collectors always use Sonnet 5.6, because they read the most text', model)),
    h('section', {}, h('h2', {}, 'Backup'), h('p', {}, 'Reports, notes, formats and rules live only in this browser. Clearing site data deletes them, so download a copy now and then. The backup never contains your API key.'),
      h('div', { class: 'actions' }, h('button', { type: 'button', onclick: () => download(`investor-research-backup-${localDay()}.json`, JSON.stringify({ app: 'investor-research', runs: state.runs, rules: state.rules, notes: state.notes, formats: state.formats }), 'application/json') }, 'Download backup')), field('Restore from a backup', null, file), backupNote));
}

/* ---------- Start ---------- */
async function load() {
  try { [state.runs, state.rules, state.notes, state.formats] = await Promise.all(['runs', 'rules', 'notes', 'formats'].map(store.all)); state.notes.sort((a, b) => a.createdAt.localeCompare(b.createdAt)); } catch { state.saved = false; }
  // A run marked "running" at load time was cut off when the page closed.
  for (const r of state.runs) if (r.status === 'running') { r.status = 'paused'; r.active = []; r.message = 'The page closed during this run. Finished steps are kept.'; }
}
function route() {
  const [page, id] = location.hash.slice(1).split('/');
  const run = page === 'run' && state.runs.find((r) => r.id === id);
  if (run) viewRun(run, false);
  else ({ full: viewNew, reports: viewReports, run: viewReports, memory: viewLearned, learned: viewLearned, settings: viewSettings }[page] || viewAsk)();
  const current = page === 'run' ? 'reports' : ['reports', 'memory', 'settings'].includes(page) ? page : page === 'learned' ? 'memory' : 'new';
  document.querySelectorAll('#nav a').forEach((a) => (a.hash === `#${current}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  if (!run) scrollTo(0, 0);
}
const theme = $('theme');
const themeLabel = () => { theme.textContent = document.documentElement.dataset.theme === 'dark' ? 'Light mode' : 'Dark mode'; };
theme.addEventListener('click', () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; setting.set('theme', t); themeLabel(); });
themeLabel();
addEventListener('hashchange', route);
// Closed parts still belong in a printed copy.
addEventListener('beforeprint', () => document.querySelectorAll('main details').forEach((d) => { d.open = true; }));
await load();
route();
