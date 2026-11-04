# CRM v2 架构契约（B2B 经销商订货系统）

> 依据：客户提供的《醋厂经销商订货小程序 | 产品经理完整架构方案》（豆包生成，628×16262 微信长截图）。
> 本文是**并行开发的唯一契约**：后端接口、前端页面、小程序端都按本文实现。
> 配套：《架构调整方案.md》（差距矩阵/阶段规划）、`server/migrate_v2_arch.sql`（已建表）。

---

## 0. 总原则

1. **不破坏既有功能**：现有 11 个模块、15 张表、发布脚本一律继续可用；只做「加法 + 兼容」。
2. **三端分离**：
   - 工厂 PC 后台 = 现有 SPA（`index.html`，员工角色）
   - 经销商端 = 移动端 H5（同一 SPA，`客户`角色专属页面；小程序后续复用同一 `/api/mall/*`）
   - 业务员端 = 移动端 H5（`业务员`角色，复用客户/订单/拜访页 + 业绩页）
3. **价格隔离是底线**：任何返回给经销商的接口，只出**该经销商自己的价格**，绝不返回 `dist_price`/他人专属价/等级价明细。
4. **金额单位**：全部为「元」，保留 2 位小数；历史 `customers.receivable` 仍是「万元」，新表新字段用元。
5. **开关优先**：会改变现有行为的规则（授信拦截、库存拦截、签收确认、业务员数据范围）全部走 `settings` 开关，默认保持旧行为。

---

## 1. 角色与权限矩阵

| 角色 | 值 | 数据范围 | 可写模块 |
|---|---|---|---|
| 老板 | `老板` | 全部 | 全部 |
| 管理层 | `管理层` | 全部 | 除系统设置外全部 |
| 财务 | `财务` | 全部 | 对账/回款/返利/报表（只读客户、订单） |
| 内勤 | `内勤` | 全部 | 客户/商品/订单/库存/售后审核 |
| 业务员 | `业务员` | 自己客户（`customers.salesperson_id = user.id`） | 自己客户的订单/代下单/售后/拜访 |
| 仓库 | `仓库`（**新增角色**） | 全部订单只读 | 发货、库存、出入库 |
| 客户（经销商） | `客户` | 自己（`customer_companies`） | 下单、售后、地址、确认对账 |

- 权限只做「收紧」不做「放开」：默认 `settings.strict_sales_scope=0` 时业务员仍可看全部（保持旧行为）；置 1 后才按上表收紧。
- 新增 `仓库` 角色需在 `users.role` 中允许，登录后可见：订单（只读+发货）、库存。

---

## 2. 订单状态机

```
                ┌──────────── 驳回(reject_reason) ────────────┐
                ↓                                            │
[下单] → 待审核 ──审核通过──→ 待发货 ──发货──→ 已发货 ──签收──→ 已签收
              │                  │              ↑
              │                  ├──部分发货────┘（order_shipments>=2）
              │                  └──改单/取消──→ 已取消(cancel_reason)
              └──客户取消/删除──→ 已取消
```

- 合法流转（后端强校验，非法返回 400）：
  - `待审核 → 待发货`（审核通过）、`待审核 → 已取消`（驳回，写 `reject_reason`）
  - `待发货 → 已发货 | 部分发货 | 已取消`
  - `部分发货 → 部分发货 | 已发货`
  - `已发货 → 已签收`
  - `已取消`、`已签收` 为终态，不可再改
- **签收开关**：`settings.order_sign_required='0'`（默认）时，`已发货` 即视为业务终态，前台不显示「确认签收」按钮；置 `1` 才需要经销商线上签收。
- 每次流转写 `order_status_log`（from/to/operator/note），并对相关角色发 `notifications`。
- 发货前（`待审核`/`待发货`）允许改单：替换明细 → 回补旧库存 → 扣新库存 → 重算金额与授信 → 写日志。

---

## 3. 价格解析（唯一实现：`server/lib/pricing.js`）

对「客户 + 产品 + 数量 + 日期」求单价，优先级从高到低：

| 顺序 | 来源 | 表 | 命中条件 |
|---|---|---|---|
| 1 | **锁价** | `price_locks` | `active` 且 now 在 `[start_at,end_at]`，scope 匹配（customer 精确 → level → all），`product_id` 相同或为 NULL |
| 2 | **客户专属价** | `customer_prices` | `customer_id`+`product_id` 命中，且 `[start_date,end_date]` 覆盖当日 |
| 3 | **阶梯价-客户** | `price_tiers` | `scope='customer'` + `customer_id`，`qty >= min_qty`，取 `min_qty` 最大的一档 |
| 4 | **阶梯价-等级** | `price_tiers` | `scope='level'` + `level=customers.level`，同规则 |
| 5 | **默认批发价** | `products.dist_price` | 兜底 |

- 返回 `{price, source, base_price}`，`source ∈ 锁价/专属价/阶梯价/等级价/默认`，写入 `order_items.price_source`，`base_price = products.dist_price`。
- 未配置任何价格体系时，结果与现状**完全一致**（都走 `dist_price`）——这是不回归的关键。
- `qty` 一律按「下单单位（箱）」统计；`products.min_order_qty` 未达标返回错误「低于起订量」。
- 批量接口 `POST /api/pricing/quote` 供购物车试算与下单前校验。

---

## 4. 授信 / 赊销

- `settings.credit_enabled='0'`（默认）：不校验、不占用，`settle_mode` 恒按「现款」处理 → 现有流程零影响。
- 置 `1` 后：
  - `customers.settle_mode='赊销'` 的客户下单，`credit_amount = total_amount`；
  - 校验 `credit_used + credit_amount <= credit_limit`，否则 400「超出授信额度（剩余 X 元）」；
  - 下单成功 `credit_used += credit_amount`，写 `credit_ledger(type='occupy', balance_after)`；
  - 取消/删除订单 → `release`（负数）回退；
  - 回款录入（`payments`）→ `payment` 冲减（负数），`credit_used` 相应减少；
  - `customers.order_locked=true` → 一律 400「该客户已暂停订货」（不受开关控制）。
- `credit_used` 是冗余字段，以 `credit_ledger` 汇总为准，每日可重算（后台「授信重算」按钮）。

---

## 5. 库存

- 现有行为：下单即扣、删单回补。保留。
- 新增 `stock_moves` 流水：下单扣减 / 回补 / 入库 / 出库 / 盘点 / 售后补发，每次写 `before_qty/after_qty`。
- `settings.stock_check_mode`：`off`（不校验，默认）/ `warn`（允许下单但订单标 `shortage=true`）/ `block`（库存不足直接 400，提示「库存不足，可提交预订单」）。
- `products.stock_alert` 低于阈值在后台「库存预警」列表展示。

---

## 6. 对账单（每月 1 日生成）

`statements` + `statement_items`，口径：

```
期初欠款 begin_amount = 上一期 end_amount（首期=0）
本期订货 order_amount = 期间内 status ∈ (待发货,部分发货,已发货,已签收) 的 orders.total_amount 之和
本期回款 payment_amount = payments.pay_date 落在期间的金额之和
本期返利 rebate_amount = rebate_ledger 期间内 status='已抵扣' 的金额之和
期末欠款 end_amount = begin + order - payment - rebate
```

- 每笔明细写 `statement_items`（kind=order/payment/rebate，ref_id 溯源）。
- `POST /api/statements/generate` 幂等：同期已存在则重算覆盖（`ON CONFLICT (customer_id,period)`）。
- 经销商端可查看 + 确认（写 `confirmed_at`），前端打印 PDF。

---

## 7. 返利

- `rebate_policies`：`cycle ∈ 季度/年度/时段`，`period` 形如 `2026Q4`/`2026`/`2026-11`，`basis ∈ qty(箱)/amount(元)`，`tiers = [{"min":0,"max":100,"rate":0.02}]`（rate 为比例，0.02=2%），`reward_type ∈ 抵货款/返货/返现金`，`rebate_group` 空=全部客户。
- 计算 `POST /api/rebates/calc {period}`：按客户汇总期间内非取消订单 → 落档 → `rebate_ledger(待兑现)`，同客户同政策同期间重复计算则覆盖。
- 兑现：`抵货款` → 计入对账单 `rebate_amount` 并置 `已抵扣`；`返货` → 生成赠品行或人工处理，置 `已兑现`。

---

## 8. 售后 / 报损

- `after_sales` + `after_sale_items`：经销商提交（破损/少货/质量问题 + 数量 + 照片 + 诉求 补发/扣款）。
- 审核：`POST /api/aftersales/:id/review {action:'approve'|'reject', note}`（内勤/业务员/老板）。
- 完结：`补发` → 库存出库（负向 `stock_moves`）；`扣款` → `credit_ledger(type='adjust')` 或减少应收。
- 照片走 `/uploads/`，与支付凭证同一上传目录。

---

## 9. 接口清单

> 全部前缀 `/api`，鉴权沿用 `Authorization: Bearer <token>`。
> `✓` = 已有接口扩展（向后兼容），`★` = 新增。

### 9.1 设置 ★
| 方法 | 路径 | 入参 | 返回 |
|---|---|---|---|
| GET | `/settings` | — | `{order_sign_required,credit_enabled,statement_day,stock_check_mode,strict_sales_scope}` |
| PUT | `/settings` | 同上任意键 | 全量设置 |

### 9.2 价格体系 ★
| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/pricing/customer/:cid` | 该客户专属价 + 命中的阶梯/锁价 |
| PUT | `/pricing/customer/:cid/product/:pid` | `{price,start_date,end_date}` upsert |
| DELETE | `/pricing/customer/:cid/product/:pid` | 删除专属价 |
| GET | `/pricing/tiers?scope=&level=&customer_id=` | 阶梯价列表 |
| POST/PUT/DELETE | `/pricing/tiers[/:id]` | 阶梯价维护 |
| GET | `/pricing/locks` · POST/PUT/DELETE `/pricing/locks[/:id]` | 锁价维护 |
| POST | `/pricing/quote` | `{customer_id, items:[{product_id,qty}]}` → 每行 `{product_id,price,source,min_order_qty}` |

### 9.3 客户 ✓★
- `GET /customers` 增列：`level, settle_mode, credit_limit, credit_days, credit_used, order_locked, rebate_group`
- `PUT /customers/:id` 接受上述字段（部分更新，未传保持原值）
- ★ `POST /customers/:id/credit` `{settle_mode, credit_limit, credit_days}`
- ★ `POST /customers/:id/lock` `{locked:bool, reason}`
- ★ `GET /customers/:id/credit-ledger`
- ★ `POST /customers/:id/credit-recalc` 按台账重算 `credit_used`

### 9.4 商品 ✓
- `GET /products` 增列：`unit, pack_qty, min_order_qty, image, cat_code, is_gift, seasonal, stock_alert`
- `POST/PUT /products` 接受上述字段
- ★ `GET /products/categories`
- ★ `POST /products/batch-price` `{items:[{id,dist_price}]}` 批量调价（写日志到 `settings` 备注不必要，前端提示即可）

### 9.5 订单 ✓★
- `GET /orders` 增列：`total_amount, settle_mode, delivery_no, carrier, shipped_at, signed_at, item_count, status`
- `GET /orders/:id` 增：`items[].amount/price_source`、`shipments[]`、`logs[]`
- `POST /orders` 增参数：`customer_id`（员工代下单）、`settle_mode`、`address_id`、`is_reserve`、`items[].manual_price`（员工改价）
  - 服务端重新算价（忽略前端传的价格，除 `manual_price`），写 `price_snapshot`
- ★ `POST /orders/:id/audit` `{action:'approve'|'reject', reason}`
- ★ `POST /orders/:id/ship` `{delivery_no, carrier, items?}`（部分发货时传 items）
- ★ `POST /orders/:id/sign`
- ★ `POST /orders/:id/cancel` `{reason}`
- `PUT /orders/:id` 兼容旧调用（状态/日期/备注），但状态变更改走上面的动作接口
- `DELETE /orders/:id` 取消 + 回补库存 + 释放授信

### 9.6 经销商端 ★（`/api/mall/*`，客户角色）
| 方法 | 路径 | 返回 |
|---|---|---|
| GET | `/mall/home` | 待办计数（待审核/待发货/已发货/待对账/售后处理中）、公告、授信剩余、返利余额、欠款 |
| GET | `/mall/products` | 商品（含**本人**价格、库存、起订量、阶梯提示），不含 dist_price |
| POST | `/mall/quote` | 购物车试算（同 `/pricing/quote`，客户取自己 id） |
| POST | `/mall/orders` | 下单（转发订单逻辑） |
| GET | `/mall/orders` | 本人订单（状态筛选） |
| GET | `/mall/statements` · `/mall/statements/:id` | 对账单 |
| POST | `/mall/statements/:id/confirm` | 确认对账 |
| GET | `/mall/rebates` | 返利台账 |
| GET/POST | `/mall/aftersales` | 售后列表/提交 |
| GET/POST/PUT/DELETE | `/mall/addresses[/:id]` | 收货地址 |
| GET | `/mall/notifications` · POST `/mall/notifications/read` | 消息 |
| GET | `/mall/me` | 档案（授信、欠款、专属业务员、等级） |

### 9.7 对账 / 返利 / 售后 / 公告 / 通知 / 库存流水 ★
```
GET  /statements?customer_id=&period=      POST /statements/generate {customer_id|all, period}
GET  /statements/:id                       POST /statements/:id/confirm

GET  /rebates/policies                     POST/PUT/DELETE /rebates/policies[/:id]
GET  /rebates/ledger?customer_id=&period=  POST /rebates/calc {period, customer_id?}
POST /rebates/:id/settle {mode}

GET  /aftersales?status=                   POST /aftersales
POST /aftersales/:id/review {action,note}  POST /aftersales/:id/finish {mode}

GET  /announcements                        POST/PUT/DELETE /announcements[/:id]
GET  /notifications                        POST /notifications/read {ids?}

GET  /stock/moves?product_id=              POST /stock/moves {product_id,type,qty,note}
GET  /stock/alerts
```

### 9.8 报表 ✓
```
GET /reports/sales?group=product|customer|salesperson|month&from=&to=
GET /reports/aging                    欠款账龄（沿用 finance /aging 口径）
GET /reports/rebates?period=
GET /reports/gift                     礼盒动销
```

---

## 10. 前端页面清单（文件即边界，避免并行冲突）

### PC 后台（员工）
| 文件 | 页面 id | 内容 |
|---|---|---|
| `js/modules/customer.js` ✓ | `cust` | 档案增列：等级/结算方式/授信/账期/锁单/返利分组；详情加授信台账 Tab |
| `js/modules/price.js` ★ | `price` | 价格体系：专属价（按客户×产品）、阶梯价、锁价 |
| `js/modules/product.js` ✓ | `prod` | 单位/起订量/图片/分类/季节性/预警线；批量调价 |
| `js/modules/stock.js` ✓ | `stock` | 入库/出库/盘点、流水、预警 |
| `js/modules/order.js` ✓ | `order` | 待办角标、审核/驳回、发货（多批次）、改单、取消、金额与授信提示 |
| `js/modules/statement.js` ★ | `stmt` | 对账单生成/查询/明细/打印 |
| `js/modules/rebate.js` ★ | `rebate` | 返利政策配置、台账、兑现 |
| `js/modules/aftersale.js` ★ | `afsales` | 售后审核、补发/扣款 |
| `js/modules/announce.js` ★ | `notice` | 公告发布 |
| `js/modules/report.js` ✓ | `report` | 销售/回款/欠款/库存/返利/礼盒动销 |
| `js/modules/system.js` ✓ | `sys` | 开关、角色权限、授信重算 |

### 移动端（客户 / 业务员）
| 文件 | 页面 id | 角色 | 内容 |
|---|---|---|---|
| `js/modules/mall-home.js` ★ | `mhome` | 客户 | 看板：待办、公告、快捷入口 |
| `js/modules/mall-product.js` ★ | `mprod` | 客户 | 商品中心 + 购物车 |
| `js/modules/mall-order.js` ★ | `morder` | 客户 | 我的订单 + 下单 |
| `js/modules/mall-fin.js` ★ | `mfin` | 客户 | 对账 + 返利 |
| `js/modules/mall-me.js` ★ | `mme` | 客户 | 个人中心：地址/售后/消息 |
| `js/modules/sales.js` ★ | `sales` | 业务员 | 我的客户 / 代下单 / 业绩 / 待办 |

导航注册统一在 `js/app.js` 的 `PAGES` 数组 + `visiblePages()` 中完成（由主程统一改，子任务不要动 `app.js`/`index.html`）。

---

## 11. 验收与回归

- 后端：`node --check` 全绿；`/api/login` 各角色登录成功；旧接口返回字段只增不减。
- 数据：迁移脚本幂等（已验证：15 表 → 34 表，回滚回 15 表）。
- 前端：每个页面在 375px / 1440px 宽度下可读；`go()` 不报错；`node --check` 全绿。
- 关键回归用例（每次发布必跑，见《架构调整方案.md》第 6 节）。
