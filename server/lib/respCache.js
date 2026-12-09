// 列表接口的短缓存 + 强 ETag：让重复打开走 304，且 304 不再重新查库、不再重新序列化。
// 命中时直接回缓存体；未命中时拦一次 res.json，把序列化结果连同 etag 存起来。
const crypto = require('crypto');

const MAX_ENTRIES = 60;

module.exports = function respCache({ ttl = 15000 } = {}) {
  const store = new Map(); // key -> { etag, body, exp }

  const keysOf = prefix => {
    const out = [];
    for (const k of store.keys()) if (k.includes(prefix)) out.push(k);
    return out;
  };

  return (req, res, next) => {
    // 写操作：直接让相关缓存失效，不做缓存
    if (req.method !== 'GET') {
      for (const k of keysOf('|' + req.baseUrl)) store.delete(k);
      return next();
    }

    const key = `${req.user ? req.user.id : 0}|${req.originalUrl}`;
    const hit = store.get(key);
    if (hit && hit.exp > Date.now()) {
      res.setHeader('ETag', hit.etag);
      res.setHeader('X-Cache', 'HIT');
      if (req.headers['if-none-match'] === hit.etag) return res.status(304).end();
      res.type('application/json');
      return res.send(hit.body);
    }

    const rawJson = res.json.bind(res);
    res.json = body => {
      try {
        const s = JSON.stringify(body);
        const etag = '"' + crypto.createHash('sha1').update(s).digest('base64url').slice(0, 27) + '"';
        if (store.size >= MAX_ENTRIES) store.delete(store.keys().next().value);
        store.set(key, { etag, body: s, exp: Date.now() + ttl });
        res.setHeader('ETag', etag);
        res.setHeader('X-Cache', 'MISS');
        if (req.headers['if-none-match'] === etag) return res.status(304).end();
        res.type('application/json');
        return res.send(s);
      } catch (e) {
        return rawJson(body);
      }
    };
    next();
  };
};
