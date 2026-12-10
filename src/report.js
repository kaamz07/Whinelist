// Turns a scan into a Markdown report: communities, then each theme with its top quotes and links.

const SOURCE_NAMES = { reddit: 'Reddit', hackernews: 'Hacker News', g2: 'G2', appstore: 'App Store', play: 'Google Play', news: 'News' };

export function toMarkdown(s, { perTheme = 8 } = {}) {
  const L = [];
  L.push(`# Pain Finder: ${s.topic}`, '');
  const mix = Object.entries(s.sources).map(([k, v]) => `${v} ${SOURCE_NAMES[k] || k}`).join(', ');
  L.push(`${s.total} posts and reviews read (${mix}). ${s.matched} matched a theme. Cost: ${s.credits} Context credits. Run ${s.ranAt.slice(0, 16).replace('T', ' ')} UTC.`, '');

  if (s.communities.length) {
    L.push('## Where they talk', '', '| Community | Members | Read |', '|---|---:|:---:|');
    for (const c of s.communities) L.push(`| [r/${c.name}](https://www.reddit.com/r/${c.name}/) | ${c.members != null ? c.members.toLocaleString('en-US') : ''} | ${c.read ? 'yes' : ''} |`);
    L.push('');
  }

  L.push('## Themes', '', '| Theme | Posts | From |', '|---|---:|---|');
  for (const t of s.themes) L.push(`| ${t.label} | ${t.count} | ${Object.entries(t.bySource).map(([k, v]) => `${SOURCE_NAMES[k] || k} ${v}`).join(', ')} |`);
  L.push('');

  for (const t of s.themes) {
    if (!t.count) continue;
    L.push(`## ${t.label} (${t.count})`, '', `_${t.hint}._`, '');
    for (const it of t.items.slice(0, perTheme)) {
      const quote = it.themes.find((x) => x.id === t.id)?.quote;
      L.push(`- ${quote ? `"${quote}"` : it.title}`);
      L.push(`  [${clean(it.title) || 'Review'}](${it.url}) · ${it.where} · ${meta(it)}`);
    }
    L.push('');
  }

  if (s.hot.length) {
    L.push('## Hot discussions', '');
    for (const it of s.hot) L.push(`- [${clean(it.title)}](${it.url}) · ${it.where} · ${meta(it)}`);
    L.push('');
  }

  if (s.news?.length) {
    L.push('## In the news (last 90 days)', '');
    for (const it of s.news) L.push(`- [${clean(it.title)}](${it.url}) · ${it.where} · ${String(it.date || '').slice(0, 10)}`);
    L.push('');
  }

  if (s.errors.length) {
    L.push('## Skipped', '');
    for (const e of s.errors) L.push(`- ${e.source}: ${e.message}`);
    L.push('');
  }
  L.push('---', 'Public posts and reviews only, each linked to the original. Pain Finder keeps no usernames. Built with [Context.dev](https://www.context.dev).');
  return L.join('\n');
}

function meta(it) {
  const parts = [];
  if (it.rating != null) parts.push(`${it.rating}★`);
  if (it.score) parts.push(`${it.score} points`);
  if (it.comments) parts.push(`${it.comments} comments`);
  if (it.date) parts.push(String(it.date).slice(0, 10));
  return parts.join(' · ');
}

const clean = (s) => String(s || '').replace(/[\[\]]/g, '').slice(0, 120);
