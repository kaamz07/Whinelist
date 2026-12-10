// Hacker News through its official, free search API (hn.algolia.com). No key, no credits.

export async function searchHN(query, { days = 365, limit = 100, fetchImpl = fetch } = {}) {
  const since = Math.floor(Date.now() / 1000) - days * 86400;
  const url = `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(query)}&tags=(story,comment)&hitsPerPage=${limit}&numericFilters=created_at_i>${since}`;
  const r = await fetchImpl(url);
  if (!r.ok) throw new Error(`Hacker News search answered ${r.status}`);
  const j = await r.json();
  return (j.hits || []).map((h) => {
    const isComment = !h.title;
    const text = stripHtml(h.comment_text || h.story_text || '');
    return {
      source: 'hackernews',
      id: 'hn:' + h.objectID,
      url: `https://news.ycombinator.com/item?id=${h.objectID}`,
      title: isComment ? (h.story_title ? 'Comment on: ' + h.story_title : 'Comment') : h.title,
      text,
      where: 'Hacker News',
      date: h.created_at,
      score: h.points ?? 0,
      comments: h.num_comments ?? 0,
      engagement: (h.points ?? 0) + 2 * (h.num_comments ?? 0),
    };
  });
}

function stripHtml(s) {
  return s.replace(/<p>/g, '\n').replace(/<[^>]+>/g, '')
    .replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&#x2F;/g, '/').replace(/&amp;/g, '&');
}
