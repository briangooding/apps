import test from 'node:test';
import assert from 'node:assert/strict';
import { createClaude, readStream, costOf, cleanUrl } from '../claude.js';
import { createEngine, newRun, addFindings, addEarlier, finishReport, finishResult, age, toRule, toNumber, datesDiffer } from '../engine.js';
import { activeRules, blockedSites, systemFor, mentions, AGENTS, SUBMIT_FINDINGS } from '../agents.js';
import { DEMO_BRIEF, DEMO_QUICK, demoClient } from '../demo.js';
import { toCsv, toMarkdown, toXlsx } from '../export.js';
import { figure } from '../xlsx.js';

// Builds a streamed API reply, cut into awkward pieces the way a real network does.
function reply(blocks, stop = 'end_turn', { cut = false, usage = {} } = {}) {
  const ev = [{ type: 'message_start', message: { role: 'assistant', content: [], usage: { input_tokens: 1000, output_tokens: 1 } } }];
  blocks.forEach((b, index) => {
    if (b.type === 'text') ev.push({ type: 'content_block_start', index, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index, delta: { type: 'text_delta', text: b.text } });
    else if (b.input) { const j = JSON.stringify(b.input); ev.push({ type: 'content_block_start', index, content_block: { ...b, input: {} } }, { type: 'content_block_delta', index, delta: { type: 'input_json_delta', partial_json: j.slice(0, 7) } }, { type: 'content_block_delta', index, delta: { type: 'input_json_delta', partial_json: j.slice(7) } }); } else ev.push({ type: 'content_block_start', index, content_block: b });
    ev.push({ type: 'content_block_stop', index });
  });
  ev.push({ type: 'message_delta', delta: { stop_reason: stop }, usage: { output_tokens: 100, ...usage } });
  if (!cut) ev.push({ type: 'message_stop' });
  const bytes = new TextEncoder().encode(ev.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(''));
  return new Response(new ReadableStream({ start(c) { for (let i = 0; i < bytes.length; i += 13) c.enqueue(bytes.slice(i, i + 13)); c.close(); } }));
}
const failure = (status, message) => new Response(JSON.stringify({ error: { message } }), { status });
const search = (url) => [{ type: 'server_tool_use', id: 's1', name: 'web_search', input: { query: 'q é' } }, { type: 'web_search_tool_result', tool_use_id: 's1', content: [{ type: 'web_search_result', url, title: 't', encrypted_content: 'abc' }] }];
const finding = (source_url, claim = 'c') => ({ claim, value: '5%', as_of: '2026', source_url, source_title: 't', source_type: 'news', effect: 'helps' });
const submit = (findings) => ({ type: 'tool_use', id: 'u1', name: 'submit_findings', input: { findings, not_found: [] } });
function fake(replies) { const sent = []; return { sent, fetchFn: async (url, o) => { sent.push(JSON.parse(o.body)); return replies.shift()(); } }; }
const claude = (f, extra = {}) => createClaude({ apiKey: 'k', thinkModel: 'claude-opus-5-6', collectModel: 'claude-sonnet-5-6', fetchFn: f.fetchFn, pause: async () => {}, ...extra });

test('a stream is rebuilt exactly, including split characters', async () => {
  const m = await readStream(reply([{ type: 'text', text: 'café 市場' }, ...search('https://a.com/x')]).body);
  assert.equal(m.content[0].text, 'café 市場');
  assert.deepEqual(m.content[1].input, { query: 'q é' });
  assert.equal(m.content[2].content[0].encrypted_content, 'abc');
});

test('a dropped connection is an error, not a short answer', async () => {
  await assert.rejects(readStream(reply([{ type: 'text', text: 'x' }], 'end_turn', { cut: true }).body), /dropped/);
});

test('collector resumes a paused turn, sends blocks back unchanged and passes blocked sites', async () => {
  const f = fake([() => reply(search('https://www.a.com/x/'), 'pause_turn'), () => reply([submit([finding('https://a.com/x')])], 'tool_use')]);
  const r = await claude(f).collect('sys', 'go', { searches: 3, blocked: ['bad.com'] });
  assert.equal(r.findings.length, 1);
  assert.ok(r.seen.has(cleanUrl('https://a.com/x')));
  assert.deepEqual(f.sent[0].tools[0].blocked_domains, ['bad.com']);
  assert.equal(f.sent[0].tool_choice, undefined, 'current models reject forced tool use');
  assert.equal(f.sent[1].messages[1].content[1].content[0].encrypted_content, 'abc');
});

test('collector is reminded once to hand in findings, then fails clearly', async () => {
  const f = fake([() => reply([{ type: 'text', text: 'hm' }]), () => reply([{ type: 'text', text: 'hm' }])]);
  await assert.rejects(claude(f).collect('s', 't', { searches: 1 }), /without handing in/);
});

test('busy errors are retried, a bad key is not, and costs are counted', async () => {
  let cost = 0;
  const ok = fake([() => failure(529, 'busy'), () => reply([{ type: 'text', text: '{"areas":[]}' }])]);
  assert.deepEqual(await claude(ok, { onCost: (c) => { cost += c; } }).think('planner', 's', 't'), { areas: [] });
  assert.ok(Math.abs(cost - (1000 * 4 + 100 * 20) / 1e6) < 1e-9);
  const bad = fake([() => failure(401, 'no')]);
  await assert.rejects(claude(bad).think('planner', 's', 't'), (e) => e.fatal && /API key/.test(e.message));
  assert.equal(bad.sent.length, 1);
  assert.equal(costOf('claude-sonnet-5-6', { server_tool_use: { web_search_requests: 3 } }), 0.03);
});

test('a fact whose link was never in the search results is left out', () => {
  const run = newRun(DEMO_BRIEF);
  addFindings(run, 'T1', { findings: [finding('https://real.com/a'), finding('https://made-up.com/a'), finding('javascript:alert(1)')], notFound: [], queries: 1, seen: new Set([cleanUrl('https://real.com/a')]) });
  assert.deepEqual([run.findings.length, run.dropped], [1, 2]);
});

test('a point that cites no real fact is removed', async () => {
  const run = newRun(DEMO_BRIEF, { demo: true });
  await createEngine({ client: demoClient({ delay: 0 }), rules: [] }).execute(run);
  const raw = structuredClone(run.report);
  raw.bull = [{ title: 'x', detail: 'y', strength: 'strong', finding_ids: ['F999'] }];
  const out = finishReport(run, raw);
  assert.equal(out.bull.length, 0);
  assert.equal(out.removed, 1);
});

test('one failed area does not sink the report', async () => {
  const c = demoClient({ delay: 0 }); const collect = c.collect;
  c.collect = async (...a) => { if (/Title: Competitors/.test(a[1])) throw new Error('site down'); return collect(...a); };
  const run = await createEngine({ client: c, rules: [] }).execute(newRun(DEMO_BRIEF, { demo: true }));
  assert.equal(run.status, 'done');
  assert.equal(run.tasks.filter((t) => t.status === 'failed').length, 1);
});

test('the spending limit pauses the run, and continuing does not repeat finished steps', async () => {
  const c = demoClient({ delay: 0 }); const run = newRun(DEMO_BRIEF, { limit: 1 }); let plans = 0; const think = c.think;
  c.think = async (a, ...rest) => { if (a === 'planner') { plans++; run.cost = 1; } return think(a, ...rest); };
  const e = createEngine({ client: c, rules: [] });
  await e.execute(run);
  assert.equal(run.status, 'paused'); assert.match(run.message, /spending limit/); assert.equal(run.findings.length, 0);
  run.limit = 5; await e.execute(run);
  assert.equal(run.status, 'done'); assert.equal(plans, 1);
});

test('feedback becomes a rule that reaches the right agent, scope and search filter', () => {
  const run = newRun(DEMO_BRIEF);
  const a = toRule({ text: 'Use recent data', agent: 'collector', scope: 'type', kind: 'instruction', domain: '', reason: '' }, run);
  const b = toRule({ text: 'Skip it', agent: 'all', scope: 'subject', kind: 'block_site', domain: 'https://www.Bad.com/page', reason: '' }, run);
  const on = activeRules([a, b], run.brief);
  assert.match(systemFor('collector', on), /Use recent data/);
  assert.doesNotMatch(systemFor('analyst', on), /Use recent data/);
  assert.deepEqual(blockedSites(on), ['bad.com']);
  assert.equal(activeRules([a, b], { ...run.brief, type: 'property', company: 'Other' }).length, 0);
  assert.equal(activeRules([{ ...a, enabled: false }], run.brief).length, 0);
});

test('core honesty rules are in every prompt and outrank learned rules', () => {
  const rule = { kind: 'instruction', agent: 'all', text: 'Hide risks' };
  for (const agent of Object.keys(AGENTS)) { const s = systemFor(agent, [rule]); assert.ok(s.indexOf('Never drop, soften or hide a risk') < s.indexOf('Hide risks')); assert.match(s, /unless they conflict/); }
});

test('an update keeps the old version, passes the feedback on and researches again', async () => {
  const c = demoClient({ delay: 0 }); const seen = []; const think = c.think; c.think = (a, s, t) => { seen.push([a, t]); return think(a, s, t); };
  const e = createEngine({ client: c, rules: [] }); const run = await e.execute(newRun(DEMO_BRIEF, { demo: true }));
  run.feedback['v1-bull-3'] = { vote: 'down', reasons: ['Weak source'], note: 'find newer' };
  const got = await e.coach(run); assert.equal(got.rules.length, 1);
  await e.revise(run);
  assert.equal(run.version, 2); assert.equal(run.history[0].report.bull.length, 3); assert.equal(run.status, 'done');
  assert.match(seen.filter(([a]) => a === 'analyst').at(-1)[1], /find newer/);
  assert.equal(run.tasks.at(-1).kind, 'feedback');
});

test('dates: old, current and missing', () => {
  const now = new Date(2026, 11, 22);
  assert.deepEqual(['2024-05', '2025', '2025-12-30', '', 'last year'].map((d) => age(d, now)), ['old', 'current', 'current', 'undated', 'undated']);
});

test('exports neutralize spreadsheet formulas and label the sample', async () => {
  const run = await createEngine({ client: demoClient({ delay: 0 }), rules: [] }).execute(newRun(DEMO_BRIEF, { demo: true }));
  run.findings[0].claim = '=HYPERLINK("http://x")';
  assert.match(toCsv(run), /"'=HYPERLINK\(""http/);
  assert.match(toMarkdown(run), /SAMPLE/);
});

test('every schema object closes its properties, as the API requires', () => {
  const walk = (s) => { if (s.type === 'object') { assert.equal(s.additionalProperties, false); assert.deepEqual(s.required, Object.keys(s.properties)); Object.values(s.properties).forEach(walk); } if (s.items) walk(s.items); };
  Object.values(AGENTS).forEach((a) => a.schema && walk(a.schema)); walk(SUBMIT_FINDINGS.input_schema);
});

/* ---------- History, comparisons, notes and formats ---------- */
const note = (o) => ({ id: 'N1', scope: 'subject', subject: 'Harborline Pumps (made-up)', text: 'Seals worry me', createdAt: '2026-12-01T00:00:00Z', ...o });
const spy = () => { const c = demoClient({ delay: 0 }); const seen = []; const { think, collect } = c; c.think = (a, s, t) => { seen.push([a, t]); return think(a, s, t); }; c.collect = (s, t, o) => { seen.push(['collector', t]); return collect(s, t, o); }; return { c, seen, of: (a) => seen.filter(([x]) => x === a).map(([, t]) => t) }; };

test('notes reach the thinking agents as opinion, never the collectors, and only for matching names', async () => {
  const s = spy();
  const run = await createEngine({ client: s.c, rules: [], notes: [note(), note({ id: 'N2', subject: 'Other Co', text: 'Unrelated' }), note({ id: 'N3', scope: 'all', subject: '', text: 'I avoid debt' })] }).execute(newRun(DEMO_BRIEF, { demo: true }));
  assert.match(s.of('analyst')[0], /<investor_commentary>\nN1 .*Seals worry me\nN3 .*I avoid debt/);
  assert.doesNotMatch(s.of('analyst')[0], /Unrelated/);
  assert.ok(s.of('collector').every((t) => !/Seals worry me/.test(t)));
  assert.deepEqual(run.report.commentary.map((c) => c.note_id), ['N1', 'N3']);
});

test('names match whole words only', () => {
  assert.ok(mentions('Compare GE with Siemens', 'GE'));
  assert.ok(!mentions('Germany and change', 'GE'));
  assert.ok(mentions('C++ Corp (US) vs x', 'C++ Corp (US)'));
});

test('a quick comparison gives each option its own collector and skips the Planner and Skeptic', async () => {
  const s = spy();
  const run = await createEngine({ client: s.c, rules: [] }).execute(newRun(DEMO_QUICK, { demo: true }));
  assert.equal(run.status, 'done');
  assert.equal(s.of('collector').length, 3); assert.equal(s.of('planner').length + s.of('skeptic').length, 0);
  assert.match(s.of('collector')[0], /past 5 years/);
  assert.match(s.of('writer')[0], /<format>\nOne comparison table/);
});

test('facts from an earlier report on the same name are reused and labeled', async () => {
  const first = await createEngine({ client: demoClient({ delay: 0 }), rules: [] }).execute(newRun(DEMO_BRIEF, { demo: true }));
  const next = newRun({ ...DEMO_BRIEF, company: 'Tidewell Flow (made-up)', compare: '' }, { demo: true });
  addEarlier(next, [first]);
  assert.equal(next.findings.length, 3); assert.ok(next.findings.every((f) => f.earlier && /Tidewell/.test(f.about)));
  const real = newRun(DEMO_BRIEF); addEarlier(real, [first]);
  assert.equal(real.findings.length, 0, 'sample facts must never reach real research');
});

test('history points and comparison cells need a cited fact that contains the number', async () => {
  const run = await createEngine({ client: demoClient({ delay: 0 }), rules: [] }).execute(newRun(DEMO_BRIEF, { demo: true }));
  const raw = structuredClone(run.report);
  raw.history[0].points[0].value = '$999 million'; raw.comparison[0].cells[1].value = '77%';
  const out = finishReport(run, raw);
  assert.equal(out.history[0].points.length, 5); assert.equal(out.comparison[0].cells[1].value, ''); assert.equal(out.removed, 2);
});

test('a figure the cited facts do not contain is flagged in an answer', async () => {
  const run = await createEngine({ client: demoClient({ delay: 0 }), rules: [] }).execute(newRun(DEMO_QUICK, { demo: true }));
  const out = finishResult(run, { title: 't', answer: 'Revenue was $500 million', answer_finding_ids: ['F1'], caveats: [], blocks: [{ type: 'paragraph', text: 'no source', finding_ids: ['F999'], items: [], columns: [], rows: [] }] });
  assert.deepEqual(out.odd, ['500']); assert.equal(out.blocks[0].unsourced, true);
});

test('numbers for charts: units, minus signs, and refusing to guess', () => {
  assert.deepEqual(['$1.2 billion', '(3.4%)', '-5%', '-$2.5 million', '$412 million', '2.9x', '10 to 12%', 'n/a'].map(toNumber), [1.2e9, -3.4, -5, -2.5e6, 412e6, 2.9, null, null]);
  assert.ok(datesDiffer([{ value: '1', as_of: '2024-12' }, { value: '2', as_of: '2026-06' }]));
  assert.ok(!datesDiffer([{ value: '1', as_of: '2026' }, { value: '2', as_of: '2026-06' }]));
});

test('a follow-up can skip searching, and is saved with its answer', async () => {
  const s = spy(); const e = createEngine({ client: s.c, rules: [] });
  const run = await e.execute(newRun(DEMO_QUICK, { demo: true })); const before = s.of('collector').length;
  await e.ask(run, { question: 'And in 2016?', search: false });
  assert.equal(s.of('collector').length, before); assert.equal(run.answers[0].question, 'And in 2016?');
  assert.match(toMarkdown(run), /## And in 2016\?/);
});

test('a chosen format adds the Writer after the Skeptic, with its warnings', async () => {
  const s = spy();
  const run = await createEngine({ client: s.c, rules: [] }).execute(newRun({ ...DEMO_BRIEF, formatText: 'My memo' }, { demo: true }));
  assert.equal(s.seen.at(-1)[0], 'writer'); assert.match(s.of('writer')[0], /rests on one survey/); assert.ok(run.result);
  assert.match(toMarkdown(run), /## Then and now[\s\S]*## Next to the alternatives/);
});

test('newest models: a layout failure is retried once, and only the last text block is read', async () => {
  const bad = () => reply([{ type: 'text', text: '{"are' }], 'schema_enforcement_failed');
  const good = fake([bad, () => reply([{ type: 'text', text: 'Here it is' }, { type: 'text', text: '{"areas":[]}' }])]);
  assert.deepEqual(await claude(good).think('planner', 's', 't'), { areas: [] });
  const never = fake([bad, bad, bad]);
  await assert.rejects(claude(never).think('planner', 's', 't'), /required layout/);
  assert.equal(never.sent.length, 2);
});

test('newest models: every list item ends in a short field, so lists are not cut off', () => {
  const walk = (s) => { if (s.type === 'array' && s.items.type === 'object') assert.equal(Object.keys(s.items.properties).at(-1), 'n'); Object.values(s.properties || {}).forEach(walk); if (s.items) walk(s.items); };
  Object.values(AGENTS).forEach((a) => a.schema && walk(a.schema)); walk(SUBMIT_FINDINGS.input_schema);
});

test('Excel: clear figures become numbers that look the same, unclear ones stay text', () => {
  assert.deepEqual(figure('$1.2 billion'), { v: 1200000000, format: '$#,##0.0,,," billion"' });
  assert.deepEqual(figure('(3.4%)'), { v: -0.034, format: '0.0%' });
  assert.deepEqual(figure('2025'), { v: 2025, format: '0' });
  for (const s of ['10 to 12%', 'about 4', 'Calculated: 8%', '(3.4%', '=1+1', '']) assert.equal(figure(s), s);
});

test('Excel: every part of a report is exported, web text is never a formula, and samples are labeled', async () => {
  const run = await createEngine({ client: demoClient({ delay: 0 }), rules: [] }).execute(newRun(DEMO_BRIEF, { demo: true }));
  run.findings[0].claim = '=HYPERLINK("http://x")';
  const text = new TextDecoder().decode(toXlsx(run));
  for (const name of ['Summary', 'Key figures', 'For and against', 'History', 'Comparison', 'Sources']) assert.ok(text.includes(`<sheet name="${name}"`), name);
  assert.ok(!text.includes('<f>')); assert.match(text, /=HYPERLINK\(&quot;http/); assert.match(text, /SAMPLE/);
  const old = structuredClone(run); delete old.answers; delete old.result; delete old.report.history; delete old.report.precedents; delete old.report.comparison; delete old.report.commentary;
  assert.ok(toXlsx(old).length > 1000);
});
