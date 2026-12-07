import assert from 'node:assert/strict';
import { makeCtx, installGlobals } from './live-mocks.mjs';
installGlobals();
const { LiveRoom } = await import('../src/live.js');
let pass = 0; const ok = (c, m) => { assert.ok(c, m); pass++; };
const ctx = makeCtx(); const room = new LiveRoom(ctx, {});
const qs = [0, 1, 2].map(i => ({ p: 'Q' + i, o: ['a', 'b', 'c', 'd'], a: i, note: '' }));
let r = await room.fetch(new Request('https://live/init', { method: 'POST', body: JSON.stringify({ hostKey: 'K', seconds: 20, questions: qs }) }));
ok(r.status === 200, 'init');
r = await room.fetch(new Request('https://live/init', { method: 'POST', body: JSON.stringify({ hostKey: 'X', seconds: 20, questions: qs }) }));
ok(r.status === 409, 'code in use');
const conn = async q => { const res = await room.fetch({ url: 'https://x/api/live/ws?' + q, method: 'GET', headers: new Headers({ Upgrade: 'websocket' }) }); return res.status === 101 ? res.webSocket.server : res.status; };
ok(await conn('code=1&host=bad') === 403, 'bad host key');
const host = await conn('code=1&host=K'); ok(host.last().t === 'state' && host.last().phase === 'lobby', 'host lobby');
const a = await conn('code=1&pid=p1&name=Jana'); const b = await conn('code=1&pid=p2&name=jana'); const c = await conn('code=1&pid=p3&name=Peter<script>');
ok(host.last('players').players.length === 3, 'host sees players');
ok(b.last().name === 'jana 2' && c.last().name === 'Peterscript', 'dedupe + sanitise names ' + b.last().name + ' ' + c.last().name);
ok(await conn('code=1&pid=p4&name=') === 400, 'name required');
// kick
await room.webSocketMessage(host, JSON.stringify({ t: 'kick', pid: 'p3' }));
ok(c.closed && c.out.some(m => m.t === 'kicked'), 'kicked');
ok(await conn('code=1&pid=p3&name=Again') === 403, 'kicked cannot rejoin');
// question 1
await room.webSocketMessage(host, JSON.stringify({ t: 'next' }));
ok(a.last().phase === 'question' && a.last().q.o.length === 4 && a.last().q.a === undefined, 'players get question without answer');
ok(ctx.alarm > Date.now(), 'deadline alarm set');
await room.webSocketMessage(a, JSON.stringify({ t: 'ans', i: 0, c: 0 }));
ok(a.last().t === 'locked' && host.last('count').answered === 1, 'answer locked');
await room.webSocketMessage(a, JSON.stringify({ t: 'ans', i: 0, c: 1 }));
await room.webSocketMessage(b, JSON.stringify({ t: 'ans', i: 0, c: 2 }));
const ra = a.last('state').res, rb = b.last('state').res;
ok(ra.ok && ra.gained > 900 && ra.rank === 1, 'fast correct answer scores high ' + JSON.stringify(ra));
ok(!rb.ok && rb.gained === 0 && rb.correct === 'a', 'wrong answer');
ok(host.last('state').phase === 'reveal' && host.last('state').reveal.dist[0] === 1 && host.last('state').reveal.dist[2] === 1, 'auto reveal when all answered');
// question 2 timeout via alarm
await room.webSocketMessage(host, JSON.stringify({ t: 'next' }));
const g = await ctx.storage.get('g'); room.g.deadline = Date.now() - 1;
await room.alarm();
ok(host.last('state').phase === 'reveal', 'alarm reveals after time is up');
await room.webSocketMessage(b, JSON.stringify({ t: 'ans', i: 1, c: 1 }));
ok(b.last('state').res.answered === false, 'late answer ignored');
// reconnect keeps score
const a2 = await conn('code=1&pid=p1&name=Jana');
ok(a.closed && a2.last().score === ra.score, 'reconnect keeps score');
// hibernation: new object instance restores from storage
const room2 = new LiveRoom(ctx, {});
await room2.webSocketMessage(host, JSON.stringify({ t: 'next' }));
ok(a2.last('state').phase === 'question' && a2.last('state').q.i === 2, 'state survives eviction');
await room2.webSocketMessage(host, JSON.stringify({ t: 'next' }));
ok(a2.last('state').phase === 'ended' && a2.last('state').final.rank === 1 && host.last('state').top[0].name === 'Jana', 'podium');
console.log('Live quiz:', pass, 'checks passed');
