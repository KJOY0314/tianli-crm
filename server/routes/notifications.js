// 消息通知（当前登录用户）：列表 / 未读数 / 单条已读 / 全部已读
// 通知按「指定用户」或「整角色广播」两种方式投递，读取时取并集（见 lib/notify.js）
const express = require('express');
const router = express.Router();
const { query, wrap } = require('../db');
const notify = require('../lib/notify');

const ctxOf = req => ({ userId: req.user.id, role: req.user.role || '' });

// 列表：?unread=1 只返回未读，?kind= 过滤类型，分页 page/pageSize
router.get('/', wrap(async (req, res) => {
  const { userId, role } = ctxOf(req);
  const unread = req.query.unread === '1' || req.query.unread === 'true';
  const kind = req.query.kind || '';
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 20));

  // 可见范围：发给我的 + 发给我这个角色（整角色广播时 user_id 为空）
  const vis = 'WHERE (user_id = $1 OR (user_id IS NULL AND role = $2))';
  const params = [userId, role];
  let extra = '';
  if (unread) extra += ' AND read_at IS NULL';
  if (kind) {
    params.push(kind);
    extra += ` AND kind = $${params.length}`;
  }

  const cnt = await query(`SELECT COUNT(*)::int AS n FROM notifications ${vis}${extra}`, params);
  const rows = await query(
    `SELECT id, title, content, kind, ref_type, ref_id, read_at, created_at
     FROM notifications ${vis}${extra}
     ORDER BY created_at DESC, id DESC
     LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
    params
  );
  res.json({
    items: rows.rows,
    total: cnt.rows[0].n,
    unread: await notify.unreadCount(userId, role),
    page,
    pageSize,
  });
}));

router.get('/unread_count', wrap(async (req, res) => {
  const { userId, role } = ctxOf(req);
  const n = await notify.unreadCount(userId, role);
  res.json({ count: n, unread: n });
}));

// 单条已读（只允许把自己可见的通知置已读，markRead 内部已按可见范围过滤）
router.post('/:id/read', wrap(async (req, res) => {
  const { userId, role } = ctxOf(req);
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: '通知 ID 不正确' });
  const cur = await query(
    `SELECT id, read_at FROM notifications
     WHERE id = $1 AND (user_id = $2 OR (user_id IS NULL AND role = $3))`,
    [id, userId, role]
  );
  if (!cur.rows.length) return res.status(404).json({ error: '通知不存在或无权查看' });
  if (!cur.rows[0].read_at) await notify.markRead(userId, role, [id]);
  res.json({ ok: true, id });
}));

// 全部标记已读
router.post('/read_all', wrap(async (req, res) => {
  const { userId, role } = ctxOf(req);
  const before = await notify.unreadCount(userId, role);
  await notify.markRead(userId, role, []);
  res.json({ ok: true, read: before, unread: 0 });
}));

module.exports = router;
