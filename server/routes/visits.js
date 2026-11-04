// 渠道动销：拜访 + 定位打卡（位置 + 现场照片 + 打卡记录）
const express = require('express');
const fs = require('fs');
const path = require('path');
const router = express.Router();
const { query, wrap } = require('../db');

const UPLOAD_DIR = '/var/www/crm/uploads';

// ---------- 定位打卡 ----------

// 上传现场照片（base64 → 存盘 → 返回 URL）
router.post('/photo', wrap(async (req, res) => {
  const { data } = req.body || {};
  if (!data) return res.status(400).json({ error: '未收到图片数据' });
  const m = /^data:image\/(png|jpe?g|gif|webp);base64,(.+)$/.exec(data);
  if (!m) return res.status(400).json({ error: '仅支持 png/jpg/gif/webp 图片' });
  const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 10 * 1024 * 1024) return res.status(400).json({ error: '图片不能超过 10MB' });
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const fname = 'punch_' + req.user.id + '_' + Date.now() + '.' + ext;
  fs.writeFileSync(path.join(UPLOAD_DIR, fname), buf);
  res.json({ url: '/uploads/' + fname });
}));

// 打卡记录（?mine=1 只看自己；按日期分组由前端处理）
router.get('/punches', wrap(async (req, res) => {
  const mine = req.query.mine === '1';
  const r = await query(
    `SELECT p.id, p.salesperson_id, p.customer_id,
            to_char(p.punch_time AT TIME ZONE 'Asia/Shanghai', 'YYYY-MM-DD') AS punch_date,
            to_char(p.punch_time AT TIME ZONE 'Asia/Shanghai', 'HH24:MI') AS punch_time_str,
            p.punch_time, p.lat, p.lng, p.location, p.photos, p.note,
            u.name AS salesperson_name,
            COALESCE(NULLIF(p.customer_name,''), c.name, '未填写客户') AS customer_name
     FROM punches p LEFT JOIN users u ON u.id=p.salesperson_id LEFT JOIN customers c ON c.id=p.customer_id
     WHERE ($1 = false OR p.salesperson_id = $2)
     ORDER BY p.punch_time DESC`,
    [mine, req.user.id]
  );
  res.json(r.rows);
}));

// 打卡：记录 业务员 + 时间 + 位置 + 现场照片 + 备注（客户名称手动填写）
router.post('/punches', wrap(async (req, res) => {
  const { customer_name, location, lat, lng, photos, note } = req.body || {};
  const r = await query(
    'INSERT INTO punches (salesperson_id, customer_name, location, lat, lng, photos, note) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *',
    [req.user.id, customer_name || '', location || '', lat || '', lng || '', photos || '', note || '']
  );
  res.json(r.rows[0]);
}));

// ---------- 拜访 ----------
router.get('/', wrap(async (req, res) => {
  const date = req.query.date || '';
  const r = await query(
    `SELECT v.*, u.name AS salesperson_name, c.name AS customer_name
     FROM visits v LEFT JOIN users u ON u.id=v.salesperson_id LEFT JOIN customers c ON c.id=v.customer_id
     WHERE ($1 = '' OR v.visit_date = $1::date)
     ORDER BY v.visit_date DESC, v.id DESC`,
    [date]
  );
  res.json(r.rows);
}));

router.post('/', wrap(async (req, res) => {
  const { customer_id, visit_date, vtime, content, display, feedback, photos, status } = req.body || {};
  if (!customer_id) return res.status(400).json({ error: '请选择客户' });
  const r = await query(
    `INSERT INTO visits (salesperson_id, customer_id, visit_date, vtime, content, display, feedback, photos, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [req.user.id, customer_id, visit_date || new Date().toISOString().slice(0, 10), vtime || '', content || '', display || '', feedback || '', photos || '', status || '待打卡']
  );
  res.json(r.rows[0]);
}));

router.put('/:id', wrap(async (req, res) => {
  const { customer_id, visit_date, vtime, content, display, feedback, photos, status } = req.body || {};
  const r = await query(
    `UPDATE visits SET customer_id=$1, visit_date=$2, vtime=$3, content=$4, display=$5, feedback=$6, photos=$7, status=$8
     WHERE id=$9 RETURNING *`,
    [customer_id, visit_date, vtime, content, display, feedback, photos, status, req.params.id]
  );
  res.json(r.rows[0]);
}));

router.delete('/:id', wrap(async (req, res) => {
  await query('DELETE FROM visits WHERE id=$1', [req.params.id]);
  res.json({ ok: true });
}));

module.exports = router;
