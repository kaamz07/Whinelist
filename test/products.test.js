import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findListings } from '../src/sources/products.js';

// A fake Context client and App Store: canned search results, no credits.
const fakeClient = (byDomain) => ({ search: async (q, { includeDomains }) => byDomain[includeDomains[0]] || [] });
const fakeApple = (results) => async () => ({ ok: true, json: async () => ({ results }) });

test('picks the main G2 product, not a third-party app that mentions it', async () => {
  const client = fakeClient({
    'g2.com': [
      { url: 'https://www.g2.com/products/gupshup-shopify-app/reviews', title: 'Gupshup Shopify App Reviews 2026' },
      { url: 'https://www.g2.com/products/shopify/reviews', title: 'Shopify Reviews December 2026: Details, Pricing, & Features' },
    ],
    'play.google.com': [{ url: 'https://play.google.com/store/apps/details?id=com.shopify.mobile', title: 'Shopify: Sell. Run a business. - Apps on Google Play' }],
  });
  const r = await findListings(client, { name: 'Shopify', maker: 'Shopify' }, { fetchImpl: fakeApple([{ trackId: 371294472, trackName: 'Shopify: Sell. Run a business.', sellerName: 'Shopify Inc.', bundleId: 'com.jadedpixel.shopify', sellerUrl: 'https://www.shopify.com' }]) });
  assert.equal(r.g2.id, 'shopify');
  assert.equal(r.appstore.id, '371294472');
  assert.equal(r.play.id, 'com.shopify.mobile');
});

test('skips Google Play when the App Store has no app (name-alike apps)', async () => {
  const client = fakeClient({
    'g2.com': [{ url: 'https://www.g2.com/products/dentrix/reviews', title: 'Dentrix Reviews 2026' }],
    'play.google.com': [{ url: 'https://play.google.com/store/apps/details?id=com.someclinic.app', title: 'Dentrix Patient Portal - Apps on Google Play' }],
  });
  const r = await findListings(client, { name: 'Dentrix', maker: 'Henry Schein' }, { fetchImpl: fakeApple([{ trackId: 1, trackName: 'Dentrix Notes', sellerName: 'Someone' }]) });
  assert.equal(r.appstore, null);
  assert.equal(r.play, null);
  assert.equal(r.g2.id, 'dentrix');
});

test('matches a product inside a longer store name', async () => {
  const client = fakeClient({ 'g2.com': [{ url: 'https://www.g2.com/products/abc-trainerize/reviews', title: 'ABC Trainerize Reviews 2026' }] });
  const r = await findListings(client, { name: 'Trainerize', maker: 'ABC Fitness' }, { fetchImpl: fakeApple([{ trackId: 9, trackName: 'TrueCoach', sellerName: 'TrueCoach, Inc.' }, { trackId: 516851502, trackName: 'Fitness App (ABC Trainerize)', sellerName: 'TSR Gym Technik Ltd.', sellerUrl: 'https://trainerize.com', bundleId: 'com.trainerize.Trainerize' }]) });
  assert.equal(r.appstore.id, '516851502');
  assert.equal(r.g2.id, 'abc-trainerize');
});

test('leaves out same-name apps by another maker and look-alike names', async () => {
  const client = fakeClient({
    'g2.com': [{ url: 'https://www.g2.com/products/compass-ai/reviews', title: 'Compass AI Reviews 2026' }, { url: 'https://www.g2.com/products/canvas-lms/reviews', title: 'Canvas LMS Reviews' }],
    'play.google.com': [{ url: 'https://play.google.com/store/apps/details?id=net.androgames.compass', title: 'Compass - Apps on Google Play' }],
  });
  const compass = await findListings(client, { name: 'Compass', maker: 'Compass, Inc.' }, { fetchImpl: fakeApple([{ trackId: 1, trackName: 'Compass', sellerName: 'Apple Inc.', bundleId: 'com.apple.compass' }]) });
  assert.equal(compass.appstore, null);
  assert.equal(compass.play, null);
  assert.equal(compass.g2, null);
  const zelle = await findListings(client, { name: 'Zelle', maker: 'Early Warning Services' }, { fetchImpl: fakeApple([{ trackId: 2, trackName: 'Zelle Track', sellerName: 'Zelle Track LLC' }]) });
  assert.equal(zelle.appstore, null);
  const acuvate = await findListings(fakeClient({ 'g2.com': [{ url: 'https://www.g2.com/products/acuvate-compass/reviews', title: 'Compass Reviews 2026' }] }), { name: 'Compass', maker: 'Compass, Inc.' }, { fetchImpl: fakeApple([]) });
  assert.equal(acuvate.g2, null);
  const canva = await findListings(client, { name: 'Canva', maker: 'Canva' }, { fetchImpl: fakeApple([]) });
  assert.equal(canva.g2, null);
});

test('matches Google Play by the iOS bundle prefix (Notion, Steam)', async () => {
  const client = fakeClient({
    'g2.com': [],
    'play.google.com': [
      { url: 'https://play.google.com/store/apps/details?id=com.fake.steamclone', title: 'Steam Deals - Apps on Google Play' },
      { url: 'https://play.google.com/store/apps/details?id=com.valvesoftware.android.steam.community', title: 'Steam - Apps on Google Play' },
    ],
  });
  const r = await findListings(client, { name: 'Steam', maker: 'Valve' }, { fetchImpl: fakeApple([{ trackId: 495369748, trackName: 'Steam Mobile', sellerName: 'Valve Corporation', sellerUrl: 'https://store.steampowered.com/mobile', bundleId: 'com.valvesoftware.Steam' }]) });
  assert.equal(r.play.id, 'com.valvesoftware.android.steam.community');
});
