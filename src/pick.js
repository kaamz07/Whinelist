// Picks the products an audience uses and complains about, from the posts already read, so a scan
// can add their App Store, Google Play and G2 reviews without the visitor naming them.

import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { ANSWER_MODEL } from './answer.js';

const Schema = z.object({
  products: z.array(z.object({ name: z.string(), maker: z.string(), named_in_posts: z.boolean() })),
});

const clip = (s, n) => {
  s = String(s || '').replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
};

/** Returns a function (topic, items) => [{ name, maker }], or null without a key. */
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

Name up to 3 products (apps, software, online platforms, marketplaces) this audience uses for their work or daily life, whose app store or G2 reviews would show their problems. Most-mentioned and most-complained-about first.
- Prefer products named in the posts. If the posts name none, name the 1 or 2 best-known apps this audience uses.
- name: the product's common name only, like "Trainerize" or "QuickBooks". maker: the company that makes it, like "Intuit".
- Skip Reddit, Google, social networks, AI chatbots and spreadsheets, unless the audience is defined by them (Etsy for Etsy sellers).` }],
    });
    const out = response.parsed_output?.products || [];
    return out.filter((p) => p.name).map((p) => ({ name: clip(p.name, 40), maker: clip(p.maker, 60) }));
  };
}
