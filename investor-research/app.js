import { AGENTS, TYPES, DEPTHS, activeRules, subjectOf } from './agents.js';
import { MODELS, createClaude } from './claude.js';
import { createEngine, newRun, toRule, age, localDay } from './engine.js';
import { DEMO_BRIEF, demoClient } from './demo.js';
import { toMarkdown, toCsv } from './export.js';
import * as store from './store.js';

const { setting, apiKey } = store;
const main = document.getElementById('main');
const $ = (id) => document.getElementById(id);
const state = { runs: [], rules: [], running: null, stop: null, saved: true };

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
const select = (id, options, value) => h('select', { id }, Object.entries(options).map(([k, o]) => h('option', { value: k, selected: k === value }, o.label || o)));

async function save(run) {
  try {
    await store.put('runs', run);
    state.saved = true;
  } catch { state.saved = false; }
  const i = state.runs.findIndex((r) => r.id === run.id);
  if (i < 0) state.runs.unshift(run); else state.runs[i] = run;
}
async function saveRule(rule) {
  const i = state.rules.findIndex((r) => r.id === rule.id);
  if (i < 0) state.rules.push(rule); else state.rules[i] = rule;
  try { await store.put('rules', rule); } catch { state.saved = false; }
}

function engineFor(run, onUpdate) {
  const abort = new AbortController();
  state.stop = () => abort.abort(new DOMException('Stopped', 'AbortError'));
  const client = run.demo ? demoClient() : createClaude({
    apiKey: apiKey.get(), signal: abort.signal, collectModel: 'claude-sonnet-5-6',
    thinkModel: setting.get('model', 'claude-sonnet-5-6'), onCost: (c) => { run.cost += c; },
  });
  // Sample rules stay in the sample, so made-up feedback never steers real research.
  return createEngine({ client, rules: state.rules.filter((r) => !!r.demo === !!run.demo), save, onUpdate });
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
function viewNew() {
  const last = (() => { try { return JSON.parse(setting.get('last', '{}')); } catch { return {}; } })();
  const dataBox = h('div', { class: 'chips', id: 'data' });
  const fillData = (type) => dataBox.replaceChildren(...TYPES[type].data.map((d) => h('label', { class: 'chip' }, h('input', { type: 'checkbox', name: 'data', value: d, checked: true }), h('span', {}, d))));
  const type = last.type in TYPES ? last.type : 'public';
  fillData(type);
  const error = h('p', { class: 'error', role: 'alert' });
  const get = (n) => form.elements[n].value.trim();
  const form = h('form', { novalidate: true, autocomplete: 'off', onsubmit: (e) => {
    e.preventDefault();
    const brief = { type: get('type'), company: get('company'), ticker: get('ticker'), industry: get('industry'), geography: get('geography'), decision: get('decision'), horizon: get('horizon'), questions: get('questions'), depth: get('depth'),
      data: [...form.querySelectorAll('[name=data]:checked')].map((x) => x.value) };
    const limit = Number(get('limit'));
    error.textContent = '';
    if (!subjectOf(brief)) { error.textContent = 'Enter a company or an industry, so the agents know what to search for.'; form.elements.company.focus(); return; }
    if (!brief.data.length) { error.textContent = 'Tick at least one kind of data to collect.'; return; }
    if (!(limit > 0)) { error.textContent = 'Enter a spending limit above zero.'; form.elements.limit.focus(); return; }
    setting.set('last', JSON.stringify({ type: brief.type, horizon: brief.horizon, depth: brief.depth, limit }));
    start(newRun(brief, { limit }));
  } },
  h('fieldset', { class: 'field' }, h('legend', { class: 'label' }, 'What are you looking at?'),
    h('div', { class: 'types' }, Object.entries(TYPES).map(([k, t]) => h('label', { class: 'chip' }, h('input', { type: 'radio', name: 'type', value: k, checked: k === type, onchange: () => fillData(k) }), h('span', {}, t.label))))),
  h('div', { class: 'pair' },
    field('Company', 'Leave empty to research a whole industry or area', h('input', { name: 'company', type: 'text', maxlength: '120' })),
    field('Industry or market', 'For example: industrial water pumps', h('input', { name: 'industry', type: 'text', maxlength: '160' }))),
  h('div', { class: 'pair' },
    field('Website or ticker', 'Optional. Avoids mixing up similar names', h('input', { name: 'ticker', type: 'text', maxlength: '120' })),
    field('Place', 'Country, state or city', h('input', { name: 'geography', type: 'text', maxlength: '120' }))),
  field('What decision are you making?', 'The agents rank facts by how much they matter to this', h('textarea', { name: 'decision', rows: '2', maxlength: '800' })),
  h('fieldset', { class: 'field' }, h('legend', { class: 'label' }, 'Data to collect'), dataBox),
  field('Your own questions', 'Optional. One per line', h('textarea', { name: 'questions', rows: '3', maxlength: '2000' })),
  h('div', { class: 'triple' },
    field('Time horizon', null, h('select', { name: 'horizon' }, ['Under 1 year', '1 to 3 years', '3 to 5 years', 'Over 5 years'].map((x) => h('option', { selected: x === (last.horizon || '3 to 5 years') }, x)))),
    field('Depth', null, h('select', { name: 'depth' }, Object.entries(DEPTHS).map(([k, d]) => h('option', { value: k, selected: k === (last.depth || 'quick') }, `${d.label}: ${d.note}`)))),
    field('Spending limit (US$)', null, h('input', { name: 'limit', type: 'number', min: '0.5', step: '0.5', inputmode: 'decimal', value: String(last.limit || 3) }))),
  error,
  h('div', { class: 'actions' }, h('button', { type: 'submit', class: 'primary' }, 'Start research'),
    h('button', { type: 'button', onclick: () => start(newRun(DEMO_BRIEF, { demo: true })) }, 'Try the free sample')),
  h('p', { class: 'hint' }, 'Research uses your own Claude API account, so you pay Anthropic for what you use. No new step starts once the limit is reached. The sample costs nothing and uses a made-up company.'));
  show(h('h1', {}, 'What do you need to decide?'), h('p', { class: 'lead' }, 'A team of agents collects sourced facts, argues both sides, then checks its own work.'), form,
    h('details', { class: 'box' }, h('summary', {}, 'Meet the agents'), h('ol', { class: 'spaced' }, Object.values(AGENTS).map((a) => h('li', {}, h('b', {}, a.name), `: ${a.job}.`)))));
}

/* ---------- Reports list ---------- */
function viewReports() {
  const runs = [...state.runs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const words = { done: 'Ready', running: 'Running', ready: 'Not started', paused: 'Paused', stopped: 'Stopped' };
  show(h('h1', {}, 'Reports'), runs.length ? h('ul', { class: 'rows' }, runs.map((r) => h('li', {},
    h('a', { href: `#run/${r.id}` }, h('b', {}, subjectOf(r.brief)), h('span', { class: 'hint' }, `${TYPES[r.brief.type].label}. ${words[r.status]}. Version ${r.version}. ${stamp(r.updatedAt)}`)),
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
  const change = (patch) => {
    run.feedback[id] = { ...(run.feedback[id] || {}), ...patch };
    if (!run.feedback[id].vote && !run.feedback[id].note) delete run.feedback[id];
    save(run); countRatings(run);
  };
  const draw = (focus) => {
    const fb = run.feedback[id] || {};
    const vote = (v, label) => h('button', { type: 'button', class: `vote ${v}`, 'aria-pressed': String(fb.vote === v), 'aria-label': `${label}: ${name}`, onclick: () => { change(fb.vote === v ? { vote: '', reasons: [], note: '' } : { vote: v, reasons: [] }); draw(v); } }, label);
    fill(box, vote('up', 'Helpful'), vote('down', 'Not helpful'));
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

const cites = (run, ids) => h('span', { class: 'cites' }, ids.map((id) => { const f = run.findings.find((x) => x.id === id); return f && h('a', { href: `#${id}`, title: f.claim, onclick: (e) => { e.preventDefault(); $('sources').open = true; const row = $(id); row.scrollIntoView({ block: 'center' }); row.focus(); } }, id); }));
const flagsFor = (run, id) => (run.audit?.flags || []).filter((f) => f.item_id === id).map((f) => h('p', { class: 'flag' }, h('b', {}, f.severity === 'serious' ? 'Skeptic, serious: ' : 'Skeptic, minor: '), f.problem));

function points(run, title, list, cls, empty) {
  return h('section', { class: `side ${cls || ''}` }, h('h2', {}, title), list.length ? h('ol', { class: 'points' }, list.map((i) => h('li', {},
    h('h3', {}, i.title), i.strength && h('span', { class: `strength ${i.strength}` }, `${i.strength} evidence`), h('p', {}, i.detail, ' ', i.finding_ids && cites(run, i.finding_ids)), flagsFor(run, i.id), rate(run, i.id, i.title)))) : h('p', { class: 'hint' }, empty || 'Nothing found.'));
}
const plain = (title, list, note) => (list.length ? h('section', {}, h('h2', {}, title), note && h('p', { class: 'hint' }, note), h('ol', { class: 'spaced' }, list.map((i) => h('li', {}, h('b', {}, i.title), h('br'), i.detail)))) : null);

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
const fileName = (run, ext) => `${subjectOf(run.brief).replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase()}-v${run.version}-${localDay(new Date(run.updatedAt))}.${ext}`;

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
  if (!run.report || run.status !== 'done') {
    show(head, h('h1', {}, subjectOf(run.brief)), run.brief.decision && h('p', { class: 'lead' }, run.brief.decision), progress(run));
    if (run.report && state.running !== run.id) main.append(h('p', { class: 'hint' }, 'The draft exists but the Skeptic has not checked it yet. Press Continue.'));
    if (keepScroll) scrollTo(0, y);
    return;
  }
  const r = run.report;
  const old = run.findings.filter((f) => age(f.as_of) === 'old').length;
  const undated = run.findings.filter((f) => age(f.as_of) === 'undated').length;
  const failed = run.tasks.filter((t) => t.status === 'failed');
  const notes = [
    old && `${old} fact${old === 1 ? ' is' : 's are'} more than 12 months old.`,
    undated && `${undated} fact${undated === 1 ? ' has' : 's have'} no date.`,
    run.dropped && `${run.dropped} claim${run.dropped === 1 ? ' was' : 's were'} left out because the link did not match a page the search returned.`,
    r.removed && `${r.removed} point${r.removed === 1 ? ' was' : 's were'} removed for having no source.`,
    failed.length && `Not covered, because the search failed: ${failed.map((t) => t.title).join(', ')}.`,
    run.notFound.length && `Not found: ${run.notFound.slice(0, 6).join('; ')}.`,
  ].filter(Boolean);
  show(head,
    h('h1', {}, subjectOf(run.brief)),
    h('p', { class: 'hint' }, `${TYPES[run.brief.type].label}. Version ${run.version}. ${stamp(run.updatedAt)}. ${run.findings.length} sourced facts${run.demo ? '' : `, about ${money(run.cost)}`}.`),
    h('p', { class: 'headline' }, r.headline),
    h('p', {}, r.summary, ' ', cites(run, r.summary_finding_ids)),
    h('p', { class: 'confidence' }, h('b', {}, `Confidence: ${r.confidence}. `), r.confidence_reason),
    r.metrics.length > 0 && h('section', {}, h('h2', {}, 'Key figures'), h('dl', { class: 'metrics' }, r.metrics.map((m) => h('div', {}, h('dt', {}, m.name), h('dd', {}, m.value), h('dd', { class: 'hint' }, `As of ${m.as_of || 'unknown date'} `, cites(run, m.finding_ids)), flagsFor(run, m.id))))),
    h('div', { class: 'ledger' }, points(run, 'Case for', r.bull, 'for', 'The evidence did not support a case for.'), points(run, 'Case against', r.bear, 'against', 'No case against was found. Treat that as a gap, not as good news.')),
    r.red_flags.length > 0 && points(run, 'Red flags', r.red_flags, 'against'),
    plain('Check before committing money', r.checklist, 'Most important first.'),
    plain('What would change the view', r.would_change),
    plain('Still unknown', r.unknowns),
    h('section', {}, h('h2', {}, 'How far to trust this'), h('p', {}, run.audit.balance), notes.length > 0 && h('ul', { class: 'spaced' }, notes.map((n) => h('li', {}, n))), run.contradictions.length > 0 && [h('h3', {}, 'Sources that disagree'), h('ul', { class: 'spaced' }, run.contradictions.map((c) => h('li', {}, c.text, ' ', cites(run, c.finding_ids))))]),
    h('details', { class: 'box', id: 'sources' }, h('summary', {}, `All ${run.findings.length} facts and sources`), h('ol', { class: 'facts' }, run.findings.map((f) => h('li', { id: f.id, tabindex: '-1' },
      h('b', {}, `${f.id} `), f.claim, f.value && `: ${f.value}`, h('span', { class: 'hint' }, `${f.as_of || 'No date'}${age(f.as_of) === 'old' ? ', over 12 months old' : ''}. ${f.source_type}. `, safeLink(f.source_url) ? h('a', { href: f.source_url, target: '_blank', rel: 'noopener noreferrer' }, f.source_title || f.source_url) : f.source_title), rate(run, f.id, f.id))))),
    feedbackPanel(run),
    h('section', { class: 'noprint' }, h('h2', {}, 'Take it with you'), h('div', { class: 'actions' },
      h('button', { type: 'button', onclick: () => { $('sources').open = true; print(); } }, 'Print or save as PDF'),
      h('button', { type: 'button', onclick: () => download(fileName(run, 'md'), toMarkdown(run), 'text/markdown') }, 'Download text'),
      h('button', { type: 'button', onclick: () => download(fileName(run, 'csv'), toCsv(run), 'text/csv') }, 'Download facts (CSV)'))),
    run.history.length > 0 && h('details', { class: 'box' }, h('summary', {}, 'Earlier versions'), run.history.map((v) => h('div', {}, h('h3', {}, `Version ${v.version}, ${stamp(v.date)}`), h('p', {}, v.report.headline), h('p', { class: 'hint' }, `Case for: ${v.report.bull.map((x) => x.title).join('; ')}. Case against: ${v.report.bear.map((x) => x.title).join('; ')}.`)))),
    h('p', { class: 'hint' }, 'Research aid, not investment advice. AI agents can misread sources, so open the source before relying on a figure.'));
  countRatings(run);
  scrollTo(0, keepScroll ? y : 0);
}

function feedbackPanel(run) {
  const panel = h('section', { class: 'box noprint', id: 'feedback' });
  const busy = (text) => fill(panel, h('h2', {}, 'Teach the agents'), h('p', { role: 'status' }, text));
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
      fill(panel, h('h2', {}, 'Teach the agents'),
        h('p', {}, 'Mark points above as Helpful or Not helpful. The Coach turns your ratings into rules, and you approve each one before any agent uses it.'),
        field('Anything missing from the whole report?', null, h('textarea', { rows: '2', maxlength: '1000', onchange: (e) => { const note = e.target.value.trim(); if (note) run.feedback.overall = { note }; else delete run.feedback.overall; save(run); countRatings(run); }, oninput: (e) => { $('teach').disabled = !e.target.value.trim() && !Object.keys(run.feedback).length; } }, overall)),
        h('p', { class: 'hint', id: 'rated' }), used > 0 && h('p', { class: 'hint' }, `This report already followed ${used} rule${used === 1 ? '' : 's'} learned from you.`),
        problem && h('p', { class: 'error', role: 'alert' }, problem),
        h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary', id: 'teach', onclick: () => ask([]) }, 'Send my ratings to the Coach')));
      if (panel.isConnected) countRatings(run);
      return;
    }
    const answers = c.questions.map((q) => ({ question: q.question, answer: '' }));
    fill(panel, h('h2', {}, 'What the Coach learned'),
      c.questions.length > 0 && h('div', {}, h('h3', {}, 'Quick question first'), c.questions.map((q, i) => field(q.question, q.why, h('input', { type: 'text', maxlength: '400', onchange: (e) => { answers[i].answer = e.target.value.trim(); } }))), h('div', { class: 'actions' }, h('button', { type: 'button', onclick: () => ask(answers) }, 'Send answer'))),
      c.rules.length > 0 ? [h('h3', {}, 'Proposed rules'), h('p', { class: 'hint' }, 'Edit the wording if you like. Nothing changes until you press Keep.'), h('ol', { class: 'points' }, c.rules.map((p) => proposal(run, p)))] : h('p', {}, 'No new rules came out of these ratings.'),
      c.declined.length > 0 && [h('h3', {}, 'Not turned into a rule'), h('ul', { class: 'spaced' }, c.declined.map((d) => h('li', {}, h('b', {}, `${d.feedback}. `), d.reason)))],
      h('h3', {}, 'Use this feedback now'), h('p', {}, c.follow_ups.length ? `An update will also research: ${c.follow_ups.slice(0, 2).map((t) => t.title).join(', ')}.` : 'An update rewrites the brief with your feedback and checks it again. The current version is kept.'),
      problem && h('p', { class: 'error', role: 'alert' }, problem),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary', onclick: update }, 'Update this report'), h('button', { type: 'button', onclick: () => { run.coaching = null; save(run); draw(); } }, 'Change my ratings')));
  }
  draw();
  return panel;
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

/* ---------- Learned rules ---------- */
function viewLearned() {
  show(h('h1', {}, 'What the agents learned from you'),
    h('p', { class: 'lead' }, 'Every new run follows the rules that are switched on. Turn one off to see whether it was helping.'),
    state.rules.length ? h('ol', { class: 'points' }, [...state.rules].reverse().map((r) => h('li', {},
      h('h3', {}, r.kind === 'block_site' ? `Never use ${r.domain}` : r.text), h('p', { class: 'hint' }, `${r.agent === 'all' ? 'All agents' : AGENTS[r.agent].name}. Applies to ${scopeName(r.scope, r.scope === 'type' ? r.scopeValue : 'public', r.from)}. Kept ${stamp(r.createdAt)}. ${r.demo ? 'Sample rule: it only affects the sample.' : ''}`), h('p', { class: 'hint' }, `Why: ${r.reason}`),
      h('div', { class: 'actions' }, h('label', { class: 'chip small' }, h('input', { type: 'checkbox', checked: r.enabled, onchange: (e) => { r.enabled = e.target.checked; saveRule(r); } }), h('span', {}, 'On')),
        h('button', { type: 'button', class: 'quiet', onclick: async () => { if (!confirm('Delete this rule? This cannot be undone.')) return; await store.remove('rules', r.id); state.rules = state.rules.filter((x) => x.id !== r.id); viewLearned(); } }, 'Delete'))))) : h('p', {}, 'Nothing yet. Rate the points in a report, then send your ratings to the Coach.'),
    h('details', { class: 'box' }, h('summary', {}, 'What feedback cannot change'), h('p', {}, 'The agents will not hide a risk, skip a source or push you toward a conclusion, even if a rule asks them to. If ratings could remove bad news, the reports would slowly turn into what you want to hear.')));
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
      await load();
      backupNote.textContent = `Restored. You now have ${state.runs.length} reports and ${state.rules.length} rules.`;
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
        if (waiting && !waiting.report) { location.hash = `run/${waiting.id}`; work(waiting, (e) => e.execute(waiting)); }
      } }, 'Save key'), h('button', { type: 'button', onclick: () => { apiKey.set('', false); remember.checked = false; note.textContent = 'Key removed.'; } }, 'Remove key')), note),
    h('section', {}, h('h2', {}, 'Model for planning and analysis'), field('Model', 'Collectors always use Sonnet 5.6, because they read the most text', model)),
    h('section', {}, h('h2', {}, 'Backup'), h('p', {}, 'Reports and rules live only in this browser. Clearing site data deletes them, so download a copy now and then. The backup never contains your API key.'),
      h('div', { class: 'actions' }, h('button', { type: 'button', onclick: () => download(`investor-research-backup-${localDay()}.json`, JSON.stringify({ app: 'investor-research', runs: state.runs, rules: state.rules }), 'application/json') }, 'Download backup')), field('Restore from a backup', null, file), backupNote));
}

/* ---------- Start ---------- */
async function load() {
  try { [state.runs, state.rules] = await Promise.all([store.all('runs'), store.all('rules')]); } catch { state.saved = false; }
  // A run marked "running" at load time was cut off when the page closed.
  for (const r of state.runs) if (r.status === 'running') { r.status = 'paused'; r.active = []; r.message = 'The page closed during this run. Finished steps are kept.'; }
}
function route() {
  const [page, id] = location.hash.slice(1).split('/');
  const run = page === 'run' && state.runs.find((r) => r.id === id);
  if (run) viewRun(run, false);
  else ({ reports: viewReports, run: viewReports, learned: viewLearned, settings: viewSettings }[page] || viewNew)();
  const current = page === 'run' ? 'reports' : ['reports', 'learned', 'settings'].includes(page) ? page : 'new';
  document.querySelectorAll('#nav a').forEach((a) => (a.hash === `#${current}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  if (!run) scrollTo(0, 0);
}
const theme = $('theme');
const themeLabel = () => { theme.textContent = document.documentElement.dataset.theme === 'dark' ? 'Light mode' : 'Dark mode'; };
theme.addEventListener('click', () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; setting.set('theme', t); themeLabel(); });
themeLabel();
addEventListener('hashchange', route);
await load();
route();
