// The pipeline: plan, collect, find gaps, collect again, analyze, check.
// Each finished step is saved in the run, so a run that stops can continue without paying twice.
import { DEPTHS, activeRules, blockedSites, briefText, systemFor, subjectOf } from './agents.js';
import { cleanUrl } from './claude.js';

export class LimitReached extends Error {}

const clone = (x) => structuredClone(x);
export const SECTIONS = ['metrics', 'bull', 'bear', 'red_flags', 'unknowns', 'would_change', 'checklist'];
const NEEDS_SOURCE = new Set(['metrics', 'bull', 'bear', 'red_flags']);

export function newRun(brief, { id = crypto.randomUUID(), now = new Date(), demo = false, limit = 3 } = {}) {
  return { id, demo, limit, brief, createdAt: now.toISOString(), updatedAt: now.toISOString(), status: 'ready', version: 1, cost: 0, searches: 0, tasks: null, findings: [], contradictions: [], notFound: [], dropped: 0, gapsDone: false, report: null, audit: null, feedback: {}, rulesUsed: [], history: [], revise: null };
}

export const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Older than 12 months? Unknown dates count as undated, not old.
export function age(asOf, now = new Date()) {
  const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/.exec(asOf || '');
  if (!m) return 'undated';
  const end = new Date(+m[1], m[2] ? +m[2] - (m[3] ? 1 : 0) : 12, m[3] ? +m[3] : 0);
  return (now - end) / 864e5 > 365 ? 'old' : 'current';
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

const findingsText = (run) => `<findings>\n${run.findings.map((f) => `${f.id} | ${f.claim}${f.value ? ` | value: ${f.value}` : ''} | as of: ${f.as_of || 'unknown'} | ${f.source_type} | ${f.source_title} | ${f.source_url} | ${f.effect}`).join('\n')}\n</findings>`
  + (run.contradictions.length ? `\n<contradictions>\n${run.contradictions.map((c) => `${c.text} (${c.finding_ids.join(', ')})`).join('\n')}\n</contradictions>` : '')
  + (run.notFound.length ? `\n<not_found>\n${run.notFound.join('\n')}\n</not_found>` : '');

// Give every item an ID, and remove any sourced item whose findings do not exist.
export function finishReport(run, raw) {
  const real = new Set(run.findings.map((f) => f.id));
  const report = clone(raw);
  report.removed = 0;
  report.summary_finding_ids = report.summary_finding_ids.filter((x) => real.has(x));
  for (const s of SECTIONS) {
    report[s] = report[s].map((item) => ({ ...item, ...(item.finding_ids ? { finding_ids: item.finding_ids.filter((x) => real.has(x)) } : {}) }))
      .filter((item) => { const ok = !NEEDS_SOURCE.has(s) || item.finding_ids.length > 0; if (!ok) report.removed++; return ok; })
      .map((item, i) => ({ id: `v${run.version}-${s}-${i + 1}`, ...item }));
  }
  return report;
}

const itemsText = (r) => `<brief_draft>\nSummary: ${r.summary} (${r.summary_finding_ids.join(', ')})\n${SECTIONS.map((s) => r[s].map((i) => `${i.id} | ${i.name || i.title}: ${i.value || i.detail}${i.finding_ids ? ` | cites ${i.finding_ids.join(', ')}` : ''}`).join('\n')).join('\n')}\n</brief_draft>`;

export function itemById(run, id) {
  if (run.report) for (const s of SECTIONS) { const x = run.report[s].find((i) => i.id === id); if (x) return { section: s, ...x }; }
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

export function createEngine({ client, rules, save = async () => {}, onUpdate = () => {}, now = () => new Date() }) {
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

  async function collectAll(run, mine) {
    const queue = run.tasks.filter((t) => t.status !== 'done');
    let fatal = null;
    // Two at a time: faster than one, and gentle on accounts with low rate limits.
    const worker = async () => {
      while (queue.length && !fatal) {
        const t = queue.shift();
        try {
          await step(run, 'collector', t.title, async () => {
            const result = await client.collect(
              systemFor('collector', mine),
              `${briefText(run.brief, today())}\n<area>\nTitle: ${t.title}\nWhy: ${t.why}\nQuestions:\n${t.questions.map((q) => `- ${q}`).join('\n')}\nLook first at: ${t.where_to_look}\n</area>\nYou may run up to ${DEPTHS[run.brief.depth].searches} searches.`,
              { searches: DEPTHS[run.brief.depth].searches, blocked: blockedSites(mine) },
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

  async function execute(run) {
    const mine = activeRules(rules, run.brief);
    const depth = DEPTHS[run.brief.depth];
    const brief = briefText(run.brief, today());
    run.rulesUsed = mine.map((r) => r.text);
    run.status = 'running';
    run.message = '';
    run.active = [];
    try {
      if (!run.tasks) {
        const plan = await step(run, 'planner', 'Choosing what to research', () => client.think('planner', systemFor('planner', mine), `${brief}\nLimit: ${depth.areas} areas.`));
        addTasks(run, plan.areas.slice(0, depth.areas), 'plan');
      }
      await collectAll(run, mine);
      if (!run.findings.length) throw new Error('The collectors found no facts with a usable source. Try a more specific company, industry or place name.');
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
      run.status = 'done';
    } catch (e) {
      run.status = e.name === 'AbortError' ? 'stopped' : 'paused';
      run.message = e.name === 'AbortError' ? 'You stopped this run. Finished steps are kept.' : e.message;
    }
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
    run.history.push(clone({ version: run.version, report: run.report, audit: run.audit, feedback: run.feedback, date: run.updatedAt }));
    run.revise = `${feedbackText(run)}\n${told}`;
    addTasks(run, (run.coaching?.follow_ups || []).slice(0, 2), 'feedback');
    run.version++;
    Object.assign(run, { report: null, audit: null, feedback: {}, coaching: null });
    return execute(run);
  }

  return { execute, coach, revise };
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
