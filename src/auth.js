// "Sign in with Context": connects a visitor's own Context.dev account so their scans run on their credits.
// OAuth 2 with PKCE, as in https://docs.context.dev/oauth-apps/connect.md
// The session cookie holds only a random id. Tokens live in KV, encrypted with SESSION_SECRET (AES-GCM),
// and never reach the browser.

const AUTHORIZE_URL = 'https://www.context.dev/oauth2/authorize';
const TOKEN_URL = 'https://www.context.dev/oauth2/token';
const REVOKE_URL = 'https://www.context.dev/oauth2/revoke';
const COOKIE = 'pf_sid';
const SESSION_TTL = 60 * 60 * 24 * 30; // refresh tokens last 30 days from their last use

export const authConfigured = (env) => !!(env.CONTEXT_CLIENT_ID && env.CONTEXT_CLIENT_SECRET && env.SESSION_SECRET);

const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const random = (n) => b64url(crypto.getRandomValues(new Uint8Array(n)));

async function aesKey(secret) {
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
async function seal(env, data) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(env.SESSION_SECRET), new TextEncoder().encode(JSON.stringify(data)));
  return b64url(iv) + '.' + b64url(ct);
}
async function open(env, sealed) {
  try {
    const [iv, ct] = sealed.split('.');
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64url(iv) }, await aesKey(env.SESSION_SECRET), fromB64url(ct));
    return JSON.parse(new TextDecoder().decode(pt));
  } catch {
    return null;
  }
}

function sessionId(req) {
  const m = (req.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]{20,})`));
  return m?.[1] || null;
}
const cookie = (sid, maxAge) => `${COOKIE}=${sid}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;

async function loadSession(env, sid) {
  if (!sid || !authConfigured(env)) return null;
  const sealed = await env.CACHE.get('sess:' + sid);
  return sealed ? open(env, sealed) : null;
}
async function saveSession(env, sid, data) {
  await env.CACHE.put('sess:' + sid, await seal(env, data), { expirationTtl: SESSION_TTL });
}

const redirectUri = (env, req) => (env.PUBLIC_URL || new URL(req.url).origin) + '/auth/callback';

/** GET /auth/login: send the visitor to Context.dev. */
export async function login(req, env) {
  if (!authConfigured(env)) return new Response('Sign in with Context is not set up on this server yet.', { status: 503 });
  const sid = sessionId(req) || random(24);
  const verifier = random(48);
  const state = random(24);
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const current = (await loadSession(env, sid)) || {};
  await saveSession(env, sid, { ...current, pending: { verifier, state } });
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: env.CONTEXT_CLIENT_ID,
    redirect_uri: redirectUri(env, req),
    scope: 'data:execute',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  });
  // Context shows this logo on its approve screen. It must be HTTPS on the same site as the redirect.
  const site = new URL(redirectUri(env, req)).origin;
  if (site.startsWith('https://')) params.set('logo_uri', site + '/logo.png');
  return new Response(null, { status: 302, headers: { location: `${AUTHORIZE_URL}?${params}`, 'set-cookie': cookie(sid, SESSION_TTL) } });
}

/** GET /auth/callback: swap the code for tokens and keep them in the session. */
export async function callback(req, env) {
  const url = new URL(req.url);
  const sid = sessionId(req);
  const session = await loadSession(env, sid);
  const pending = session?.pending;
  if (!pending || url.searchParams.get('state') !== pending.state) return new Response('This sign-in link has expired. Go back and try again.', { status: 400 });
  delete session.pending;
  const code = url.searchParams.get('code');
  if (!code) {
    await saveSession(env, sid, session);
    return Response.redirect(new URL('/?signin=declined', url).toString(), 302);
  }
  const r = await fetch(TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      code_verifier: pending.verifier,
      redirect_uri: redirectUri(env, req),
      client_id: env.CONTEXT_CLIENT_ID,
      client_secret: env.CONTEXT_CLIENT_SECRET,
    }),
  });
  if (!r.ok) {
    await saveSession(env, sid, session);
    return Response.redirect(new URL('/?signin=failed', url).toString(), 302);
  }
  const t = await r.json();
  session.tokens = { access: t.access_token, refresh: t.refresh_token, expiresAt: Date.now() + t.expires_in * 1000 };
  await saveSession(env, sid, session);
  return Response.redirect(new URL('/?signin=ok', url).toString(), 302);
}

/** POST /auth/logout: end the connection at Context.dev, then forget it here. */
export async function logout(req, env) {
  const sid = sessionId(req);
  const session = await loadSession(env, sid);
  if (session?.tokens?.refresh) {
    await fetch(REVOKE_URL, { method: 'POST', body: new URLSearchParams({ token: session.tokens.refresh }) }).catch(() => {});
  }
  if (sid) await env.CACHE.delete('sess:' + sid);
  return new Response(JSON.stringify({ ok: true }), { headers: { 'content-type': 'application/json', 'set-cookie': cookie('x'.repeat(24), 0) } });
}

/**
 * The visitor's access token, refreshed when it is within a minute of expiring.
 * Returns null when they are not signed in, or when the connection has ended.
 */
export async function accessToken(req, env) {
  const sid = sessionId(req);
  const session = await loadSession(env, sid);
  const t = session?.tokens;
  if (!t) return null;
  if (t.expiresAt - Date.now() > 60_000) return t.access;
  const r = await fetch(TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: t.refresh, client_id: env.CONTEXT_CLIENT_ID, client_secret: env.CONTEXT_CLIENT_SECRET }),
  });
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    if (err.error === 'invalid_grant') {
      delete session.tokens;
      await saveSession(env, sid, session);
    }
    return null;
  }
  const n = await r.json();
  // Save the new refresh token before using the new access token: the old one stops working.
  session.tokens = { access: n.access_token, refresh: n.refresh_token, expiresAt: Date.now() + n.expires_in * 1000 };
  await saveSession(env, sid, session);
  return n.access_token;
}

export async function signedIn(req, env) {
  const session = await loadSession(env, sessionId(req));
  return !!session?.tokens;
}
