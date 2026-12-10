// Pain Finder page. Plain JS, no build step. Every bit of scraped text goes in through textContent.

const $ = (id) => document.getElementById(id);
const SOURCE = { reddit: 'Reddit', hackernews: 'Hacker News', appstore: 'App Store', play: 'Google Play', g2: 'G2', news: 'News' };
const PAGE = 10;
const state = { me: null, report: null, theme: null, shown: PAGE, id: null };

const fmt = (n) => (n >= 10000 ? Math.round(n / 1000) + 'k' : n >= 1000 ? (n / 1000).toFixed(1).replace('.0', '') + 'k' : String(n));
const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : '#');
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
    pill.textContent = me.siteFull ? 'Free scans used up today' : `${me.freeLeft} of ${me.freeLimit} free scans left today`;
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
    n.append(el('button', { class: 'btn-dark', type: 'button', text: 'Sign in with Context', onclick: () => (location.href = '/auth/login') }));
  }
  n.hidden = !message;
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
  $('progress').scrollIntoView({ behavior: 'smooth', block: 'center' });
  // The server answers in one go (about 20–35 seconds), so the steps move on a timer and all tick on arrival.
  const at = [0, 1500, 4000, 6500, 9500, 13000];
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

function render(report, id, note) {
  state.report = report;
  state.id = id;
  const first = report.themes.find((t) => t.count) || report.themes[0];
  state.theme = first.id;
  state.shown = PAGE;

  $('r-eyebrow').textContent = note || 'Report · ' + new Date(report.ranAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  $('r-title').textContent = report.topic.replace(/^\w/, (c) => c.toUpperCase());
  const mix = Object.entries(report.sources).map(([k, v]) => `${fmt(v)} ${SOURCE[k] || k}`).join(' · ');
  $('r-meta').textContent = `${fmt(report.total)} posts and reviews read, ${fmt(report.matched)} matched a theme. ${mix}`;
  $('share').hidden = !id;
  document.title = `${report.topic}: Pain Finder`;

  $('communities').replaceChildren(...report.communities.map((c) =>
    el('a', { href: `https://www.reddit.com/r/${encodeURIComponent(c.name)}/`, target: '_blank', rel: 'noopener', class: c.read ? 'read' : null, title: c.read ? 'Read for this report' : null },
      'r/' + c.name, c.members != null ? el('b', { text: fmt(c.members) }) : null)));

  renderAnswer(report.answer);
  renderRail();
  renderTheme();

  $('hot').replaceChildren(...report.hot.slice(0, 8).map((it) => el('li', {},
    el('a', { href: safeUrl(it.url), target: '_blank', rel: 'noopener', text: it.title }),
    el('small', { text: [it.where, it.score ? fmt(it.score) + ' points' : null, it.comments ? fmt(it.comments) + ' comments' : null].filter(Boolean).join(' · ') }))));
  $('news-wrap').hidden = !report.news?.length;
  $('news').replaceChildren(...(report.news || []).slice(0, 6).map((it) => el('li', {},
    el('a', { href: safeUrl(it.url), target: '_blank', rel: 'noopener', text: it.title }),
    el('small', { text: [it.where, it.date].filter(Boolean).join(' · ') }))));

  $('results').hidden = false;
  $('progress').hidden = true;
  $('results').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

const norm = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
// One linked post under a problem or a product, with its post title when the quote is a single line from it.
const evItem = (it) => el('li', {},
  el('a', { href: safeUrl(it.url), target: '_blank', rel: 'noopener', text: '“' + String(it.quote || it.title || '').replace(/\*\*|__/g, '') + '”' }),
  it.title && norm(it.title) !== norm(it.quote) ? el('span', { class: 'ev-title', text: 'in “' + it.title + '”' }) : null,
  el('small', { text: [SOURCE[it.source] || it.source, it.where?.replace(/^(App Store|Google Play|G2) · /, ''), it.score ? fmt(it.score) + ' points' : null, it.comments ? fmt(it.comments) + ' comments' : null, it.rating != null ? it.rating + '★' : null].filter(Boolean).join(' · ') }));

function renderAnswer(a) {
  $('answer').hidden = !a?.problems?.length;
  $('board-h').hidden = !a?.problems?.length;
  if (!a?.problems?.length) return;
  $('a-summary').textContent = a.summary || '';
  $('a-problems').replaceChildren(...a.problems.map((p) => {
    const SHOW = 2;
    const list = el('ul', { class: 'ev' }, ...p.evidence.slice(0, SHOW).map(evItem));
    const more = p.evidence.length > SHOW
      ? el('button', { class: 'ev-more', type: 'button', text: `See all ${p.evidence.length} posts`, onclick: (e) => { list.replaceChildren(...p.evidence.map(evItem)); e.target.remove(); } })
      : null;
    return el('li', { class: 'problem' }, el('div', {},
      el('h4', {}, p.title.replace(/^\w/, (c) => c.toUpperCase()), p.who ? el('span', { class: 'tag', text: p.who }) : null, el('span', { class: 'tag', text: `${p.evidence.length} posts` })),
      p.detail ? el('p', { text: p.detail }) : null,
      p.build ? el('p', { class: 'build' }, el('b', { text: 'What to build: ' }), p.build) : null,
      list, more));
  }));
  $('a-tools-wrap').hidden = !a.tools?.length;
  $('a-tools').replaceChildren(...(a.tools || []).map((t) => el('li', {},
    el('b', { text: t.name }), t.note ? el('span', { text: ' · ' + t.note }) : null,
    ...t.evidence.slice(0, 3).map((it, i) => el('a', { href: safeUrl(it.url), target: '_blank', rel: 'noopener', title: it.quote || it.title, text: `post ${i + 1} ↗` })))));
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

function renderTheme() {
  const t = state.report.themes.find((x) => x.id === state.theme);
  const from = Object.entries(t.bySource || {}).map(([k, v]) => `${SOURCE[k] || k} ${fmt(v)}`).join(', ');
  $('panel-hint').textContent = `${t.hint}. ${fmt(t.count)} found${from ? ': ' + from : ''}.`;
  const items = t.items.slice(0, state.shown);
  $('quotes').replaceChildren(...items.map((it, i) => el('li', { class: 'quote' },
    el('blockquote', { text: '“' + (it.quote || it.title).replace(/\*\*|__/g, '') + '”' }),
    el('div', { class: 'meta' },
      el('span', { class: 'src ' + it.source, text: SOURCE[it.source] || it.source }),
      el('span', { text: it.where.replace(/^(App Store|Google Play|G2) · /, '') }),
      it.rating != null ? el('span', { text: it.rating + '★' }) : null,
      it.score ? el('span', { text: fmt(it.score) + ' points' }) : null,
      it.comments ? el('span', { text: fmt(it.comments) + ' comments' }) : null,
      it.date ? el('span', { text: it.date }) : null,
      el('a', { class: 'title', href: safeUrl(it.url), target: '_blank', rel: 'noopener', text: linkText(it) })))));
  $('show-more').hidden = t.items.length <= state.shown;
}
// When the quote is the post's own title, the link says where it goes instead of repeating it.
function linkText(it) {
  const norm = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  if (!it.title || norm(it.title) === norm(it.quote)) return `Open on ${SOURCE[it.source] || 'the site'} ↗`;
  return it.title + ' ↗';
}
$('show-more').onclick = () => { state.shown += PAGE; renderTheme(); };

$('share').onclick = async () => {
  try {
    await navigator.clipboard.writeText(location.origin + (state.id ? '/r/' + state.id : location.pathname + location.search));
    $('share').textContent = 'Link copied';
    setTimeout(() => ($('share').textContent = 'Copy link'), 1600);
  } catch { /* clipboard blocked: leave the button as it is */ }
};
$('again').onclick = () => {
  history.pushState(null, '', '/');
  $('results').hidden = true;
  $('topic').value = '';
  $('hero').scrollIntoView({ behavior: 'smooth' });
  $('topic').focus();
};

// --- gallery -----------------------------------------------------------------

async function loadGallery() {
  const list = await fetch('/samples/index.json').then((r) => (r.ok ? r.json() : [])).catch(() => []);
  $('gallery-wrap').hidden = !list.length;
  $('gallery').replaceChildren(...list.map((s) => el('button', { class: 'card', type: 'button', onclick: () => openSample(s.slug) },
    el('h3', { text: s.topic.replace(/^\w/, (c) => c.toUpperCase()) }),
    el('p', { text: s.top ? 'Top problem: ' + s.top : s.quote ? '“' + s.quote.replace(/\*\*|__/g, '') + '”' : '' }),
    el('span', { class: 'nums', text: s.problems ? `${fmt(s.total)} posts read · ${s.problems} problems ranked` : `${fmt(s.total)} read · ${fmt(s.pain)} complaints · ${fmt(s.requests)} requests` }))));
}

async function openSample(slug) {
  const report = await fetch(`/samples/${encodeURIComponent(slug)}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!report) return notice("Couldn't open that report.");
  history.pushState(null, '', '/?sample=' + encodeURIComponent(slug));
  render(report, null, 'Sample report');
  $('share').hidden = false;
}

// --- start -------------------------------------------------------------------

async function route() {
  const m = location.pathname.match(/^\/r\/([a-f0-9]{10})$/);
  const sample = new URLSearchParams(location.search).get('sample');
  if (m) {
    const data = await fetch('/api/report/' + m[1]).then((r) => r.json()).catch(() => null);
    if (data?.report) render(data.report, data.id);
    else notice(data?.message || 'That report has expired. Run the scan again.');
  } else if (sample) {
    openSample(sample);
  } else {
    $('results').hidden = true;
  }
}

const signin = new URLSearchParams(location.search).get('signin');
if (signin === 'ok') notice('');
if (signin === 'declined') notice('Sign-in was cancelled. You can still use your free scans.');
if (signin === 'failed') notice("Sign-in didn't work. Try again in a minute.");
if (signin) history.replaceState(null, '', '/');

window.addEventListener('popstate', route);
loadMe();
loadGallery();
route();
