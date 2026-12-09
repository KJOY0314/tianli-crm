// 手机号 + 短信验证码：发码、校验、首次自动注册
const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const router = express.Router();
const { query } = require('../db');
const { signToken } = require('../auth');
const { writeLoginLog, writeAudit, ipOf } = require('../lib/audit');
const { sendCode, smsEnabled } = require('../sms');

const SALT = process.env.SMS_HASH_SALT || process.env.JWT_SECRET || 'crm-sms-salt';
const TTL_MS = 5 * 60 * 1000;

const hash = (phone, code) => crypto.createHash('sha256').update(`${phone}:${code}:${SALT}`).digest('hex');
const normPhone = (s) => String(s || '').replace(/[^\d]/g, '');
const isMobile = (p) => /^1[3-9]\d{9}$/.test(p);

// 发码：同一号码 60 秒一次、每小时 5 次、每天 10 次；同一 IP 每小时 20 次
router.post('/send', async (req, res) => {
  const phone = normPhone(req.body && req.body.phone);
  if (!isMobile(phone)) return res.status(400).json({ error: '请输入 11 位手机号' });
  const ip = ipOf(req);

  try {
    const r = await query(
      `SELECT
         count(*) FILTER (WHERE created_at > now() - interval '1 hour') AS h,
         count(*) FILTER (WHERE created_at > now() - interval '1 day') AS d,
         max(created_at) AS last
       FROM sms_codes WHERE phone = $1`,
      [phone]
    );
    const s = r.rows[0];
    if (s.last && Date.now() - new Date(s.last).getTime() < 60 * 1000) {
      return res.status(429).json({ error: '验证码刚发过，60 秒后再试' });
    }
    if (Number(s.h) >= 5) return res.status(429).json({ error: '这个号码今天验证码发得太多，请两小时后再试' });
    if (Number(s.d) >= 10) return res.status(429).json({ error: '这个号码今天验证码发得太多，请明天再试' });

    const r2 = await query(
      `SELECT count(*) AS c FROM sms_codes WHERE ip = $1 AND created_at > now() - interval '1 hour'`,
      [ip]
    );
    if (Number(r2.rows[0].c) >= 20) return res.status(429).json({ error: '操作太频繁，请稍后再试' });

    const code = String(Math.floor(100000 + Math.random() * 900000));
    await query(
      `INSERT INTO sms_codes (phone, code_hash, expires_at, ip) VALUES ($1,$2,now() + interval '5 minutes',$3)`,
      [phone, hash(phone, code), ip]
    );

    let sent;
    try {
      sent = await sendCode(phone, code, { ip });
    } catch (e) {
      return res.status(502).json({ error: '短信发送失败：' + e.message });
    }
    // 开发模式（未配置短信通道）且请求来自本机时，把验证码回给调用方，方便自测；外网永远拿不到。
    const local = /^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(ip);
    res.json({ ok: true, dev: sent.dev, code: sent.dev && local ? code : undefined });
  } catch (e) {
    console.error('[sms/send]', e.message);
    res.status(500).json({ error: '发码失败，请稍后再试' });
  }
});

// 校验：已有账号直接登录；没有就按手机号自动注册，能匹配到唯一客户则立即生效，否则进待审
router.post('/verify', async (req, res) => {
  const phone = normPhone(req.body && req.body.phone);
  const code = normPhone(req.body && req.body.code);
  if (!isMobile(phone)) return res.status(400).json({ error: '请输入 11 位手机号' });
  if (code.length !== 6) return res.status(400).json({ error: '请输入 6 位验证码' });
  const ip = ipOf(req);

  try {
    const r = await query(
      `SELECT * FROM sms_codes
        WHERE phone = $1 AND used_at IS NULL AND expires_at > now()
        ORDER BY created_at DESC LIMIT 1`,
      [phone]
    );
    if (!r.rows.length) {
      await writeLoginLog(req, { username: phone, success: false, reason: 'sms expired' });
      return res.status(400).json({ error: '验证码已过期，请重新获取' });
    }
    const row = r.rows[0];
    if (row.attempts >= 5) return res.status(429).json({ error: '验证码错误次数过多，请重新获取' });
    if (row.code_hash !== hash(phone, code)) {
      await query('UPDATE sms_codes SET attempts = attempts + 1 WHERE id = $1', [row.id]);
      await writeLoginLog(req, { username: phone, success: false, reason: 'sms wrong' });
      return res.status(400).json({ error: '验证码不对，请检查后重试' });
    }
    await query('UPDATE sms_codes SET used_at = now() WHERE id = $1', [row.id]);

    // 已有账号
    let u = (await query('SELECT * FROM users WHERE phone = $1 OR username = $1 LIMIT 1', [phone])).rows[0];
    let registered = false;

    if (!u) {
      const cs = await query(
        `SELECT id, name FROM customers
          WHERE phone = $1 AND archived_at IS NULL AND status <> '停用'
          ORDER BY id LIMIT 5`,
        [phone]
      );
      const name = cs.rows.length ? cs.rows[0].name : '客户' + phone.slice(-4);
      const ins = await query(
        `INSERT INTO users (username, password_hash, name, role, data_scope, active, phone, phone_verified_at, reg_status, source)
         VALUES ($1,$2,$3,'客户','',true,$1,now(),'pending','sms') RETURNING *`,
        [phone, bcrypt.hashSync(crypto.randomUUID(), 10), name]
      );
      u = ins.rows[0];
      registered = true;

      // 唯一匹配到一家客户，且这家客户还没被别人绑过 → 直接生效并绑定
      const freeOne = cs.rows.length === 1 &&
        !(await query('SELECT 1 FROM customer_companies WHERE customer_id = $1', [cs.rows[0].id])).rows.length;
      if (freeOne) {
        await query('UPDATE users SET reg_status = $2, name = $3 WHERE id = $1', [u.id, 'approved', cs.rows[0].name]);
        await query('INSERT INTO customer_companies (user_id, customer_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [u.id, cs.rows[0].id]);
        u.reg_status = 'approved';
        u.name = cs.rows[0].name;
        await writeAudit(req, '客户自助注册', `手机号 ${phone} 自动匹配客户「${cs.rows[0].name}」并生效`, 'users', u.id);
      } else {
        await writeAudit(req, '客户自助注册', `手机号 ${phone} 已提交，待人工审核（匹配到 ${cs.rows.length} 家客户）`, 'users', u.id);
      }
    }

    if (u.reg_status === 'pending') {
      return res.json({
        pending: true,
        message: registered ? '已提交，等管理员核对后即可登录' : '账号还在审核中，通过后即可登录',
      });
    }
    if (u.reg_status === 'rejected') return res.status(403).json({ error: '该账号未通过审核，请联系业务员' });
    if (!u.active) {
      await writeLoginLog(req, { userId: u.id, username: phone, success: false, reason: 'inactive' });
      return res.status(403).json({ error: '账号已停用，请联系业务员' });
    }

    await query('UPDATE users SET last_login_at = now() WHERE id = $1', [u.id]);
    const token = signToken(u, u.role === '客户' ? '30d' : null);
    await writeLoginLog(req, { userId: u.id, username: phone, success: true, reason: 'sms ok' });
    res.json({
      token,
      user: {
        id: u.id,
        name: u.name,
        role: u.role,
        username: u.username,
        must_change_password: !!u.must_change_password,
      },
    });
  } catch (e) {
    console.error('[sms/verify]', e.message);
    res.status(500).json({ error: '登录失败，请稍后再试' });
  }
});

// 只给前端展示用：当前是否接了真实短信通道
router.get('/capability', (req, res) => res.json({ sms: smsEnabled }));

module.exports = router;
