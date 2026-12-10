// Reddit through Context.dev's ready-made parsers (public data, no Reddit login).
// Each call costs 1 credit and returns up to 100 posts or communities.

const R = 'https://www.reddit.com';

/** Communities about a topic, with member counts. Skips NSFW, quarantined and private ones. */
export async function findCommunities(client, topic, { limit = 10 } = {}) {
  const data = await client.parse(`${R}/search/?q=${encodeURIComponent(topic)}&type=sr`, 'reddit-search', { limit: 25 });
  return (data.communities || [])
    .filter((c) => !c.is_nsfw && !c.is_quarantined && c.type !== 'private')
    .slice(0, limit)
    .map((c) => ({
      name: c.name,
      title: c.title,
      description: c.description,
      members: c.subscriber_count,
      created: c.created_at,
      url: c.url,
    }));
}

/** Top posts of a subreddit over a time window (day, week, month, year). */
export async function subredditTop(client, name, { window = 'month', limit = 100 } = {}) {
  const data = await client.parse(`${R}/r/${encodeURIComponent(name)}/top/?t=${window}`, 'reddit-subreddit', { limit });
  return {
    community: data.subreddit ? { name: data.subreddit.name, members: data.subreddit.subscriber_count } : { name },
    rules: (data.rules || []).map((r) => r.name),
    posts: (data.posts || []).map(toItem),
  };
}

/** Search posts across Reddit, or inside one subreddit. */
export async function searchPosts(client, query, { subreddit, window = 'year', sort = 'relevance', limit = 100 } = {}) {
  const base = subreddit ? `${R}/r/${encodeURIComponent(subreddit)}/search/` : `${R}/search/`;
  const url = `${base}?q=${encodeURIComponent(query)}&type=link&sort=${sort}&t=${window}`;
  const data = await client.parse(url, 'reddit-search', { limit });
  return (data.posts || []).map(toItem);
}

function toItem(p) {
  return {
    source: 'reddit',
    id: 'reddit:' + p.id,
    url: p.url,
    title: p.title,
    text: p.body || '',
    where: 'r/' + p.subreddit,
    date: p.posted_at,
    score: p.score ?? 0,
    comments: p.comment_count ?? 0,
    engagement: (p.score ?? 0) + 2 * (p.comment_count ?? 0),
  };
}
