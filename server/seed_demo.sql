-- ============================================================
-- 演示数据（仅本地开发 / 培训环境使用，不要在生产库执行）
-- 含演示客户、订单、收款、返利与 8 个口令为 123456 的演示账号
-- 执行方式：psql -h 127.0.0.1 -U crm -d crm -f seed_demo.sql
-- ============================================================

-- 初始数据（密码统一为 123456）
-- ============================================================

-- 用户
-- 注意：不再预置演示账号（原先 8 个 123456 账号会在正式部署时成为后门）。
-- 部署脚本 deploy/setup.sh 会用随机口令创建唯一的 boss 账号，并强制首次登录改密。
-- 本地想造测试号，用 server/seed_demo_users.sql（不参与生产部署）。

-- 产品
INSERT INTO products (sku, name, category, spec, packing, dist_price, retail_price, status) VALUES
 ('0101010047', '老陈醋 500ml',  '醋类',  '500ml 瓶', '12 瓶/箱', 96.00,  112.00, '在售'),
 ('0101010114', '老陈醋 1L',     '醋类',  '1L 瓶',    '12 瓶/箱', 150.00, 176.00, '在售'),
 ('0101010229', '米醋 500ml',    '醋类',  '500ml 瓶', '12 瓶/箱', 78.00,  92.00,  '在售'),
 ('0101010112', '袋装 300ml',    '醋类',  '300ml 袋', '20 袋/箱', 45.00,  54.00,  '在售'),
 ('0101020014', '果醋饮品 330ml','饮品类','330ml 瓶', '24 瓶/箱', 88.00,  104.00, '在售'),
 ('0101010227', '米醋 2L 桶装',  '醋类',  '2L 桶',    '6 桶/箱',  120.00, 140.00, '下架');

-- 客户
INSERT INTO customers (name, ctype, tag, address, contact, phone, salesperson_id, status, brand_scale, accumulated, receivable) VALUES
 ('华北总经销 王建国', '经销商',   '流通',   '北京市朝阳区XX路88号',   '王建国', '138-0000-0000', (SELECT id FROM users WHERE username='zhang'), '合作中', '老陈醋系列 · 年采购约 300 万元', 1280, 46.20),
 ('华东分销 李伟',     '二级分销商','流通',   '上海市闵行区XX路12号',   '李伟',   '139-0000-0000', (SELECT id FROM users WHERE username='zhang'), '合作中', '', 0, 0),
 ('永辉超市(华北)',    '经销商',   '直供KA', '北京市海淀区XX购物中心',  '采购部', '010-88888888', (SELECT id FROM users WHERE username='li'),    '合作中', '', 0, 0),
 ('海底捞(华北区)',    '经销商',   '餐饮',   '北京市东城区XX门店',      '供应链', '136-0000-0000', (SELECT id FROM users WHERE username='li'),    '合作中', '', 0, 0),
 ('机关团购中心',      '二级分销商','团购',   '天津市和平区XX路',       '刘主任', '135-0000-0000', (SELECT id FROM users WHERE username='wang'),  '潜在',   '', 0, 0),
 ('家乐福(华东)',      '经销商',   '直供KA', '上海市浦东新区XX店',      '采购部', '021-88888888', (SELECT id FROM users WHERE username='zhao'),  '暂停',   '', 0, 0);

-- 客户资质附件
INSERT INTO customer_files (customer_id, fname, ftype, status, note) VALUES
 ((SELECT id FROM customers WHERE name='华北总经销 王建国'), '副本.pdf', '营业执照', '已归档', ''),
 ((SELECT id FROM customers WHERE name='华北总经销 王建国'), '许可证.jpg', '食品经营许可证', '已归档', ''),
 ((SELECT id FROM customers WHERE name='华北总经销 王建国'), '合同2024-2026.pdf', '经销合同', '已归档', '2026-12 到期');

-- 合同
INSERT INTO contracts (customer_id, contract_no, name, start_date, end_date, status) VALUES
 ((SELECT id FROM customers WHERE name='华北总经销 王建国'), 'HT-2024-001', '华北区经销合同', '2024-01-01', '2026-12-31', '有效'),
 ((SELECT id FROM customers WHERE name='华东分销 李伟'),     'HT-2024-002', '华东区分销合同', '2024-09-20', '2026-09-19', '有效'),
 ((SELECT id FROM customers WHERE name='永辉超市(华北)'),    'HT-2025-003', 'KA 直供合同',    '2025-01-01', '2026-12-31', '有效'),
 ((SELECT id FROM customers WHERE name='家乐福(华东)'),      'HT-2023-004', 'KA 直供合同',    '2023-06-01', '2026-05-31', '有效');

-- 订单 + 明细
INSERT INTO orders (order_no, customer_id, customer_name, ship_date, salesperson_id, remark, status, created_at) VALUES
 ('ORD-20260819-03', (SELECT id FROM customers WHERE name='华北总经销 王建国'), '华北总经销 王建国', '2026-08-25', (SELECT id FROM users WHERE username='zhang'), '', '待审核', '2026-08-19 09:00:00+08'),
 ('ORD-20260818-07', (SELECT id FROM customers WHERE name='永辉超市(华北)'),    '永辉超市(华北)',    '2026-08-22', (SELECT id FROM users WHERE username='li'),    '', '待发货', '2026-08-18 10:00:00+08'),
 ('ORD-20260815-02', (SELECT id FROM customers WHERE name='海底捞(华北区)'),    '海底捞(华北区)',    '2026-08-19', (SELECT id FROM users WHERE username='li'),    '', '已发货', '2026-08-15 11:00:00+08'),
 ('ORD-20260810-01', (SELECT id FROM customers WHERE name='华北总经销 王建国'), '华北总经销 王建国', '2026-08-14', (SELECT id FROM users WHERE username='zhang'), '', '已签收', '2026-08-10 08:00:00+08'),
 ('ORD-20260808-05', (SELECT id FROM customers WHERE name='家乐福(华东)'),      '家乐福(华东)',      NULL,         (SELECT id FROM users WHERE username='zhao'),  '', '退货',   '2026-08-08 15:00:00+08');

INSERT INTO order_items (order_id, product_id, unit, qty, price, gift, remark) VALUES
 ((SELECT id FROM orders WHERE order_no='ORD-20260819-03'), (SELECT id FROM products WHERE sku='0101010047'), '箱', 980, 96.00, 0, ''),
 ((SELECT id FROM orders WHERE order_no='ORD-20260818-07'), (SELECT id FROM products WHERE sku='0101020014'), '箱', 220, 88.00, 0, ''),
 ((SELECT id FROM orders WHERE order_no='ORD-20260815-02'), (SELECT id FROM products WHERE sku='0101010229'), '箱', 120, 78.00, 0, ''),
 ((SELECT id FROM orders WHERE order_no='ORD-20260810-01'), (SELECT id FROM products WHERE sku='0101010114'), '箱', 400, 150.00, 0, ''),
 ((SELECT id FROM orders WHERE order_no='ORD-20260808-05'), (SELECT id FROM products WHERE sku='0101010112'), '箱', -30, 45.00, 0, '');

-- 拜访计划 + 记录
INSERT INTO visits (salesperson_id, customer_id, visit_date, vtime, content, display, feedback, photos, status) VALUES
 ((SELECT id FROM users WHERE username='zhang'), (SELECT id FROM customers WHERE name='华北总经销 王建国'), '2026-08-25', '09:30', '月度对账 + 补货洽谈', '货架良好', '', '', '已完成'),
 ((SELECT id FROM users WHERE username='zhang'), (SELECT id FROM customers WHERE name='永辉超市(华北)'),    '2026-08-25', '11:00', '陈列检查',           '端架位充足', '', '', '已完成'),
 ((SELECT id FROM users WHERE username='zhang'), (SELECT id FROM customers WHERE name='海底捞(华北区)'),    '2026-08-25', '14:00', '新品果醋饮品推广',   '', '', '', '进行中'),
 ((SELECT id FROM users WHERE username='zhang'), (SELECT id FROM customers WHERE name='机关团购中心'),      '2026-08-25', '16:30', '团购意向跟进',       '', '', '', '待打卡'),
 ((SELECT id FROM users WHERE username='li'),    (SELECT id FROM customers WHERE name='永辉超市(华北)'),    '2026-08-18', '',     '',                   '端架位充足', '发现临期品 30 箱，已提醒', '2张', '已完成'),
 ((SELECT id FROM users WHERE username='wang'),  (SELECT id FROM customers WHERE name='机关团购中心'),      '2026-08-17', '',     '',                   '', '', '', '进行中');

-- 应收账款
INSERT INTO receivables (customer_id, amount, credit_days, due_date, status) VALUES
 ((SELECT id FROM customers WHERE name='华北总经销 王建国'), 46200.00, '30天', '2026-09-18', '正常'),
 ((SELECT id FROM customers WHERE name='机关团购中心'),       36000.00, '30天', '2026-07-23', '已逾期'),
 ((SELECT id FROM customers WHERE name='海底捞(华北区)'),     9360.00,  '月结', '2026-08-31', '正常'),
 ((SELECT id FROM customers WHERE name='家乐福(华东)'),       28500.00, '月结', '2026-07-11', '严重逾期');

-- 回款记录
INSERT INTO payments (customer_id, order_id, amount, method, pay_date) VALUES
 ((SELECT id FROM customers WHERE name='华北总经销 王建国'), (SELECT id FROM orders WHERE order_no='ORD-20260810-01'), 52000.00, '银行转账', '2026-08-18'),
 ((SELECT id FROM customers WHERE name='永辉超市(华北)'),    (SELECT id FROM orders WHERE order_no='ORD-20260818-07'), 19360.00, '承兑汇票', '2026-08-16');

-- 返利
INSERT INTO rebates (customer_id, quarter, target, achieved, rebate_amount) VALUES
 ((SELECT id FROM customers WHERE name='华北总经销 王建国'), 'Q3', 300, 268, 0),
 ((SELECT id FROM customers WHERE name='华东分销 李伟'),     'Q3', 150, 121, 0);

-- 破损补偿
INSERT INTO damage_compensations (customer_id, quarter, sku, product_name, unit, qty, remark) VALUES
 ((SELECT id FROM customers WHERE name='华北总经销 王建国'), 'Q3', '0101010047', '老陈醋 500ml',  '箱', 34, ''),
 ((SELECT id FROM customers WHERE name='华北总经销 王建国'), 'Q3', '0101010112', '袋装 300ml',    '箱', 42, ''),
 ((SELECT id FROM customers WHERE name='华北总经销 王建国'), 'Q3', '0101010229', '果醋饮品 330ml','箱', 12, '');
