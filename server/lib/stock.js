// 库存：增减 + stock_moves 流水（下单扣减、取消回补、入库、出库、盘点、售后补发）
const { query } = require('../db');

const num = n => Number(n) || 0;

// delta > 0 增加，delta < 0 减少
async function move(client, { productId, delta, type, refType = '', refId = null, note = '', operatorId = null }) {
  const q = client.query.bind(client);
  const d = num(delta);
  const cur = await q('SELECT quantity FROM stock WHERE product_id = $1 FOR UPDATE', [productId]);
  const before = cur.rows.length ? num(cur.rows[0].quantity) : 0;
  const after = before + d;
  if (cur.rows.length) {
    await q('UPDATE stock SET quantity = $1, updated_at = now() WHERE product_id = $2', [after, productId]);
  } else {
    await q(
      `INSERT INTO stock (product_id, quantity, initial_qty, safety_stock) VALUES ($1,$2,0,0)`,
      [productId, after]
    );
  }
  try {
    await q(
      `INSERT INTO stock_moves (product_id, type, qty, before_qty, after_qty, ref_type, ref_id, note, operator_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [productId, type || '调整', d, before, after, refType, refId, note, operatorId]
    );
  } catch (e) {
    if (!/relation .*stock_moves.* does not exist/.test(String(e.message))) throw e;
  }
  return { before, after };
}

async function available(productId, q = query) {
  const r = await q(
    'SELECT COALESCE(quantity,0) - COALESCE(safety_stock,0) AS available FROM stock WHERE product_id = $1',
    [productId]
  );
  return r.rows.length ? num(r.rows[0].available) : 0;
}

async function moves({ productId, limit = 200 }, q = query) {
  const r = await q(
    `SELECT m.*, p.name AS product_name, p.sku, u.name AS operator_name
     FROM stock_moves m LEFT JOIN products p ON p.id = m.product_id
     LEFT JOIN users u ON u.id = m.operator_id
     WHERE ($1::int IS NULL OR m.product_id = $1::int)
     ORDER BY m.id DESC LIMIT ${Number(limit) || 200}`,
    [productId || null]
  );
  return r.rows;
}

async function alerts(q = query) {
  const r = await q(
    `SELECT p.id, p.sku, p.name, p.unit, p.cat_code, p.stock_alert,
            COALESCE(s.quantity,0) AS quantity, COALESCE(s.safety_stock,0) AS safety_stock,
            COALESCE(s.quantity,0) - COALESCE(s.safety_stock,0) AS available
     FROM products p LEFT JOIN stock s ON s.product_id = p.id
     WHERE p.status = '在售'
       AND (COALESCE(s.quantity,0) - COALESCE(s.safety_stock,0)) <= GREATEST(COALESCE(p.stock_alert,0), COALESCE(s.safety_stock,0))
     ORDER BY available ASC`
  );
  return r.rows;
}

module.exports = { move, available, moves, alerts, num };
