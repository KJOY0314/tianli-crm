// 系统开关（授信 / 签收 / 库存校验 / 数据范围 / 对账日）
const express = require('express');
const router = express.Router();
const { wrap } = require('../db');
const settings = require('../lib/settings');
const { writeAudit } = require('../lib/audit');

const canWrite = u => u && (u.role === '老板' || u.role === '管理层');

router.get('/', wrap(async (req, res) => {
  res.json(await settings.getAll());
}));

router.put('/', wrap(async (req, res) => {
  if (!canWrite(req.user)) return res.status(403).json({ error: '仅老板/管理层可修改系统设置' });
  const before = await settings.getAll();
  const after = await settings.set(req.body || {});
  await writeAudit(req, { action: 'settings.update', entity: 'settings', entityId: 'global', before, after });
  res.json(after);
}));

module.exports = router;
