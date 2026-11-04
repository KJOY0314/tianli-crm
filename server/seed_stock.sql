-- ============================================================
-- 模拟库存（测试用）：按当前产品目录为每件货品生成测试库存
-- 可反复执行（幂等）：会把库存重置为下方模拟值
-- 规则：
--   安全库存统一 30；库存数量 50~600 之间按存货编码确定性波动
--   挑 3 个货品故意做低/无库存，方便测「库存不足」弹窗与「需补货」提示
-- 清空重来：DELETE FROM stock;
-- ============================================================
INSERT INTO stock (product_id, quantity, initial_qty, safety_stock)
SELECT id, qty, qty, 30
FROM (
  SELECT id, sku,
    CASE
      WHEN sku = '0101010135' THEN 20   -- 1#桶醋1.2L：库存20 < 安全30（可售 -10，触发提示）
      WHEN sku = '0101010136' THEN 8    -- 桶香甜醋1.2L：库存8 < 安全30
      WHEN sku = '0101010139' THEN 0    -- 桶白醋1.8L：无库存
      ELSE 50 + (abs(hashtext(sku)::bigint) % 551)::int   -- 其余 50~600 箱
    END AS qty
  FROM products
) t
ON CONFLICT (product_id) DO UPDATE
  SET quantity = EXCLUDED.quantity, initial_qty = EXCLUDED.initial_qty,
      safety_stock = EXCLUDED.safety_stock, updated_at = now();
