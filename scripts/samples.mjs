// Fills the gallery: runs a scan per topic and saves the trimmed report to public/samples.
// node scripts/samples.mjs            (all topics, skips ones already saved)
// node scripts/samples.mjs --force    (run them all again)
// node scripts/samples.mjs --answers  (write the answers, with npm run dev running; no Context credits)
// About 16 credits a topic: 8 for posts, 8 for the reviews of the 2 products it picks.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { createClient } from '../src/context.js';
import { scan } from '../src/scan.js';
import { trim } from '../src/trim.js';
import { ANSWER_MODEL } from '../src/answer.js';
import { productPicker } from '../src/pick.js';

const TOPICS = [
  { topic: 'shopify merchants' },
  { topic: 'notion users' },
  { topic: 'freelance designers' },
  { topic: 'real estate agents' },
  { topic: 'indie game developers' },
  { topic: 'dentists' },
  { topic: 'small business owners' },
  { topic: 'personal trainers' },
  { topic: 'etsy sellers' },
  { topic: 'landlords' },
  { topic: 'teachers' },
  { topic: 'ux designers' },
  { topic: 'dropshippers' },
  { topic: 'airbnb hosts' },
  { topic: 'saas founders' },
];

const key = process.env.CONTEXT_API_KEY || readFileSync('.dev.vars', 'utf8').match(/^CONTEXT_API_KEY=(.+)$/m)?.[1].trim();
const claudeKey = process.env.ANTHROPIC_API_KEY || readFileSync('.dev.vars', 'utf8').match(/^ANTHROPIC_API_KEY=(.+)$/m)?.[1].trim();
const force = process.argv.includes('--force');
const dir = 'public/samples';
mkdirSync(dir, { recursive: true });
const slugOf = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

let spent = 0;
for (const t of TOPICS) {
  const slug = slugOf(t.topic);
  if (!force && existsSync(`${dir}/${slug}.json`)) continue;
  const client = createClient(key);
  const report = trim(await scan(client, { topic: t.topic, products: t.products, findProducts: productPicker(claudeKey) }));
  writeFileSync(`${dir}/${slug}.json`, JSON.stringify(report));
  spent += client.credits;
  console.log(`${t.topic}: ${report.total} read, ${report.matched} matched, ${client.credits} credits${report.errors.length ? ', skipped ' + report.errors.map((e) => e.source).join(', ') : ''}`);
}

// Answers come from Workers AI through the local server: run `npm run dev` first, then `npm run samples -- --answers`.
if (process.argv.includes('--answers')) {
  for (const { topic } of TOPICS) {
    const file = `${dir}/${slugOf(topic)}.json`;
    if (!existsSync(file)) continue;
    const r = JSON.parse(readFileSync(file, 'utf8'));
    if (r.answer?.model === ANSWER_MODEL) continue; // already written by the current model
    let res, answer;
    for (let i = 0; i < 4 && !answer; i++) {
      if (i) await new Promise((ok) => setTimeout(ok, 2000));
      res = await fetch('http://localhost:8801/api/dev/answer', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(r) });
      ({ answer } = await res.json().catch(() => ({})));
    }
    if (!answer) { console.log(`${topic}: no answer (${res.status})`); continue; }
    r.answer = answer;
    writeFileSync(file, JSON.stringify(r));
    console.log(`${topic}: ${answer.problems.length} problems, ${answer.tools.length} products`);
  }
}

// The gallery index: one line per report, with its strongest quote.
const index = TOPICS.map(({ topic }) => {
  const slug = slugOf(topic);
  if (!existsSync(`${dir}/${slug}.json`)) return null;
  const r = JSON.parse(readFileSync(`${dir}/${slug}.json`, 'utf8'));
  const th = Object.fromEntries(r.themes.map((x) => [x.id, x]));
  // The card quote: a clear, mid-length ask or complaint from a discussion, not a one-liner without context.
  const good = (i) => i.quote && i.quote.length >= 45 && i.quote.length <= 170 && /^[A-Z"“'0-9]/.test(i.quote) && !/\$\d+ each|i'?m offering|dm me/i.test(i.quote);
  const pool = [...th.solution_requests.items, ...th.pain_anger.items].filter((i) => i.source === 'reddit' || i.source === 'hackernews');
  const best = pool.find(good) || th.pain_anger.items.find(good) || th.pain_anger.items[0];
  return { slug, topic, total: r.total, pain: th.pain_anger.count, requests: th.solution_requests.count, top: r.answer?.problems?.[0]?.title, problems: r.answer?.problems?.length, quote: (best?.quote || best?.title || '').replace(/^[*>#•\-\s]+/, '') };
}).filter(Boolean);
writeFileSync(`${dir}/index.json`, JSON.stringify(index, null, 1));
console.log(`${index.length} reports in the gallery. Spent ${spent} credits.`);
