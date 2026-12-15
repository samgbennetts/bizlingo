// Local test server: runs the Worker with a SQLite-backed D1 and a fake Microsoft token endpoint
import http from 'node:http';
import { readFileSync } from 'node:fs';
import worker from '../src/worker.js';
import { makeD1 } from './d1shim.mjs';
import { createHash } from 'node:crypto';
import { makeCtx, installGlobals } from './live-mocks.mjs';
installGlobals();
const { LiveRoom } = await import('../src/live.js');
const rooms = new Map();
const LIVE = { getByName(name) { if (!rooms.has(name)) { const ctx = makeCtx(); rooms.set(name, { ctx, room: new LiveRoom(ctx, {}) }); } const { room } = rooms.get(name);
  return { fetch: (r, init) => room.fetch(typeof r === 'string' ? new Request(r, init) : r), room }; } };
const DB = makeD1(new URL('../migrations/0001_init.sql', import.meta.url).pathname);
const html = readFileSync(new URL('../public/index.html', import.meta.url));
const privacy = readFileSync(new URL('../public/privacy.html', import.meta.url));
const env = { DB, ASSETS: { fetch: async r => new Response(new URL(r.url).pathname === '/privacy.html' ? privacy : html, { headers: { 'content-type': 'text/html' } }) },
  AUTH_MODE: process.env.AUTH_MODE || 'entra', ALLOWED_DOMAIN: 'gsedu.sk', ADMIN_EMAIL: 'bennetts@gsedu.sk',
  LIVE, ENTRA_TENANT_ID: 't1', ENTRA_CLIENT_ID: 'c1' };
// Fake Microsoft: signs ID tokens with a local key and serves the public key as JWKS
const { generateKeyPairSync, createSign } = await import('node:crypto');
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1' };
const b64j = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const testToken = (nonce, email) => { const h = b64j({ alg: 'RS256', kid: 'k1' }), p = b64j({ aud: 'c1', tid: 't1', iss: 'https://login.microsoftonline.com/t1/v2.0', nonce, exp: Date.now() / 1000 + 600, preferred_username: email });
  return h + '.' + p + '.' + createSign('RSA-SHA256').update(h + '.' + p).sign(privateKey).toString('base64url'); };
globalThis.fetch = async () => new Response(JSON.stringify({ keys: [jwk] }));
const server = http.createServer(async (req, res) => {
  if (req.url.startsWith('/__test/token')) { const q = new URL('http://x' + req.url).searchParams; res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ id_token: testToken(q.get('nonce'), q.get('email')) })); return; }
  const chunks = []; for await (const c of req) chunks.push(c);
  const r = await worker.fetch(new Request('http://localhost:8787' + req.url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks), redirect: 'manual' }), env, {});
  const h = {}; r.headers.forEach((v, k) => { if (k !== 'set-cookie') h[k] = v; });
  const sc = r.headers.getSetCookie(); if (sc.length) h['set-cookie'] = sc.map(c => c.replace('; Secure', ''));
  res.writeHead(r.status, h); res.end(Buffer.from(await r.arrayBuffer()));
});
// Minimal WebSocket bridge so the browser can talk to the LiveRoom object
function frame(text) { const b = Buffer.from(text); const len = b.length; const h = len < 126 ? Buffer.from([0x81, len]) : len < 65536 ? Buffer.from([0x81, 126, len >> 8, len & 255]) : null; return Buffer.concat([h, b]); }
server.on('upgrade', async (req, sock) => {
  const url = 'http://localhost:8787' + req.url;
  const res = await worker.fetch({ url, method: 'GET', headers: new Headers({ Upgrade: 'websocket', cookie: req.headers.cookie || '' }) }, env, {});
  if (res.status !== 101) { sock.end(`HTTP/1.1 ${res.status} No\r\n\r\n`); return; }
  const accept = createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  const srv = res.webSocket.server; const code = new URL(url).searchParams.get('code'); const room = LIVE.getByName('room-' + code).room;
  srv.peer = { deliver: t => sock.write(frame(t)), onServerClose: () => { try { sock.write(Buffer.from([0x88, 0])); sock.end(); } catch {} } };
  for (const m of srv.out.splice(0)) sock.write(frame(JSON.stringify(m)));
  let buf = Buffer.alloc(0);
  sock.on('data', d => { buf = Buffer.concat([buf, d]);
    while (buf.length >= 2) { const op = buf[0] & 15; let len = buf[1] & 127, off = 2; if (len === 126) { len = buf.readUInt16BE(2); off = 4; } const mask = buf.slice(off, off + 4); off += 4; if (buf.length < off + len) break;
      const data = Buffer.from(buf.slice(off, off + len).map((b, i) => b ^ mask[i % 4])); buf = buf.slice(off + len);
      if (op === 8) { srv.closed = true; room.webSocketClose(srv, 1000, ''); sock.end(); return; } if (op === 1) room.webSocketMessage(srv, data.toString()); } });
  sock.on('error', () => {}); sock.on('close', () => { if (!srv.closed) { srv.closed = true; srv.onclose && srv.onclose(); room.webSocketClose(srv, 1006, ''); } });
});
server.listen(8787, () => console.log('ready'));
