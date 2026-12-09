// 缓存失效与 304 的单元测试：不连库、不动生产数据，用假的 req/res 走一遍
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const respCache = require('../server/lib/respCache.js');

function call(mw, { method = 'GET', baseUrl = '/api/customers', url = '/', user = { id: 7 }, ifNoneMatch } = {}) {
  const headers = {};
  const res = {
    statusCode: 200,
    body: undefined,
    ended: false,
    headers,
    status(c) { this.statusCode = c; return this; },
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    getHeader(k) { return headers[k.toLowerCase()]; },
    type() { return this; },
    json(o) { this.body = o; return this; },
    send(b) { this.body = b; return this; },
    end() { this.ended = true; return this; },
  };
  const req = { method, originalUrl: url, baseUrl, url, user, headers: {} };
  if (ifNoneMatch) req.headers['if-none-match'] = ifNoneMatch;
  let nexted = false;
  mw(req, res, () => { nexted = true; });
  return { res, nexted, req };
}

const payload = { total: 2, items: [{ id: 1 }, { id: 2 }] };

// 1. 首次未命中 → 放行；序列化后写 ETag / MISS
const mw = respCache({ ttl: 60000 });
const a = call(mw, { url: '/?page=1' });
assert.equal(a.nexted, true, '首次请求应放行');
a.res.json(payload);
assert.equal(a.res.headers['x-cache'], 'MISS');
const etag = a.res.headers['etag'];
assert.match(etag, /^"[A-Za-z0-9_-]{27}"$/, '应是强 ETag');

// 2. 再请求 → 命中，不再进路由
const b = call(mw, { url: '/?page=1' });
assert.equal(b.nexted, false, '命中不该再进路由');
assert.equal(b.res.headers['x-cache'], 'HIT');
assert.equal(JSON.parse(b.res.body).total, 2);

// 3. 带 If-None-Match → 304 且空 body
const c = call(mw, { url: '/?page=1', ifNoneMatch: etag });
assert.equal(c.res.statusCode, 304);
assert.equal(c.res.ended, true);
assert.equal(c.res.body, undefined, '304 不该带 body');

// 4. 写操作后失效：同 baseUrl 的 POST 清掉 GET 缓存
call(mw, { method: 'POST', url: '/' }).res.json({ ok: true });
const d = call(mw, { url: '/?page=1' });
assert.equal(d.nexted, true, '写之后应重新回源');

// 5. 不同用户不串号
const e = call(mw, { url: '/?page=1', user: { id: 8 } });
assert.equal(e.nexted, true, '换用户不能拿到别人的缓存');

// 6. TTL 过期后回源
const shortMw = respCache({ ttl: 1 });
call(shortMw, { url: '/x' }).res.json(payload);
await new Promise(r => setTimeout(r, 40));
assert.equal(call(shortMw, { url: '/x' }).nexted, true, 'TTL 过期应回源');

console.log('respcache 6 条通过');
