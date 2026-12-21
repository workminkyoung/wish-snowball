// Wish Snowball short-link store (Cloudflare Workers + KV)
//   POST /w        body: the page's "w1.<meta>.<image>" payload  -> 201 {"id":"<10 chars>"}
//   GET  /w/<id>   -> 200 payload | 404 (wrong id or expired)
// Snowballs expire after TTL_DAYS. The Origin check only keeps other websites from using the
// store through visitors' browsers; it is not access control (anyone with an id can read it).

const ID_LEN = 10;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const ID_RE = new RegExp(`^[A-Za-z0-9]{${ID_LEN}}$`);
const MAX_PAYLOAD = 96 * 1024;   // characters; a stored snowball is ~10–45 KB
const PAYLOAD_RE = /^w1\.[A-Za-z0-9_-]{4,4096}\.[A-Za-z0-9_-]{32,}$/;

export function newId() {
  let id = '';
  while (id.length < ID_LEN) {
    for (const b of crypto.getRandomValues(new Uint8Array(16))) {
      if (b < 248 && id.length < ID_LEN) id += ALPHABET[b % 62];   // 248 = 4 × 62 keeps every character equally likely
    }
  }
  return id;
}

function corsHeaders(req, env) {
  const origin = req.headers.get('Origin');
  const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  return origin && allowed.includes(origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : { Vary: 'Origin' };
}

const reply = (status, body, headers) =>
  new Response(body, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', ...headers } });

export default {
  async fetch(req, env) {
    const cors = corsHeaders(req, env);
    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } });
    }
    const path = new URL(req.url).pathname;

    if (path === '/w' && req.method === 'POST') {
      if (!cors['Access-Control-Allow-Origin']) return reply(403, 'origin not allowed', cors);
      if (Number(req.headers.get('Content-Length') || 0) > MAX_PAYLOAD) return reply(413, 'too large', cors);
      const payload = await req.text();
      if (payload.length > MAX_PAYLOAD || !PAYLOAD_RE.test(payload)) return reply(400, 'bad payload', cors);
      const ttl = Math.max(1, Number(env.TTL_DAYS) || 90) * 86400;
      for (let i = 0; i < 3; i++) {
        const id = newId();
        if ((await env.WISHES.get(id)) !== null) continue;
        await env.WISHES.put(id, payload, { expirationTtl: ttl });
        return reply(201, JSON.stringify({ id }), { ...cors, 'Content-Type': 'application/json' });
      }
      return reply(503, 'try again', cors);
    }

    const m = /^\/w\/([^/]+)$/.exec(path);
    if (m && (req.method === 'GET' || req.method === 'HEAD')) {
      const payload = ID_RE.test(m[1]) ? await env.WISHES.get(m[1]) : null;
      if (payload === null) return reply(404, 'not found', { ...cors, 'Cache-Control': 'no-store' });
      return reply(200, req.method === 'HEAD' ? null : payload, { ...cors, 'Cache-Control': 'public, max-age=3600' });
    }

    return reply(404, 'not found', cors);
  },
};
