// A stand-in for Claude, so anyone can try the whole app with no key and no cost.
// The company, figures and links are invented and labeled as a sample everywhere they appear.
import { cleanUrl } from './claude.js';

export const DEMO_BRIEF = {
  type: 'public', company: 'Harborline Pumps (made-up)', ticker: '', industry: 'Industrial water pumps', geography: 'United States',
  decision: 'Whether to look seriously at a long-term holding', horizon: '3 to 5 years', depth: 'standard',
  data: ['Financials', 'Competitors', 'Debt and cash', 'Regulation and lawsuits'], questions: 'How much of revenue is repeat service work?',
};
const u = (p) => `https://example.com/sample/${p}`;
const f = (claim, value, as_of, path, title, type, effect) => ({ claim, value, as_of, source_url: u(path), source_title: `Sample: ${title}`, source_type: type, effect });
const T = (title, why, q, where) => ({ title, why, questions: q, where_to_look: where });

const RESULTS = {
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

const REPORT = {
  headline: 'Growing sales and steady service income, set against rising debt pressure and a warranty problem that is getting bigger',
  summary: 'Revenue grew 8%, and about a third of it is service contracts, which tend to repeat. Margins fell over the same period, a $140 million loan comes due in 2028, and warranty costs more than doubled. The open question is whether the seal problem is a one-off.',
  summary_finding_ids: ['F1', 'F2', 'F3', 'F5', 'F9'], confidence: 'medium',
  confidence_reason: 'Most figures come from one annual report. Market share rests on a single older survey.',
  metrics: [
    { name: 'Revenue', value: '$412 million', as_of: '2026-06', finding_ids: ['F1'] },
    { name: 'Operating margin', value: '11.2%', as_of: '2026-06', finding_ids: ['F2'] },
    { name: 'Net debt to cash earnings', value: '2.9x', as_of: '2026-06', finding_ids: ['F4'] },
    { name: 'Service share of revenue', value: '34%', as_of: '2026-06', finding_ids: ['F3'] },
    { name: 'US market share', value: '12%', as_of: '2024-05', finding_ids: ['F8'] }],
  bull: [
    { title: 'Service work softens the ups and downs', detail: 'Service contracts are 34% of revenue. Inference: installed pumps keep needing parts and repair even when new orders slow.', strength: 'moderate', finding_ids: ['F3'] },
    { title: 'Sales are still growing', detail: 'Revenue rose 8% to $412 million. This matters because fixed costs are spread over more sales.', strength: 'strong', finding_ids: ['F1'] },
    { title: 'A top-three position', detail: 'A survey placed it third with 12% of the US market.', strength: 'weak', finding_ids: ['F8'] }],
  bear: [
    { title: 'More sales, less profit on each', detail: 'Operating margin fell from 13.0% to 11.2% while revenue grew, so growth is costing more.', strength: 'strong', finding_ids: ['F1', 'F2'] },
    { title: 'Debt limits its choices', detail: 'Net debt is 2.9 times cash earnings, and $140 million must be repaid or refinanced by March 2028.', strength: 'strong', finding_ids: ['F4', 'F5'] },
    { title: 'One customer matters a lot', detail: 'A single city utility brings in 19% of sales. Losing that contract would hurt quickly.', strength: 'moderate', finding_ids: ['F6'] }],
  red_flags: [{ title: 'Warranty costs doubled while a lawsuit is open', detail: 'The company set aside $9.1 million for warranty claims, more than twice the year before, and a pump-seal lawsuit has not been settled.', finding_ids: ['F7', 'F9'] }],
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
          T('Competitors', 'Shows how strong its position is', ['What is its market share?'], 'Trade surveys')] };
      }
      if (agent === 'gapfinder') return { contradictions: [], follow_ups: [T('Follow-up: warranty costs', 'A lawsuit is open but its cost is unknown', ['How much is set aside for warranty claims?'], 'Annual report notes')] };
      if (agent === 'analyst') { revised = text.includes('<investor_feedback>'); return structuredClone(revised ? { ...REPORT, headline: `${REPORT.headline} (revised after your feedback)` } : REPORT); }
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
      const findings = RESULTS[title] || [];
      return { findings, notFound: title.startsWith('Reasons') ? ['End date of the largest customer contract'] : [], seen: new Set(findings.map((x) => cleanUrl(x.source_url))), queries: 2 };
    },
  };
}
