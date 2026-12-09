-- 修复测试单 ORD-20261104-4021：该单原收货地址已被客户删除，
-- 按下单时截图回填地址快照，避免继续显示客户档案地址。
UPDATE orders
   SET addr_name = '灰灰',
       addr_contact = '12345678911',
       addr_phone = '12312312312',
       addr_region = '灰灰区',
       addr_detail = '灰灰村'
 WHERE id = 16
   AND order_no = 'ORD-20261104-4021';
