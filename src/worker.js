// Bizlingo Worker: serves the app (static assets) and the /api and /auth routes.
// Sign-in uses Microsoft Entra ID (school Microsoft 365 accounts) and is switched on
// by AUTH_MODE = "entra" plus ENTRA_TENANT_ID and ENTRA_CLIENT_ID. Until then the app runs
// in offline mode and stores progress only in each browser.

export { LiveRoom } from './live.js';

const SESSION_COOKIE = 'bz_session';
const STATE_COOKIE = 'bz_state';
const SESSION_DAYS = 30;
const MAX_XP_PER_ANSWER = 3;
const MAX_BONUS_PER_LESSON = 5;
const MAX_ANSWERS_PER_REQUEST = 60;
const DAILY_XP_CAP = 3000; // raised from 600 so keen students can keep earning
const DAILY_ANSWER_CAP = 2000;
const MODES = new Set(['sk', 'def', 'sen', 'qf', 'nb', 'gm']); // gm = games (sort, order, calculate, word games…)
const COURSES = new Set(['I', 'A', 'E']); // IGCSE Business, A level Business, AS Economics
const TZ = 'Europe/Bratislava';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith('/auth/')) return await handleAuth(request, env, url);
      if (url.pathname.startsWith('/api/')) return await handleApi(request, env, url);
      return env.ASSETS.fetch(request);
    } catch (err) {
      console.error(JSON.stringify({ msg: 'unhandled', path: url.pathname, error: String(err && err.stack || err) }));
      return json({ error: 'Server error' }, 500);
    }
  },
};

/* ---------------- helpers ---------------- */

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}
const bad = (msg, status = 400) => json({ error: msg }, status);

function cookies(request) {
  const out = {};
  for (const part of (request.headers.get('cookie') || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function cookie(name, value, maxAge) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
function b64url(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function randomToken(n = 32) {
  return b64url(crypto.getRandomValues(new Uint8Array(n)));
}
async function sha256(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return b64url(new Uint8Array(d));
}
function decodeJwtPayload(jwt) {
  const part = jwt.split('.')[1];
  const b = atob(part.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((part.length + 3) % 4));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(b, c => c.charCodeAt(0))));
}

// Local calendar date in Bratislava, used for streaks and league periods
function dayIn(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}
function addDays(day, n) {
  const d = new Date(day + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function weekStart(day) {
  const dow = new Date(day + 'T12:00:00Z').getUTCDay(); // 0 = Sunday
  return addDays(day, -((dow + 6) % 7)); // Monday
}
const monthStart = day => day.slice(0, 8) + '01';

function authEnabled(env) {
  return env.AUTH_MODE === 'entra' && env.ENTRA_TENANT_ID && env.ENTRA_CLIENT_ID;
}

// Same-origin check for every state-changing request (CSRF protection)
function sameOrigin(request, url) {
  const origin = request.headers.get('origin');
  return !origin || origin === url.origin;
}

async function currentUser(request, env) {
  const token = cookies(request)[SESSION_COOKIE];
  if (!token) return null;
  const hash = await sha256(token);
  const row = await env.DB.prepare(
    `SELECT u.id, u.email, u.username, u.role, u.hide_from_leagues
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > datetime('now')`
  ).bind(hash).first();
  return row || null;
}

/* ---------------- Microsoft Entra sign-in ---------------- */
// Bizlingo is registered in Entra as a single-page application (SPA). The
// browser redeems the sign-in code with Microsoft (PKCE, no client secret), then
// hands the ID token to this Worker, which checks Microsoft's signature and the
// token's claims before creating a session. Tokens are never stored.

let jwksCache = null; // { keys, at }
async function microsoftKey(tenant, kid) {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!jwksCache || attempt === 1 || Date.now() - jwksCache.at > 3600_000) {
      const r = await fetch(`https://login.microsoftonline.com/${tenant}/discovery/v2.0/keys`);
      if (!r.ok) throw new Error('Could not load Microsoft signing keys');
      jwksCache = { keys: (await r.json()).keys || [], at: Date.now() };
    }
    const jwk = jwksCache.keys.find(k => k.kid === kid);
    if (jwk) return crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  }
  return null;
}
function b64urlBytes(s) {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(b, c => c.charCodeAt(0));
}
async function verifyIdToken(env, idToken, nonce) {
  const parts = String(idToken || '').split('.');
  if (parts.length !== 3) return null;
  let header, claims;
  try { header = JSON.parse(new TextDecoder().decode(b64urlBytes(parts[0]))); claims = decodeJwtPayload(idToken); } catch { return null; }
  if (header.alg !== 'RS256' || !header.kid) return null;
  const key = await microsoftKey(env.ENTRA_TENANT_ID, header.kid);
  if (!key) return null;
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlBytes(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]));
  const now = Math.floor(Date.now() / 1000);
  if (!ok || claims.aud !== env.ENTRA_CLIENT_ID || claims.tid !== env.ENTRA_TENANT_ID ||
      claims.iss !== `https://login.microsoftonline.com/${env.ENTRA_TENANT_ID}/v2.0` || claims.nonce !== nonce ||
      !(claims.exp > now) || (claims.nbf && claims.nbf > now + 300)) {
    console.error(JSON.stringify({ msg: 'id token rejected', sig: ok, aud: claims.aud === env.ENTRA_CLIENT_ID, tid: claims.tid === env.ENTRA_TENANT_ID, nonce: claims.nonce === nonce }));
    return null;
  }
  return claims;
}

const safeJson = v => JSON.stringify(v).replace(/</g, '\\u003c');
function callbackPage(data) {
  return new Response(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Signing in… · Bizlingo</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:700 18px/1.5 system-ui,sans-serif;background:#fbf6f4;color:#2a171b;text-align:center;padding:20px}a{color:#7b1e2e}</style></head>
<body><p id="m">Signing you in…</p><script>
(async()=>{const d=${safeJson(data)};history.replaceState(null,'','/auth/callback');
const fail=t=>{document.getElementById('m').innerHTML=t+'<br><a href="/auth/login">Try again</a>'};
try{const r=await fetch('https://login.microsoftonline.com/'+d.tenant+'/oauth2/v2.0/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},
 body:new URLSearchParams({client_id:d.clientId,grant_type:'authorization_code',code:d.code,redirect_uri:d.redirectUri,code_verifier:d.verifier,scope:'openid profile email'})});
 const t=await r.json();if(!t.id_token)return fail('Microsoft sign-in failed.');
 const s=await fetch('/auth/session',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({state:d.state,id_token:t.id_token})});
 const j=await s.json().catch(()=>({}));if(!s.ok)return fail(j.error||'Sign-in could not be completed.');location.replace('/');
}catch(e){fail('Sign-in could not be completed.')}})();
</script></body></html>`, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
}

async function handleAuth(request, env, url) {
  if (!authEnabled(env)) return bad('School sign-in is not switched on yet.', 404);
  const tenant = env.ENTRA_TENANT_ID;
  const redirectUri = url.origin + '/auth/callback';

  if (url.pathname === '/auth/login' && request.method === 'GET') {
    const state = randomToken(24), nonce = randomToken(24), verifier = randomToken(48);
    const challenge = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
    await env.DB.batch([
      env.DB.prepare(`DELETE FROM auth_states WHERE created_at < datetime('now','-15 minutes')`),
      env.DB.prepare('INSERT INTO auth_states (state, verifier, nonce) VALUES (?, ?, ?)').bind(state, verifier, nonce),
    ]);
    const auth = new URL(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize`);
    auth.search = new URLSearchParams({
      client_id: env.ENTRA_CLIENT_ID, response_type: 'code', redirect_uri: redirectUri, response_mode: 'query',
      scope: 'openid profile email', state, nonce, code_challenge: challenge, code_challenge_method: 'S256',
      prompt: 'select_account',
    }).toString();
    return new Response(null, { status: 302, headers: { location: auth.toString(), 'set-cookie': cookie(STATE_COOKIE, state, 900) } });
  }

  if (url.pathname === '/auth/callback' && request.method === 'GET') {
    const fail = msg => new Response(null, { status: 302, headers: { location: '/?signin_error=' + encodeURIComponent(msg), 'set-cookie': cookie(STATE_COOKIE, '', 0) } });
    if (url.searchParams.get('error')) return fail('Sign-in was cancelled or refused.');
    const state = url.searchParams.get('state'), code = url.searchParams.get('code');
    if (!state || !code || cookies(request)[STATE_COOKIE] !== state) return fail('Sign-in expired. Please try again.');
    const saved = await env.DB.prepare(`SELECT verifier FROM auth_states WHERE state = ? AND created_at > datetime('now','-15 minutes')`).bind(state).first();
    if (!saved) return fail('Sign-in expired. Please try again.');
    return callbackPage({ code, state, verifier: saved.verifier, tenant, clientId: env.ENTRA_CLIENT_ID, redirectUri });
  }

  if (url.pathname === '/auth/session' && request.method === 'POST') {
    if (!sameOrigin(request, url)) return bad('Forbidden', 403);
    const body = await readJson(request);
    const state = body && String(body.state || '');
    if (!state || cookies(request)[STATE_COOKIE] !== state) return bad('Sign-in expired. Please try again.', 400);
    const saved = await env.DB.prepare(`SELECT nonce FROM auth_states WHERE state = ? AND created_at > datetime('now','-15 minutes')`).bind(state).first();
    await env.DB.prepare('DELETE FROM auth_states WHERE state = ?').bind(state).run();
    if (!saved) return bad('Sign-in expired. Please try again.', 400);
    const c = await verifyIdToken(env, body.id_token, saved.nonce);
    if (!c) return bad('Microsoft sign-in could not be verified.', 401);
    const email = String(c.email || c.preferred_username || '').toLowerCase().trim();
    const domain = String(env.ALLOWED_DOMAIN || 'gsedu.sk').toLowerCase();
    if (!email.endsWith('@' + domain)) return bad(`Please sign in with your @${domain} school account.`, 403);

    const isAdmin = email === String(env.ADMIN_EMAIL || '').toLowerCase();
    await env.DB.prepare(
      `INSERT INTO users (email, role, last_seen) VALUES (?, ?, datetime('now'))
       ON CONFLICT(email) DO UPDATE SET last_seen = datetime('now')` + (isAdmin ? `, role = 'admin'` : '')
    ).bind(email, isAdmin ? 'admin' : 'student').run();
    const user = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
    const token = randomToken(32);
    await env.DB.batch([
      env.DB.prepare(`DELETE FROM sessions WHERE expires_at < datetime('now')`),
      env.DB.prepare(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, datetime('now', ?))`).bind(await sha256(token), user.id, `+${SESSION_DAYS} days`),
      env.DB.prepare(`INSERT OR IGNORE INTO user_stats (user_id) VALUES (?)`).bind(user.id),
    ]);
    console.log(JSON.stringify({ msg: 'sign-in', user: user.id }));
    const h = new Headers({ 'content-type': 'application/json', 'cache-control': 'no-store' });
    h.append('set-cookie', cookie(SESSION_COOKIE, token, SESSION_DAYS * 86400));
    h.append('set-cookie', cookie(STATE_COOKIE, '', 0));
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: h });
  }

  if (url.pathname === '/auth/logout' && request.method === 'POST') {
    if (!sameOrigin(request, url)) return bad('Forbidden', 403);
    const token = cookies(request)[SESSION_COOKIE];
    if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
    return json({ ok: true }, 200, { 'set-cookie': cookie(SESSION_COOKIE, '', 0) });
  }
  return bad('Not found', 404);
}

/* ---------------- API ---------------- */

async function readJson(request) {
  if (!(request.headers.get('content-type') || '').includes('application/json')) return null;
  try { return await request.json(); } catch { return null; }
}

async function handleApi(request, env, url) {
  const p = url.pathname, m = request.method;
  if (m !== 'GET' && !sameOrigin(request, url)) return bad('Forbidden', 403);

  if (p === '/api/health') return json({ ok: true, auth: !!authEnabled(env) });
  if (p === '/api/live/new' && m === 'POST') return liveNew(env, await readJson(request));
  if (p === '/api/live/ws' && m === 'GET') {
    const code = url.searchParams.get('code') || '';
    if (!/^\d{6}$/.test(code)) return bad('Enter the 6-digit game code.');
    return env.LIVE.getByName('room-' + code).fetch(request);
  }

  const user = authEnabled(env) ? await currentUser(request, env) : null;

  if (p === '/api/me' && m === 'GET') {
    if (!user) return json({ authEnabled: !!authEnabled(env), user: null });
    return json({ authEnabled: true, user: { id: user.id, username: user.username, role: user.role, email: user.email, hideFromLeagues: !!user.hide_from_leagues } });
  }

  if (!user) return bad('Please sign in.', 401);
  if (p === '/api/leaderboard' && m === 'GET') return leaderboard(env, url, user);

  if (p === '/api/me/username' && m === 'POST') return setUsername(env, user, await readJson(request), user.id);
  if (p === '/api/me/settings' && m === 'POST') {
    const body = await readJson(request);
    if (!body || typeof body.hideFromLeagues !== 'boolean') return bad('Invalid settings.');
    await env.DB.prepare('UPDATE users SET hide_from_leagues = ? WHERE id = ?').bind(body.hideFromLeagues ? 1 : 0, user.id).run();
    return json({ ok: true });
  }
  if (p === '/api/progress' && m === 'GET') return progress(env, user.id);
  if (p === '/api/answers' && m === 'POST') return saveAnswers(env, user, await readJson(request));

  const staff = user.role === 'moderator' || user.role === 'admin';
  if (p.startsWith('/api/mod/')) {
    if (!staff) return bad('Moderators only.', 403);
    if (p === '/api/mod/users' && m === 'GET') return listUsers(env, url);
    const mm = p.match(/^\/api\/mod\/users\/(\d+)(\/username)?$/);
    if (mm && !mm[2] && m === 'GET') return userDetail(env, +mm[1]);
    if (mm && mm[2] && m === 'POST') return setUsername(env, user, await readJson(request), +mm[1]);
  }
  if (p.startsWith('/api/admin/')) {
    if (user.role !== 'admin') return bad('Administrator only.', 403);
    const mm = p.match(/^\/api\/admin\/users\/(\d+)\/role$/);
    if (mm && m === 'POST') return setRole(env, user, +mm[1], await readJson(request));
    const md = p.match(/^\/api\/admin\/users\/(\d+)\/delete$/);
    if (md && m === 'POST') return deleteUser(env, user, +md[1]);
  }
  return bad('Not found', 404);
}

async function setUsername(env, actor, body, targetId) {
  const name = String(body && body.username || '').trim();
  if (!/^[A-Za-z0-9_.-]{3,20}$/.test(name)) return bad('Usernames are 3–20 characters: letters, numbers, dots, dashes or underscores.');
  const target = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(targetId).first();
  if (!target) return bad('User not found.', 404);
  const taken = await env.DB.prepare('SELECT id FROM users WHERE username = ? AND id <> ?').bind(name, targetId).first();
  if (taken) return bad('That username is already taken.', 409);
  const stmts = [env.DB.prepare('UPDATE users SET username = ? WHERE id = ?').bind(name, targetId)];
  if (actor.id !== targetId) stmts.push(env.DB.prepare(`INSERT INTO audit_log (actor_id, action, target_id, detail) VALUES (?, 'rename', ?, ?)`).bind(actor.id, targetId, name));
  await env.DB.batch(stmts);
  return json({ ok: true, username: name });
}

async function progress(env, userId) {
  const today = dayIn();
  const stats = await env.DB.prepare('SELECT xp_total, streak, best_streak, last_day FROM user_stats WHERE user_id = ?').bind(userId).first() || { xp_total: 0, streak: 0, best_streak: 0, last_day: null };
  const live = stats.last_day === today || stats.last_day === addDays(today, -1);
  const { results } = await env.DB.prepare('SELECT term_id, score FROM term_progress WHERE user_id = ?').bind(userId).all();
  const mastery = {};
  for (const r of results) mastery[r.term_id] = r.score;
  return json({ xp: stats.xp_total, streak: live ? stats.streak : 0, bestStreak: stats.best_streak, lastDay: stats.last_day, today, mastery });
}

async function saveAnswers(env, user, body) {
  if (!body || !Array.isArray(body.answers) || !COURSES.has(body.course) || !MODES.has(body.mode)) return bad('Invalid results.');
  if (body.answers.length === 0) return json({ ok: true, xp: 0 });
  if (body.answers.length > MAX_ANSWERS_PER_REQUEST) return bad('Too many answers in one request.');
  const day = dayIn();
  const today = await env.DB.prepare('SELECT xp, answers FROM daily_xp WHERE user_id = ? AND day = ?').bind(user.id, day).first() || { xp: 0, answers: 0 };
  if (today.answers + body.answers.length > DAILY_ANSWER_CAP) return bad('Daily limit reached. Come back tomorrow!', 429);

  // XP is decided here, not by the browser: 3 for a correct answer, 1 with a hint
  // or in quick fire, 0 when wrong. Daily XP is capped so league tables stay fair.
  let room = Math.max(0, DAILY_XP_CAP - today.xp);
  const rows = [];
  let correctCount = 0;
  for (const a of body.answers) {
    const term = Number(a && a.term);
    if (!Number.isInteger(term) || term < (body.mode === 'gm' ? -1 : 0) || term > 100000) return bad('Invalid term.');
    const ok = !!a.ok, hint = !!a.hint;
    let xp = !ok ? 0 : (hint || body.mode === 'qf') ? 1 : (body.mode === 'sk' || body.mode === 'gm') ? 2 : MAX_XP_PER_ANSWER;
    xp = Math.min(xp, room); room -= xp;
    if (ok) correctCount++;
    rows.push({ term, ok, hint, xp });
  }
  let bonus = Math.max(0, Math.min(MAX_BONUS_PER_LESSON, Number(body.bonus) || 0, correctCount));
  bonus = Math.min(bonus, room);
  const gained = rows.reduce((s, r) => s + r.xp, 0) + bonus;

  const stats = await env.DB.prepare('SELECT streak, best_streak, last_day FROM user_stats WHERE user_id = ?').bind(user.id).first() || { streak: 0, best_streak: 0, last_day: null };
  let streak = stats.streak;
  if (correctCount > 0 && stats.last_day !== day) streak = stats.last_day === addDays(day, -1) ? stats.streak + 1 : 1;
  const lastDay = correctCount > 0 ? day : stats.last_day;

  const stmts = [];
  for (const r of rows) {
    stmts.push(env.DB.prepare('INSERT INTO answers (user_id, day, course, mode, term_id, correct, hint, xp) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(user.id, day, body.course, body.mode, r.term, r.ok ? 1 : 0, r.hint ? 1 : 0, r.xp));
    if (r.term >= 0) stmts.push(env.DB.prepare(
      `INSERT INTO term_progress (user_id, term_id, score, seen, wrong) VALUES (?, ?, ?, 1, ?)
       ON CONFLICT(user_id, term_id) DO UPDATE SET
         score = CASE WHEN excluded.score > 0 THEN term_progress.score + 1 ELSE 0 END,
         seen = term_progress.seen + 1, wrong = term_progress.wrong + excluded.wrong`
    ).bind(user.id, r.term, r.ok ? 1 : 0, r.ok ? 0 : 1));
  }
  stmts.push(env.DB.prepare(
    `INSERT INTO daily_xp (user_id, day, xp, answers, correct) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id, day) DO UPDATE SET xp = xp + excluded.xp, answers = answers + excluded.answers, correct = correct + excluded.correct`
  ).bind(user.id, day, gained, rows.length, correctCount));
  stmts.push(env.DB.prepare(
    `INSERT INTO user_stats (user_id, xp_total, streak, best_streak, last_day) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET xp_total = xp_total + excluded.xp_total, streak = excluded.streak,
       best_streak = MAX(best_streak, excluded.best_streak), last_day = excluded.last_day`
  ).bind(user.id, gained, streak, Math.max(stats.best_streak, streak), lastDay));
  stmts.push(env.DB.prepare(`UPDATE users SET last_seen = datetime('now') WHERE id = ?`).bind(user.id));
  await env.DB.batch(stmts);
  const total = await env.DB.prepare('SELECT xp_total FROM user_stats WHERE user_id = ?').bind(user.id).first();
  return json({ ok: true, xp: gained, bonus, xpTotal: total.xp_total, streak, capped: room <= 0 });
}

async function leaderboard(env, url, user) {
  if (!authEnabled(env)) return json({ authEnabled: false, rows: [] });
  const board = url.searchParams.get('board') || 'week';
  const today = dayIn();
  let sql, params;
  if (board === 'week' || board === 'month') {
    const from = board === 'week' ? weekStart(today) : monthStart(today);
    sql = `SELECT u.id, u.username, SUM(d.xp) AS value FROM daily_xp d JOIN users u ON u.id = d.user_id
            WHERE d.day >= ? AND u.username IS NOT NULL AND u.hide_from_leagues = 0
            GROUP BY u.id HAVING value > 0 ORDER BY value DESC, u.username LIMIT 100`;
    params = [from];
  } else if (board === 'streak') {
    sql = `SELECT u.id, u.username, s.streak AS value FROM user_stats s JOIN users u ON u.id = s.user_id
            WHERE s.streak > 0 AND s.last_day >= ? AND u.username IS NOT NULL AND u.hide_from_leagues = 0
            ORDER BY value DESC, s.best_streak DESC, u.username LIMIT 100`;
    params = [addDays(today, -1)];
  } else if (board === 'all') {
    sql = `SELECT u.id, u.username, s.xp_total AS value FROM user_stats s JOIN users u ON u.id = s.user_id
            WHERE s.xp_total > 0 AND u.username IS NOT NULL AND u.hide_from_leagues = 0
            ORDER BY value DESC, u.username LIMIT 100`;
    params = [];
  } else return bad('Unknown league.');
  const { results } = await env.DB.prepare(sql).bind(...params).all();
  let rank = 0, prev = null;
  const rows = results.map((r, i) => { if (r.value !== prev) { rank = i + 1; prev = r.value; } return { rank, username: r.username, value: r.value, me: !!user && r.id === user.id }; });
  return json({ authEnabled: true, board, from: board === 'week' ? weekStart(today) : board === 'month' ? monthStart(today) : null, rows });
}

async function listUsers(env, url) {
  const q = (url.searchParams.get('q') || '').trim();
  const from = weekStart(dayIn());
  const like = '%' + q.replace(/[%_]/g, '') + '%';
  const { results } = await env.DB.prepare(
    `SELECT u.id, u.email, u.username, u.role, u.last_seen, COALESCE(s.xp_total,0) AS xp, COALESCE(s.streak,0) AS streak, s.last_day,
            COALESCE((SELECT SUM(xp) FROM daily_xp d WHERE d.user_id = u.id AND d.day >= ?),0) AS week_xp
       FROM users u LEFT JOIN user_stats s ON s.user_id = u.id
      WHERE (? = '' OR u.email LIKE ? OR u.username LIKE ?)
      ORDER BY u.role = 'student', u.last_seen DESC LIMIT 500`
  ).bind(from, q, like, like).all();
  const yesterday = addDays(dayIn(), -1);
  return json({ users: results.map(r => ({ ...r, streak: r.last_day >= yesterday ? r.streak : 0 })) });
}

async function userDetail(env, id) {
  const u = await env.DB.prepare(
    `SELECT u.id, u.email, u.username, u.role, u.created_at, u.last_seen, u.hide_from_leagues,
            COALESCE(s.xp_total,0) AS xp, COALESCE(s.streak,0) AS streak, COALESCE(s.best_streak,0) AS best_streak, s.last_day
       FROM users u LEFT JOIN user_stats s ON s.user_id = u.id WHERE u.id = ?`
  ).bind(id).first();
  if (!u) return bad('User not found.', 404);
  const since = addDays(dayIn(), -27);
  const [days, terms, modes] = await Promise.all([
    env.DB.prepare('SELECT day, xp, answers, correct FROM daily_xp WHERE user_id = ? AND day >= ? ORDER BY day').bind(id, since).all(),
    env.DB.prepare('SELECT term_id, score, seen, wrong FROM term_progress WHERE user_id = ?').bind(id).all(),
    env.DB.prepare('SELECT course, mode, COUNT(*) AS answers, SUM(correct) AS correct FROM answers WHERE user_id = ? GROUP BY course, mode').bind(id).all(),
  ]);
  return json({ user: u, days: days.results, terms: terms.results, modes: modes.results });
}

async function setRole(env, actor, id, body) {
  const role = body && body.role;
  if (role !== 'student' && role !== 'moderator') return bad('Role must be student or moderator.');
  if (id === actor.id) return bad('You cannot change your own role.');
  const target = await env.DB.prepare('SELECT id, role FROM users WHERE id = ?').bind(id).first();
  if (!target) return bad('User not found.', 404);
  if (target.role === 'admin') return bad('The administrator role cannot be changed here.');
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET role = ? WHERE id = ?').bind(role, id),
    env.DB.prepare(`INSERT INTO audit_log (actor_id, action, target_id, detail) VALUES (?, 'role', ?, ?)`).bind(actor.id, id, role),
  ]);
  console.log(JSON.stringify({ msg: 'role change', actor: actor.id, target: id, role }));
  return json({ ok: true, role });
}

/* ---------------- Live class quiz ---------------- */

async function liveNew(env, body) {
  const seconds = Number(body && body.seconds);
  const qs = body && Array.isArray(body.questions) ? body.questions : null;
  if (!qs || qs.length < 3 || qs.length > 40 || ![10, 20, 30, 45].includes(seconds)) return bad('Invalid game settings.');
  const questions = [];
  for (const q of qs) {
    const o = Array.isArray(q.o) ? q.o.map(x => String(x).slice(0, 200)) : [];
    const a = Number(q.a);
    if (o.length < 2 || o.length > 4 || !Number.isInteger(a) || a < 0 || a >= o.length) return bad('Invalid question.');
    questions.push({ p: String(q.p || '').slice(0, 400), o, a, note: String(q.note || '').slice(0, 300) });
  }
  const hostKey = randomToken(24);
  for (let i = 0; i < 6; i++) {
    const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
    const r = await env.LIVE.getByName('room-' + code).fetch('https://live/init', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ hostKey, seconds, questions }),
    });
    if (r.status === 200) {
      console.log(JSON.stringify({ msg: 'live game created', code, questions: questions.length }));
      return json({ code, hostKey });
    }
  }
  return bad('Could not create a game. Please try again.', 503);
}

// Deletes an account and everything stored about it (used when a pupil leaves,
// or on a deletion request). The audit log keeps only the account number.
async function deleteUser(env, actor, id) {
  if (id === actor.id) return bad('You cannot delete your own account here.');
  const target = await env.DB.prepare('SELECT id, role FROM users WHERE id = ?').bind(id).first();
  if (!target) return bad('User not found.', 404);
  if (target.role === 'admin') return bad('The administrator account cannot be deleted here.');
  await env.DB.batch([
    ...['sessions', 'answers', 'daily_xp', 'user_stats', 'term_progress'].map(t => env.DB.prepare(`DELETE FROM ${t} WHERE user_id = ?`).bind(id)),
    env.DB.prepare('DELETE FROM users WHERE id = ?').bind(id),
    env.DB.prepare(`INSERT INTO audit_log (actor_id, action, target_id, detail) VALUES (?, 'delete', ?, '')`).bind(actor.id, id),
  ]);
  console.log(JSON.stringify({ msg: 'account deleted', actor: actor.id, target: id }));
  return json({ ok: true });
}
