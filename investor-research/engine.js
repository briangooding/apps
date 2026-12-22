// The pipeline: plan, collect, find gaps, collect again, analyze, check.
// Each finished step is saved in the run, so a run that stops can continue without paying twice.
import { DEPTHS, activeRules, blockedSites, briefText, systemFor, subjectOf, notesText, relevantNotes, quickTasks, optionsOf, mentions } from './agents.js';
import { cleanUrl } from './claude.js';

export class LimitReached extends Error {}

const clone = (x) => structuredClone(x);
export const SECTIONS = ['metrics', 'bull', 'bear', 'red_flags', 'history', 'precedents', 'comparison', 'unknowns', 'would_change', 'checklist'];
const NEEDS_SOURCE = new Set(['metrics', 'bull', 'bear', 'red_flags', 'precedents']);

export function newRun(brief, { id = crypto.randomUUID(), now = new Date(), demo = false, limit = 3 } = {}) {
  return { id, demo, limit, brief, createdAt: now.toISOString(), updatedAt: now.toISOString(), status: 'ready', version: 1, cost: 0, searches: 0, tasks: null, findings: [], contradictions: [], notFound: [], dropped: 0, gapsDone: false, report: null, audit: null, feedback: {}, rulesUsed: [], history: [], revise: null, result: null, answers: [], notesUsed: [] };
}

export const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Older than 12 months? Unknown dates count as undated, not old.
export function age(asOf, now = new Date()) {
  const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/.exec(asOf || '');
  if (!m) return 'undated';
  const end = new Date(+m[1], m[2] ? +m[2] - (m[3] ? 1 : 0) : 12, m[3] ? +m[3] : 0);
  return (now - end) / 864e5 > 365 ? 'old' : 'current';
}

const NUMBER = /\d[\d,]*(?:\.\d+)?/g;
const numbersIn = (s) => (String(s || '').match(NUMBER) || []).map((n) => Number(n.replace(/,/g, '')));
// Small whole numbers and years are words more often than data, so they are not checked.
const isData = (n) => !(Number.isInteger(n) && (n <= 12 || (n >= 1900 && n <= 2100)));
// Figures in the text that none of the cited facts contain: worked out, or wrong.
export function unmatched(text, findings) {
  const known = new Set(findings.flatMap((f) => numbersIn(`${f.claim} ${f.value} ${f.as_of}`)));
  return [...new Set(numbersIn(text).filter((n) => isData(n) && !known.has(n)))].map(String);
}

const monthOf = (d) => { const m = /^(\d{4})(?:-(\d{2}))?/.exec(d || ''); return m ? +m[1] * 12 + (m[2] ? +m[2] : 12) : null; };
export function datesDiffer(cells) {
  const m = cells.filter((c) => c.value).map((c) => monthOf(c.as_of)).filter((x) => x != null);
  return m.length > 1 && Math.max(...m) - Math.min(...m) > 12;
}

// Reads "$1.2 billion" or "(3.4%)" as a plain number for charting. Returns null if unsure.
export function toNumber(s) {
  const t = String(s || '').replace(/^Calculated:\s*/i, '');
  const m = t.match(NUMBER);
  if (!m || m.length !== 1) return null;
  const scale = /trillion|\dT\b/i.test(t) ? 1e12 : /billion|bn\b|\dB\b/i.test(t) ? 1e9 : /million|mn\b|\dM\b/i.test(t) ? 1e6 : /thousand|\dK\b/i.test(t) ? 1e3 : 1;
  const sign = /^\s*(?:[-\u2212]|\(|[^\d\s]?[-\u2212])/.test(t) ? -1 : 1;
  return sign * Number(m[0].replace(/,/g, '')) * scale;
}

// Facts saved in earlier reports on the same names join this one, so knowledge builds up over time.
export function addEarlier(run, library) {
  const names = [run.brief.company, ...optionsOf(run.brief)].filter(Boolean);
  if (!names.length) return;
  const known = new Set();
  const past = library.filter((r) => r.id !== run.id && !!r.demo === !!run.demo && r.findings?.length)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  for (const r of past) {
    for (const f of r.findings) {
      if (run.findings.length >= 60) return;
      const key = `${cleanUrl(f.source_url)}|${f.claim.toLowerCase()}`;
      const mine = f.about && names.some((n) => mentions(f.about, n) || mentions(n, f.about));
      if (!mine || f.earlier || known.has(key)) continue;
      known.add(key);
      run.findings.push({ ...f, id: `F${run.findings.length + 1}`, task: 'earlier', earlier: r.updatedAt.slice(0, 10) });
    }
  }
}

export function addFindings(run, taskId, result) {
  const known = new Set(run.findings.map((f) => `${cleanUrl(f.source_url)}|${f.claim.toLowerCase()}`));
  for (const f of result.findings) {
    const url = cleanUrl(f.source_url || '');
    // The model must cite a page the search actually returned. Anything else may be made up, so it is left out.
    if (!f.claim || !url || !result.seen.has(url)) { run.dropped++; continue; }
    const key = `${url}|${f.claim.toLowerCase()}`;
    if (known.has(key)) continue;
    known.add(key);
    run.findings.push({ ...f, id: `F${run.findings.length + 1}`, task: taskId });
  }
  run.notFound.push(...result.notFound);
  run.searches += result.queries;
}

const findingsText = (run) => `<findings>\n${run.findings.map((f) => `${f.id} | ${f.about ? `${f.about}: ` : ''}${f.claim}${f.value ? ` | value: ${f.value}` : ''} | as of: ${f.as_of || 'unknown'} | ${f.source_type} | ${f.source_title} | ${f.source_url} | ${f.effect} | ${f.use || 'current'}${f.earlier ? ` | collected ${f.earlier} for an earlier report` : ''}`).join('\n')}\n</findings>`
  + (run.contradictions.length ? `\n<contradictions>\n${run.contradictions.map((c) => `${c.text} (${c.finding_ids.join(', ')})`).join('\n')}\n</contradictions>` : '')
  + (run.notFound.length ? `\n<not_found>\n${run.notFound.join('\n')}\n</not_found>` : '');

// Give every item an ID, and remove any sourced item whose findings do not exist.
export function finishReport(run, raw) {
  const real = new Set(run.findings.map((f) => f.id));
  const report = clone(raw);
  report.removed = 0;
  report.summary_finding_ids = report.summary_finding_ids.filter((x) => real.has(x));
  const byId = new Map(run.findings.map((f) => [f.id, f]));
  // A dated point or a comparison figure stays only if a cited fact really contains that number.
  const backed = (x) => { x.finding_ids = x.finding_ids.filter((i) => real.has(i)); return x.finding_ids.length > 0 && !unmatched(x.value, x.finding_ids.map((i) => byId.get(i))).length; };
  report.history = report.history.map((h) => ({ ...h, points: h.points.filter((p) => { const ok = backed(p); if (!ok) report.removed++; return ok; }).sort((a, b) => a.period.localeCompare(b.period)) })).filter((h) => h.points.length > 1);
  report.comparison = report.comparison.map((row) => ({ ...row, cells: report.options.map((o) => {
    const c = row.cells.find((x) => x.option === o);
    if (!c?.value) return { option: o, value: '', as_of: '', finding_ids: [] };
    if (backed(c)) return c;
    report.removed++;
    return { option: o, value: '', as_of: '', finding_ids: [] };
  }) })).filter((row) => row.cells.some((c) => c.value));
  report.relative_finding_ids = report.relative_finding_ids.filter((x) => real.has(x));
  report.commentary = report.commentary.filter((c) => run.notesUsed.some((n) => n.id === c.note_id)).map((c) => ({ ...c, finding_ids: c.finding_ids.filter((x) => real.has(x)) }));
  for (const s of SECTIONS) {
    report[s] = report[s].map((item) => ({ ...item, ...(item.finding_ids ? { finding_ids: item.finding_ids.filter((x) => real.has(x)) } : {}) }))
      .filter((item) => { const ok = !NEEDS_SOURCE.has(s) || item.finding_ids.length > 0; if (!ok) report.removed++; return ok; })
      .map((item, i) => ({ id: `v${run.version}-${s}-${i + 1}`, ...item }));
  }
  return report;
}

// Same idea for the Writer: note anything without a source, and any figure the cited facts do not contain.
export function finishResult(run, raw) {
  const byId = new Map(run.findings.map((f) => [f.id, f]));
  const check = (x, text, needsSource = true) => {
    const finding_ids = x.finding_ids.filter((i) => byId.has(i));
    return { ...x, finding_ids, unsourced: needsSource && !finding_ids.length, odd: unmatched(text, finding_ids.map((i) => byId.get(i))) };
  };
  const answer = check({ finding_ids: raw.answer_finding_ids }, raw.answer);
  return {
    title: raw.title, answer: raw.answer, answer_finding_ids: answer.finding_ids, odd: answer.odd, unsourced: answer.unsourced, caveats: raw.caveats,
    blocks: raw.blocks.map((b) => {
      if (b.type === 'heading') return { type: 'heading', text: b.text };
      if (b.type === 'paragraph') return { type: b.type, ...check({ text: b.text, finding_ids: b.finding_ids }, b.text) };
      if (b.type === 'bullets') return { type: b.type, items: b.items.map((i) => check(i, i.text)) };
      return { type: b.type, text: b.text, columns: b.columns, rows: b.rows.map((r) => check({ ...r, cells: b.columns.map((_, i) => r.cells[i] ?? '') }, r.cells.join(' | '), !r.cells.slice(1).every((c) => !c || /^not found$/i.test(c)))) };
    }).filter((b) => b.text || b.items?.length || b.rows?.length),
  };
}

const detailOf = (i) => i.value || i.detail || (i.points ? `${i.points.map((p) => `${p.period} ${p.value} (${p.finding_ids.join(', ')})`).join('; ')}. ${i.reading}` : i.cells ? `${i.cells.map((c) => `${c.option}: ${c.value || 'not found'}${c.as_of ? `, ${c.as_of}` : ''} (${c.finding_ids.join(', ')})`).join('; ')}. ${i.reading}` : '');
const itemsText = (r) => `<brief_draft>\nSummary: ${r.summary} (${r.summary_finding_ids.join(', ')})\nAgainst other options: ${r.relative_view}\n${SECTIONS.map((s) => (r[s] || []).map((i) => `${i.id} | ${i.name || i.title}: ${detailOf(i)}${i.finding_ids ? ` | cites ${i.finding_ids.join(', ')}` : ''}`).join('\n')).join('\n')}\n</brief_draft>`;

export function itemById(run, id) {
  if (run.report) for (const s of SECTIONS) { const x = (run.report[s] || []).find((i) => i.id === id); if (x) return { section: s, ...x, detail: detailOf(x) }; }
  if (id === 'result' && run.result) return { section: 'answer', title: run.result.title, detail: run.result.answer };
  const f = run.findings.find((x) => x.id === id);
  return f ? { section: 'finding', title: f.claim, detail: `${f.source_title} ${f.source_url}`, ...f } : null;
}

export function feedbackText(run) {
  return Object.entries(run.feedback).map(([id, fb]) => {
    if (id === 'overall') return `Whole report | ${fb.vote || 'comment'} | ${(fb.reasons || []).join(', ')} | ${fb.note || ''}`;
    const x = itemById(run, id);
    return x && fb.vote ? `${x.section} "${x.name || x.title}: ${x.value || x.detail || ''}" | rated ${fb.vote} | ${(fb.reasons || []).join(', ') || 'no reason given'} | ${fb.note || 'no note'}` : '';
  }).filter(Boolean).join('\n');
}

export function createEngine({ client, rules, notes = [], library = [], save = async () => {}, onUpdate = () => {}, now = () => new Date() }) {
  const today = () => localDay(now());

  async function step(run, agent, text, fn) {
    if (run.cost >= run.limit) throw new LimitReached(`This run reached your $${run.limit.toFixed(2)} spending limit. Raise the limit to continue; finished steps are kept.`);
    run.active = [...(run.active || []), { agent, text }];
    onUpdate(run);
    const mine = run.active[run.active.length - 1];
    try { return await fn(); } finally {
      run.active = run.active.filter((a) => a !== mine);
      run.updatedAt = now().toISOString();
      await save(run);
      onUpdate(run);
    }
  }

  const searchesFor = (brief) => (brief.mode === 'quick' ? 4 : DEPTHS[brief.depth].searches);

  async function collectAll(run, mine, only = run.tasks) {
    const queue = only.filter((t) => t.status !== 'done');
    let fatal = null;
    // Two at a time: faster than one, and gentle on accounts with low rate limits.
    const worker = async () => {
      while (queue.length && !fatal) {
        const t = queue.shift();
        try {
          await step(run, 'collector', t.title, async () => {
            const result = await client.collect(
              systemFor('collector', mine),
              `${briefText(run.brief, today())}\n<area>\nTitle: ${t.title}\nWhy: ${t.why}\nQuestions:\n${t.questions.map((q) => `- ${q}`).join('\n')}\nLook first at: ${t.where_to_look}\n</area>\nYou may run up to ${searchesFor(run.brief)} searches.`,
              { searches: searchesFor(run.brief), blocked: blockedSites(mine) },
            );
            addFindings(run, t.id, result);
            t.status = 'done';
            delete t.error;
          });
        } catch (e) {
          // One failed area should not sink the report. Stop, limits and account problems should.
          if (e instanceof LimitReached || e.fatal || e.name === 'AbortError') fatal = e;
          else { t.status = 'failed'; t.error = e.message; }
        }
      }
    };
    await Promise.all([worker(), worker()]);
    if (fatal) throw fatal;
  }

  const addTasks = (run, list, kind) => {
    run.tasks = run.tasks || [];
    for (const t of list) run.tasks.push({ ...t, id: `T${run.tasks.length + 1}`, kind, status: 'waiting' });
  };

  const useNotes = (run) => { run.notesUsed = relevantNotes(notes, run.brief).slice(-40); return notesText(run.notesUsed); };

  async function write(run, mine, { question, format, text }) {
    const brief = `${briefText(run.brief, today())}${notesText(run.notesUsed)}`;
    const checked = run.report ? `\n${itemsText(run.report)}\n<skeptic>\n${(run.audit?.flags || []).map((f) => `${f.item_id} (${f.severity}): ${f.problem}`).join('\n')}\n</skeptic>` : '';
    const raw = await step(run, 'writer', text, () => client.think('writer', systemFor('writer', mine), `${brief}\n${findingsText(run)}${checked}\n<question>\n${question}\n</question>\n<format>\n${format || 'Choose the clearest layout.'}\n</format>`));
    return finishResult(run, raw);
  }

  // A follow-up question on a finished report. It can reuse the facts already paid for, or search for more.
  async function ask(run, { question, format = '', search = true }) {
    const mine = activeRules(rules, run.brief);
    run.answers ??= [];
    useNotes(run);
    if (search) {
      addTasks(run, [{ title: question.slice(0, 80), why: 'You asked a follow-up question', questions: [question], where_to_look: 'Primary sources first' }], 'question');
      const t = run.tasks.at(-1);
      await collectAll(run, mine, [t]);
      if (t.status === 'failed') throw new Error(`${t.error} You can try again, or answer from the facts already collected.`);
    }
    const result = await write(run, mine, { question, format, text: 'Answering your question' });
    run.answers.push({ question, result, date: now().toISOString() });
    await save(run);
  }

  async function execute(run) {
    const mine = activeRules(rules, run.brief);
    const depth = DEPTHS[run.brief.depth];
    const quick = run.brief.mode === 'quick';
    const brief = `${briefText(run.brief, today())}${useNotes(run)}`;
    run.rulesUsed = mine.map((r) => r.text);
    run.status = 'running';
    run.message = '';
    run.active = [];
    try {
      if (!run.tasks) addEarlier(run, library);
      if (!run.tasks && quick) addTasks(run, quickTasks(run.brief), 'plan');
      if (!run.tasks) {
        const plan = await step(run, 'planner', 'Choosing what to research', () => client.think('planner', systemFor('planner', mine), `${brief}\nLimit: ${depth.areas} areas.`));
        addTasks(run, plan.areas.slice(0, depth.areas), 'plan');
      }
      await collectAll(run, mine);
      if (!run.findings.length) throw new Error('The collectors found no facts with a usable source. Try a more specific company, industry or place name.');
      if (quick) {
        const again = run.revise ? `\nThis is a revision. Address this feedback where the evidence allows:\n${run.revise}` : '';
        if (!run.result) run.result = await write(run, mine, { question: run.brief.question + again, format: run.brief.formatText, text: 'Writing your answer' });
        run.status = 'done';
        return await finish(run);
      }
      if (!run.gapsDone && depth.followUps) {
        const gaps = await step(run, 'gapfinder', 'Looking for holes and contradictions', () => client.think('gapfinder', systemFor('gapfinder', mine), `${brief}\n${findingsText(run)}\nLimit: ${depth.followUps} follow-up areas.`));
        run.contradictions = gaps.contradictions;
        addTasks(run, gaps.follow_ups.slice(0, depth.followUps), 'follow-up');
        run.gapsDone = true;
        await collectAll(run, mine);
      }
      if (!run.report) {
        const extra = run.revise ? `\n<investor_feedback>\nThis is a revision. Address this feedback where the evidence allows. Do not remove a risk just because the investor disagrees with it.\n${run.revise}\n</investor_feedback>` : '';
        const raw = await step(run, 'analyst', 'Weighing the case for and against', () => client.think('analyst', systemFor('analyst', mine), `${brief}\n${findingsText(run)}${extra}`));
        run.report = finishReport(run, raw);
      }
      if (!run.audit) {
        const audit = await step(run, 'skeptic', 'Checking the draft against its sources', () => client.think('skeptic', systemFor('skeptic', mine), `${brief}\n${findingsText(run)}\n${itemsText(run.report)}`));
        run.audit = { ...audit, flags: audit.flags.filter((f) => itemById(run, f.item_id)) };
      }
      if (run.brief.formatText && !run.result) run.result = await write(run, mine, { question: 'Put the checked brief into my format.', format: run.brief.formatText, text: 'Putting it in your format' });
      run.status = 'done';
    } catch (e) {
      run.status = e.name === 'AbortError' ? 'stopped' : 'paused';
      run.message = e.name === 'AbortError' ? 'You stopped this run. Finished steps are kept.' : e.message;
    }
    return finish(run);
  }

  async function finish(run) {
    run.active = [];
    run.updatedAt = now().toISOString();
    await save(run);
    onUpdate(run);
    return run;
  }

  async function coach(run, answers = []) {
    const mine = activeRules(rules, run.brief);
    const told = answers.length ? `\n<answers>\n${answers.map((a) => `Q: ${a.question}\nA: ${a.answer || '(no answer)'}`).join('\n')}\n</answers>` : '';
    const out = await step(run, 'coach', 'Learning from your ratings', () => client.think('coach', systemFor('coach', []), `${briefText(run.brief, today())}\n<ratings>\n${feedbackText(run)}\n</ratings>\n<existing_rules>\n${mine.map((r) => r.text).join('\n') || 'none'}\n</existing_rules>${told}`));
    run.coaching = { ...out, questions: answers.length ? [] : out.questions.slice(0, 2), answers };
    await save(run);
    return run.coaching;
  }

  // Keep the old version, then rerun only what the feedback affects.
  function revise(run) {
    const told = (run.coaching?.answers || []).map((a) => `${a.question} ${a.answer}`).join('\n');
    run.history.push(clone({ version: run.version, report: run.report, result: run.result, audit: run.audit, feedback: run.feedback, date: run.updatedAt }));
    run.revise = `${feedbackText(run)}\n${told}`;
    addTasks(run, (run.coaching?.follow_ups || []).slice(0, 2), 'feedback');
    run.version++;
    Object.assign(run, { report: null, result: null, audit: null, feedback: {}, coaching: null });
    return execute(run);
  }

  return { execute, coach, revise, ask };
}

export function toRule(proposal, run, now = new Date()) {
  const domain = (proposal.domain || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
  return {
    id: crypto.randomUUID(), text: proposal.text.trim(), agent: proposal.agent, scope: proposal.scope,
    scopeValue: proposal.scope === 'type' ? run.brief.type : proposal.scope === 'subject' ? subjectOf(run.brief).toLowerCase() : '',
    kind: proposal.kind === 'block_site' && /^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain) ? 'block_site' : 'instruction',
    domain, reason: proposal.reason, enabled: true, createdAt: now.toISOString(), from: subjectOf(run.brief), demo: !!run.demo,
  };
}
