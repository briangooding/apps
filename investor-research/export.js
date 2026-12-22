// Turns a report into Markdown, and its evidence into a spreadsheet file.
import { subjectOf, TYPES } from './agents.js';
import { age, localDay } from './engine.js';

const flat = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const cell = (s) => flat(s).replace(/\|/g, '\\|');

export function toMarkdown(run) {
  const r = run.report;
  const cite = (ids) => (ids?.length ? ` [${ids.join(', ')}]` : '');
  const flags = Object.groupBy ? Object.groupBy(run.audit?.flags || [], (f) => f.item_id) : (run.audit?.flags || []).reduce((a, f) => ({ ...a, [f.item_id]: [...(a[f.item_id] || []), f] }), {});
  const warn = (i) => (flags[i.id] || []).map((f) => `\n   Skeptic (${f.severity}): ${flat(f.problem)}`).join('');
  const items = (title, list) => (list.length ? `## ${title}\n\n${list.map((i, n) => `${n + 1}. **${flat(i.title)}**${i.strength ? ` (${i.strength} evidence)` : ''}: ${flat(i.detail)}${cite(i.finding_ids)}${warn(i)}`).join('\n\n')}\n\n` : '');
  return `# ${subjectOf(run.brief)}: decision brief\n\n${run.demo ? '**SAMPLE: the company and every fact here are made up.**\n\n' : ''}`
    + `${TYPES[run.brief.type].label}. Version ${run.version}. Updated ${localDay(new Date(run.updatedAt))}.\n\n**${flat(r.headline)}**\n\n${flat(r.summary)}${cite(r.summary_finding_ids)}\n\nConfidence: ${r.confidence}. ${flat(r.confidence_reason)}\n\n`
    + (r.metrics.length ? `## Key figures\n\n| Figure | Value | As of | Source |\n|---|---|---|---|\n${r.metrics.map((m) => `| ${cell(m.name)} | ${cell(m.value)} | ${cell(m.as_of)} | ${m.finding_ids.join(', ')} |`).join('\n')}\n\n` : '')
    + items('Case for', r.bull) + items('Case against', r.bear) + items('Red flags', r.red_flags) + items('What would change the view', r.would_change)
    + items('Check before committing money', r.checklist) + items('Still unknown', r.unknowns)
    + `## Sources\n\n${run.findings.map((f) => `- ${f.id}: ${flat(f.claim)} (${f.as_of || 'undated'}). ${flat(f.source_title)}: <${f.source_url}>`).join('\n\n')}\n\n`
    + 'Research aid, not investment advice. AI agents can misread sources, so open the source before relying on a figure.\n';
}

export function toCsv(run) {
  // A leading apostrophe stops a spreadsheet from running web text as a formula.
  const q = (s) => { const v = flat(s); return `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`; };
  const rows = run.findings.map((f) => [f.id, f.claim, f.value, f.as_of, age(f.as_of), f.effect, f.source_type, f.source_title, f.source_url]);
  return '\ufeff' + [['ID', 'Fact', 'Value', 'As of', 'Age', 'Effect on case', 'Source type', 'Source', 'Link'], ...rows].map((r) => r.map(q).join(',')).join('\r\n');
}
