// Product reviews through Context.dev's ready-made parsers. 1 credit each.
//   G2: the 25 newest reviews (optionally only 1-3 stars)
//   App Store: up to 500 newest reviews     Google Play: up to 200 newest reviews

/** g2: a G2 product slug (g2.com/products/<slug>) or URL. */
export async function g2Reviews(client, slugOrUrl, { lowOnly = true } = {}) {
  const slug = String(slugOrUrl).match(/products\/([^/?#]+)/)?.[1] || slugOrUrl;
  const stars = lowOnly ? '?' + [1, 2, 3].map((n) => 'filters%5Bnps_score%5D%5B%5D=' + n).join('&') : '';
  const data = await client.parse(`https://www.g2.com/products/${encodeURIComponent(slug)}/reviews${stars}`, 'g2-reviews');
  const name = data.product?.name || slug;
  return data.reviews.map((r) => ({
    source: 'g2',
    id: 'g2:' + r.id,
    url: r.url,
    title: r.title,
    // G2 asks "what do you like / dislike": the dislikes are where the pain is.
    text: [r.dislikes && 'Dislikes: ' + r.dislikes, r.likes && 'Likes: ' + r.likes].filter(Boolean).join('\n'),
    where: 'G2 · ' + name,
    date: r.published_at,
    rating: r.rating,
    engagement: reviewWeight(r.rating, 5),
  }));
}

/** appId: the numeric App Store id (id324684580) or the app's URL. country: two-letter storefront. */
export async function appStoreReviews(client, appIdOrUrl, { country = 'us', name } = {}) {
  const id = String(appIdOrUrl).match(/id(\d+)/)?.[1] || String(appIdOrUrl).replace(/\D/g, '');
  const data = await client.parse(`https://apps.apple.com/${country}/app/id${id}`, 'app-store-reviews');
  return data.reviews.map((r) => ({
    source: 'appstore',
    id: 'appstore:' + r.id,
    url: `https://apps.apple.com/${country}/app/id${id}?see-all=reviews`,
    title: r.title || '',
    text: r.text || '',
    where: 'App Store · ' + (name || 'id' + id),
    date: r.created_at,
    rating: r.rating,
    engagement: reviewWeight(r.rating, 5) + (r.helpful_votes || 0),
  }));
}

/** pkg: the Google Play package name (com.spotify.music) or the app's URL. */
export async function playReviews(client, pkgOrUrl, { lang = 'en', country = 'us', name } = {}) {
  const pkg = String(pkgOrUrl).match(/id=([\w.]+)/)?.[1] || pkgOrUrl;
  const data = await client.parse(`https://play.google.com/store/apps/details?id=${encodeURIComponent(pkg)}&hl=${lang}&gl=${country}`, 'google-play-reviews');
  return data.reviews.map((r, i) => ({
    source: 'play',
    id: 'play:' + (r.id || pkg + i),
    url: `https://play.google.com/store/apps/details?id=${encodeURIComponent(pkg)}&showAllReviews=true`,
    title: '',
    text: r.text || '',
    where: 'Google Play · ' + (name || pkg),
    date: r.created_at,
    rating: r.rating,
    engagement: reviewWeight(r.rating, 5) + (r.thumbs_up || 0),
  }));
}

// Lower ratings carry more pain, so they rank higher inside a theme.
function reviewWeight(rating, max) {
  return rating == null ? 1 : Math.max(1, Math.round((max + 1 - Number(rating)) * 2));
}
