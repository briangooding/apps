// Talks to the Claude API straight from the browser. No server sits in between.
// Responses are streamed because phones drop a connection that stays silent for about a minute.
import { AGENTS, SUBMIT_FINDINGS } from './agents.js';

export const MODELS = {
  'claude-sonnet-5-6': { label: 'Sonnet 5.6 (lower cost)', in: 2, out: 10 },
  'claude-opus-5-6': { label: 'Opus 5.6 (deeper analysis)', in: 4, out: 20 },
};
const SEARCH_COST = 0.01; // $10 per 1,000 searches

export function costOf(model, u = {}) {
  const p = MODELS[model];
  const M = 1e6;
  return ((u.input_tokens || 0) * p.in + (u.cache_creation_input_tokens || 0) * p.in * 1.25
    + (u.cache_read_input_tokens || 0) * p.in * 0.05 + (u.output_tokens || 0) * p.out) / M
    + (u.server_tool_use?.web_search_requests || 0) * SEARCH_COST;
}

export class ApiError extends Error {
  constructor(message, { status = 0, fatal = false } = {}) { super(message); this.status = status; this.fatal = fatal; }
}

function explain(status, detail) {
  if (status === 401) return new ApiError('Claude did not accept your API key. Check it in Settings.', { status, fatal: true });
  if (status === 403) return new ApiError(`Your API key is not allowed to do this. ${detail}`, { status, fatal: true });
  if (/credit balance/i.test(detail)) return new ApiError('Your Claude API account is out of credit. Add credit in the Claude Console, then press Continue.', { status, fatal: true });
  if (/web search is not enabled/i.test(detail)) return new ApiError('Web search is turned off for your API account. Turn it on in the Claude Console, then press Continue.', { status, fatal: true });
  if (status === 429) return new ApiError('Claude is limiting how fast your account can send requests. Wait a minute, then press Continue.', { status });
  return new ApiError(detail || `Claude returned error ${status}.`, { status });
}

// Rebuild a full message from server-sent events. Blocks must be kept exactly, because they are sent back.
export async function readStream(body) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let message = null;
  let finished = false;
  const partial = {};
  const handle = (e) => {
    if (e.type === 'message_start') message = { ...e.message, content: [] };
    else if (e.type === 'content_block_start') message.content[e.index] = structuredClone(e.content_block);
    else if (e.type === 'content_block_delta') {
      const b = message.content[e.index];
      const d = e.delta;
      if (d.type === 'text_delta') b.text = (b.text || '') + d.text;
      else if (d.type === 'input_json_delta') partial[e.index] = (partial[e.index] || '') + d.partial_json;
      else if (d.type === 'thinking_delta') b.thinking = (b.thinking || '') + d.thinking;
      else if (d.type === 'signature_delta') b.signature = (b.signature || '') + d.signature;
      else if (d.type === 'citations_delta') b.citations = [...(b.citations || []), d.citation];
    } else if (e.type === 'content_block_stop') {
      if (partial[e.index]) message.content[e.index].input = JSON.parse(partial[e.index]);
    } else if (e.type === 'message_delta') {
      Object.assign(message, e.delta);
      message.usage = { ...message.usage, ...e.usage };
    } else if (e.type === 'message_stop') finished = true;
    else if (e.type === 'error') throw new ApiError(e.error?.message || 'The connection to Claude failed.', { status: e.error?.type === 'overloaded_error' ? 529 : 500 });
  };
  for (;;) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop();
    for (const l of lines) if (l.startsWith('data:')) handle(JSON.parse(l.slice(5)));
    if (done) break;
  }
  if (!finished) throw new ApiError('The connection to Claude dropped before the answer finished.');
  return message;
}

const wait = (ms, signal) => new Promise((ok, no) => {
  if (signal?.aborted) return no(signal.reason);
  const t = setTimeout(ok, ms);
  signal?.addEventListener('abort', () => { clearTimeout(t); no(signal.reason); }, { once: true });
});

export const cleanUrl = (u) => {
  try {
    const x = new URL(u);
    if (!/^https?:$/.test(x.protocol)) return '';
    return (x.hostname.replace(/^www\./, '') + x.pathname.replace(/\/$/, '') + x.search).toLowerCase();
  } catch { return ''; }
};

export function createClaude({ apiKey, thinkModel, collectModel, onCost, signal, fetchFn = (...a) => fetch(...a), pause = wait }) {
  async function send(model, body) {
    for (let attempt = 0; ; attempt++) {
      let error;
      try {
        const res = await fetchFn('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          signal,
          headers: {
            'content-type': 'application/json',
            'x-api-key': apiKey,
            'anthropic-version': '2026-10-21',
            'anthropic-dangerous-direct-browser-access': 'true',
          },
          body: JSON.stringify({ model, stream: true, ...body }),
        });
        if (res.ok) {
          const msg = await readStream(res.body);
          onCost?.(costOf(model, msg.usage));
          if (msg.stop_reason === 'refusal') throw new ApiError('Claude declined this request. Try rewording the brief.', { status: 400 });
          if (msg.stop_reason === 'max_tokens') throw new ApiError('The answer was too long to finish. Try fewer data types or a lower depth.', { status: 400 });
          if (msg.stop_reason === 'schema_enforcement_failed') throw Object.assign(new ApiError('Claude could not fit its answer into the required layout. Press Continue to try again.'), { once: true });
          return msg;
        }
        let detail = '';
        try { detail = (await res.json()).error?.message || ''; } catch { /* no JSON body */ }
        error = explain(res.status, detail);
        error.retryAfter = Number(res.headers?.get?.('retry-after')) || 0;
      } catch (e) {
        if (signal?.aborted) throw signal.reason;
        error = e instanceof ApiError ? e : new ApiError(e instanceof TypeError ? 'Could not reach Claude. Check your internet connection.' : e.message);
      }
      const canRetry = !error.fatal && (error.status === 0 || error.status === 429 || error.status >= 500);
      if (!canRetry || attempt >= (error.once ? 1 : 3)) throw error;
      await pause(Math.min(Math.max((error.retryAfter || 0) * 1000, 2000 * 3 ** attempt), 60000), signal);
    }
  }

  return {
    // Agents that think: return JSON in the agent's schema.
    async think(agent, system, text) {
      const msg = await send(thinkModel, {
        max_tokens: 48000,
        system,
        messages: [{ role: 'user', content: text }],
        output_config: { format: { type: 'json_schema', schema: AGENTS[agent].schema } },
      });
      const out = msg.content.filter((b) => b.type === 'text').at(-1)?.text || '';
      try { return JSON.parse(out); } catch { throw new ApiError(`The ${AGENTS[agent].name} returned an answer the app could not read. Press Continue to try again.`); }
    },

    // Collectors: search the web, then hand back findings plus every URL the search really returned.
    async collect(system, text, { searches, blocked = [] }) {
      const tools = [
        { type: 'web_search_20250305', name: 'web_search', max_uses: searches, ...(blocked.length ? { blocked_domains: blocked } : {}) },
        SUBMIT_FINDINGS,
      ];
      const messages = [{ role: 'user', content: text }];
      const seen = new Set();
      let queries = 0;
      let reminded = false;
      for (let turn = 0; turn < 10; turn++) {
        const msg = await send(collectModel, { max_tokens: 24000, system, messages, tools });
        for (const b of msg.content) {
          if (b.type === 'server_tool_use' && b.name === 'web_search') queries++;
          if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) b.content.forEach((r) => seen.add(cleanUrl(r.url)));
        }
        const submitted = msg.stop_reason === 'tool_use' && msg.content.find((b) => b.type === 'tool_use' && b.name === 'submit_findings');
        if (submitted) return { findings: submitted.input.findings || [], notFound: submitted.input.not_found || [], seen, queries };
        messages.push({ role: 'assistant', content: msg.content });
        if (msg.stop_reason === 'pause_turn') continue;
        if (reminded) break;
        reminded = true;
        messages.push({ role: 'user', content: 'Do not search again. Call submit_findings now with the facts you already found.' });
      }
      throw new ApiError('This collector finished without handing in its findings.');
    },
  };
}
