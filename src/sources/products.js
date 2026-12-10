// Finds where a product's reviews live: its App Store id (Apple's free search API), its Google Play
// package and its G2 page (a Context web search each, 1 credit). Each match is checked against the
// product's maker, so a same-name app ("Compass" by Apple, "MOBBING" for Mobbin) is left out.

const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim();
const words = (s) => norm(s).split(' ').filter(Boolean);
// Whole words only: "Trainerize" matches "ABC Trainerize", "Canva" does not match "Canvas".
const matches = (name, text) => words(name).every((w) => words(text).includes(w));
// The registrable part of a website: "https://quickbooks.intuit.com" -> "intuit".
const domainLabel = (url) => {
  const host = String(url || '').replace(/^\w+:\/\//, '').split(/[/:?#]/)[0].split('.');
  return host.length >= 2 ? host[host.length - 2].toLowerCase() : null;
};
// Extra words a G2 product name may have beyond the product's name.
// Company suffixes say nothing about who the maker is ("Compass, Inc." vs "Apple Inc.").
const SUFFIXES = new Set(['inc', 'incorporated', 'llc', 'ltd', 'limited', 'corp', 'corporation', 'co', 'company', 'gmbh', 'plc', 'labs', 'technologies', 'the']);
const G2_EXTRAS = new Set(['online', 'app', 'apps', 'software', 'platform', 'pro', 'cloud', 'hq', 'crm', 'plus', 'business']);

export async function appStoreApp(name, maker, { country = 'us', fetchImpl = fetch } = {}) {
  const r = await fetchImpl(`https://itunes.apple.com/search?term=${encodeURIComponent(name)}&entity=software&country=${country}&limit=10`);
  if (!r.ok) return null;
  const j = await r.json().catch(() => null);
  // The developer must be the maker ("Valve Corporation" for Steam), or the developer's website must be the
  // product's own (trainerize.com). Sharing the product's name is not enough ("Zelle Track").
  const makerWords = words(maker).filter((w) => w.length >= 3 && !SUFFIXES.has(w));
  const compact = words(name).join('');
  const byMaker = (a) => {
    const site = domainLabel(a.sellerUrl);
    return words(a.sellerName).some((w) => makerWords.includes(w)) || (site && (site === compact || makerWords.some((k) => site.includes(k))));
  };
  const hit = (j?.results || []).find((a) => matches(name, a.trackName) && byMaker(a));
  return hit ? { id: String(hit.trackId), name: hit.trackName, bundle: hit.bundleId, site: domainLabel(hit.sellerUrl) } : null;
}

// Name-alike Play apps are common, so the package must share the iOS app's id prefix or the maker's domain.
async function playPackage(client, name, apple) {
  const results = await client.search(`${name} app`, { numResults: 10, includeDomains: ['play.google.com'] });
  const prefix = String(apple.bundle || '').toLowerCase().split('.').slice(0, 2).join('.');
  for (const r of results) {
    const pkg = r.url.match(/play\.google\.com\/store\/apps\/details\?id=([\w.]+)/)?.[1];
    if (!pkg) continue;
    const segs = pkg.toLowerCase().split('.');
    const sameMaker = segs.slice(0, 2).join('.') === prefix || (apple.site && segs.slice(0, 2).includes(apple.site));
    if (sameMaker) return { id: pkg, name: r.title.replace(/\s*-\s*Apps on Google Play$/i, '') };
  }
  return null;
}

// G2 product pages are titled "<Product> Reviews …". The exact name wins; otherwise one extra word that is
// the maker's name or a common suffix ("QuickBooks Online", "ABC Trainerize"), in the search's order.
async function g2Page(client, name, maker, apple) {
  const results = await client.search(`${name} reviews`, { numResults: 10, includeDomains: ['g2.com'] });
  const allowed = new Set([...G2_EXTRAS, ...words(maker), ...words(apple?.name)].filter((w) => !SUFFIXES.has(w)));
  const found = [];
  results.forEach((r, i) => {
    const slug = r.url.match(/g2\.com\/products\/([\w-]+)\//)?.[1];
    const product = r.title.split(/\s+(?:Reviews|Pros and Cons|Video Reviews|Features|Pricing)\b/)[0];
    if (!slug || !matches(name, product)) return;
    // The page's address must pass the same test as its title: "acuvate-compass" is another company's Compass.
    const extraIn = (text) => words(text).filter((w) => !words(name).includes(w) && !/^\d+$/.test(w));
    const ok = (extra) => extra.length === 0 || (extra.length === 1 && allowed.has(extra[0]));
    const extra = extraIn(product);
    if (ok(extra) && ok(extraIn(slug.replace(/-/g, ' ')))) found.push({ id: slug, name: product, extra: extra.length, i });
  });
  const best = found.sort((a, b) => a.extra - b.extra || a.i - b.i)[0];
  return best ? { id: best.id, name: best.name } : null;
}

/** product: { name, maker, country } */
export async function findListings(client, product, opts = {}) {
  const { name, maker = '', country = 'us' } = typeof product === 'string' ? { name: product } : product;
  // The audience's own App Store first (Bayut in the UAE store), then the US one.
  let apple = await appStoreApp(name, maker, { country, ...opts }).catch(() => null);
  if (!apple && country !== 'us') apple = await appStoreApp(name, maker, { ...opts, country: 'us' }).catch(() => null);
  const [play, g2] = await Promise.all([
    apple ? playPackage(client, name, apple).catch(() => null) : null,
    g2Page(client, name, maker, apple).catch(() => null),
  ]);
  return { name, country, appstore: apple && { id: apple.id, name: apple.name }, play, g2 };
}
