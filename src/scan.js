// One scan: find the communities for a topic, pull posts and reviews from every source,
// sort them into GummySearch's six themes, and rank each theme by engagement.
// A default scan costs about 8 Context credits, plus about 8 when it picks the products itself (or 1 per product
// you add). Hacker News is free.

import { findCommunities, subredditTop, searchPosts } from './sources/reddit.js';
import { searchHN } from './sources/hackernews.js';
import { g2Reviews, appStoreReviews, playReviews } from './sources/reviews.js';
import { newsAbout } from './sources/news.js';
import { findListings } from './sources/products.js';
import { THEMES, classify } from './themes.js';

const SIGNAL_WORDS = '("looking for" OR "is there" OR alternative OR recommend OR "any tool" OR "would pay" OR "I wish" OR frustrated OR "sick of")';

/**
 * @param client  from createClient()
 * @param opts.topic        what to research, e.g. "shopify merchants"
 * @param opts.communities  subreddit names to use; found automatically when empty
 * @param opts.maxCommunities how many found communities to read (default 3)
 * @param opts.window       Reddit time window for top posts: week, month (default) or year
 * @param opts.products     { g2: [slug], appstore: [id], play: [package] } for review sources
 * @param opts.findProducts  optional (topic, items) => [{ name, maker }], best first: when no products were given,
 *                           adds the reviews of the first 2 that have listings (about 8 credits)
 * @param opts.hn, opts.news  set false to skip a source
 */
export async function scan(client, opts) {
  const topic = String(opts.topic || '').trim();
  if (!topic) throw new Error('Give a topic to research, like "shopify merchants".');
  const window = opts.window || 'month';
  const errors = [];
  const safe = (label, p) => p.catch((e) => { errors.push({ source: label, message: e.message, code: e.code }); return null; });

  // 1. Communities (1 credit), unless the caller picked them.
  let communities = [];
  if (opts.communities?.length) {
    communities = opts.communities.map((name) => ({ name: name.replace(/^r\//i, '') }));
  } else {
    communities = (await safe('reddit communities', findCommunities(client, topic))) || [];
  }
  const reading = communities.slice(0, opts.maxCommunities ?? 3);

  // 2. Every source at once.
  const p = opts.products || {};
  const jobs = [
    ...reading.map((c) => safe('r/' + c.name, subredditTop(client, c.name, { window }))),
    // Questions and complaints rarely make a subreddit's top posts, so search for them inside the communities too.
    reading.length ? safe('reddit search (communities)', searchPosts(client, `(${reading.map((c) => 'subreddit:' + c.name).join(' OR ')}) ${SIGNAL_WORDS}`, { window: 'year' })) : null,
    safe('reddit search', searchPosts(client, `${topic} ${SIGNAL_WORDS}`, { window: 'year' })),
    opts.hn === false ? null : safe('hacker news', searchHN(topic)),
    opts.news === false ? null : safe('news', newsAbout(client, `${topic} problems complaints`, { limit: 10 })),
    ...(p.g2 || []).map((s) => safe('g2 ' + s, g2Reviews(client, s))),
    ...(p.appstore || []).map((s) => safe('app store ' + s, appStoreReviews(client, s))),
    ...(p.play || []).map((s) => safe('google play ' + s, playReviews(client, s))),
  ].filter(Boolean);
  const results = await Promise.all(jobs);

  // Subreddit reads also return member counts and rules: fold them into the community list.
  const items = [];
  for (const r of results) {
    if (!r) continue;
    if (Array.isArray(r)) { items.push(...r); continue; }
    items.push(...r.posts);
    const c = communities.find((x) => x.name.toLowerCase() === r.community.name.toLowerCase());
    if (c) Object.assign(c, { members: c.members ?? r.community.members, rules: r.rules, read: true });
  }

  // 2b. No products given: let the posts say which ones this audience uses, then read their reviews.
  let products = [];
  const gave = ['g2', 'appstore', 'play'].some((k) => p[k]?.length);
  if (!gave && opts.findProducts && items.length) {
    const names = (await safe('product pick', opts.findProducts(topic, items))) || [];
    // Look up two at a time, best first, until two have listings (at most 4 tried).
    const tries = names.slice(0, 4);
    let next = 0;
    while (products.length < 2 && next < tries.length) {
      const want = tries.slice(next, next + 2 - products.length);
      next += want.length;
      const found = await Promise.all(want.map((n) => safe('find ' + n.name, findListings(client, n))));
      products.push(...found.filter((f) => f && (f.appstore || f.play || f.g2)));
    }
    const reviewJobs = products.flatMap((f) => [
      f.appstore && safe('app store ' + f.name, appStoreReviews(client, f.appstore.id, { name: f.appstore.name, country: f.country })),
      f.play && safe('google play ' + f.name, playReviews(client, f.play.id, { name: f.play.name, country: f.country })),
      f.g2 && safe('g2 ' + f.name, g2Reviews(client, f.g2.id)),
    ]).filter(Boolean);
    for (const r of await Promise.all(reviewJobs)) if (Array.isArray(r)) items.push(...r);
  }

  // 3. De-duplicate, classify, rank.
  // Cross-posts and syndicated news repeat the same title: keep the first.
  const seen = new Set();
  const unique = items.filter((it) => {
    const keys = [it.id, it.title && it.title.length > 25 ? it.source + ':' + it.title.toLowerCase() : null].filter(Boolean);
    if (keys.some((k) => seen.has(k))) return false;
    keys.forEach((k) => seen.add(k));
    return true;
  });
  for (const it of unique) {
    it.themes = classify(`${it.title}. ${it.text}`);
    if ((it.source === 'appstore' || it.source === 'play' || it.source === 'g2') && Number(it.rating) <= 2 && !it.themes.some((t) => t.id === 'pain_anger')) {
      it.themes.push({ id: 'pain_anger', quote: firstWords(it.text || it.title) });
    }
  }
  const byEngagement = (a, b) => (b.engagement - a.engagement) || String(b.date).localeCompare(String(a.date));
  const themes = THEMES.map((t) => {
    const hits = unique.filter((it) => it.themes.some((x) => x.id === t.id));
    const bySource = {};
    for (const it of hits) bySource[it.source] = (bySource[it.source] || 0) + 1;
    return { id: t.id, label: t.label, hint: t.hint, count: hits.length, bySource, items: interleave(hits, byEngagement) };
  });

  const sources = {};
  for (const it of unique) sources[it.source] = (sources[it.source] || 0) + 1;

  return {
    topic,
    window,
    ranAt: new Date().toISOString(),
    credits: client.credits,
    cost: { ...client.breakdown },
    communities,
    products,
    sources,
    total: unique.length,
    matched: unique.filter((it) => it.themes.length).length,
    themes,
    news: unique.filter((it) => it.source === 'news').slice(0, 8),
    hot: [...unique].filter((it) => it.source === 'reddit' || it.source === 'hackernews').sort(byEngagement).slice(0, 10),
    errors,
  };
}

// Ranks each source on its own, then takes turns, so 500 app reviews can't bury 50 Reddit threads.
// Discussions (Reddit, Hacker News) go first in each round.
const ORDER = ['reddit', 'hackernews', 'g2', 'appstore', 'play', 'news'];
function interleave(items, sort) {
  const groups = ORDER.map((s) => items.filter((it) => it.source === s).sort(sort)).filter((g) => g.length);
  const out = [];
  for (let i = 0; out.length < items.length; i++) for (const g of groups) if (g[i]) out.push(g[i]);
  return out;
}

function firstWords(s) {
  s = String(s || '').replace(/\s+/g, ' ').trim();
  return s.length > 240 ? s.slice(0, 239) + '…' : s;
}
