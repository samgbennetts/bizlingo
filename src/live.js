// LiveRoom: one Durable Object per live class quiz (Kahoot-style).
// The teacher's screen (host) creates the room with the questions; students join
// from their phones with the 6-digit code and a nickname. Everything is relayed
// over WebSockets using the hibernation API, and the game state is kept in storage
// so it survives the object being evicted from memory between questions.

const ROOM_TTL_MS = 4 * 60 * 60 * 1000; // rooms are wiped 4 hours after creation
const MAX_PLAYERS = 200;
const BASE_POINTS = 500;

const clean = s => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim();

export class LiveRoom {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }

  async load() {
    if (!this.g) this.g = (await this.ctx.storage.get('g')) || null;
    return this.g;
  }
  async save() { await this.ctx.storage.put('g', this.g); }

  send(ws, msg) { try { ws.send(JSON.stringify(msg)); } catch { /* socket already gone */ } }
  sockets(role) { return this.ctx.getWebSockets(role); }
  toHost(msg) { for (const ws of this.sockets('host')) this.send(ws, msg); }
  toPlayers(msg) { for (const ws of this.sockets('player')) this.send(ws, msg); }
  playerSocket(pid) { return this.sockets('p:' + pid)[0]; }

  async fetch(request) {
    const url = new URL(request.url);

    // Create a room. Called by the Worker with the teacher's questions.
    if (url.pathname === '/init' && request.method === 'POST') {
      const g = await this.load();
      if (g && Date.now() - g.created < ROOM_TTL_MS && g.phase !== 'ended') return new Response('busy', { status: 409 });
      const body = await request.json();
      this.g = {
        created: Date.now(), hostKey: body.hostKey, phase: 'lobby', qi: -1, seconds: body.seconds,
        questions: body.questions, players: {}, banned: [], deadline: 0, answers: {},
      };
      await this.ctx.storage.deleteAll();
      await this.save();
      await this.ctx.storage.setAlarm(Date.now() + ROOM_TTL_MS);
      return Response.json({ ok: true });
    }

    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket', { status: 426 });
    const g = await this.load();
    if (!g || g.phase === 'ended' && !url.searchParams.get('host')) return new Response('No game with that code', { status: 404 });

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    const hostKey = url.searchParams.get('host');

    if (hostKey) {
      if (hostKey !== g.hostKey) return new Response('Forbidden', { status: 403 });
      this.ctx.acceptWebSocket(server, ['host']);
      server.serializeAttachment({ role: 'host' });
      this.send(server, this.hostState());
      return new Response(null, { status: 101, webSocket: client });
    }

    const pid = clean(url.searchParams.get('pid')).slice(0, 40);
    let name = clean(url.searchParams.get('name')).slice(0, 16);
    if (!pid || !name) return new Response('Name required', { status: 400 });
    if (g.banned.includes(pid)) return new Response('Removed by the teacher', { status: 403 });
    let p = g.players[pid];
    if (!p) {
      if (Object.keys(g.players).length >= MAX_PLAYERS) return new Response('Game is full', { status: 409 });
      const taken = new Set(Object.values(g.players).map(x => x.name.toLowerCase()));
      let n = name, k = 2;
      while (taken.has(n.toLowerCase())) n = `${name.slice(0, 13)} ${k++}`;
      p = g.players[pid] = { name: n, score: 0, streak: 0, correct: 0 };
      await this.save();
    }
    const old = this.playerSocket(pid);
    if (old) try { old.close(4000, 'Opened on another device'); } catch { }
    this.ctx.acceptWebSocket(server, ['player', 'p:' + pid]);
    server.serializeAttachment({ role: 'player', pid });
    this.send(server, this.playerState(pid));
    this.toHost(this.lobby());
    return new Response(null, { status: 101, webSocket: client });
  }

  lobby() {
    const g = this.g;
    return { t: 'players', players: Object.entries(g.players).map(([pid, p]) => ({ pid, name: p.name, score: p.score })), answered: Object.keys(g.answers).length };
  }
  question(forHost) {
    const g = this.g, q = g.questions[g.qi];
    return { t: 'q', i: g.qi, n: g.questions.length, p: q.p, o: q.o, ends: g.deadline, now: Date.now(), seconds: g.seconds };
  }
  ranking() {
    return Object.entries(this.g.players).map(([pid, p]) => ({ pid, name: p.name, score: p.score, correct: p.correct })).sort((a, b) => b.score - a.score);
  }
  hostState() {
    const g = this.g;
    const base = { ...this.lobby(), t: 'state', phase: g.phase, qi: g.qi, n: g.questions.length };
    if (g.phase === 'question') return { ...base, q: this.question(true) };
    if (g.phase === 'reveal') return { ...base, q: this.question(true), reveal: this.revealData() };
    if (g.phase === 'ended') return { ...base, top: this.ranking() };
    return base;
  }
  playerState(pid) {
    const g = this.g, p = g.players[pid];
    const base = { t: 'state', phase: g.phase, name: p.name, score: p.score, n: g.questions.length };
    if (g.phase === 'question') return { ...base, q: this.question(false), answered: !!g.answers[pid] };
    if (g.phase === 'reveal') return { ...base, res: this.playerResult(pid) };
    if (g.phase === 'ended') return { ...base, final: this.finalFor(pid) };
    return base;
  }
  revealData() {
    const g = this.g, q = g.questions[g.qi];
    const dist = q.o.map(() => 0);
    for (const a of Object.values(g.answers)) if (a.c >= 0 && a.c < dist.length) dist[a.c]++;
    return { a: q.a, dist, top: this.ranking().slice(0, 5), note: q.note || '' };
  }
  playerResult(pid) {
    const g = this.g, a = g.answers[pid], p = g.players[pid];
    const rank = this.ranking().findIndex(r => r.pid === pid) + 1;
    return { ok: !!(a && a.ok), gained: a ? a.pts : 0, answered: !!a, score: p.score, rank, of: Object.keys(g.players).length, correct: g.questions[g.qi].o[g.questions[g.qi].a] };
  }
  finalFor(pid) {
    const r = this.ranking(); const i = r.findIndex(x => x.pid === pid);
    return { rank: i + 1, of: r.length, score: r[i] ? r[i].score : 0, correct: r[i] ? r[i].correct : 0, n: this.g.questions.length, top: r.slice(0, 3) };
  }

  async webSocketMessage(ws, raw) {
    const g = await this.load();
    if (!g) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    const who = ws.deserializeAttachment() || {};

    if (who.role === 'host') {
      if (m.t === 'next') {
        if (g.phase === 'ended') return;
        if (g.qi + 1 >= g.questions.length) return this.end();
        g.qi++; g.phase = 'question'; g.answers = {}; g.deadline = Date.now() + g.seconds * 1000;
        await this.save();
        await this.ctx.storage.setAlarm(g.deadline + 300);
        this.toHost(this.hostState());
        for (const p of this.sockets('player')) { const a = p.deserializeAttachment(); this.send(p, this.playerState(a.pid)); }
      } else if (m.t === 'reveal') {
        await this.reveal();
      } else if (m.t === 'end') {
        await this.end();
      } else if (m.t === 'kick') {
        const pid = clean(m.pid);
        if (g.players[pid]) { delete g.players[pid]; delete g.answers[pid]; g.banned.push(pid); await this.save(); }
        const s = this.playerSocket(pid);
        if (s) { this.send(s, { t: 'kicked' }); try { s.close(4001, 'Removed'); } catch { } }
        this.toHost(this.lobby());
      }
      return;
    }

    if (who.role === 'player' && m.t === 'ans') {
      const p = g.players[who.pid];
      if (!p || g.phase !== 'question' || m.i !== g.qi || g.answers[who.pid]) return;
      const now = Date.now();
      if (now > g.deadline + 500) return;
      const c = Number(m.c), q = g.questions[g.qi];
      const ok = c === q.a;
      const left = Math.max(0, g.deadline - now) / (g.seconds * 1000);
      let pts = 0;
      if (ok) { p.streak++; p.correct++; pts = Math.round(BASE_POINTS + BASE_POINTS * left) + Math.min(5, p.streak - 1) * 50; }
      else p.streak = 0;
      p.score += pts;
      g.answers[who.pid] = { c, ok, pts };
      await this.save();
      this.send(ws, { t: 'locked' });
      this.toHost({ t: 'count', answered: Object.keys(g.answers).length, total: Object.keys(g.players).length });
      if (Object.keys(g.answers).length >= Object.keys(g.players).length) await this.reveal();
    }
  }

  async reveal() {
    const g = this.g;
    if (g.phase !== 'question') return;
    g.phase = 'reveal';
    await this.save();
    await this.ctx.storage.setAlarm(g.created + ROOM_TTL_MS);
    this.toHost(this.hostState());
    for (const p of this.sockets('player')) { const a = p.deserializeAttachment(); if (g.players[a.pid]) this.send(p, this.playerState(a.pid)); }
  }

  async end() {
    const g = this.g;
    g.phase = 'ended';
    await this.save();
    this.toHost(this.hostState());
    for (const p of this.sockets('player')) { const a = p.deserializeAttachment(); if (g.players[a.pid]) this.send(p, this.playerState(a.pid)); }
  }

  async alarm() {
    const g = await this.load();
    if (!g) return;
    if (Date.now() - g.created >= ROOM_TTL_MS) {
      for (const ws of this.ctx.getWebSockets()) try { ws.close(1001, 'Game expired'); } catch { }
      await this.ctx.storage.deleteAll();
      this.g = null;
      return;
    }
    if (g.phase === 'question' && Date.now() >= g.deadline) await this.reveal();
    else await this.ctx.storage.setAlarm(g.phase === 'question' ? g.deadline + 300 : g.created + ROOM_TTL_MS);
  }

  async webSocketClose(ws, code, reason) {
    try { ws.close(code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code) ? code : 1000); } catch { }
    const who = ws.deserializeAttachment() || {};
    if (who.role === 'player') { await this.load(); if (this.g) this.toHost(this.lobby()); }
  }
  async webSocketError(ws) { try { ws.close(1011); } catch { } }
}
