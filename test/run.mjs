import worker from '../src/worker.js';
import { makeD1 } from './d1shim.mjs';
import assert from 'node:assert/strict';
const ORIGIN = 'https://bizlingo.example';
const DB = makeD1(new URL('../migrations/0001_init.sql', import.meta.url).pathname);
const env = { DB, ASSETS: { fetch: async () => new Response('<html>app</html>') }, AUTH_MODE: 'off', ALLOWED_DOMAIN: 'gsedu.sk', ADMIN_EMAIL: 'bennetts@gsedu.sk',
  ENTRA_TENANT_ID: 'tenant-123', ENTRA_CLIENT_ID: 'client-abc',  };
const call = async (path, { method = 'GET', body, cookie, origin } = {}) => {
  const h = new Headers(); if (cookie) h.set('cookie', cookie); if (body) h.set('content-type', 'application/json'); if (origin) h.set('origin', origin);
  else if (method !== 'GET') h.set('origin', ORIGIN);
  return worker.fetch(new Request(ORIGIN + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined, redirect: 'manual' }), env, {});
};
const j = async r => ({ status: r.status, data: await r.json() });
let pass = 0; const ok = (c, m) => { assert.ok(c, m); pass++; };

// 1. Offline mode
ok((await j(await call('/api/me'))).data.authEnabled === false, 'auth off');
ok((await call('/')).status === 200, 'assets');
ok((await call('/auth/login')).status === 404, 'login disabled when off');

// 2. Entra on, with mocked Microsoft token endpoint
env.AUTH_MODE = 'entra';
let nextEmail = '';
// A fake Microsoft: an RSA key pair that signs ID tokens, and its public key served as JWKS
const { generateKeyPairSync, createSign } = await import('node:crypto');
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1' };
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
function signToken(claims, key = privateKey) {
  const h = b64({ alg: 'RS256', kid: 'k1', typ: 'JWT' }), p = b64(claims);
  return h + '.' + p + '.' + createSign('RSA-SHA256').update(h + '.' + p).sign(key).toString('base64url');
}
globalThis.fetch = async url => {
  assert.match(String(url), /login\.microsoftonline\.com\/tenant-123\/discovery\/v2\.0\/keys/);
  return new Response(JSON.stringify({ keys: [jwk] }));
};
const claimsFor = (nonce, extra = {}) => ({ aud: 'client-abc', tid: 'tenant-123', iss: 'https://login.microsoftonline.com/tenant-123/v2.0', nonce, exp: Math.floor(Date.now() / 1000) + 600, preferred_username: nextEmail, ...extra });
async function signIn(email, tamper) {
  nextEmail = email;
  const r = await call('/auth/login');
  ok(r.status === 302, 'login redirects');
  const loc = new URL(r.headers.get('location'));
  ok(loc.hostname === 'login.microsoftonline.com' && loc.searchParams.get('code_challenge_method') === 'S256' && !loc.searchParams.has('client_secret'), 'pkce, no secret');
  const state = loc.searchParams.get('state'), nonce = loc.searchParams.get('nonce');
  const cb = await call(`/auth/callback?code=abc&state=${state}`, { cookie: `bz_state=${state}` });
  const page = await cb.text();
  ok(cb.status === 200 && page.includes('oauth2/v2.0/token') && page.includes('"code":"abc"'), 'callback page redeems code in browser');
  const token = tamper ? tamper(nonce) : signToken(claimsFor(nonce));
  const sr = await call('/auth/session', { method: 'POST', body: { state, id_token: token }, cookie: `bz_state=${state}` });
  const sess = (sr.headers.getSetCookie?.() || []).join(';').match(/bz_session=([^;]+)/);
  return { status: sr.status, loc: sr.status === 200 ? '/' : 'signin_error', cookie: sess && sess[1] ? `bz_session=${sess[1]}` : null };
}
// forged or mismatched tokens are rejected
{ const { privateKey: evil } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  ok((await signIn('x@gsedu.sk', n => signToken(claimsFor(n), evil))).status === 401, 'forged signature rejected');
  ok((await signIn('x@gsedu.sk', n => signToken(claimsFor('wrong-nonce')))).status === 401, 'nonce checked');
  ok((await signIn('x@gsedu.sk', n => signToken(claimsFor(n, { aud: 'other-app' })))).status === 401, 'audience checked');
  ok((await signIn('x@gsedu.sk', n => signToken(claimsFor(n, { tid: 'other-tenant', iss: 'https://login.microsoftonline.com/other-tenant/v2.0' })))).status === 401, 'tenant checked');
  ok((await signIn('x@gsedu.sk', n => signToken(claimsFor(n, { exp: 1 })))).status === 401, 'expiry checked');
  ok(DB.raw.prepare("SELECT COUNT(*) c FROM users WHERE email='x@gsedu.sk'").get().c === 0, 'no account from bad tokens'); }
// wrong state rejected
{ const r = await call('/auth/login'); const st = new URL(r.headers.get('location')).searchParams.get('state');
  const cb = await call(`/auth/callback?code=abc&state=${st}`, { cookie: 'bz_state=other' }); ok(cb.headers.get('location').includes('signin_error'), 'state mismatch');
  ok((await call('/auth/session', { method: 'POST', body: { state: st, id_token: 'x' }, cookie: 'bz_state=other' })).status === 400, 'session needs matching state'); }
// outside domain rejected
{ const s = await signIn('someone@gmail.com'); ok(s.status === 403 && !s.cookie, 'domain enforced'); }
const admin = await signIn('Bennetts@gsedu.sk'); ok(admin.status === 200 && admin.cookie, 'admin signed in');
const st1 = await signIn('jana.novak@gsedu.sk');
const st2 = await signIn('peter.k@gsedu.sk');

let me = (await j(await call('/api/me', { cookie: admin.cookie }))).data;
ok(me.user.role === 'admin' && me.user.email === 'bennetts@gsedu.sk' && me.user.username === null, 'admin role');
me = (await j(await call('/api/me', { cookie: st1.cookie }))).data; ok(me.user.role === 'student', 'student role');

// 3. Usernames
ok((await call('/api/me/username', { method: 'POST', body: { username: 'ab' }, cookie: st1.cookie })).status === 400, 'short name');
ok((await call('/api/me/username', { method: 'POST', body: { username: 'jana@x' }, cookie: st1.cookie })).status === 400, 'bad chars');
ok((await call('/api/me/username', { method: 'POST', body: { username: 'StarJana' }, cookie: st1.cookie })).status === 200, 'set name');
ok((await call('/api/me/username', { method: 'POST', body: { username: 'starjana' }, cookie: st2.cookie })).status === 409, 'dupe name');
await call('/api/me/username', { method: 'POST', body: { username: 'PeterK' }, cookie: st2.cookie });
await call('/api/me/username', { method: 'POST', body: { username: 'MrBennett' }, cookie: admin.cookie });

// 4. CSRF
ok((await call('/api/me/username', { method: 'POST', body: { username: 'Hacked' }, cookie: st1.cookie, origin: 'https://evil.example' })).status === 403, 'csrf blocked');

// 5. Answers and XP
let r = await j(await call('/api/answers', { method: 'POST', cookie: st1.cookie, body: { course: 'I', mode: 'def', bonus: 99, answers: [{ term: 1, ok: true }, { term: 2, ok: true, hint: true }, { term: 3, ok: false }] } }));
ok(r.status === 200 && r.data.xp === 3 + 1 + 0 + 2 && r.data.streak === 1, 'xp computed server-side, bonus capped to correct count ' + JSON.stringify(r.data));
r = await j(await call('/api/answers', { method: 'POST', cookie: st2.cookie, body: { course: 'A', mode: 'qf', answers: Array.from({ length: 10 }, (_, i) => ({ term: 500 + i, ok: true, xp: 999 })) } }));
ok(r.data.xp === 10, 'quick fire 1 xp each, client xp ignored');
ok((await call('/api/answers', { method: 'POST', cookie: st1.cookie, body: { course: 'X', mode: 'def', answers: [] } })).status === 400, 'bad course');
ok((await call('/api/answers', { method: 'POST', body: { course: 'I', mode: 'def', answers: [{ term: 1, ok: true }] } })).status === 401, 'needs sign-in');
// daily cap
for (let i = 0; i < 20; i++) await call('/api/answers', { method: 'POST', cookie: st2.cookie, body: { course: 'I', mode: 'sen', answers: Array.from({ length: 60 }, (_, k) => ({ term: k, ok: true })) } });
const pr = (await j(await call('/api/progress', { cookie: st2.cookie }))).data;
ok(pr.xp === 3000, 'daily xp cap ' + pr.xp);
ok(pr.mastery[5] >= 2, 'mastery tracked');
const p1 = (await j(await call('/api/progress', { cookie: st1.cookie }))).data;
ok(p1.mastery[3] === 0 && p1.mastery[1] === 1, 'wrong resets score');

r = await j(await call('/api/answers', { method: 'POST', cookie: st1.cookie, body: { course: 'I', mode: 'gm', answers: [{ term: -1, ok: true }, { term: -1, ok: true, hint: true }, { term: 12, ok: true }] } }));
ok(r.status === 200 && r.data.xp === 2 + 1 + 2, 'games xp ' + JSON.stringify(r.data));
ok((await call('/api/answers', { method: 'POST', cookie: st1.cookie, body: { course: 'I', mode: 'def', answers: [{ term: -1, ok: true }] } })).status === 400, 'term -1 only for games');
ok(DB.raw.prepare('SELECT COUNT(*) c FROM term_progress WHERE term_id < 0').get().c === 0, 'no progress rows for non-term games');
// 6. Streak continuation: pretend last activity was yesterday
const y = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Bratislava' }).format(new Date(Date.now() - 86400000));
DB.raw.prepare('UPDATE user_stats SET last_day = ?, streak = 4, best_streak = 4 WHERE user_id = (SELECT id FROM users WHERE username = ?)').run(y, 'StarJana');
DB.raw.prepare("DELETE FROM daily_xp WHERE user_id = (SELECT id FROM users WHERE username='StarJana')").run();
r = await j(await call('/api/answers', { method: 'POST', cookie: st1.cookie, body: { course: 'I', mode: 'sk', answers: [{ term: 9, ok: true }] } }));
ok(r.data.streak === 5 && r.data.xp === 2, 'streak continues ' + JSON.stringify(r.data));

// 7. Leaderboards: public, usernames only
ok((await call('/api/leaderboard?board=week')).status === 401, 'leagues need sign-in');
const lb = (await j(await call('/api/leaderboard?board=week', { cookie: st1.cookie }))).data;
ok(lb.rows.length === 2 && lb.rows[0].username === 'PeterK' && !JSON.stringify(lb).includes('@'), 'weekly league, no emails ' + JSON.stringify(lb.rows));
const ls = (await j(await call('/api/leaderboard?board=streak', { cookie: st1.cookie }))).data;
ok(ls.rows[0].username === 'StarJana' && ls.rows[0].value === 5 && ls.rows[0].me, 'streak league');
await call('/api/me/settings', { method: 'POST', cookie: st2.cookie, body: { hideFromLeagues: true } });
ok((await j(await call('/api/leaderboard?board=month', { cookie: st1.cookie }))).data.rows.every(x => x.username !== 'PeterK'), 'hide from leagues');

// 8. Roles
ok((await call('/api/mod/users', { cookie: st1.cookie })).status === 403, 'student blocked from mod');
const users = (await j(await call('/api/mod/users', { cookie: admin.cookie }))).data.users;
ok(users.length === 3 && users.some(u => u.email === 'jana.novak@gsedu.sk'), 'admin sees emails');
const janaId = users.find(u => u.username === 'StarJana').id, peterId = users.find(u => u.username === 'PeterK').id, adminId = users.find(u => u.role === 'admin').id;
ok((await call(`/api/admin/users/${peterId}/role`, { method: 'POST', cookie: st1.cookie, body: { role: 'moderator' } })).status === 403, 'student cannot promote');
ok((await call(`/api/admin/users/${peterId}/role`, { method: 'POST', cookie: admin.cookie, body: { role: 'admin' } })).status === 400, 'cannot make admins');
ok((await call(`/api/admin/users/${adminId}/role`, { method: 'POST', cookie: admin.cookie, body: { role: 'student' } })).status === 400, 'cannot demote self');
ok((await call(`/api/admin/users/${peterId}/role`, { method: 'POST', cookie: admin.cookie, body: { role: 'moderator' } })).status === 200, 'promote to moderator');
const det = (await j(await call(`/api/mod/users/${janaId}`, { cookie: st2.cookie }))).data;
ok(det.user.email === 'jana.novak@gsedu.sk' && det.terms.length >= 3 && det.modes.length >= 1, 'moderator sees detail');
ok((await call(`/api/admin/users/${janaId}/role`, { method: 'POST', cookie: st2.cookie, body: { role: 'moderator' } })).status === 403, 'moderator cannot promote');
ok((await call(`/api/mod/users/${janaId}/username`, { method: 'POST', cookie: st2.cookie, body: { username: 'Jana_N' } })).status === 200, 'moderator renames');
ok(DB.raw.prepare('SELECT COUNT(*) c FROM audit_log').get().c === 2, 'audit log');


// 8b. Deleting an account removes all its data
ok((await call(`/api/admin/users/${janaId}/delete`, { method: 'POST', cookie: st2.cookie })).status === 403, 'moderator cannot delete');
ok((await call(`/api/admin/users/${adminId}/delete`, { method: 'POST', cookie: admin.cookie })).status === 400, 'admin cannot delete self');
const extra = await signIn('leaver@gsedu.sk'); await call('/api/answers', { method: 'POST', cookie: extra.cookie, body: { course: 'I', mode: 'def', answers: [{ term: 1, ok: true }] } });
const leaverId = DB.raw.prepare("SELECT id FROM users WHERE email='leaver@gsedu.sk'").get().id;
ok((await call(`/api/admin/users/${leaverId}/delete`, { method: 'POST', cookie: admin.cookie })).status === 200, 'admin deletes');
ok(['users','answers','daily_xp','user_stats','term_progress','sessions'].every(tb => DB.raw.prepare(`SELECT COUNT(*) c FROM ${tb} WHERE ${tb === 'users' ? 'id' : 'user_id'} = ?`).get(leaverId).c === 0), 'all data gone');
ok((await j(await call('/api/me', { cookie: extra.cookie }))).data.user === null, 'deleted user signed out');
// 9. Logout
ok((await call('/auth/logout', { method: 'POST', cookie: st1.cookie })).status === 200, 'logout');
ok((await j(await call('/api/me', { cookie: st1.cookie }))).data.user === null, 'session ended');
console.log('All', pass, 'checks passed');
