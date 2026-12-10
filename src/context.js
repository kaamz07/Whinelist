// A small Context.dev client. Works in Node 20+ and Cloudflare Workers (plain fetch, no SDK).
// `auth` is either your API key or a user's OAuth access token from "Sign in with Context":
// both are sent as a Bearer token. Every call adds the credits it used to `client.credits`, and to
// `client.breakdown` by step (reddit, news, lookup, reviews), so a report can show what it cost.

const API = 'https://api.context.dev/v1';

export class ContextError extends Error {
  constructor(message, { status, code } = {}) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function createClient(auth, { fetchImpl = fetch } = {}) {
  if (!auth) throw new ContextError('No Context.dev key. Get a free one at https://www.context.dev/signup and set CONTEXT_API_KEY.', { code: 'NO_KEY' });
  const client = { credits: 0, calls: 0, breakdown: {} };
  const stepOf = (path, body) =>
    path === '/news/search' ? 'news' : path === '/web/search' ? 'lookup' : /^reddit/.test(body?.parseParams?.parser || '') ? 'reddit' : 'reviews';

  async function post(path, body) {
    const r = await fetchImpl(API + path, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + auth, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    client.calls += 1;
    const used = Number(r.headers.get('x-credits-used')) || 0;
    client.credits += used;
    const step = stepOf(path, body);
    client.breakdown[step] = (client.breakdown[step] || 0) + used;
    const j = await r.json().catch(() => null);
    if (r.status === 402 || j?.error_code === 'USAGE_EXCEEDED' || j?.code === 'USAGE_EXCEEDED') {
      throw new ContextError('Your Context.dev account is out of credits. Free accounts refill every month.', { status: 402, code: 'USAGE_EXCEEDED' });
    }
    if (!r.ok) throw new ContextError(j?.message || j?.error || `Context.dev answered ${r.status}`, { status: r.status, code: j?.error_code || j?.code });
    return j;
  }

  /** Runs one of Context's ready-made parsers (reddit-search, g2-reviews, ...) on a URL. Returns parsed.data. */
  client.parse = async (url, parser, params = {}) => {
    const j = await post('/web/scrape', { url, formats: { parse: true }, parseParams: { type: 'prebuilt', parser, ...params } });
    if (!j?.parsed?.success) {
      const e = j?.parsed?.error;
      throw new ContextError(e?.message || `Couldn't read ${url}`, { code: e?.code || 'PARSE_FAILED' });
    }
    return j.parsed.data;
  };

  /** Web search. Returns [{ url, title }]. 1 credit per 10 results. */
  client.search = async (query, { numResults = 10, includeDomains } = {}) => {
    const j = await post('/web/search', { query, numResults, ...(includeDomains ? { includeDomains } : {}) });
    return (j?.results || []).map((r) => ({ url: r.url, title: r.title || '' }));
  };

  /** Natural-language news search. Returns the list of articles. */
  client.news = async (query, { days = 90, limit = 20 } = {}) => {
    const now = Date.now();
    const j = await post('/news/search', {
      searchBy: { type: 'natural_language', query },
      filterBy: { date: { from: now - days * 86400000, to: now } },
      limit,
    });
    return j?.data || [];
  };

  return client;
}
