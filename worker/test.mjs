// Run: node worker/test.mjs  (no Cloudflare account needed; KV is replaced by an in-memory map)
import assert from 'node:assert/strict';
import worker, { newId } from './src/index.js';

class MemoryKV {
  constructor() { this.map = new Map(); }
  async get(key) { const v = this.map.get(key); return v ? v.value : null; }
  async put(key, value, opts = {}) { this.map.set(key, { value, ttl: opts.expirationTtl }); }
}

const SITE = 'https://workminkyoung.github.io';
const env = { WISHES: new MemoryKV(), ALLOWED_ORIGINS: `${SITE},http://localhost:8790`, TTL_DAYS: '90' };
const call = (method, path, { origin = SITE, body } = {}) =>
  worker.fetch(new Request('https://wish.example' + path, { method, body, headers: origin ? { Origin: origin, 'Content-Type': 'text/plain' } : {} }), env);

const payload = 'w1.eyJiIjo0MiwicyI6Im0ifQ.' + 'UklGRpIOAABXRUJQVlA4IIYOAACQWgCdASrgALUAPsliplAnpaMtojXdcbAZ'.repeat(20);

// create, then read back
let r = await call('POST', '/w', { body: payload });
assert.equal(r.status, 201);
assert.equal(r.headers.get('Access-Control-Allow-Origin'), SITE);
const { id } = await r.json();
assert.match(id, /^[A-Za-z0-9]{10}$/);
assert.equal(env.WISHES.map.get(id).ttl, 90 * 86400);

r = await call('GET', '/w/' + id);
assert.equal(r.status, 200);
assert.equal(await r.text(), payload);
assert.equal(r.headers.get('Access-Control-Allow-Origin'), SITE);

// reading works from anywhere (the link is the key); creating does not
r = await call('GET', '/w/' + id, { origin: null });
assert.equal(r.status, 200);
r = await call('POST', '/w', { origin: 'https://evil.example', body: payload });
assert.equal(r.status, 403);
r = await call('POST', '/w', { origin: null, body: payload });
assert.equal(r.status, 403);

// rejects what the page would never send
for (const bad of ['', 'hello', 'w1.abc.def', 'w2.eyJ9.' + 'A'.repeat(64), payload + '<script>']) {
  r = await call('POST', '/w', { body: bad });
  assert.equal(r.status, 400, `payload ${JSON.stringify(bad.slice(0, 20))}`);
}
r = await call('POST', '/w', { body: 'w1.eyJ9.' + 'A'.repeat(100 * 1024) });
assert.ok(r.status === 413 || r.status === 400);

// unknown / malformed ids
for (const p of ['/w/AAAAAAAAAA', '/w/short', '/w/' + 'A'.repeat(11), '/w/../w', '/', '/w']) {
  r = await call('GET', p);
  assert.equal(r.status, 404, p);
}

// CORS preflight
r = await call('OPTIONS', '/w');
assert.equal(r.status, 204);
assert.equal(r.headers.get('Access-Control-Allow-Origin'), SITE);

// ids: right shape, all characters reachable, no collisions in a quick sample
const seen = new Set(), chars = new Set();
for (let i = 0; i < 5000; i++) { const x = newId(); assert.match(x, /^[A-Za-z0-9]{10}$/); seen.add(x); for (const c of x) chars.add(c); }
assert.equal(seen.size, 5000);
assert.equal(chars.size, 62);

console.log('worker tests passed');
