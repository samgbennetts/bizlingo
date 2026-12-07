// Minimal stand-ins for the Durable Object runtime, used by the live quiz tests
export function makeCtx() {
  const store = new Map(); const socks = [];
  const ctx = {
    socks, alarm: null,
    storage: {
      get: async k => structuredClone(store.get(k)), put: async (k, v) => { store.set(k, structuredClone(v)); },
      deleteAll: async () => store.clear(), setAlarm: async t => { ctx.alarm = t; },
    },
    acceptWebSocket(ws, tags) { ws.tags = tags; socks.push(ws); ws.onclose = () => { const i = socks.indexOf(ws); if (i >= 0) socks.splice(i, 1); }; },
    getWebSockets(tag) { return socks.filter(s => !tag || s.tags.includes(tag)); },
  };
  return ctx;

}
export class FakeWS {
  constructor() { this.out = []; this.att = null; this.closed = false; this.peer = null; }
  send(s) { if (this.closed) throw new Error('closed'); this.peer ? this.peer.deliver(s) : this.out.push(JSON.parse(s)); }
  serializeAttachment(v) { this.att = structuredClone(v); }
  deserializeAttachment() { return this.att; }
  close() { this.closed = true; this.onclose && this.onclose(); this.peer && this.peer.onServerClose && this.peer.onServerClose(); }
  last(t) { return [...this.out].reverse().find(m => !t || m.t === t); }
}
export function installGlobals() {
  globalThis.WebSocketPair = class { constructor() { const c = new FakeWS(), s = new FakeWS(); c.server = s; this[0] = c; this[1] = s; } };
  const Orig = globalThis.Response;
  globalThis.Response = class extends Orig {
    constructor(b, init) { if (init && init.status === 101) { super(null, { status: 200 }); this._ws = init.webSocket; this._s = 101; } else super(b, init); }
    get status() { return this._s || super.status; }
    get webSocket() { return this._ws; }
    static json(d, i) { return Orig.json(d, i); }
  };
}
