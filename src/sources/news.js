// News through Context.dev's news search: 1 credit per 10 articles.

export async function newsAbout(client, query, { days = 90, limit = 20 } = {}) {
  const articles = await client.news(query, { days, limit });
  return articles.map((a) => ({
    source: 'news',
    id: 'news:' + (a.story_id || a.id),
    url: a.url,
    title: a.title,
    text: a.description || '',
    where: a.source?.name || new URL(a.url).hostname,
    date: a.published_at,
    engagement: 1,
  }));
}
