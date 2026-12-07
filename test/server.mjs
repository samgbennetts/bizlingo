// Local test server: runs the Worker with a SQLite-backed D1 and a fake Microsoft token endpoint
import http from 'node:http';
import { readFileSync } from 'node:fs';
import worker from '../src/worker.js';
import { makeD1 } from './d1shim.mjs';
const DB = makeD1(new URL('../migrations/0001_init.sql', import.meta.url).pathname);
const html = readFileSync(new URL('../public/index.html', import.meta.url));
const env = { DB, ASSETS: { fetch: async () => new Response(html, { headers: { 'content-type': 'text/html' } }) },
  AUTH_MODE: process.env.AUTH_MODE || 'entra', ALLOWED_DOMAIN: 'gsedu.sk', ADMIN_EMAIL: 'bennetts@gsedu.sk',
  ENTRA_TENANT_ID: 't1', ENTRA_CLIENT_ID: 'c1', ENTRA_CLIENT_SECRET: 's1' };
globalThis.fetch = async (url, init) => {
  const code = new URLSearchParams(init.body).get('code');
  const { nonce, email } = JSON.parse(Buffer.from(code, 'base64url').toString());
  const b = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  return new Response(JSON.stringify({ id_token: 'h.' + b({ aud: 'c1', tid: 't1', iss: 'https://login.microsoftonline.com/t1/v2.0', nonce, exp: Date.now() / 1000 + 600, preferred_username: email }) + '.s' }));
};
http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const r = await worker.fetch(new Request('http://localhost:8787' + req.url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks), redirect: 'manual' }), env, {});
  const h = {}; r.headers.forEach((v, k) => { if (k !== 'set-cookie') h[k] = v; });
  const sc = r.headers.getSetCookie(); if (sc.length) h['set-cookie'] = sc.map(c => c.replace('; Secure', ''));
  res.writeHead(r.status, h); res.end(Buffer.from(await r.arrayBuffer()));
}).listen(8787, () => console.log('ready'));
