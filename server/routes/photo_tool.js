// 产品图片收集：独立的小工具，只把图片放到 photo-inbox，不改 products.image
const express = require('express');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const { query, wrap } = require('../db');

const router = express.Router();
const ROOT = process.env.PHOTO_DIR || path.join(__dirname, '..', '..', 'photo-inbox');
const SKU_RE = /^[A-Za-z0-9_-]{1,40}$/;
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };

function staffOnly(req, res, next) {
  if (!req.user || req.user.role === '客户') return res.status(403).json({ error: '仅员工可用' });
  next();
}

async function listFiles(sku) {
  try {
    const dir = path.join(ROOT, sku);
    const names = await fsp.readdir(dir);
    const out = [];
    for (const name of names) {
      if (!/\.(jpg|jpeg|png|webp|gif)$/i.test(name)) continue;
      const st = await fsp.stat(path.join(dir, name));
      out.push({ name, size: st.size, mtime: st.mtimeMs, url: `/photo-inbox/${encodeURIComponent(sku)}/${encodeURIComponent(name)}` });
    }
    return out.sort((a, b) => b.mtime - a.mtime);
  } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
}

// GET /api/photo-tool/products：190 个档案内商品 + 已上传图片
router.get('/products', staffOnly, wrap(async (req, res) => {
  const r = await query(
    `SELECT id, sku, name, spec, unit, cat_code
       FROM products WHERE archived_at IS NULL ORDER BY id`
  );
  const products = [];
  for (const p of r.rows) {
    const files = await listFiles(p.sku);
    products.push({ ...p, files });
  }
  res.json({ root: 'photo-inbox', count: products.length, products });
}));

// POST /api/photo-tool/upload/:sku：raw image body，支持 jpg/png/webp/gif，10MB
router.post('/upload/:sku', staffOnly, express.raw({
  type: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
  limit: '10mb',
}), wrap(async (req, res) => {
  const sku = String(req.params.sku || '').trim();
  if (!SKU_RE.test(sku)) return res.status(400).json({ error: 'SKU 不合法' });
  const ext = EXT[String(req.headers['content-type'] || '').split(';')[0].toLowerCase()];
  if (!ext) return res.status(415).json({ error: '只支持 JPG/PNG/WebP/GIF' });
  if (!Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: '空文件' });
  const dir = path.join(ROOT, sku);
  await fsp.mkdir(dir, { recursive: true });
  const name = `${sku}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.${ext}`;
  await fsp.writeFile(path.join(dir, name), req.body);
  res.json({ ok: true, file: { name, size: req.body.length, url: `/photo-inbox/${encodeURIComponent(sku)}/${encodeURIComponent(name)}` } });
}));

// DELETE /api/photo-tool/file/:sku/:name
router.delete('/file/:sku/:name', staffOnly, wrap(async (req, res) => {
  const sku = String(req.params.sku || '').trim();
  const name = path.basename(String(req.params.name || ''));
  if (!SKU_RE.test(sku) || !/^[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp|gif)$/i.test(name)) {
    return res.status(400).json({ error: '文件名不合法' });
  }
  await fsp.rm(path.join(ROOT, sku, name), { force: true });
  res.json({ ok: true });
}));

module.exports = router;
