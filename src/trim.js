// The full scan keeps every post. Browsers and the cache only need what the page shows:
// the top items per theme, with the quote instead of the whole post. About 40 KB instead of 800.

const PER_THEME = 30;

export function trim(s) {
  const slim = (it, themeId) => ({
    source: it.source,
    url: it.url,
    title: it.title,
    where: it.where,
    date: it.date ? String(it.date).slice(0, 10) : null,
    score: it.score || undefined,
    comments: it.comments || undefined,
    rating: it.rating ?? undefined,
    quote: themeId ? it.themes?.find((x) => x.id === themeId)?.quote : undefined,
  });
  return {
    topic: s.topic,
    window: s.window,
    ranAt: s.ranAt,
    credits: s.credits,
    cost: s.cost,
    total: s.total,
    matched: s.matched,
    sources: s.sources,
    communities: s.communities.map(({ name, members, read }) => ({ name, members, read: !!read })),
    products: (s.products || []).map((f) => ({ name: f.name, appstore: f.appstore?.id || null, play: f.play?.id || null, g2: f.g2?.id || null })),
    themes: s.themes.map((t) => ({ id: t.id, label: t.label, hint: t.hint, count: t.count, bySource: t.bySource, items: t.items.slice(0, PER_THEME).map((it) => slim(it, t.id)) })),
    hot: s.hot.map((it) => slim(it)),
    news: (s.news || []).map((it) => slim(it)),
    errors: s.errors.map(({ source, message }) => ({ source, message })),
  };
}
