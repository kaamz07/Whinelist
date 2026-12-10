import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classify } from '../src/themes.js';

const ids = (t) => classify(t).map((x) => x.id).sort();

test('solution request', () => {
  assert.ok(ids('Is there a tool that syncs inventory between Shopify and Amazon?').includes('solution_requests'));
  assert.ok(ids('Looking for an alternative to Klaviyo, it got too pricey').includes('solution_requests'));
});

test('pain and anger', () => {
  assert.ok(ids("I'm so sick of paying for ten apps that barely talk to each other.").includes('pain_anger'));
  assert.ok(ids('Support has been a nightmare for three weeks.').includes('pain_anger'));
});

test('money talk', () => {
  assert.ok(ids("I'd pay $20/month for something that just works").includes('money_talk'));
  assert.ok(ids('We spent $400 on apps last month').includes('money_talk'));
  assert.ok(ids('They raised their prices again').includes('money_talk'));
});

test('ideas and opportunities', () => {
  assert.ok(ids('I wish there was a way to bulk edit variants').includes('ideas'));
  assert.ok(ids("There's no easy way to export reviews, I do it manually").includes('opportunities'));
});

test('advice request', () => {
  assert.ok(ids('Should I move my store to WooCommerce? Any advice?').includes('advice_requests'));
});

test('neutral text matches nothing', () => {
  assert.deepEqual(ids('We launched our new collection today. Photos below.'), []);
});

test('quote is the matching sentence, clipped', () => {
  const [hit] = classify('Nice weather today. Is there an app for tracking returns? Thanks!');
  assert.equal(hit.quote, 'Is there an app for tracking returns?');
});

test('false positives seen in the first live run', () => {
  assert.ok(!ids("Claude can build things you'd normally need an app or a developer for.").includes('solution_requests'));
  assert.ok(!ids('Any app that missed the deadline got pulled from the App Store.').includes('solution_requests'));
  assert.ok(!ids('* Broken links and old URLs that need redirects.').includes('pain_anger'));
  assert.ok(!ids('Running my store solo at $1k a month.').includes('money_talk'));
  assert.ok(ids('My app bill is now $45 a month for 10 apps').includes('money_talk'));
  assert.ok(ids('Which app do you use for reviews?').includes('solution_requests'));
});

test('makers announcing a product are not solution requests', () => {
  assert.ok(!ids('I built a free, open-source alternative to Substance Painter.').includes('solution_requests'));
  assert.ok(!ids('Show HN: OpenKnowledge, an open source alternative to Notion').includes('solution_requests'));
  assert.ok(!ids('Building a Stripe alternative for Indian SaaS founders.').includes('solution_requests'));
  assert.ok(ids('Any good alternatives to Notion for offline notes?').includes('solution_requests'));
  assert.ok(ids("I'm looking for a cheaper alternative to Canva").includes('solution_requests'));
});
