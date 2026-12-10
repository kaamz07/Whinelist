// Whinelist on Cloudflare Workers: serves the page in /public plus these routes.
//   GET  /api/me             -> { signedIn, freeLeft, signInAvailable }
//   POST /api/scan           -> run a scan: { topic, g2?, appstore?, play? } -> { id, report }
//   GET  /api/report/:id     -> a saved report (share links)
//   GET  /auth/login, /auth/callback, POST /auth/logout  -> Sign in with Context
//   GET  /r/:id              -> the page, opened on a saved report (with its own link preview)
//   GET  /s/:slug            -> the page, opened on a sample report (with its own link preview)
// Each scan gets a written answer from Claude Haiku (see answer.js) on top of the sorted posts.
//
// Who pays for a scan:
//   - signed in with Context: the visitor's own credits, no daily limit here
//   - not signed in: the site's key, FREE_PER_DAY scans per visitor and DAILY_CAP for the whole site
//   - the same topic again within 24 hours: nobody, the saved result is reused
// The site's key lives only in the CONTEXT_API_KEY secret and is never sent to the browser.

import { createClient } from './context.js';
import { scan } from './scan.js';
import { trim } from './trim.js';
import { writeAnswer } from './answer.js';
import { productPicker } from './pick.js';
import { login, callback, logout, accessToken, signedIn, authConfigured } from './auth.js';

const DAY = 60 * 60 * 24;

const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra } });

const today = () => new Date().toISOString().slice(0, 10);

async function sha(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// The visitor's IP, hashed with a secret, so the daily counter never stores a raw address.
const visitorKey = async (req, env) => (await sha((req.headers.get('cf-connecting-ip') || 'local') + (env.SESSION_SECRET || 'pf'))).slice(0, 24);

async function freeLeft(req, env) {
  const limit = Number(env.FREE_PER_DAY) || 2;
  const used = Number(await env.CACHE.get(`free:${today()}:${await visitorKey(req, env)}`)) || 0;
  const cap = Number(env.DAILY_CAP) || 250;
  const siteUsed = Number(await env.CACHE.get(`cap:${today()}`)) || 0;
  return { left: Math.max(0, limit - used), limit, used, siteFull: siteUsed >= cap, siteUsed };
}

async function countFree(req, env, f) {
  await env.CACHE.put(`free:${today()}:${await visitorKey(req, env)}`, String(f.used + 1), { expirationTtl: DAY + 7200 });
  await env.CACHE.put(`cap:${today()}`, String(f.siteUsed + 1), { expirationTtl: DAY + 7200 });
}

// --- input -----------------------------------------------------------------

function cleanTopic(s) {
  s = String(s || '').replace(/\s+/g, ' ').trim();
  return s.length >= 2 && s.length <= 80 ? s : null;
}
const pick = (s, re) => (s ? String(s).match(re)?.[1] : undefined);
function cleanProducts(b) {
  const g2 = pick(b.g2, /(?:g2\.com\/products\/)?([a-z0-9][a-z0-9-]{1,80})(?:[/?#]|$)/i);
  const appstore = pick(b.appstore, /(?:id)?(\d{6,12})/);
  const play = pick(b.play, /(?:id=)?([a-zA-Z][\w]*(?:\.[\w]+)+)/);
  return { g2: g2 ? [g2.toLowerCase()] : [], appstore: appstore ? [appstore] : [], play: play ? [play] : [] };
}

// --- routes ----------------------------------------------------------------

async function me(req, env) {
  const f = await freeLeft(req, env);
  return json({ signedIn: await signedIn(req, env), freeLeft: f.siteFull ? 0 : f.left, freeLimit: f.limit, siteFull: f.siteFull, signInAvailable: authConfigured(env) });
}

async function runScan(req, env) {
  const body = await req.json().catch(() => ({}));
  const topic = cleanTopic(body.topic);
  if (!topic) return json({ error: 'bad_topic', message: 'Type who you want to research, like "shopify merchants".' }, 400);
  const products = cleanProducts(body);

  // Same topic and products in the last 24 hours: reuse it, for free.
  const cacheKey = 'scan:' + (await sha(JSON.stringify([topic.toLowerCase(), products]))).slice(0, 32);
  const cachedId = await env.CACHE.get(cacheKey);
  if (cachedId) {
    const report = await env.CACHE.get('r:' + cachedId, 'json');
    if (report) return json({ id: cachedId, report, cached: true });
  }

  // Signed in: their credits. Otherwise: a free scan on the site's key, if any are left.
  let auth = await accessToken(req, env);
  let free = null;
  if (!auth) {
    free = await freeLeft(req, env);
    if (free.siteFull) return json({ error: 'site_full', message: "Today's free scans are used up. Sign in with Context (free) to keep going." }, 429);
    if (free.left <= 0) return json({ error: 'limit', message: `You've used your ${free.limit} free scans for today. Sign in with Context (free) to keep going.` }, 429);
    if (!env.CONTEXT_API_KEY) return json({ error: 'no_key', message: 'This server has no Context.dev key yet.' }, 500);
    auth = env.CONTEXT_API_KEY;
  }

  const result = await scan(createClient(auth), { topic, products, findProducts: productPicker(env.ANTHROPIC_API_KEY) });
  // Every Context call failed (a bad key, an ended sign-in or no credits): don't show a Hacker-News-only report
  // or use up a free scan.
  const contextFailed = !result.sources.reddit && result.errors.length > 0;
  if (contextFailed && !result.errors.some((e) => e.code === 'USAGE_EXCEEDED')) {
    return json({ error: 'upstream', message: free ? 'Whinelist could not reach Context.dev just now. Your free scan was not used. Try again in a minute.' : 'Your Context sign-in has ended. Sign in again to keep going.' }, 502);
  }
  if (!result.total || contextFailed) {
    const outOfCredits = result.errors.some((e) => e.code === 'USAGE_EXCEEDED');
    return json(
      outOfCredits
        ? { error: 'credits', message: free ? 'The free scans are paused for today. Sign in with Context (free) to keep going.' : 'Your Context.dev account is out of credits. Free accounts refill every month.' }
        : { error: 'empty', message: `Nothing came back for "${topic}". Try a broader topic.` },
      outOfCredits ? 402 : 404,
    );
  }
  if (free) await countFree(req, env, free);

  const report = trim(result);
  // The answer is a bonus on top of the posts: if the model fails, the report still shows.
  try {
    report.answer = await writeAnswer(env.ANTHROPIC_API_KEY, report);
  } catch (e) {
    console.error('answer failed:', e?.status || '', e?.message || e);
    report.answer = null;
  }
  const id = (await sha(cacheKey + result.ranAt)).slice(0, 10);
  await env.CACHE.put('r:' + id, JSON.stringify(report), { expirationTtl: 90 * DAY });
  await env.CACHE.put(cacheKey, id, { expirationTtl: DAY });
  return json({ id, report, cached: false });
}

async function getReport(id, env) {
  if (!/^[a-f0-9]{10}$/.test(id)) return json({ error: 'not_found' }, 404);
  const report = await env.CACHE.get('r:' + id, 'json');
  return report ? json({ id, report }) : json({ error: 'not_found', message: 'This report has expired. Run the scan again.' }, 404);
}

// --- link previews ---------------------------------------------------------
// Report links get their own title, description and an absolute image URL, so a link posted on
// X, LinkedIn, Slack or WhatsApp shows the audience and its top problem.

const cap = (t) => String(t || '').replace(/^\w/, (c) => c.toUpperCase());
const fmtN = (n) => (n >= 1000 ? (n / 1000).toFixed(1).replace('.0', '') + 'k' : String(n || 0));

function previewFor(report) {
  const a = report?.answer;
  const title = a?.problems?.length
    ? `${cap(report.topic)}: their ${a.problems.length} biggest problems`
    : `${cap(report.topic)}: what they complain about`;
  const top = a?.problems?.[0]?.title;
  const description = (top ? `Top problem: ${cap(top)}. ` : '') + `From ${fmtN(report.total)} posts and reviews on Reddit, Hacker News and app stores, each linked.`;
  return { title, description };
}

async function pageWithPreview(req, env, url, report) {
  const page = await env.ASSETS.fetch(new Request(new URL('/', url)));
  const meta = report ? previewFor(report) : null;
  const set = (value) => ({ element: (e) => e.setAttribute('content', value) });
  let rw = new HTMLRewriter()
    .on('meta[property="og:image"]', set(url.origin + '/og.png'))
    .on('meta[name="twitter:image"]', set(url.origin + '/og.png'))
    .on('meta[property="og:url"]', set(url.origin + url.pathname));
  if (meta) {
    rw = rw
      .on('title', { element: (e) => e.setInnerContent(meta.title + ' · Whinelist') })
      .on('meta[property="og:title"]', set(meta.title))
      .on('meta[name="twitter:title"]', set(meta.title))
      .on('meta[name="description"]', set(meta.description))
      .on('meta[property="og:description"]', set(meta.description))
      .on('meta[name="twitter:description"]', set(meta.description));
  }
  return rw.transform(page);
}

async function sampleReport(env, url, name) {
  if (!/^[a-z0-9-]{1,60}$/.test(name)) return null;
  const r = await env.ASSETS.fetch(new Request(new URL(`/samples/${name}.json`, url)));
  return r.ok ? r.json() : null;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const p = url.pathname;
    try {
      if (p === '/api/me' && req.method === 'GET') return await me(req, env);
      if (p === '/api/scan' && req.method === 'POST') return await runScan(req, env);
      if (p.startsWith('/api/report/') && req.method === 'GET') return await getReport(p.slice(12), env);
      // Local only (DEV_TOOLS=1 in .dev.vars): writes the answer for a saved sample report.
      if (p === '/api/dev/answer' && req.method === 'POST' && env.DEV_TOOLS === '1') return json({ answer: await writeAnswer(env.ANTHROPIC_API_KEY, await req.json()) });
      if (p === '/auth/login') return await login(req, env);
      if (p === '/auth/callback') return await callback(req, env);
      if (p === '/auth/logout' && req.method === 'POST') return await logout(req, env);
      if (p.startsWith('/r/')) {
        const id = p.slice(3);
        const report = /^[a-f0-9]{10}$/.test(id) ? await env.CACHE.get('r:' + id, 'json') : null;
        return await pageWithPreview(req, env, url, report);
      }
      if (p.startsWith('/s/')) return await pageWithPreview(req, env, url, await sampleReport(env, url, p.slice(3)));
      if (p === '/' || p === '/index.html') return await pageWithPreview(req, env, url, null);
      if (p.startsWith('/api/') || p.startsWith('/auth/')) return json({ error: 'not_found' }, 404);
    } catch (e) {
      return json({ error: 'server', message: 'Something went wrong. Try again in a minute.' }, 500);
    }
    return env.ASSETS.fetch(req);
  },
};
