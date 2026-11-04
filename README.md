# 醋业销售 CRM —— 项目完整交接说明

> 本文件是给后续 AI 编程助手（DeepSeek Harness / DSH，或任何接手者）的**完整项目上下文**。
> 接手后请先通读本文件，再动手改代码。它汇总了：项目概况、技术栈、数据模型、业务规则、
> 权限模型、正式服务器、发布/自动同步工作流、登录账号、完整进度时间线、待办事项。
>
> 最后整理日期：2026-11-04（v2 架构上线）；最近一次实际开发：2026-11-04。

---

## 零、v2 架构（B2B 经销商订货）已上线（2026-11-04）

按客户提供的《醋厂经销商订货小程序｜完整架构方案》，在**不破坏原有功能**的前提下把系统升级为
「经销商订货端 + 工厂 PC 后台」双前端结构。设计契约见 `docs/api-v2.md`，差距分析与阶段计划见
`docs/架构调整方案.md`，本次上线说明与运维手册见 `docs/上线说明-v2.md`。

**经销商端（移动，`/app/` 登录即为订货端）5 页**：订货首页（待办九宫格、授信进度、公告、快捷入口）、
商品中心（分类/搜索/专属价/起订量/缺货可预订/购物车结算）、我的订单（状态筛选、详情含价格来源、
时间轴、发货记录、取消/签收）、对账与返利（对账单+三类明细、返利汇总与台账）、我的（授信欠款、
多收货地址、消息中心、改联系方式）。

**工厂 PC 后台 14 个模块**：工作台、客户（等级/结算/授信/锁单/台账）、客户账号、产品（分类/单位/
起订量/赠品/季节/批量调价）、**价格体系**（客户专属价 / 阶梯价 / 锁价）、库存（总览/流水/预警/期初、
手工调整）、合同、**订单**（审核/驳回/改单/分批发货/签收/取消/日志/凭证）、**对账中心**、
**返利政策**（政策+台账+计算+兑现）、**售后报损**（审核→补发/扣款→完成）、**公告管理**、
渠道动销（拜访打卡）、系统管理（用户 + 系统开关）。

**关键规则**
- 价格五级解析：锁价 → 客户专属价 → 阶梯价（客户）→ 阶梯价（等级）→ 产品默认价；未配置时退回旧行为（批发价）。
- 价格隔离：客户角色只能看到自己解析后的价格，接口不返回 `dist_price`/`retail_price` 原值。
- 授信：`customers.credit_limit` 额度 + 账期；`settings.credit_enabled=1` 才启用赊销与超授信拦截（默认关闭＝全部现款，与旧流程一致）；锁单客户一律不可下单。
- 库存：下单扣减、取消/驳回回补，写 `stock_moves` 流水；`settings.stock_check_mode=off|warn|block`（默认 warn，仅提示不阻断）。
- 对账：期初 + 本期订货 − 本期回款 − 返利抵扣 = 期末，按月幂等重算，可导出 CSV。
- 订单状态机：待审核 → 待发货 → 已发货/部分发货 → 已签收；已取消、已签收为终态；`settings.order_sign_required=1` 才要求经销商线上签收（默认 0＝仓库后台确认）。

**上线/回滚**：`bash scripts/deploy_v2.sh all`（备份→迁移→发布→重启→验证）；
回滚用 `server/rollback_v2_arch.sql` + `git checkout baseline-20261104 -- .`。

### 界面（UI）重做：移动端优先（2026-11-04 第二轮）

原来所有列表页在手机上都被渲染成「标签:值」逐行堆叠（客户页一张卡要 13 行、右侧还被裁切），
本轮做了三件事，桌面端同步收敛：

- **客户管理页重做**（`js/modules/customer.js`）：手机端改为信息卡——名称＋等级/结算/锁单标签、
  联系人与可点击电话、授信可用/额度/已用＋进度条、状态＋账号标签、一行操作（详情/授信/编辑/改密），
  顶部一行统计（家数·赊销·锁单·授信占用）＋搜索＋7 个快捷筛选 chip（全部/A·B·C 级/赊销/已锁单/已开号）
  ＋右下角悬浮「＋」；桌面端换成固定列宽 9 列表格（客户/等级/结算/授信/联系人·电话/业务员/账号/状态/操作）。
- **全局移动端表格改两列信息格**（`css/app.css`）：`table.as-cards` 在手机上重排为「标题行 + 两列键值」，
  一屏可看 2–3 条记录，不再是逐行长条；订单页卡片首行是单号，对账/产品/账号等页同步受益。
- **桌面宽表不再挤压**：`js/app.js` 的 `applyDataLabels()` 自动给表格套 `.tbl-wrap` 横向滚动容器，
  产品表/订单表/客户表使用 `table-layout:fixed` 固定列宽；工作台图表卡在手机上改为单列。

截图见 `docs/ui/`（客户页移动/桌面、订单移动、产品桌面）。用 `scripts/shot.html` 可以随时出图：
把它传到 `/var/www/crm/app/_shot.html`，用 Edge 无头模式访问
`http://47.94.5.75/app/_shot.html?page=cust&w=390&h=844&u=boss&p=123456` 截图即可（`page` 支持
`cust`/`order`/`prod`/`statement`/`custDetail&arg=1` 等，客户账号用 `u=客户1`）。

---

## 一、项目概况

- **委托方**：一家醋类调味品及饮品销售公司。
- **产品**：销售端专用 CRM（客户档案、产品价目、订单、库存、拜访打卡等）。
- **最终目标**：Windows `.exe`（Vue3 + Electron）+ 云端多用户共用一套数据 + 微信小程序。
- **当前阶段**：已上线一个**真实可写入数据的网站**在试运行（原生 JS 前端 + Node/Express 后端 + PostgreSQL），正在按业务方反馈打磨，之后迁 Vue3 + Electron 出 `.exe`。
- **使用方式**：手机为主 + 电脑辅助（移动优先）；客户自助下单、业务员手机定位打卡。

---

## 二、正式环境（服务器）

- **正式网址（验收入口）**：http://47.94.5.75/app/
- **进度看板**：http://47.94.5.75/ （给同事看的最新进度 + 在线资源入口）
- **服务器**：阿里云 ECS，Ubuntu 26.04 LTS，公网 IP `47.94.5.75`
- **SSH 免密登录**：`ssh -i ~/.ssh/crm_aliyun root@47.94.5.75`
- **前端目录**（静态文件）：`/var/www/crm/app/`（index.html + css/ + js/，11 个模块全接真实 API）
- **后端目录**（Node/Express）：`/var/www/crm/server/`，systemd 服务名 `crm`（端口 3000），重启命令 `systemctl restart crm`，日志 `/var/log/crm.log`
- **数据库**：PostgreSQL 18，库 `crm`，用户 `crm` / 密码 `crm123456`
  - 服务器上访问：`PGPASSWORD=crm123456 psql -h 127.0.0.1 -U crm -d crm`
- **反向代理**：Nginx，`/api/` 反代到 `127.0.0.1:3000`，`/app/` 静态
- **上传目录**：`/var/www/crm/uploads/`（订单支付凭证、拜访照片，走 base64 上传）

---

## 三、登录账号（密码全部为 `123456`）

- **员工账号**：`boss`（老板）、`管理层1/2/3`、`财务1`、`内勤1/2/3`、`业务员1/2/3`
- **客户账号**（角色「客户」）：`经销商1`、`客户1`、`客户2`（哈尔滨春华秋实）、`客户3`（天津鼎盛成杰）
- 已导入真实数据：产品 355 条 → 价目表精简后 **314 条批发货品**；客户（客商/公司）**943 家**（含统一社会信用代码）。

---

## 四、本地目录结构

本地开发目录：`Desktop\Claude Project\CRM\`（注意：是「Desktop」这个桌面的子目录，不是桌面根目录）

```
Desktop\Claude Project\CRM\
├── crm-project/                 ← 当前开发目录（git 管理），就是本仓库
│   ├── index.html               前端入口
│   ├── css/                     style.css + app.css
│   ├── js/
│   │   ├── app.js               全局逻辑（认证/API封装/导航/图表/通用弹窗）
│   │   └── modules/             11 个模块，各自往 PAGES_MAP 注册页面
│   │       dashboard / customer / accounts / product / stock / contract
│   │       / order / visit / finance / report / system
│   ├── server/                  Node 后端
│   │   ├── index.js             入口 + 全局权限守卫（仅「客户」角色受限）
│   │   ├── db.js                pool/query/wrap（query 直接执行，wrap 包裹异步路由）
│   │   ├── auth.js              JWT 签发（signToken：id/name/role/username，7 天过期）
│   │   ├── schema.sql           全新建库脚本（11 表 + 种子数据）
│   │   ├── migrate_accounts.sql 一次性迁移：customer_companies 关联表
│   │   ├── seed_accounts.js     清数据+建正式账号（幂等）
│   │   ├── backup-crm.sh        每日 03:00 pg_dump 备份（部署在服务器 /root/ 由 cron 调用）
│   │   ├── package.json         依赖：bcryptjs/cors/dotenv/express/jsonwebtoken/pg/xlsx
│   │   └── routes/              accounts/customers/products/orders/stock/contracts/
│   │                            visits/finance/reports/import/users/dashboard
│   ├── sync_board*.py           历史看板同步脚本（3 个，早期用，现多改为手动/脚本同步）
│   ├── 微信小程序上线步骤.md
│   └── 无批发销售价货品清单.xlsx
├── CRM需求规格书_V1/V2/V3.md    需求定稿（V3 为定稿）
├── CRM原型.html                 早期可点击原型（单文件）
├── CRM项目进度纪要.md           早期进度纪要
├── CRM 系统核心功能、前期需求挖掘.docx
├── 价目表维护.xlsx / 客商档案(1).xls / 醋现存量天立公司明细-新.xlsx   ← 导入用原始数据
├── 订单样式.pdf / 地区.pdf / 微信图片_*.png / order_style_*.png/jpg   ← 参考素材
├── 手机端反馈图1/2.png
└── crm-site/                    旧版同步中转目录（已废弃，可删）
```

> 注意：`crm-project/server/node_modules/` 是 npm 依赖（不纳入版本管理，`.gitignore` 已排除）。
> 新机器上只需在 `server/` 下执行 `npm install` 即可重建。

---

## 五、技术栈与架构

- **前端**：原生 JavaScript（无框架），`js/app.js` 做全局（`api()` 封装 fetch 带 token、`esc()` 防 XSS、`money()` 金额、`statusTag()` 状态标签、`go()` 页面路由、移动端表格转卡片 `applyDataLabels()`）。每个模块文件末尾 `PAGES_MAP['xxx'] = async () => html`。
- **后端**：Node.js + Express，路由统一挂 `/api/...`；`db.js` 暴露 `pool/query/wrap`；`auth.js` 签发/校验 JWT。
- **数据库**：PostgreSQL，v2 迁移后 **34 张表**（原 15 张 + v2 新增 19 张：价格体系/授信台账/对账单/返利政策与台账/售后/库存流水/收货地址/公告/消息/订单状态日志/发货记录/系统开关等）。
  - 迁移脚本 `server/migrate_v2_arch.sql`（幂等、只加不删，可重复执行）；回滚脚本 `server/rollback_v2_arch.sql`。
  - 结构变更原则：新增走「一次性迁移 SQL」，不直接改正在运行的库。
- **后端分层**：`server/routes/*.js` 只做参数与权限，业务逻辑沉在 `server/lib/`（`pricing` 价格解析、`credit` 授信、`stock` 库存流水、`orderFlow` 状态机、`orderCreate` 下单全流程、`statement` 对账、`rebate` 返利、`notify` 消息、`settings` 系统开关、`roles` 权限判定）。
- **鉴权**：JWT（Authorization: Bearer），`server/index.js` 全局守卫：**仅「客户」角色受限**，只放行 `/mall*`、`GET /me`、`GET /products`、`POST /pricing/quote`、`GET /orders*`、`POST /orders`、`POST /orders/:id/(sign|cancel)`；其余员工角色看全部。

---

## 六、数据模型（关键表关系）

- `customers` = **客商（公司）**，每家一个统一社会信用代码；字段含 name/ctype/tag/address/contact/phone/salesperson_id/status/brand_scale/accumulated/receivable。
- `users` = 登录账号，角色分 6 种（老板/管理层/财务/内勤/业务员/客户）。
- `customer_companies` = **账号 ↔ 公司 多对多关联表**（`user_id` → users，`customer_id` → customers 且 **UNIQUE**，即一家公司只归一个账号）。这是 2026-09-22 新增的核心关系。
- `orders`：`customer_id`（→customers 公司）、`customer_name`（公司名快照）、`created_by`（下单账号，用于客户只看自己的订单）、`salesperson_id`、`ship_date`、`pay_voucher`、`status`、`remark`。
- `order_items`：`order_id/product_id/unit/qty/price/gift/remark`。
- `stock`：`product_id`（UNIQUE → products）、`quantity`（现存量）、`initial_qty`、`safety_stock`（现为 0）。

---

## 七、核心业务规则

1. **破损补偿**：瓶装 0.5%、袋装 2%，按**发货数量**计算，季度结束次月以「货补」方式补偿。
2. **返利**：按销售额 + 销售任务指标，规则复杂需**专项沟通**，系统做成可配置规则引擎。
3. **库存/临期/散装**：不做，归仓储环节。
4. **拜访打卡**：业务员手机现场「定位 + 拍照 + 确认打卡」——记录业务员/时间/GPS 坐标/现场照片（可多张）/备注；打卡后按日期查看自己的记录；照片右下角自动加「位置+时间」水印（canvas + EXIF 方向修正）；照片 base64 上传到 `/uploads/`；定位用 `navigator.geolocation`（HTTP 下可能被拦截，做了失败兜底，允许无坐标打卡）。
5. **订单**：客户自助下单（不选客户/业务员/类型，自动记录当前账号）；产品按存货编码/名称双向带出；赠品(箱)不计入总价，总价=数量×单价；**下单即扣库存（数量+赠品）、删单回补**；库存不足（订量含赠品 > 现存量）下单前弹「因该品可用量不足原因，可能延长送货周期」提示（不阻断）。
6. **库存不足口径**：现存量文件无「安全库存」列 → 安全库存置 0，**可售数量 = 现存量**。
7. **价目表**：只保留「批发销售」货品（现 314 条），`dist_price = retail_price = 批发价`，订单统一用批发价（如 1#桶醋1.2L = 8.90 元）。

---

## 八、角色与权限模型

- **员工不分职级、全部权限**——老板/管理层/财务/内勤/业务员/仓库看全部模块、做全部操作、看全部数据（`server/lib/roles.js` 里保留了细分能力的函数，后续要收紧权限直接改这里）。
- 仅「客户」账户受限：只能进订货端 5 个页面、下单、看自己的订单与对账单、读自己的商品价格（后端全局白名单拦截，前端 `visiblePages()` 只返回 mall 页并切换 `body.is-mall` 移动布局）。
- 「仓库」是 v2 新增角色（只管库存/发货/售后），`accounts.js` 的 `/roles` 已包含，可随时给仓库岗建账号。
- 客户增删改 / 开通账号 / 客户账号管理：内勤及老板（前端 `isCustManager()` + 后端 `requireManage`）；授信额度调整：财务/内勤/老板。

---

## 九、订单状态流转（v2，2026-11-04 起）

```
经销商下单（现款需上传付款凭证） → 待审核
    ↓ 员工「审核通过」                     ↓ 员工「驳回」（写原因，订单转已取消并回补库存/释放授信）
  待发货  ←─ 员工可在发货前「改单」（回补→重扣→重算金额→调整授信）
    ↓ 员工「发货」（可分批，录物流单号+承运商）
  已发货 / 部分发货
    ↓ 签收（settings.order_sign_required=1 时由经销商线上确认，否则由仓库在后台确认）
  已签收（终态）        另：任意未发货状态可由员工/客户「取消」→ 已取消（终态，回补库存、释放授信）
```

- 状态流转由 `server/lib/orderFlow.js` 的 `FLOW` 表约束，非法流转返回 400；每次变更写 `order_status_log`，详情页可按时间轴查看。
- 客户在「新建订单」现款必须上传付款凭证；赊销（授信开启且客户结算方式为赊销）不需要凭证。发货前可重新上传凭证，**发货后不可再改**。
- 员工代下单时凭证选填；员工可手工改价（记录为「手工改价」价格来源）。
- 对应代码：`server/lib/orderCreate.js`（下单/改单/取消全流程）、`server/routes/orders.js`（列表/详情/审核/发货/签收/取消/日志/凭证）。

---

## 十、客户账号 ↔ 公司关联（最新，2026-09-22 新增）

- 员工在「客户账号」页（导航 👤，仅内勤/老板可增删改）：一个表单填客户名字+登录账号+密码，并**勾选一家或多家公司（客商）**一次性建号；建好后弹「账号信息」面板便于把账号密码发给客户（=账号分发）。
- 一个账号可关联**多家公司**；一家公司只归属一个账号（`customer_companies.customer_id` UNIQUE）。
- 客户登录「新建订单」：顶部显示自己名字；名下挂**多家**公司时出现下拉框选「下单给哪家公司」，只挂**一家**时直接显示公司名（不显示下拉），一家没挂时提示联系管理员。
- 老「开通账号」快捷入口（客户档案内）保留兼容；删除客户档案时自动清理不再关联任何公司的空账号。
- 对应代码：`server/routes/accounts.js`、`js/modules/accounts.js`、`server/routes/orders.js` 的 `customerIdsOf()`、`server/index.js` 的 `/api/me`（对客户返回其关联 companies）。

---

## 十一、发布 / 自动同步工作流（重要：改完即同步到网站 + 看板）

**规则**：对 `/app/` 的任何修改，改完都要自动覆盖上传到服务器，并在看板「最近更新」日志里记录本次改动——**每次改动即同步**，无需人工提醒。

发布步骤（本地代码在 `crm-project/`，先 `cd` 到该目录再执行）：

1. **前端**（改了 index.html/css/js 后）：
   ```bash
   scp -i ~/.ssh/crm_aliyun -r index.html css js root@47.94.5.75:/var/www/crm/app/
   ```
2. **后端**（注意分两步，scp 会把源文件「压平」到目标目录，不能一次 scp 到同一目录）：
   ```bash
   scp -i ~/.ssh/crm_aliyun server/*.js root@47.94.5.75:/var/www/crm/server/
   scp -i ~/.ssh/crm_aliyun server/routes/*.js root@47.94.5.75:/var/www/crm/server/routes/
   ```
   改 schema 后需重跑 schema.sql（用 psql）→ 再 `systemctl restart crm`。
3. **重启后端**：
   ```bash
   ssh -i ~/.ssh/crm_aliyun root@47.94.5.75 'systemctl restart crm'
   ```
4. **同步看板**：更新 `/var/www/crm/docs/progress.md` 的「最新进展」段，并把 `/var/www/crm/index.html` 的「最后更新」日期 +「最近更新」列表刷新为本次内容。
5. **验证**：`curl` 首页、`/app/`、`/docs/progress.md` 均返回 200。
6. 登录测试：`curl -X POST http://47.94.5.75/api/login -d '{"username":"boss","password":"123456"}'`

---

## 十二、进度时间线（完整）

- **8-20**：原型迭代（6 处细节修改）。
- **8-25**：PostgreSQL 建库 + 11 表 + 种子 + 9 组 REST 接口；前端 9 模块接真实数据；systemd + nginx 云端部署上线。
- **8-26**：订单重构（客户自助下单 + 支付凭证上传 + 双向产品录入 + 赠品）+ 全站移动端适配。
- **8-27**：订单状态二次确认；数据每日 03:00 备份（14 天）+ 数据导出 CSV；权限定稿「员工全权、客户受限」；上线「客户登录账号」；拜访打卡升级（定位+拍照+确认+按日期查）。
- **9-14**：角色改 6 种（老板/管理层/财务/内勤/业务员/客户）；「数据导入」（Excel 导入产品价目表/客商档案，按编码去重）；清理示例数据、建正式账号；导入真实数据（产品 355、客户 943 含信用代码）；财务/报表暂缓（导航移除、代码保留）。
- **9-15**：7 项修复——①订单价改用「批发销售」批发价；②产品名称「输入即搜索」下拉；③订单审核流程定稿；④单价/数量/赠品单位按产品计量单位；⑤修复客户自建账户看不到自己订单（订单加 `created_by`）；⑥拜访打卡改手动填写+只拍照+水印；⑦客户增删改仅内勤。
- **9-15（二）**：价目表精简为批发（产品 314 条）；下单前置上传支付凭证。
- **9-15（三）**：库存模块上线（stock 表、导入/编辑/导出、下单扣减/删单回补、库存不足确认、员工需补货提示）。
- **9-21**：导入 ERP 真实「成品现存量」（按编码求和多批次，共 105 条约 9.8 万）；提示口径改「超过现存量」；弹窗文案改「因该品可用量不足原因，可能延长送货周期」。
- **9-22**：客户账号关联多家公司 + 下单选公司（`customer_companies` 关联表 + 「客户账号」管理页 + 客户下单选公司）。
- **9-22（二）**：订单流程调整——下单同时上传凭证、状态流转改「待审核 → 待发货 → 已发货」、去掉「已签收」。
- **11-04（v2 架构上线）**：按客户架构图完成 B2B 订货化改造——数据库加 19 张表（价格体系/授信台账/对账/返利/售后/库存流水/地址/公告/消息/状态日志/发货记录/系统开关）；后端新增 `lib/*` 业务层与 mall/pricing/statements/rebates/aftersales/announcements/notifications 等路由，订单改为状态机 + 分批发货 + 改单 + 审核驳回；前端拆分「经销商订货端 5 页」与「工厂后台 14 模块」（新增价格体系、对账中心、返利政策、售后报损、公告管理，重写订单页）；客户价格隔离、授信/锁单、库存流水与预警、系统开关全部落地；预发库全链路冒烟 + 线上逐页无头渲染验收通过。

---

## 十三、待确认 / 待沟通（不阻塞，对应模块开发前到位）

1. 破损补偿的「瓶装/袋装」如何自动判断（方案：按产品规格里的「瓶/袋」自动识别）。
2. 拜访打卡手机端的标签文案（待业务侧提供）。
3. 价格映射（经销商价←批发销售、商超价←商超销售）是否需调整。
4. 返利计算规则（做「财务-返利」前）。
5. 各角色权限明细（做「系统管理」前）。
6. 合同到期是否需要提醒（做「合同」前）。
7. 客户信息反馈（市场/质量反馈诉求）——已列为后续第④个模块。

---

## 十四、下一步计划

1. **验收试用**：在 http://47.94.5.75/app/ 用 `boss/123456` 看后台、用 `客户2/123456` 看订货端，逐模块点一遍收集反馈。
2. **按反馈打磨**：优先补「真实授信额度与账期」（客户页授信卡）→ 打开系统开关 `credit_enabled` 试赊销；确认返利政策后跑一次「返利计算」生成台账；每月初生成对账单。
3. **微信小程序**：按 `微信小程序上线步骤.md` 办理域名备案、小程序账号；页面结构已按移动端 5 页拆好，可直接复用 `js/modules/mall.js` 的接口约定。
4. **打包 .exe**：迁移到 Vue3 + Electron，出 Windows 桌面版（连同一云端数据库）。

---

## 十五、给接手者的开工提示

- 后端本地跑：`cd server && npm install && node index.js`（需先有 PostgreSQL，建库脚本 `server/schema.sql`；生产库已在服务器上，本地开发通常直接改完 scp 到服务器验证）。
- 改前端：直接改 `js/modules/*.js`，浏览器强刷（`index.html` 里每个 script 带 `?v=YYYYMMDD` 版本号，改完记得**升版本号**刷新缓存）。
- 数据库迁移：新增表/列时，写「一次性迁移 SQL」单独执行（参考 `server/migrate_accounts.sql`），不要直接改正在运行的库。
- 关键约定：所有账号密码 `123456`；**不要**未经明确许可重置生产账号密码或重写历史订单状态。
- 改完记得走「十一、发布/自动同步工作流」把改动上传并更新看板；v2 起可直接 `bash scripts/deploy_v2.sh files`（打包上传+重启）或 `all`（含备份与数据库迁移）。
- 验收工具：`scripts/probe_pages.html` 上传到 `/var/www/crm/app/_probe.html`，用 Edge 无头浏览器 `--headless=new --virtual-time-budget=60000 --dump-dom "http://47.94.5.75/app/_probe.html?u=boss&p=123456"` 可逐页渲染并抓出 JS 报错（验完记得删掉这个文件）。
- 本地没有 PostgreSQL/puppeteer：数据库调试走服务器临时库（重建 `crm_migtest` + 跑 `schema.sql` + `migrate_v2_arch.sql`），`NODE_PATH=/var/www/crm/server/node_modules PGDATABASE=crm_migtest PORT=3100 node server/index.js` 起临时实例。
