// 下单核心：算价 → 校验起订量/库存/授信 → 写订单+明细 → 扣库存 → 占授信 → 日志/通知
// 供 /api/orders（员工代下单、客户下单）与 /api/mall/orders（经销商端）共用。
const { pool, query } = require('../db');
const pricing = require('./pricing');
const credit = require('./credit');
const stockLib = require('./stock');
const settings = require('./settings');
const orderFlow = require('./orderFlow');
const notify = require('./notify');

const money = n => Math.round((Number(n) || 0) * 100) / 100;

function genOrderNo(prefix = 'ORD') {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return prefix + '-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' +
    String(Math.floor(1000 + Math.random() * 9000));
}

async function customerIdsOf(user, q = query) {
  if (!user || user.role !== '客户') return [];
  // P1：优先用企业成员关系；老账号没有 org_members 时回退 customer_companies。
  const m = await q(
    `SELECT o.legacy_customer_id, m.status
     FROM org_members m JOIN orgs o ON o.id=m.org_id
     WHERE m.user_id=$1 AND o.type='dealer' AND o.legacy_customer_id IS NOT NULL`,
    [user.id]
  );
  if (m.rows.length) {
    return [...new Set(m.rows.filter(x => x.status === 'active').map(x => x.legacy_customer_id))];
  }
  const r = await q('SELECT customer_id FROM customer_companies WHERE user_id = $1', [user.id]);
  return r.rows.map(x => x.customer_id);
}

// opts: { user, customerId, items:[{product_id,qty,gift,unit,manual_price,remark}],
//         shipDate, remark, payVoucher, addressId, isReserve, isStaff }
async function createOrder(opts) {
  const {
    user, customerId, items, shipDate = null, remark = '',
    payVoucher = null, addressId = null, isReserve = false,
  } = opts || {};

  const list = (items || []).filter(i => i && i.product_id);
  if (!list.length) throw orderFlow.httpError(400, '请添加订单明细');

  const isStaff = user.role !== '客户';
  let cid = Number(customerId) || null;

  if (!isStaff) {
    const cids = await customerIdsOf(user);
    if (!cids.length) throw orderFlow.httpError(400, '当前账号未关联经销商，请联系内勤开通');
    if (!cid) cid = cids[0];
    if (!cids.includes(cid)) throw orderFlow.httpError(400, '请选择正确的下单公司');
  } else if (!cid) {
    throw orderFlow.httpError(400, '请选择下单客户');
  }

  const cust = await query(
    'SELECT id, name, contact, phone, address, order_locked, salesperson_id, settle_mode FROM customers WHERE id = $1',
    [cid]
  );
  if (!cust.rows.length) throw orderFlow.httpError(400, '下单客户不存在');
  const customer = cust.rows[0];
  if (customer.order_locked) throw orderFlow.httpError(400, '该客户已暂停订货，请联系业务员');

  // 收货地址快照：优先用下单时选中的地址；没选则用客户档案地址。
  // 这样客户之后删除/修改地址，历史订单里的收货信息仍然保持不变。
  let addr = null;
  if (addressId) {
    const ar = await query(
      `SELECT name, contact, phone, region, addr
         FROM customer_addresses WHERE id = $1 AND customer_id = $2`,
      [addressId, cid]
    );
    if (!ar.rows.length) throw orderFlow.httpError(400, '收货地址不存在');
    addr = ar.rows[0];
  }
  const addrSnapshot = addr || {
    name: customer.name || '',
    contact: customer.contact || '',
    phone: customer.phone || '',
    region: '',
    addr: customer.address || '',
  };

  const cfg = await settings.getAll();
  const signRequired = settings.isOn(cfg.order_sign_required);

  // 1) 算价
  const quoted = await pricing.quote({ customerId: cid, items: list });
  const bad = quoted.find(r => !r.ok);
  if (bad) throw orderFlow.httpError(400, bad.name + '：' + bad.error);

  // 员工可手工改价（按明细下标）
  const priced = quoted.map((r, i) => {
    const src = list[i] || {};
    const manual = isStaff && src.manual_price !== undefined && src.manual_price !== '' && !isNaN(Number(src.manual_price))
      ? money(src.manual_price) : null;
    const price = manual !== null ? manual : r.price;
    return {
      ...r,
      price,
      price_source: manual !== null ? '手工改价' : r.source,
      amount: money(price * (r.qty + (r.gift || 0))),
    };
  });
  const total = money(priced.reduce((s, r) => s + r.amount, 0));

  // 2) 结算方式：客户默认赊销/现款按档案；未启用授信一律现款
  let settleMode = customer.settle_mode === '赊销' && credit.enabled ? '赊销' : '现款';
  if (!settings.isOn(cfg.credit_enabled)) settleMode = '现款';

  // 3) 库存校验
  let shortage = false;
  if (cfg.stock_check_mode !== 'off') {
    for (const r of priced) {
      if (r.gift) continue;
      const avail = await stockLib.available(r.product_id);
      if (avail < r.qty) {
        shortage = true;
        if (cfg.stock_check_mode === 'block' && !isReserve) {
          throw orderFlow.httpError(400, `${r.name} 库存不足（可售 ${avail} ${r.unit}），可提交预订单`);
        }
      }
    }
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const orr = await client.query(
      `INSERT INTO orders
         (order_no, customer_id, customer_name, ship_date, remark, status, pay_voucher, created_by,
          salesperson_id, settle_mode, total_amount, address_id, is_reserve, shortage, price_snapshot,
          addr_name, addr_contact, addr_phone, addr_region, addr_detail)
       VALUES ($1,$2,$3,$4,$5,'待审核',$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
       RETURNING id, order_no`,
      [
        genOrderNo(), cid, customer.name, shipDate || null, remark || '', payVoucher || '', user.id,
        customer.salesperson_id || null, settleMode, total, addressId || null,
        !!isReserve, shortage, JSON.stringify(priced),
        addrSnapshot.name || '', addrSnapshot.contact || '', addrSnapshot.phone || '',
        addrSnapshot.region || '', addrSnapshot.addr || '',
      ]
    );
    const oid = orr.rows[0].id;

    for (const r of priced) {
      await client.query(
        `INSERT INTO order_items (order_id, product_id, unit, qty, price, gift, remark, price_source, base_price, amount)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [oid, r.product_id, r.unit || '箱', r.qty, r.price, r.gift || 0, (list.find(x => Number(x.product_id) === r.product_id) || {}).remark || '',
          r.price_source, r.base_price, r.amount]
      );
      const qtyOut = Number(r.qty) + Number(r.gift || 0);
      if (qtyOut > 0) {
        await stockLib.move(client, {
          productId: r.product_id, delta: -qtyOut, type: '订单扣减',
          refType: 'order', refId: oid, note: '下单占库', operatorId: user.id,
        });
      }
    }

    // 4) 授信占用
    const oc = await credit.occupy(client, {
      customerId: cid, orderId: oid, amount: settleMode === '赊销' ? total : 0,
      note: '订单 ' + orr.rows[0].order_no + ' 占用',
    });
    if (!oc.ok) throw orderFlow.httpError(400, oc.error);
    if (settleMode === '赊销') {
      await client.query('UPDATE orders SET credit_amount = $1 WHERE id = $2', [total, oid]);
    }

    await orderFlow.log(client, { orderId: oid, from: '', to: '待审核', operatorId: user.id, note: isStaff ? '员工代下单' : '经销商下单' });

    await client.query('COMMIT');

    // 5) 通知（事务外，失败不影响下单）
    try {
      await notify.notifyRoles(['老板', '管理层', '内勤', '业务员'], {
        title: '新订单待审核', content: `${customer.name} 提交订单 ${orr.rows[0].order_no}，金额 ${total.toFixed(2)} 元`,
        kind: 'order', refType: 'order', refId: oid,
      });
    } catch (e) { /* 忽略通知失败 */ }

    return { id: oid, order_no: orr.rows[0].order_no, total_amount: total, settle_mode: settleMode, shortage, sign_required: signRequired };
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

// 改单：替换明细（仅待审核/待发货）
async function updateOrderItems({ orderId, user, items, remark }) {
  const list = (items || []).filter(i => i && i.product_id);
  if (!list.length) throw orderFlow.httpError(400, '请添加订单明细');
  const cur = await query('SELECT * FROM orders WHERE id = $1', [orderId]);
  if (!cur.rows.length) throw orderFlow.httpError(404, '订单不存在');
  const order = cur.rows[0];
  if (!['待审核', '待发货'].includes(order.status)) throw orderFlow.httpError(400, '当前状态不允许改单');

  const quoted = await pricing.quote({ customerId: order.customer_id, items: list });
  const bad = quoted.find(r => !r.ok);
  if (bad) throw orderFlow.httpError(400, bad.name + '：' + bad.error);
  const priced = quoted.map((r, i) => {
    const src = list[i] || {};
    const manual = user.role !== '客户' && src.manual_price !== undefined && src.manual_price !== '' && !isNaN(Number(src.manual_price))
      ? money(src.manual_price) : null;
    const price = manual !== null ? manual : r.price;
    return { ...r, price, price_source: manual !== null ? '手工改价' : r.source, amount: money(price * (r.qty + (r.gift || 0))) };
  });
  const total = money(priced.reduce((s, r) => s + r.amount, 0));

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const old = await client.query('SELECT product_id, qty, gift FROM order_items WHERE order_id = $1', [orderId]);
    for (const it of old.rows) {
      const q = Number(it.qty) + Number(it.gift || 0);
      if (q > 0) {
        await stockLib.move(client, {
          productId: it.product_id, delta: q, type: '回补',
          refType: 'order', refId: orderId, note: '改单回补', operatorId: user.id,
        });
      }
    }
    await client.query('DELETE FROM order_items WHERE order_id = $1', [orderId]);
    for (const r of priced) {
      await client.query(
        `INSERT INTO order_items (order_id, product_id, unit, qty, price, gift, remark, price_source, base_price, amount)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [orderId, r.product_id, r.unit || '箱', r.qty, r.price, r.gift || 0, '', r.price_source, r.base_price, r.amount]
      );
      const qtyOut = Number(r.qty) + Number(r.gift || 0);
      if (qtyOut > 0) {
        await stockLib.move(client, {
          productId: r.product_id, delta: -qtyOut, type: '订单扣减',
          refType: 'order', refId: orderId, note: '改单重扣', operatorId: user.id,
        });
      }
    }
    await client.query(
      'UPDATE orders SET total_amount = $1, remark = COALESCE($2, remark), price_snapshot = $3 WHERE id = $4',
      [total, remark === undefined ? null : remark, JSON.stringify(priced), orderId]
    );
    // 授信差额调整
    if (order.settle_mode === '赊销' && Number(order.credit_amount) !== total) {
      const diff = money(total - Number(order.credit_amount));
      if (diff > 0) {
        const oc = await credit.occupy(client, { customerId: order.customer_id, orderId, amount: diff, note: '改单增加授信' });
        if (!oc.ok) throw orderFlow.httpError(400, oc.error);
      } else if (diff < 0) {
        await credit.release(client, { customerId: order.customer_id, orderId, amount: -diff, note: '改单释放授信' });
      }
      await client.query('UPDATE orders SET credit_amount = $1 WHERE id = $2', [total, orderId]);
    }
    await orderFlow.log(client, { orderId, from: order.status, to: order.status, operatorId: user.id, note: '改单（金额 ' + order.total_amount + ' → ' + total + '）' });
    await client.query('COMMIT');
    return { id: Number(orderId), total_amount: total };
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

// 取消：回补库存 + 释放授信 + 状态流转
async function cancelOrder({ orderId, user, reason = '' }) {
  const cur = await query('SELECT * FROM orders WHERE id = $1', [orderId]);
  if (!cur.rows.length) throw orderFlow.httpError(404, '订单不存在');
  const order = cur.rows[0];
  if (['已签收', '已取消'].includes(order.status)) throw orderFlow.httpError(400, '该订单已结束，不能取消');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const items = await client.query('SELECT product_id, qty, gift FROM order_items WHERE order_id = $1', [orderId]);
    for (const it of items.rows) {
      const q = Number(it.qty) + Number(it.gift || 0);
      if (q > 0) {
        await stockLib.move(client, {
          productId: it.product_id, delta: q, type: '回补',
          refType: 'order', refId: Number(orderId), note: '取消回补', operatorId: user.id,
        });
      }
    }
    if (Number(order.credit_amount) > 0) {
      await credit.release(client, {
        customerId: order.customer_id, orderId: Number(orderId),
        amount: Number(order.credit_amount), note: '取消释放授信',
      });
    }
    await client.query('UPDATE orders SET status = $1, cancel_reason = $2, credit_amount = 0 WHERE id = $3', ['已取消', reason || '', orderId]);
    await orderFlow.log(client, { orderId: Number(orderId), from: order.status, to: '已取消', operatorId: user.id, note: reason || '订单取消' });
    await client.query('COMMIT');
    return { ok: true };
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

module.exports = { createOrder, updateOrderItems, cancelOrder, customerIdsOf, genOrderNo, money };
