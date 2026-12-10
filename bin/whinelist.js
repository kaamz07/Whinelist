#!/usr/bin/env node
// whinelist "shopify merchants" [--sub shopify --sub ecommerce] [--g2 shopify] [--appstore 371294472] [--play com.shopify.mobile]
//              [--window week|month|year] [--communities 3] [--no-hn] [--no-news] [--out reports]
// Reads CONTEXT_API_KEY from the environment or from .dev.vars. Writes <slug>.md and <slug>.json.

import { parseArgs } from 'node:util';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createClient } from '../src/context.js';
import { scan } from '../src/scan.js';
import { toMarkdown } from '../src/report.js';
import { productPicker } from '../src/pick.js';

const { values: o, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    sub: { type: 'string', multiple: true },
    g2: { type: 'string', multiple: true },
    appstore: { type: 'string', multiple: true },
    play: { type: 'string', multiple: true },
    window: { type: 'string', default: 'month' },
    communities: { type: 'string', default: '3' },
    'no-hn': { type: 'boolean' },
    'no-news': { type: 'boolean' },
    out: { type: 'string', default: 'reports' },
    help: { type: 'boolean', short: 'h' },
  },
});

const topic = positionals.join(' ').trim();
if (o.help || !topic) {
  console.log('Usage: whinelist "<topic>" [--sub name] [--g2 slug] [--appstore id] [--play package] [--window week|month|year] [--communities 3] [--no-hn] [--no-news]');
  process.exit(topic ? 0 : 1);
}

const key = process.env.CONTEXT_API_KEY || (existsSync('.dev.vars') && readFileSync('.dev.vars', 'utf8').match(/^CONTEXT_API_KEY=(.+)$/m)?.[1].trim());
const client = createClient(key);
// With a Claude key, it also picks the products they talk about and reads their reviews.
const claudeKey = process.env.ANTHROPIC_API_KEY || (existsSync('.dev.vars') && readFileSync('.dev.vars', 'utf8').match(/^ANTHROPIC_API_KEY=(.+)$/m)?.[1].trim());

console.error(`Scanning "${topic}"…`);
const result = await scan(client, {
  topic,
  communities: o.sub,
  maxCommunities: Number(o.communities),
  window: o.window,
  products: { g2: o.g2, appstore: o.appstore, play: o.play },
  findProducts: productPicker(claudeKey),
  hn: !o['no-hn'],
  news: !o['no-news'],
});

const slug = topic.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
mkdirSync(o.out, { recursive: true });
writeFileSync(join(o.out, slug + '.md'), toMarkdown(result));
writeFileSync(join(o.out, slug + '.json'), JSON.stringify(result, null, 1));
console.error(`${result.total} read, ${result.matched} matched a theme, ${result.credits} credits. Report: ${join(o.out, slug + '.md')}`);
for (const e of result.errors) console.error(`  skipped ${e.source}: ${e.message}`);
