// Whinelist page. Plain JS, no build step. Every bit of scraped text goes in through textContent.

import { LOGOS } from './logos.js';

const $ = (id) => document.getElementById(id);
const SOURCE = { reddit: 'Reddit', hackernews: 'Hacker News', appstore: 'App Store', play: 'Google Play', g2: 'G2', news: 'News' };
const COLOR = { reddit: '#ff4500', hackernews: '#f0652f', appstore: '#0d96f6', play: '#01875f', g2: '#ff492c', news: '#6b7280' };
const NEWS_PATH = 'M3 5a1 1 0 0 1 1-1h13a1 1 0 0 1 1 1v13a1 1 0 0 0 2 0V8h1a1 1 0 0 1 1 1v9a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V5Zm4 2v4h7V7H7Zm0 6v1.6h7V13H7Zm0 3.4V18h7v-1.6H7Z';
const PAGE = 10;
const state = { me: null, report: null, theme: null, shown: PAGE, id: null, tab: 'answer' };

const fmt = (n) => (n >= 10000 ? Math.round(n / 1000) + 'k' : n >= 1000 ? (n / 1000).toFixed(1).replace('.0', '') + 'k' : String(n ?? 0));
const cap = (s) => String(s || '').replace(/^\w/, (c) => c.toUpperCase());
const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : '#');
const clean = (s) => String(s || '').replace(/\*\*|__/g, '');
const norm = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const where = (it) => String(it.where || '').replace(/^(App Store|Google Play|G2) · /, '');

function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null) e.append(kid);
  return e;
}

// A source logo: the brand mark in white on the brand colour. Paths are fixed strings from logos.js.
function logo(source) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', LOGOS[source]?.path || NEWS_PATH);
  svg.append(path);
  const box = el('span', { class: 'logo boxed', title: SOURCE[source] || source, style: `--c:${COLOR[source] || COLOR.news}` });
  box.append(svg);
  return box;
}

// --- account and free scans --------------------------------------------------

async function loadMe() {
  try {
    state.me = await fetch('/api/me').then((r) => r.json());
  } catch {
    state.me = null;
  }
  const me = state.me;
  const pill = $('free-pill');
  if (!me) return;
  if (me.signedIn) {
    pill.textContent = 'Using your Context credits';
    $('signout').hidden = false;
    $('signin').hidden = true;
  } else {
    pill.textContent = me.siteFull ? 'Free scans used up today' : `${me.freeLeft} of ${me.freeLimit} free scans left`;
    $('signin').hidden = !me.signInAvailable;
    $('signout').hidden = true;
  }
  pill.hidden = false;
}

$('signin').onclick = () => (location.href = '/auth/login');
$('signout').onclick = async () => {
  await fetch('/auth/logout', { method: 'POST' });
  loadMe();
};

function notice(message, { signIn = false } = {}) {
  const n = $('notice');
  n.replaceChildren(el('span', { text: message }));
  if (signIn && state.me?.signInAvailable && !state.me?.signedIn) {
    n.append(el('button', { class: 'btn-primary', type: 'button', text: 'Sign in with Context', onclick: () => (location.href = '/auth/login') }));
  }
  n.hidden = !message;
}

// --- landing: sources strip and the preview window ---------------------------

$('sources').replaceChildren(
  el('span', { class: 'label', text: 'Reads' }),
  ...['reddit', 'hackernews', 'appstore', 'play', 'g2', 'news'].map((s) => el('span', { class: 'logo-item' }, logo(s), SOURCE[s])),
);

function renderPreview(r, slug) {
  const a = r.answer;
  if (!a?.problems?.length) return;
  const max = Math.max(...a.problems.map((p) => p.evidence.length));
  const top = a.problems[0];
  // A quote long enough to say something, from the top problems.
  const q = a.problems.flatMap((p) => p.evidence).find((e) => { const n = clean(e.quote).length; return n >= 50 && n <= 170; }) || top.evidence[0];
  $('pv-url').textContent = `whinelist · ${r.topic}`;
  $('pv-body').replaceChildren(
    el('div', {},
      el('p', { class: 'eyebrow', text: `${fmt(r.total)} posts read` }),
      el('h3', { class: 'pv-title', text: cap(r.topic) }),
      el('p', { class: 'pv-summary', text: a.summary?.split(/(?<=\.)\s/)[0] || '' }),
      el('ol', { class: 'pv-rows' }, ...a.problems.slice(0, 5).map((p, i) => el('li', {},
        el('b', { text: String(i + 1) }), el('span', { text: p.title }), el('small', { text: `${p.evidence.length} posts` }),
        el('span', { class: 'bar' }, el('i', { style: `width:${(p.evidence.length / max) * 100}%` })))))),
    el('div', { class: 'pv-side' },
      top.build ? el('div', { class: 'pv-card' }, el('span', { class: 'k', text: 'What to build' }), top.build) : null,
      q ? el('div', { class: 'pv-card' }, el('q', { text: clean(q.quote || q.title) }), el('small', {}, logo(q.source), where(q))) : null,
      a.tools?.length ? el('div', { class: 'pv-card' }, el('span', { class: 'k', text: 'They complain about' }), a.tools.slice(0, 4).map((t) => t.name).join(', ')) : null),
  );
  const win = $('preview').querySelector('.window');
  win.style.cursor = 'pointer';
  win.onclick = () => openSample(slug);
  $('preview').hidden = false;
}

// --- scanning ----------------------------------------------------------------

$('more-toggle').onclick = () => {
  const open = $('more').hidden;
  $('more').hidden = !open;
  $('more-toggle').setAttribute('aria-expanded', String(open));
  $('more-toggle').textContent = open ? '− Hide competitor reviews' : "+ Add a competitor's reviews";
};

for (const chip of $('chips').querySelectorAll('button')) {
  chip.onclick = () => {
    $('topic').value = chip.textContent;
    $('form').requestSubmit();
  };
}

let stepTimers = [];
function showProgress(topic) {
  $('progress-title').textContent = `Scanning "${topic}"…`;
  const steps = [...$('steps').children];
  steps.forEach((s) => (s.className = ''));
  $('progress').hidden = false;
  $('results').hidden = true;
  $('preview').hidden = true;
  $('progress').scrollIntoView({ behavior: 'smooth', block: 'center' });
  // The server answers in one go (about 30–45 seconds), so the steps move on a timer and all tick on arrival.
  const at = [0, 1500, 4000, 7000, 10000, 15000, 20000];
  stepTimers = at.map((ms, i) => setTimeout(() => {
    steps.forEach((s, j) => (s.className = j < i ? 'done' : j === i ? 'on' : ''));
  }, ms));
}
function endProgress(ok) {
  stepTimers.forEach(clearTimeout);
  if (ok) [...$('steps').children].forEach((s) => (s.className = 'done'));
  $('progress').hidden = true;
}

$('form').onsubmit = async (e) => {
  e.preventDefault();
  const topic = $('topic').value.trim();
  if (!topic) return;
  notice('');
  $('form').querySelector('.go').disabled = true;
  showProgress(topic);
  try {
    const r = await fetch('/api/scan', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ topic, g2: $('g2').value, appstore: $('appstore').value, play: $('play').value }),
    });
    const data = await r.json().catch(() => ({}));
    endProgress(r.ok);
    if (!r.ok) {
      notice(data.message || 'Something went wrong. Try again in a minute.', { signIn: ['limit', 'site_full', 'credits'].includes(data.error) });
      $('hero').scrollIntoView({ behavior: 'smooth' });
      return;
    }
    history.pushState(null, '', '/r/' + data.id);
    render(data.report, data.id, data.cached ? 'Saved result from the last 24 hours, no credits used' : null);
  } catch {
    endProgress(false);
    notice('Could not reach the server. Check your connection and try again.');
  } finally {
    $('form').querySelector('.go').disabled = false;
    loadMe();
  }
};

// --- report ------------------------------------------------------------------

function setTab(name) {
  state.tab = name;
  for (const b of $('tabs').querySelectorAll('button')) b.setAttribute('aria-selected', String(b.dataset.tab === name));
  for (const t of ['answer', 'money', 'posts', 'sources']) $('tab-' + t).hidden = t !== name;
}
for (const b of $('tabs').querySelectorAll('button')) {
  b.onclick = () => {
    setTab(b.dataset.tab);
    // A new tab starts at its top, so a short tab is not opened half scrolled past.
    if ($('tabs').getBoundingClientRect().top < 70) window.scrollTo({ top: $('tabs').getBoundingClientRect().top + scrollY - 80 });
  };
}

function tabLabel(id, text, count) {
  $(id).replaceChildren(text, count != null ? el('span', { class: 'count', text: fmt(count) }) : null);
}

// What the scan cost in Context credits, step by step, and how far a free account goes.
const FREE_CREDITS = 1000;
function renderCost(report) {
  const c = report.cost;
  $('cost-wrap').hidden = !c || !report.credits;
  if (!c || !report.credits) return;
  const names = (report.products || []).map((p) => p.name).join(' and ');
  const rows = [
    ['Reddit: communities, top posts and searches', c.reddit],
    ['News, last 90 days', c.news],
    [names ? `Finding the apps they use (${names})` : 'Finding the apps they use', c.lookup],
    [names ? `App Store, Google Play and G2 reviews of ${names}` : 'App Store, Google Play and G2 reviews', c.reviews],
  ].filter(([, n]) => n);
  const credits = (n) => `${n} credit${n === 1 ? '' : 's'}`;
  $('cost').replaceChildren(
    ...rows.map(([label, n]) => el('li', {}, el('span', { text: label }), el('b', { text: credits(n) }))),
    el('li', { class: 'free' }, el('span', { text: 'Hacker News, App Store search and the written answer' }), el('b', { text: 'free' })),
    el('li', { class: 'total' }, el('span', { text: 'Total' }), el('b', { text: credits(report.credits) })),
  );
  $('cost-note').textContent = `A free Context.dev account has ${FREE_CREDITS.toLocaleString("en-US")} credits a month: about ${Math.floor(FREE_CREDITS / report.credits)} scans like this one.`;
}

function render(report, id, note, scroll = true) {
  state.report = report;
  state.id = id;
  const first = report.themes.find((t) => t.count) || report.themes[0];
  state.theme = first.id;
  state.shown = PAGE;
  const a = report.answer;
  const hasAnswer = !!a?.problems?.length;

  $('r-eyebrow').textContent = note || 'Report · ' + new Date(report.ranAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  $('r-title').textContent = cap(report.topic);
  $('r-meta').replaceChildren(
    el('span', { class: 'stat' }, el('b', { text: fmt(report.total) }), ' read'),
    el('span', { class: 'stat' }, el('b', { text: fmt(report.matched) }), ' matched'),
    ...Object.entries(report.sources).filter(([, v]) => v).map(([k, v]) => el('span', { class: 'src-count', title: SOURCE[k] }, logo(k), fmt(v))),
  );
  $('share').hidden = !id;
  document.title = `${cap(report.topic)}: Whinelist`;

  tabLabel('t-answer', 'Answer', hasAnswer ? a.problems.length : null);
  tabLabel('t-money', 'Products & money', hasAnswer ? a.tools?.length || null : null);
  tabLabel('t-posts', 'All posts', report.matched);
  tabLabel('t-sources', 'Sources', report.communities.length);
  $('t-answer').hidden = !hasAnswer;
  $('t-money').hidden = !hasAnswer || (!a.tools?.length && !a.spend);

  $('communities').replaceChildren(...report.communities.map((c) =>
    el('a', { href: `https://www.reddit.com/r/${encodeURIComponent(c.name)}/`, target: '_blank', rel: 'noopener', class: c.read ? 'read' : null, title: c.read ? 'Read for this report' : null },
      logo('reddit'), 'r/' + c.name, c.members != null ? el('b', { text: fmt(c.members) }) : null)));

  if (hasAnswer) renderAnswer(a);
  renderRail();
  renderTheme();

  renderCost(report);

  $('hot').replaceChildren(...report.hot.slice(0, 8).map((it) => el('li', {},
    el('a', { href: safeUrl(it.url), target: '_blank', rel: 'noopener', text: it.title }),
    el('small', {}, logo(it.source), [where(it), it.score ? fmt(it.score) + ' points' : null, it.comments ? fmt(it.comments) + ' comments' : null].filter(Boolean).join(' · ')))));
  $('news-wrap').hidden = !report.news?.length;
  $('news').replaceChildren(...(report.news || []).slice(0, 6).map((it) => el('li', {},
    el('a', { href: safeUrl(it.url), target: '_blank', rel: 'noopener', text: it.title }),
    el('small', {}, logo('news'), [it.where, it.date].filter(Boolean).join(' · ')))));

  setTab(hasAnswer ? 'answer' : 'posts');
  document.body.classList.add('reporting');
  $('preview').hidden = true;
  $('results').hidden = false;
  $('progress').hidden = true;
  if (scroll) $('results').scrollIntoView({ behavior: 'smooth', block: 'start' });
  else window.scrollTo(0, 0);
}

// One linked post under a problem, with its post title when the quote is a single line from it.
// A one-word quote ("Frustrated.") says little, so the post title leads instead.
const lead = (it) => (clean(it.quote).length < 30 && it.title ? it.title : clean(it.quote || it.title));
const evItem = (it) => el('li', {},
  el('a', { href: safeUrl(it.url), target: '_blank', rel: 'noopener', text: '“' + lead(it) + '”' }),
  it.title && norm(it.title) !== norm(lead(it)) ? el('span', { class: 'ev-title', text: 'in “' + it.title + '”' }) : null,
  el('small', {}, logo(it.source), [where(it), it.score ? fmt(it.score) + ' points' : null, it.comments ? fmt(it.comments) + ' comments' : null, it.rating ? it.rating + '★' : null].filter(Boolean).join(' · ')));

function renderAnswer(a) {
  $('a-summary').textContent = a.summary || '';
  const max = Math.max(...a.problems.map((p) => p.evidence.length));
  $('a-problems').replaceChildren(...a.problems.map((p, i) => {
    const SHOW = 2;
    const list = el('ul', { class: 'ev' }, ...p.evidence.slice(0, SHOW).map(evItem));
    const more = p.evidence.length > SHOW
      ? el('button', { class: 'ev-more', type: 'button', text: `See all ${p.evidence.length} posts →`, onclick: (e) => { list.replaceChildren(...p.evidence.map(evItem)); e.target.remove(); } })
      : null;
    const filled = Math.max(1, Math.round((p.evidence.length / max) * 5));
    return el('li', { class: 'problem' }, el('div', {},
      el('h4', {}, cap(p.title),
        i === 0 ? el('span', { class: 'tag hot', text: 'Biggest' }) : null,
        p.who ? el('span', { class: 'tag', text: p.who }) : null),
      el('div', { class: 'strength', title: `${p.evidence.length} posts` }, ...[0, 1, 2, 3, 4].map((k) => el('i', { class: k < filled ? 'on' : null })),
        el('span', { class: 'sr', text: `${p.evidence.length} posts` })),
      p.detail ? el('p', { text: p.detail }) : null,
      p.build ? el('p', { class: 'build' }, el('b', { text: 'What to build  ' }), p.build) : null,
      list, more));
  }));
  $('a-tools-wrap').hidden = !a.tools?.length;
  $('a-tools').replaceChildren(...(a.tools || []).map((t) => el('li', {},
    el('b', { text: t.name }), t.note ? el('span', { text: t.note }) : null,
    el('div', { class: 'links' }, ...t.evidence.slice(0, 3).map((it, i) => el('a', { href: safeUrl(it.url), target: '_blank', rel: 'noopener', title: it.quote || it.title, text: `Post ${i + 1} ↗` }))))));
  $('a-spend-wrap').hidden = !a.spend;
  $('a-spend').textContent = a.spend || '';
}

function renderRail() {
  const max = Math.max(1, ...state.report.themes.map((t) => t.count));
  $('rail').replaceChildren(...state.report.themes.map((t) =>
    el('button', {
      type: 'button', role: 'tab', 'aria-selected': String(t.id === state.theme), disabled: !t.count,
      onclick: () => { state.theme = t.id; state.shown = PAGE; renderRail(); renderTheme(); },
    },
      el('span', { class: 't', text: t.label }),
      el('span', { class: 'c', text: fmt(t.count) }),
      el('span', { class: 'bar' }, el('i', { style: `width:${t.count ? Math.max(4, (t.count / max) * 100) : 0}%` })))));
}

// When the quote is the post's own title, the link says where it goes instead of repeating it.
function linkText(it) {
  if (!it.title || norm(it.title) === norm(lead(it))) return `Open on ${SOURCE[it.source] || 'the site'} ↗`;
  return it.title + ' ↗';
}

function renderTheme() {
  const t = state.report.themes.find((x) => x.id === state.theme);
  const from = Object.entries(t.bySource || {}).map(([k, v]) => `${SOURCE[k] || k} ${fmt(v)}`).join(', ');
  $('panel-hint').textContent = `${t.hint}. ${fmt(t.count)} found${from ? ': ' + from : ''}.`;
  const items = t.items.slice(0, state.shown);
  $('quotes').replaceChildren(...items.map((it) => el('li', { class: 'quote' },
    el('blockquote', { text: '“' + lead(it) + '”' }),
    el('div', { class: 'meta' },
      el('span', { class: 'src' }, logo(it.source), where(it)),
      it.rating ? el('span', { text: it.rating + '★' }) : null,
      it.score ? el('span', { text: fmt(it.score) + ' points' }) : null,
      it.comments ? el('span', { text: fmt(it.comments) + ' comments' }) : null,
      it.date ? el('span', { text: it.date }) : null,
      el('a', { class: 'title', href: safeUrl(it.url), target: '_blank', rel: 'noopener', text: linkText(it) })))));
  $('show-more').hidden = t.items.length <= state.shown;
}
$('show-more').onclick = () => { state.shown += PAGE; renderTheme(); };

$('share').onclick = async () => {
  try {
    await navigator.clipboard.writeText(shareUrl());
    $('share').textContent = 'Link copied';
    setTimeout(() => ($('share').textContent = 'Copy link'), 1600);
  } catch { /* clipboard blocked: leave the button as it is */ }
};
$('again').onclick = () => {
  history.pushState(null, '', '/');
  $('results').hidden = true;
  document.body.classList.remove('reporting');
  $('topic').value = '';
  if ($('pv-body').childElementCount) $('preview').hidden = false;
  $('hero').scrollIntoView({ behavior: 'smooth' });
  $('topic').focus();
};

// --- export ----------------------------------------------------------------

const slug = (s) => String(s || 'report').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const shareUrl = () => location.origin + (state.id ? '/r/' + state.id : location.pathname + location.search);

function toMarkdown(r) {
  const a = r.answer;
  const L = [`# ${cap(r.topic)}: what they complain about`, '', `${fmt(r.total)} posts and reviews read on ${new Date(r.ranAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}. Report: ${shareUrl()}`, ''];
  if (a?.problems?.length) {
    if (a.summary) L.push(a.summary, '');
    L.push('## Top problems, ranked', '');
    a.problems.forEach((p, i) => {
      L.push(`### ${i + 1}. ${cap(p.title)}${p.who ? ` (${p.who})` : ''}`, '');
      if (p.detail) L.push(p.detail, '');
      if (p.build) L.push(`**What to build:** ${p.build}`, '');
      L.push(...p.evidence.map((e) => `- "${lead(e)}" ([${where(e) || SOURCE[e.source]}](${safeUrl(e.url)}))`), '');
    });
    if (a.tools?.length) L.push('## Products they complain about', '', ...a.tools.map((t) => `- **${t.name}**${t.note ? ': ' + t.note : ''}${t.evidence[0] ? ` ([post](${safeUrl(t.evidence[0].url)}))` : ''}`), '');
    if (a.spend) L.push('## What they spend', '', a.spend, '');
  }
  for (const t of r.themes.filter((x) => x.count)) {
    L.push(`## ${t.label} (${fmt(t.count)})`, '', ...t.items.slice(0, 10).map((e) => `- "${lead(e)}" ([${where(e) || SOURCE[e.source]}](${safeUrl(e.url)}))`), '');
  }
  L.push('---', 'Made with Whinelist. Public posts only; check each link before you build.');
  return L.join('\n');
}

// Cells that start with = + - @ would run as formulas in a spreadsheet, so they get a leading quote.
const cell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
function toCsv(r) {
  const rows = [['theme', 'source', 'where', 'quote', 'post title', 'url', 'points', 'comments', 'rating', 'date']];
  for (const t of r.themes) for (const e of t.items) rows.push([t.label, SOURCE[e.source] || e.source, where(e), clean(e.quote), e.title, safeUrl(e.url), e.score, e.comments, e.rating || '', e.date]);
  return rows.map((row) => row.map(cell).join(',')).join('\r\n');
}

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = el('a', { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

for (const b of document.querySelectorAll('[data-export]')) {
  b.onclick = async () => {
    const r = state.report;
    if (!r) return;
    const kind = b.dataset.export;
    if (kind === 'md') download(`${slug(r.topic)}-whinelist.md`, toMarkdown(r), 'text/markdown');
    if (kind === 'csv') download(`${slug(r.topic)}-posts.csv`, '\ufeff' + toCsv(r), 'text/csv');
    if (kind === 'copy') {
      try { await navigator.clipboard.writeText(toMarkdown(r)); b.querySelector('b').textContent = 'Copied'; setTimeout(() => (b.querySelector('b').textContent = 'Copy as text'), 1600); } catch { /* clipboard blocked */ }
    }
    $('export').open = false;
  };
}
document.addEventListener('click', (e) => { if (!$('export').contains(e.target)) $('export').open = false; });

// --- gallery -----------------------------------------------------------------

async function loadGallery() {
  const list = await fetch('/samples/index.json').then((r) => (r.ok ? r.json() : [])).catch(() => []);
  $('gallery-wrap').hidden = !list.length;
  $('gallery').replaceChildren(...list.map((s) => el('button', {
    class: 'card', type: 'button', onclick: () => openSample(s.slug),
    onpointermove: (e) => { const b = e.currentTarget.getBoundingClientRect(); e.currentTarget.style.setProperty('--mx', `${e.clientX - b.left}px`); e.currentTarget.style.setProperty('--my', `${e.clientY - b.top}px`); },
  },
    el('h3', { text: cap(s.topic) }),
    el('p', { class: 'top-problem' }, s.top ? el('b', { text: 'Top problem: ' }) : null, s.top || clean(s.quote)),
    el('div', { class: 'nums' }, el('span', { text: `${fmt(s.total)} posts` }), s.problems ? el('span', { text: `${s.problems} problems` }) : null))));
  // The landing preview uses a real sample report.
  const pick = list.find((s) => s.slug === 'shopify-merchants' && s.problems) || list.find((s) => s.problems);
  if (pick && $('results').hidden) {
    const r = await fetch(`/samples/${pick.slug}.json`).then((x) => (x.ok ? x.json() : null)).catch(() => null);
    if (r && $('results').hidden) renderPreview(r, pick.slug);
  }
}

async function openSample(slug, scroll = true) {
  const report = await fetch(`/samples/${encodeURIComponent(slug)}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!report) return notice("Couldn't open that report.");
  history.pushState(null, '', '/s/' + encodeURIComponent(slug));
  render(report, null, 'Sample report', scroll);
  $('share').hidden = false;
}

// --- start -------------------------------------------------------------------

async function route() {
  const m = location.pathname.match(/^\/r\/([a-f0-9]{10})$/);
  const sample = location.pathname.match(/^\/s\/([a-z0-9-]+)$/)?.[1] || new URLSearchParams(location.search).get('sample');
  if (m) {
    const data = await fetch('/api/report/' + m[1]).then((r) => r.json()).catch(() => null);
    if (data?.report) render(data.report, data.id, null, false);
    else notice(data?.message || 'That report has expired. Run the scan again.');
  } else if (sample) {
    openSample(sample, false);
  } else {
    $('results').hidden = true;
    document.body.classList.remove('reporting');
  }
}

const signin = new URLSearchParams(location.search).get('signin');
if (signin === 'ok') notice('');
if (signin === 'declined') notice('Sign-in was cancelled. You can still use your free scans.');
if (signin === 'failed') notice("Sign-in didn't work. Try again in a minute.");
if (signin) history.replaceState(null, '', '/');

window.addEventListener('popstate', route);
loadMe();
route();
loadGallery();

// Search box placeholder types out example audiences, so the hint never gets cut off.
(function typePlaceholder() {
  const input = $('topic');
  if (!input || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const words = ['dentists', 'Shopify merchants', 'night-shift nurses', 'Etsy sellers', 'podcasters', 'indie game developers', 'landlords'];
  let w = 0, n = 0, deleting = false;
  function tick() {
    if (document.hidden || input.value || document.activeElement === input) {
      input.placeholder = 'Any audience…';
      return setTimeout(tick, 600);
    }
    const word = words[w];
    n += deleting ? -1 : 1;
    input.placeholder = 'Try ' + word.slice(0, n) + '|';
    let wait = deleting ? 35 : 70 + Math.random() * 60;
    if (!deleting && n === word.length) { deleting = true; wait = 1600; }
    else if (deleting && n === 0) { deleting = false; w = (w + 1) % words.length; wait = 350; }
    setTimeout(tick, wait);
  }
  setTimeout(tick, 600);
})();
