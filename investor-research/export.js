// Turns a report into Markdown, CSV and Excel files.
import { subjectOf, TYPES } from './agents.js';
import { age, localDay } from './engine.js';
import { figure, workbook } from './xlsx.js';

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

const ids = (x) => (x.finding_ids || []).join(', ');
const note = (x) => (x.unsourced ? 'No source given' : x.odd?.length ? `Worked out by the agent, check: ${x.odd.join(', ')}` : '');

// Rows for an answer written in the investor's own layout.
function answerRows(a) {
  const line = (text, x) => [text, x.finding_ids?.length ? ids(x) : '', note(x)];
  return [{ bold: [a.answer] }, line('', { finding_ids: a.answer_finding_ids, odd: a.odd, unsourced: a.unsourced }), ...a.blocks.flatMap((b) => {
    if (b.type === 'heading') return [[], { bold: [b.text] }];
    if (b.type === 'paragraph') return [line(b.text, b)];
    if (b.type === 'bullets') return b.items.map((i) => line(i.text, i));
    return [[], ...(b.text ? [{ bold: [b.text] }] : []), { header: [...b.columns, 'Facts', 'Check'] }, ...b.rows.map((x) => [...x.cells.map((c, i) => (i ? figure(c) : c)), ids(x), note(x)])];
  }), ...(a.caveats.length ? [[], { bold: ['Keep in mind'] }, ...a.caveats.map((c) => [c])] : [])];
}
const answerSheet = (name, rows) => {
  const columns = Math.max(3, ...rows.map((r) => (r.header || r.bold || r).length));
  return { name, widths: [70, ...Array(columns - 1).fill(20)], rows };
};

// The label is short where the first column is narrow, so it does not stretch the row.
const sample = (run, width) => (run.demo ? [{ bold: [width < 40 ? 'SAMPLE' : 'SAMPLE: the companies and every fact here are made up.'] }] : []);
// Every sheet of a sample says so at the top. A table sheet keeps its header row on screen.
function finish(run, sheets) {
  return workbook(sheets.map((s) => {
    const top = sample(run, s.widths[0]);
    const rows = [...top, ...s.rows];
    const header = s.rows[0]?.header ? top.length + 1 : 0;
    return { ...s, rows, freeze: header, filter: s.sortable && rows.length > header ? `A${header}:${String.fromCharCode(64 + s.widths.length)}${rows.length}` : '' };
  }));
}
const tableSheet = (name, header, widths, rows, sortable = false) => ({ name, widths, rows: [{ header }, ...rows], sortable });

// One table from the screen.
export const tableXlsx = (run, columns, rows) => finish(run, [tableSheet('Table', columns, columns.map((_, i) => (i ? 18 : 34)), rows.map((r) => r.map((c, i) => (i ? figure(c) : c))))]);

// The whole report: one sheet for each part, and the facts behind it with working links.
export function toXlsx(run) {
  const r = run.report;
  const flags = (i) => (run.audit?.flags || []).filter((f) => f.item_id === i.id).map((f) => `${f.severity}: ${f.problem}`).join('\n');
  const summary = [
    { bold: [r ? `${subjectOf(run.brief)}: decision brief` : run.result.title] },
    [r ? `${TYPES[run.brief.type].label}. Version ${run.version}. Updated ${localDay(new Date(run.updatedAt))}.` : `Quick answer, not checked by the Skeptic. Updated ${localDay(new Date(run.updatedAt))}.`],
    [],
    ...(run.brief.question ? [{ bold: ['Question'] }, [run.brief.question]] : []),
    ...(run.brief.decision ? [{ bold: ['Decision'] }, [run.brief.decision]] : []),
    ...(r ? [{ bold: ['Headline'] }, [r.headline], { bold: ['Summary'] }, [`${r.summary}${cite(r.summary_finding_ids)}`], { bold: [`Confidence: ${r.confidence}`] }, [r.confidence_reason]] : []),
    [],
    ['Research aid, not investment advice. AI agents can misread sources, so open the source before relying on a figure.'],
  ];
  const sheets = [{ name: 'Summary', widths: [100], rows: summary }];
  if (run.result) sheets.push(answerSheet(r ? 'In your format' : 'Answer', answerRows(run.result)));
  (run.answers || []).forEach((a, i) => sheets.push(answerSheet(`Follow-up ${i + 1}`, [['You asked:'], [a.question], [], ...answerRows(a.result)])));
  if (r) {
    if (r.metrics.length) sheets.push(tableSheet('Key figures', ['Figure', 'Value', 'As of', 'Facts'], [44, 20, 14, 16], r.metrics.map((m) => [m.name, figure(m.value), m.as_of, ids(m)])));
    const cases = [['For', r.bull], ['Against', r.bear], ['Red flag', r.red_flags]].flatMap(([side, list]) => list.map((i) => [side, i.title, i.detail, i.strength || '', ids(i), flags(i)]));
    if (cases.length) sheets.push(tableSheet('For and against', ['Side', 'Point', 'Detail', 'Evidence', 'Facts', 'Skeptic'], [12, 34, 70, 12, 14, 40], cases, true));
    if (r.history?.length) sheets.push(tableSheet('History', ['Figure', 'Unit', 'Period', 'Value', 'Facts', 'Reading', 'Skeptic'], [34, 16, 12, 18, 14, 60, 40], r.history.flatMap((s) => s.points.map((p, i) => [s.title, s.unit || '', p.period, figure(p.value), ids(p), i ? '' : s.reading, i ? '' : flags(s)])), true));
    if (r.comparison?.length) {
      const n = r.options.length;
      const table = tableSheet('Comparison', ['Measure', ...r.options, ...r.options.map((o) => `As of: ${o}`), 'Facts', 'Reading', 'Skeptic'], [34, ...Array(n).fill(20), ...Array(n).fill(16), 18, 60, 40],
        r.comparison.map((x) => [x.title, ...x.cells.map((c) => (c.value ? figure(c.value) : 'Not found')), ...x.cells.map((c) => (c.value ? c.as_of || 'no date' : '')), x.cells.flatMap((c) => c.finding_ids).join(', '), x.reading, flags(x)]));
      if (r.relative_view) table.rows.push([], { bold: ['Overall'] }, [`${r.relative_view}${cite(r.relative_finding_ids)}`]);
      sheets.push(table);
    }
    const other = [['Happened before', r.precedents], ['Would change the view', r.would_change], ['Check before committing', r.checklist], ['Still unknown', r.unknowns]]
      .flatMap(([part, list]) => (list || []).map((i) => [part, i.title, i.detail, ids(i), flags(i)]));
    if (other.length) sheets.push(tableSheet('Next checks', ['Part', 'Item', 'Detail', 'Facts', 'Skeptic'], [24, 34, 70, 14, 40], other, true));
    if (r.commentary?.length) sheets.push(tableSheet('Your notes', ['Your note', 'Verdict', 'Detail', 'Facts'], [50, 16, 70, 14], r.commentary.map((c) => [run.notesUsed.find((n) => n.id === c.note_id)?.text || '', c.verdict, c.detail, ids(c)])));
  }
  sheets.push(tableSheet('Sources', ['ID', 'About', 'Fact', 'Value', 'As of', 'Age', 'Effect on case', 'Source type', 'Source', 'Link'], [7, 18, 60, 16, 12, 9, 14, 14, 30, 45],
    run.findings.map((f) => [f.id, f.about || '', f.claim, figure(f.value), f.as_of, age(f.as_of), f.effect, f.source_type, f.source_title, { v: f.source_url, link: f.source_url }]), true));
  return finish(run, sheets);
}
