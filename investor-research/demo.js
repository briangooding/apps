// A stand-in for Claude, so anyone can try the whole app with no key and no cost.
// The company, figures and links are invented and labeled as a sample everywhere they appear.
import { cleanUrl } from './claude.js';

export const DEMO_BRIEF = {
  type: 'public', company: 'Harborline Pumps (made-up)', ticker: '', industry: 'Industrial water pumps', geography: 'United States',
  decision: 'Whether to look seriously at a long-term holding', horizon: '3 to 5 years', depth: 'standard', lookback: '5', compare: 'Tidewell Flow (made-up)\nBrackett Valve (made-up)',
  data: ['Financials', 'Competitors', 'Debt and cash', 'Regulation and lawsuits'], questions: 'How much of revenue is repeat service work?',
};
export const DEMO_QUICK = { mode: 'quick', type: 'public', question: 'How do these three compare on growth, profit and debt, and is Harborline high or low against its own past?', compare: 'Harborline Pumps (made-up)\nTidewell Flow (made-up)\nBrackett Valve (made-up)', lookback: '5', formatText: 'One comparison table, then a trend, then short bullets.', formatName: 'Comparison table' };
const u = (p) => `https://example.com/sample/${p}`;
const f = (claim, value, as_of, path, title, type, effect) => ({ about: path.startsWith('tidewell') ? 'Tidewell Flow (made-up)' : path.startsWith('brackett') ? 'Brackett Valve (made-up)' : 'Harborline Pumps (made-up)', claim, value, as_of, source_url: u(path), source_title: `Sample: ${title}`, source_type: type, effect, use: Number(as_of.slice(0, 4)) < 2026 && path.startsWith('past') ? 'history' : 'current' });
const T = (title, why, q, where) => ({ title, why, questions: q, where_to_look: where });

const past = (what, unit, values, path) => values.map((v, i) => f(`${what} in fiscal ${2021 + i}`, unit(v), `${2021 + i}-06`, `past-${path}-${2021 + i}`, `annual report ${2021 + i}`, 'filing', 'neutral'));
const HISTORY = [...past('Revenue', (v) => `$${v} million`, [318, 329, 351, 367, 381], 'revenue'), ...past('Operating margin', (v) => `${v}%`, [14.1, 13.8, 13.4, 13.2, 13.0], 'margin'),
  f('In 2016 a seal recall at the same company cost two years of profit growth before margins recovered', '', '2018', 'past-recall', 'trade magazine', 'news', 'hurts')];
const peer = (name, slug, growth, margin, debt) => [f(`${name}: annual revenue growth`, growth, '2026-06', `${slug}-growth`, `${name} annual report`, 'filing', 'neutral'), f(`${name}: operating margin`, margin, '2026-06', `${slug}-margin`, `${name} annual report`, 'filing', 'neutral'), f(`${name}: net debt to cash earnings`, debt, slug === 'brackett' ? '2024-12' : '2026-06', `${slug}-debt`, `${name} annual report`, 'filing', 'neutral')];
const PEERS = { tidewell: peer('Tidewell Flow', 'tidewell', '5%', '14.6%', '1.4x'), brackett: peer('Brackett Valve', 'brackett', '11%', '9.8%', '3.6x') };

const RESULTS = {
  'Five-year history': HISTORY,
  'Other options': [...PEERS.tidewell, ...PEERS.brackett],
  'Tidewell Flow (made-up)': PEERS.tidewell,
  'Brackett Valve (made-up)': PEERS.brackett,
  'Sales and profit': [
    f('Annual revenue rose 8% from the year before', '$412 million', '2026-06', 'annual-report', 'annual report', 'filing', 'helps'),
    f('Operating margin slipped from 13.0% the year before', '11.2%', '2026-06', 'annual-report-margins', 'annual report', 'filing', 'hurts'),
    f('Service contracts made up about a third of revenue', '34%', '2026-06', 'annual-report-segments', 'annual report', 'filing', 'helps')],
  'Debt and cash': [
    f('Net debt was 2.9 times yearly operating cash earnings', '2.9x', '2026-06', 'annual-report-debt', 'annual report', 'filing', 'hurts'),
    f('A term loan falls due within two years', '$140 million', '2028-03', 'loan-notice', 'loan notice', 'filing', 'hurts')],
  'Reasons not to invest': [
    f('One city utility accounts for a large share of sales', '19%', '2026-06', 'annual-report-risks', 'annual report', 'filing', 'hurts'),
    f('A warranty lawsuit over pump seals is still open', '', '2026-09', 'court-docket', 'court docket', 'government', 'hurts')],
  Competitors: [
    f('A trade survey ranked the company third by US market share', '12%', '2024-05', 'trade-survey', 'trade survey', 'research', 'neutral')],
  'Follow-up: warranty costs': [
    f('Money set aside for warranty claims more than doubled in a year', '$9.1 million', '2026-06', 'annual-report-warranty', 'annual report', 'filing', 'hurts')],
};

// '@page' stands for whichever fact came from that page. withIds() swaps in the real fact numbers.
const yearly = (path, unit, values, now, nowPath) => [...values.map((v, i) => ({ period: `${2021 + i}-06`, value: unit(v), finding_ids: [`@past-${path}-${2021 + i}`] })), { period: '2026-06', value: now, finding_ids: [nowPath] }];
const REVENUE = yearly('revenue', (v) => `$${v} million`, [318, 329, 351, 367, 381], '$412 million', '@annual-report');
const MARGIN = yearly('margin', (v) => `${v}%`, [14.1, 13.8, 13.4, 13.2, 13.0], '11.2%', '@annual-report-margins');
const OPTIONS = ['Harborline Pumps', 'Tidewell Flow', 'Brackett Valve'];
const row = (title, vals, reading) => ({ title, reading, cells: vals.map(([value, page, as_of = '2026-06'], i) => ({ option: OPTIONS[i], value, as_of, finding_ids: [page] })) });
const COMPARISON = [
  row('Revenue growth', [['8%', '@annual-report'], ['5%', '@tidewell-growth'], ['11%', '@brackett-growth']], 'Harborline sits in the middle.'),
  row('Operating margin', [['11.2%', '@annual-report-margins'], ['14.6%', '@tidewell-margin'], ['9.8%', '@brackett-margin']], 'Tidewell keeps the most profit from each sale.'),
  row('Net debt to cash earnings', [['2.9x', '@annual-report-debt'], ['1.4x', '@tidewell-debt'], ['3.6x', '@brackett-debt', '2024-12']], 'Tidewell carries the least debt. The Brackett figure is older, so treat it with care.')];

function withIds(value, text) {
  const map = {};
  for (const l of text.matchAll(/^(F\d+) \|.*example\.com\/sample\/([\w-]+)/gm)) map[`@${l[2]}`] ??= l[1];
  return JSON.parse(JSON.stringify(value).replace(/"(@[\w-]+)"/g, (_, k) => `"${map[k] || ''}"`));
}

const blank = { text: '', finding_ids: [], items: [], columns: [], rows: [] };
const ANSWER = {
  title: 'Harborline next to two rivals', answer: 'Harborline grows faster than Tidewell but earns less on each sale and owes more. Its 11.2% margin is the lowest in its own six-year record.',
  answer_finding_ids: ['@annual-report-margins', '@annual-report', '@tidewell-growth'],
  blocks: [
    { ...blank, type: 'table', text: 'Latest figures', columns: ['Measure', ...OPTIONS], rows: COMPARISON.map((r) => ({ cells: [r.title, ...r.cells.map((c) => c.value)], finding_ids: r.cells.map((c) => c.finding_ids[0]) })) },
    { ...blank, type: 'trend', text: 'Harborline operating margin', columns: ['Period', 'Operating margin'], rows: MARGIN.map((p) => ({ cells: [p.period, p.value], finding_ids: p.finding_ids })) },
    { ...blank, type: 'bullets', items: [
      { text: 'Strongest on: growth next to Tidewell, 8% against 5%.', finding_ids: ['@annual-report', '@tidewell-growth'] },
      { text: 'Weakest on: debt next to Tidewell, 2.9x against 1.4x.', finding_ids: ['@annual-report-debt', '@tidewell-debt'] },
      { text: 'Calculated: margin is 2.9 points below its 2021 level of 14.1%.', finding_ids: ['@annual-report-margins', '@past-margin-2021'] }] }],
  caveats: ['The Brackett debt figure is from December 2024, so it is older than the others.', 'Sample mode gives this same prepared answer to every question.'],
};

const REPORT = {
  headline: 'Growing sales and steady service income, set against rising debt pressure and a warranty problem that is getting bigger',
  summary: 'Revenue grew 8%, and about a third of it is service contracts, which tend to repeat. Margins fell over the same period, a $140 million loan comes due in 2028, and warranty costs more than doubled. The open question is whether the seal problem is a one-off.',
  summary_finding_ids: ['@annual-report', '@annual-report-margins', '@annual-report-segments', '@loan-notice', '@annual-report-warranty'], confidence: 'medium',
  confidence_reason: 'Most figures come from one annual report. Market share rests on a single older survey.',
  metrics: [
    { name: 'Revenue', value: '$412 million', as_of: '2026-06', finding_ids: ['@annual-report'] },
    { name: 'Operating margin', value: '11.2%', as_of: '2026-06', finding_ids: ['@annual-report-margins'] },
    { name: 'Net debt to cash earnings', value: '2.9x', as_of: '2026-06', finding_ids: ['@annual-report-debt'] },
    { name: 'Service share of revenue', value: '34%', as_of: '2026-06', finding_ids: ['@annual-report-segments'] },
    { name: 'US market share', value: '12%', as_of: '2024-05', finding_ids: ['@trade-survey'] }],
  bull: [
    { title: 'Service work softens the ups and downs', detail: 'Service contracts are 34% of revenue. Inference: installed pumps keep needing parts and repair even when new orders slow.', strength: 'moderate', finding_ids: ['@annual-report-segments'] },
    { title: 'Sales are still growing', detail: 'Revenue rose 8% to $412 million. This matters because fixed costs are spread over more sales.', strength: 'strong', finding_ids: ['@annual-report'] },
    { title: 'A top-three position', detail: 'A survey placed it third with 12% of the US market.', strength: 'weak', finding_ids: ['@trade-survey'] }],
  bear: [
    { title: 'More sales, less profit on each', detail: 'Operating margin fell from 13.0% to 11.2% while revenue grew, so growth is costing more.', strength: 'strong', finding_ids: ['@annual-report', '@annual-report-margins'] },
    { title: 'Debt limits its choices', detail: 'Net debt is 2.9 times cash earnings, and $140 million must be repaid or refinanced by March 2028.', strength: 'strong', finding_ids: ['@annual-report-debt', '@loan-notice'] },
    { title: 'One customer matters a lot', detail: 'A single city utility brings in 19% of sales. Losing that contract would hurt quickly.', strength: 'moderate', finding_ids: ['@annual-report-risks'] }],
  red_flags: [{ title: 'Warranty costs doubled while a lawsuit is open', detail: 'The company set aside $9.1 million for warranty claims, more than twice the year before, and a pump-seal lawsuit has not been settled.', finding_ids: ['@court-docket', '@annual-report-warranty'] }],
  history: [
    { title: 'Revenue', unit: '$ million', points: REVENUE, reading: 'Five straight years of growth. The latest 8% rise is faster than any earlier year here.' },
    { title: 'Operating margin', unit: '%', points: MARGIN, reading: 'Margin has slipped every year, and the latest drop is by far the largest. Today is the low point of this record.' }],
  precedents: [{ title: 'The 2016 seal recall', detail: 'A similar seal problem held back profit growth for two years before margins recovered. The company carries more debt now, so it has less room to wait.', finding_ids: ['@past-recall', '@annual-report-debt'] }],
  options: OPTIONS, comparison: COMPARISON,
  relative_view: 'Harborline sits between its two rivals on all three measures. Tidewell looks stronger on profit and debt, and Brackett looks stronger only on growth.',
  relative_finding_ids: ['@annual-report-margins', '@tidewell-margin', '@brackett-growth'],
  commentary: [],
  unknowns: [{ title: 'When does the city utility contract end?', detail: 'No source gave an end date. Ask investor relations, or search the city council records.' }],
  would_change: [
    { title: 'The loan is refinanced early', detail: 'This would ease the main debt worry.' },
    { title: 'Warranty costs rise again next year', detail: 'This would suggest a design fault rather than a one-off.' }],
  checklist: [
    { title: 'Read the warranty note in the latest annual report', detail: 'It shows whether claims come from one product or many.' },
    { title: 'Find the terms of the 2028 loan', detail: 'The terms show how far profits can fall before lenders step in.' },
    { title: 'Confirm the end date of the utility contract', detail: 'It covers 19% of sales.' }],
};

export function demoClient({ delay = 700 } = {}) {
  const pause = () => new Promise((r) => setTimeout(r, delay));
  let revised = false;
  return {
    async think(agent, system, text) {
      await pause();
      if (agent === 'planner') {
        return { areas: [
          T('Sales and profit', 'Shows whether the business is growing and earning', ['How have revenue and margins changed?', 'How much revenue repeats?'], 'Annual report'),
          T('Debt and cash', 'Debt decides how much trouble the company can survive', ['How much does it owe, and when is it due?'], 'Annual report, loan notices'),
          T('Reasons not to invest', 'Looks for problems on purpose', ['Who are the biggest customers?', 'Are there open lawsuits?'], 'Court records, risk section'),
          T('Competitors', 'Shows how strong its position is', ['What is its market share?'], 'Trade surveys'),
          T('Five-year history', 'Shows whether today is normal for this company', ['What were revenue and margin in each year?', 'Has this kind of problem happened before?'], 'Past annual reports'),
          T('Other options', 'Shows how it looks next to the alternatives', ['What are the same figures for each rival?'], 'Rival annual reports')] };
      }
      if (agent === 'gapfinder') return { contradictions: [], follow_ups: [T('Follow-up: warranty costs', 'A lawsuit is open but its cost is unknown', ['How much is set aside for warranty claims?'], 'Annual report notes')] };
      if (agent === 'analyst') { revised = text.includes('<investor_feedback>'); 
        const notes = [...text.matchAll(/^(\S+) \| \d{4}-\d\d-\d\d \| about .*$/gm)].map((m) => ({ note_id: m[1], verdict: 'not settled', detail: 'Sample mode cannot weigh your note. A real run checks it against the evidence.', finding_ids: [] }));
        return withIds({ ...REPORT, commentary: notes, headline: revised ? `${REPORT.headline} (revised after your feedback)` : REPORT.headline }, text);
      }
      if (agent === 'writer') return withIds(ANSWER, text);
      if (agent === 'skeptic') {
        const v = /v(\d+)-bull-3/.exec(text)?.[1] || 1;
        return { balance: 'Both sides got similar space. The case against rests on stronger sources.', flags: [
          { item_id: `v${v}-bull-3`, problem: 'This rests on one survey from May 2024. Treat the 12% as out of date until a newer source confirms it.', severity: 'serious' }] };
      }
      // Coach: a simple imitation that reacts to the reasons that were ticked.
      const rules = []; const questions = []; const declined = []; const follow_ups = [];
      const add = (text2, a, reason, scope = 'type') => rules.push({ text: text2, agent: a, scope, kind: 'instruction', domain: '', reason });
      if (/Weak source|Wrong or outdated/.test(text)) {
        add('Use market data from the last 12 months, and back it with a second independent source.', 'collector', 'You marked an item as weak or outdated.');
        follow_ups.push(T('Competitors', 'You questioned a source', ['Is there a newer market share figure?'], 'Trade surveys'));
      }
      if (/Too vague/.test(text)) add('Put a number or a named example in every point.', 'analyst', 'You marked an item as too vague.', 'all');
      if (/rated up/.test(text)) add('Keep explaining in one sentence why each point matters to the decision.', 'analyst', 'You rated points with a clear reason as helpful.', 'all');
      if (/I disagree/.test(text)) declined.push({ feedback: 'You disagreed with a point', reason: 'The point stays, because removing risks you disagree with would make the report less honest.' });
      if (/I disagree/.test(text) && !text.includes('<answers>')) questions.push({ question: 'What evidence would settle the point you disagreed with?', why: 'It tells the collectors what to look for next time.' });
      else if (/rated down \| no reason given/.test(text) && !text.includes('<answers>')) questions.push({ question: 'What would have made the item you rated down more useful?', why: 'A thumbs-down with no detail could mean several different things.' });
      return { questions, rules, follow_ups, declined };
    },
    async collect(system, text) {
      await pause();
      const title = /Title: (.*)/.exec(text)[1];
      const findings = title === DEMO_BRIEF.company ? [...RESULTS['Sales and profit'], ...RESULTS['Debt and cash'], ...HISTORY] : RESULTS[title] || [];
      return { findings, notFound: title.startsWith('Reasons') ? ['End date of the largest customer contract'] : [], seen: new Set(findings.map((x) => cleanUrl(x.source_url))), queries: 2 };
    },
  };
}
