// 格式化与状态文案：与网页版 js/app.js 的 money/statusTag 对齐
function money(v) {
  // 兼容接口已经返回的 "¥1,234.50" / "15.00" / 15 三种形态
  let n;
  if (typeof v === 'number') {
    n = v;
  } else {
    const s = String(v === null || v === undefined ? 0 : v).replace(/[^\d.-]/g, '');
    n = Number(s);
  }
  if (!Number.isFinite(n)) n = 0;
  return '¥' + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function num(v) {
  const n = Number(v || 0);
  return n.toLocaleString('zh-CN');
}

function pad(n) { return n < 10 ? '0' + n : '' + n; }

// '2026-09-22T05:41:00.000Z' / Date → '2026-09-22 05:41'
function dateTime(v) {
  if (!v) return '';
  const d = v instanceof Date ? v : new Date(v);
  if (isNaN(d.getTime())) return String(v).slice(0, 16).replace('T', ' ');
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
    ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

function dateOnly(v) {
  const s = dateTime(v);
  return s ? s.slice(0, 10) : '';
}

// 订单状态 → 标签样式
const STATUS_STYLE = {
  '待审核': 'warn',
  '待发货': 'blue',
  '部分发货': 'blue',
  '已发货': 'blue',
  '已签收': 'good',
  '已取消': '',
  '待确认': 'warn',
  '已确认': 'good',
  待兑现: 'warn',
  已兑现: 'good',
  已抵扣: 'good',
  待审核售后: 'warn',
  已通过: 'good',
  已驳回: '',
};

function statusStyle(s) { return STATUS_STYLE[s] || ''; }

// 手机号脱敏（列表里展示业务员/联系人时用）
function maskPhone(p) {
  const s = String(p || '');
  return s.length >= 11 ? s.slice(0, 3) + '****' + s.slice(7) : s;
}

module.exports = { money, num, dateTime, dateOnly, statusStyle, maskPhone, pad };
