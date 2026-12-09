const express = require('express');
const { verifyToken } = require('../lib/fileToken');

const router = express.Router();

// Nginx auth_request 子请求：只校验 URL 是否带有效签名，不依赖 Cookie/Authorization。
router.get('/auth', (req, res) => {
  const uri = req.get('X-Original-URI') || req.query.uri || '';
  let pathname = '';
  let token = '';
  try {
    const u = new URL(uri, 'http://local');
    pathname = u.pathname;
    token = u.searchParams.get('token') || '';
  } catch (e) {
    return res.status(401).end();
  }
  if (!verifyToken(pathname, token)) return res.status(401).end();
  return res.status(204).end();
});

module.exports = router;
