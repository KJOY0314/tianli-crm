// 公告管理（后台）：列表 / 详情 / 新增 / 编辑 / 删除 / 发布 / 下线
// 表结构见 migrate_v2_arch.sql：
//   announcements(id,title,content,type,pinned,start_at NOT NULL DEFAULT now(),end_at,active,created_by,created_at)
// 表里没有 status/published_at/expire_at 列，因此用 active + end_at 表达三种后台状态：
//   已发布 = active=true（start_at 为发布时间）
//   已下线 = active=false 且 end_at 有值（下线时写入）
//   草稿   = active=false 且 end_at 为空（新建但从未发布）
const express = require('express');
const router = express.Router();
const { query, wrap } = require('../db');
const notify = require('../lib/notify');
const R = require('../lib/roles');

const TYPES = ['通知', '调价', '停产', '新品', '促销', '发货排期', '停单'];
const pick = (v, list, def) => (list.includes(v) ? v : def);
const toBool = v => v === true || v === 'true' || v === 1 || v === '1';
const canManage = role => R.canManageCustomer(role) || R.isOffice(role) || R.canFinance(role);

function statusWhere(status) {
  switch (status) {
    case '已发布': return ' AND active = true';
    case '已下线': return ' AND active = false AND end_at IS NOT NULL';
    case '草稿': return ' AND active = false AND end_at IS NULL';
    default: return '';
  }
}

function stateOf(row) {
  if (row.active) return '已发布';
  if (row.end_at) return '已下线';
  return '草稿';
}

router.get('/', wrap(async (req, res) => {
  const status = req.query.status || '';
  const q = req.query.q || '';
  const type = req.query.type || '';
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(200, Math.max(1, Number(req.query.pageSize) || 20));
  const params = [q, type];
  const where = `WHERE ($1 = '' OR a.title ILIKE '%'||$1||'%' OR a.content ILIKE '%'||$1||'%')
       AND ($2 = '' OR a.type = $2) ${statusWhere(status)}`;
  const cnt = await query(`SELECT COUNT(*)::int AS n FROM announcements a ${where}`, params);
  const rows = await query(
    `SELECT a.*, u.name AS created_by_name
     FROM announcements a LEFT JOIN users u ON u.id = a.created_by
     ${where}
     ORDER BY a.pinned DESC, a.created_at DESC, a.id DESC
     LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
    params
  );
  res.json({
    items: rows.rows.map(r => ({ ...r, state: stateOf(r) })),
    total: cnt.rows[0].n,
    page,
    pageSize,
  });
}));

router.get('/:id', wrap(async (req, res) => {
  const r = await query(
    `SELECT a.*, u.name AS created_by_name FROM announcements a
     LEFT JOIN users u ON u.id = a.created_by WHERE a.id = $1`,
    [req.params.id]
  );
  if (!r.rows.length) return res.status(404).json({ error: '公告不存在' });
  res.json({ ...r.rows[0], state: stateOf(r.rows[0]) });
}));

// 新建（默认草稿：active=false、end_at 留空；发布后 active=true）
router.post('/', wrap(async (req, res) => {
  if (!canManage(req.user.role)) return res.status(403).json({ error: '只有内勤/财务/管理岗可以维护公告' });
  const b = req.body || {};
  const title = String(b.title || '').trim();
  const content = String(b.content || '').trim();
  if (!title) return res.status(400).json({ error: '请填写公告标题' });
  if (!content) return res.status(400).json({ error: '请填写公告内容' });
  // 契约里的 level（普通/重要/紧急）映射到 pinned：重要/紧急置顶
  const pinned = b.pinned !== undefined ? toBool(b.pinned) : (b.level === '紧急' || b.level === '重要');
  // 允许新建即发布：active 传 true 时同时置 start_at=now()
  const active = b.active === undefined ? false : toBool(b.active);
  const r = await query(
    `INSERT INTO announcements (title, content, type, pinned, start_at, end_at, active, created_by)
     VALUES ($1,$2,$3,$4, now(), $5, $6, $7) RETURNING *`,
    [title, content, pick(b.type, TYPES, '通知'), pinned, b.end_at || b.expire_at || null, active, req.user.id]
  );
  res.json({ ...r.rows[0], state: stateOf(r.rows[0]) });
}));

router.put('/:id', wrap(async (req, res) => {
  if (!canManage(req.user.role)) return res.status(403).json({ error: '只有内勤/财务/管理岗可以维护公告' });
  const cur = await query('SELECT * FROM announcements WHERE id = $1', [req.params.id]);
  if (!cur.rows.length) return res.status(404).json({ error: '公告不存在' });
  const b = req.body || {};
  const c = cur.rows[0];
  const title = b.title !== undefined ? String(b.title).trim() : c.title;
  const content = b.content !== undefined ? String(b.content).trim() : c.content;
  if (!title) return res.status(400).json({ error: '请填写公告标题' });
  if (!content) return res.status(400).json({ error: '请填写公告内容' });
  const endAt = b.end_at !== undefined ? (b.end_at || null)
    : (b.expire_at !== undefined ? (b.expire_at || null) : c.end_at);
  const r = await query(
    `UPDATE announcements SET title = $1, content = $2, type = $3, pinned = $4, end_at = $5
      WHERE id = $6 RETURNING *`,
    [title, content, pick(b.type, TYPES, c.type || '通知'),
      b.pinned !== undefined ? toBool(b.pinned) : c.pinned, endAt, req.params.id]
  );
  res.json({ ...r.rows[0], state: stateOf(r.rows[0]) });
}));

router.delete('/:id', wrap(async (req, res) => {
  if (!canManage(req.user.role)) return res.status(403).json({ error: '只有内勤/财务/管理岗可以维护公告' });
  const r = await query('DELETE FROM announcements WHERE id = $1 RETURNING id', [req.params.id]);
  if (!r.rows.length) return res.status(404).json({ error: '公告不存在' });
  res.json({ ok: true, id: r.rows[0].id });
}));

// 发布：active=true、start_at=now()、清空下线时间，并广播通知客户
router.post('/:id/publish', wrap(async (req, res) => {
  if (!canManage(req.user.role)) return res.status(403).json({ error: '只有内勤/财务/管理岗可以发布公告' });
  const b = req.body || {};
  const r = await query(
    `UPDATE announcements
        SET active = true, start_at = now(), end_at = $1
      WHERE id = $2 RETURNING *`,
    [b.end_at || b.expire_at || null, req.params.id]
  );
  if (!r.rows.length) return res.status(404).json({ error: '公告不存在' });
  const row = r.rows[0];

  let notified = 0;
  try {
    const ids = await notify.notifyRoles(['客户'], {
      title: '工厂公告：' + row.title,
      content: row.content,
      kind: 'announce',
      refType: 'announcement',
      refId: row.id,
    });
    notified = ids.length;
  } catch (e) {
    notified = 0; // 通知失败不影响发布
  }
  res.json({ ...row, state: stateOf(row), notified });
}));

// 下线：active=false，end_at 记下线时间（用于区分「已下线」与「草稿」）
router.post('/:id/offline', wrap(async (req, res) => {
  if (!canManage(req.user.role)) return res.status(403).json({ error: '只有内勤/财务/管理岗可以下线公告' });
  const r = await query(
    `UPDATE announcements SET active = false, end_at = COALESCE(end_at, now())
      WHERE id = $1 RETURNING *`,
    [req.params.id]
  );
  if (!r.rows.length) return res.status(404).json({ error: '公告不存在' });
  res.json({ ...r.rows[0], state: stateOf(r.rows[0]) });
}));

module.exports = router;
