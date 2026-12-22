// Turns a report into Markdown, and its evidence into a spreadsheet file.
import { subjectOf, TYPES } from './agents.js';
import { age, localDay } from './engine.js';

const flat = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const cell = (s) => flat(s).replace(/\|/g, '\\|');

const cite = (ids) => (ids?.length ? ` [${ids.join(', ')}]` : '');
const table = (columns, rows) => `| ${columns.map(cell).join(' | ')} |\n|${columns.map(() => '---|').join('')}\n${rows.map((r) => `| ${r.map(cell).join(' | ')} |`).join('\n')}\n\n`;
const check = (x) => (x.unsourced ? ' (No source given)' : x.odd?.length ? ` (Worked out by the agent, check: ${x.odd.join(', ')})` : '');

function answerText(a) {
  return `**${flat(a.answer)}**${cite(a.answer_finding_ids)}${check(a)}\n\n${a.blocks.map((b) => {
    if (b.type === 'heading') return `### ${flat(b.text)}\n\n`;
    if (b.type === 'paragraph') return `${flat(b.text)}${cite(b.finding_ids)}${check(b)}\n\n`;
    if (b.type === 'bullets') return `${b.items.map((i) => `- ${flat(i.text)}${cite(i.finding_ids)}${check(i)}`).join('\n\n')}\n\n`;
    return `${b.text ? `### ${flat(b.text)}\n\n` : ''}${table([...b.columns, 'Facts'], b.rows.map((x) => [...x.cells, `${x.finding_ids.join(', ')}${check(x)}`]))}`;
  }).join('')}${a.caveats.length ? `Keep in mind:\n\n${a.caveats.map((c) => `- ${flat(c)}`).join('\n\n')}\n\n` : ''}`;
}
const sources = (run) => `## Sources\n\n${run.findings.map((f) => `- ${f.id}: ${flat(f.claim)}${f.value ? `: ${flat(f.value)}` : ''} (${f.as_of || 'undated'}). ${flat(f.source_title)}: <${f.source_url}>`).join('\n\n')}\n\nResearch aid, not investment advice. AI agents can misread sources, so open the source before relying on a figure.\n`;
const followUps = (run) => (run.answers || []).map((a) => `## ${flat(a.question)}\n\n${answerText(a.result)}`).join('');
const SAMPLE = '**SAMPLE: the companies and every fact here are made up.**\n\n';

export function toMarkdown(run) {
  if (!run.report) return `# ${flat(run.result.title)}\n\n${run.demo ? SAMPLE : ''}Question: ${flat(run.brief.question)}\n\nQuick answer, not checked by the Skeptic. Updated ${localDay(new Date(run.updatedAt))}.\n\n${answerText(run.result)}${followUps(run)}${sources(run)}`;
  const r = run.report;
  const flags = Object.groupBy ? Object.groupBy(run.audit?.flags || [], (f) => f.item_id) : (run.audit?.flags || []).reduce((a, f) => ({ ...a, [f.item_id]: [...(a[f.item_id] || []), f] }), {});
  const warn = (i) => (flags[i.id] || []).map((f) => `\n   Skeptic (${f.severity}): ${flat(f.problem)}`).join('');
  const items = (title, list) => (list.length ? `## ${title}\n\n${list.map((i, n) => `${n + 1}. **${flat(i.title)}**${i.strength ? ` (${i.strength} evidence)` : ''}: ${flat(i.detail)}${cite(i.finding_ids)}${warn(i)}`).join('\n\n')}\n\n` : '');
  return `# ${subjectOf(run.brief)}: decision brief\n\n${run.demo ? SAMPLE : ''}`
    + `${TYPES[run.brief.type].label}. Version ${run.version}. Updated ${localDay(new Date(run.updatedAt))}.\n\n**${flat(r.headline)}**\n\n${flat(r.summary)}${cite(r.summary_finding_ids)}\n\nConfidence: ${r.confidence}. ${flat(r.confidence_reason)}\n\n`
    + (run.result ? `## In your format\n\n${answerText(run.result)}` : '')
    + (r.metrics.length ? `## Key figures\n\n| Figure | Value | As of | Source |\n|---|---|---|---|\n${r.metrics.map((m) => `| ${cell(m.name)} | ${cell(m.value)} | ${cell(m.as_of)} | ${m.finding_ids.join(', ')} |`).join('\n')}\n\n` : '')
    + items('Case for', r.bull) + items('Case against', r.bear) + items('Red flags', r.red_flags)
    + (r.history?.length ? `## Then and now\n\n${r.history.map((s) => `### ${flat(s.title)}\n\n${table(['Period', 'Value', 'Facts'], s.points.map((p) => [p.period, p.value, p.finding_ids.join(', ')]))}${flat(s.reading)}\n\n`).join('')}` : '')
    + items('Has this happened before?', r.precedents || [])
    + (r.comparison?.length ? `## Next to the alternatives\n\n${flat(r.relative_view)}${cite(r.relative_finding_ids)}\n\n${table(['Measure', ...r.options, 'Reading'], r.comparison.map((x) => [x.title, ...x.cells.map((c) => (c.value ? `${c.value} (${c.as_of || 'no date'}) [${c.finding_ids.join(', ')}]` : 'Not found')), x.reading]))}` : '')
    + (r.commentary?.length ? `## Your past notes, checked\n\n${r.commentary.map((c) => `- ${flat(run.notesUsed.find((n) => n.id === c.note_id)?.text)} (${c.verdict}): ${flat(c.detail)}${cite(c.finding_ids)}`).join('\n\n')}\n\n` : '')
    + items('What would change the view', r.would_change)
    + items('Check before committing money', r.checklist) + items('Still unknown', r.unknowns)
    + followUps(run) + sources(run);
}

// A leading apostrophe stops a spreadsheet from running web text as a formula. Plain negative numbers are safe.
const q = (s) => { const v = flat(s); return `"${(/^[=+\-@]/.test(v) && !/^-[\d.,]+%?$/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`; };
export const tableCsv = (columns, rows) => '\ufeff' + [columns, ...rows].map((r) => r.map(q).join(',')).join('\r\n');

export function toCsv(run) {
  const rows = run.findings.map((f) => [f.id, f.about, f.claim, f.value, f.as_of, age(f.as_of), f.effect, f.source_type, f.source_title, f.source_url]);
  return tableCsv(['ID', 'About', 'Fact', 'Value', 'As of', 'Age', 'Effect on case', 'Source type', 'Source', 'Link'], rows);
}
