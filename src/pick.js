// Picks the products an audience uses and complains about, from the posts already read, so a scan
// can add their App Store, Google Play and G2 reviews without the visitor naming them.

import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { ANSWER_MODEL } from './answer.js';

const Schema = z.object({
  country: z.string(),
  products: z.array(z.object({ name: z.string(), maker: z.string(), named_in_posts: z.boolean() })),
});

const clip = (s, n) => {
  s = String(s || '').replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
};

/** Returns a function (topic, items) => [{ name, maker, country }], or null without a key. */
export function productPicker(apiKey) {
  if (!apiKey) return null;
  const client = new Anthropic({ apiKey, maxRetries: 1 });
  return async (topic, items) => {
    const posts = items
      .filter((it) => it.source === 'reddit' || it.source === 'hackernews')
      .sort((a, b) => (b.engagement || 0) - (a.engagement || 0))
      .slice(0, 150)
      .map((it) => `- ${clip(it.title, 120)}${it.text ? ' | ' + clip(it.text, 160) : ''}`);
    const response = await client.messages.parse({
      model: ANSWER_MODEL,
      max_tokens: 2000,
      output_config: { effort: 'low', format: zodOutputFormat(Schema) },
      messages: [{ role: 'user', content: `Audience: ${topic}

Posts by this audience:
${posts.join('\n')}

Name 4 products (apps, software, online platforms, marketplaces) this audience relies on for their work or daily life, whose App Store, Google Play or G2 reviews would show their problems. Best first.
- The main platforms and tools they run their work on come first: the marketplaces or portals they sell or list on, the software they use every day. Products the posts complain about come next. Skip small products a post only mentions in passing.
- If the audience is in a country or city, name what is used there.
- Only real products with an App Store, Google Play or G2 page.
- country: the two-letter code of the country the audience is in, like "ae" for Dubai, or "us" when none is given.
- name: the product's common name only, like "Trainerize" or "QuickBooks". maker: the company that makes it, like "Intuit".
- Skip Reddit, Google, social networks, AI chatbots and spreadsheets, unless the audience is defined by them (Etsy for Etsy sellers).` }],
    });
    const out = response.parsed_output?.products || [];
    const cc = String(response.parsed_output?.country || '').toLowerCase();
    const country = /^[a-z]{2}$/.test(cc) ? cc : 'us';
    return out.filter((p) => p.name).map((p) => ({ name: clip(p.name, 40), maker: clip(p.maker, 60), country }));
  };
}
