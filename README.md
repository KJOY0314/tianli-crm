# 醋业销售 CRM —— 项目完整交接说明

> 本文件是给后续 AI 编程助手（DeepSeek Harness / DSH，或任何接手者）的**完整项目上下文**。
> 接手后请先通读本文件，再动手改代码。它汇总了：项目概况、技术栈、数据模型、业务规则、
> 权限模型、正式服务器、发布/自动同步工作流、登录账号、完整进度时间线、待办事项。
>
> 最后整理日期：2026-11-04（最近一次实际开发：2026-09-22）。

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
- **数据库**：PostgreSQL，11 张表（users、customers、customer_companies、products、stock、orders、order_items、contracts、visits、receivables、payments 等，见 `server/schema.sql`）。
- **鉴权**：JWT（Authorization: Bearer），`index.js` 里全局守卫：**仅「客户」角色受限**（只允许 GET /products、GET /me、GET/POST /orders、POST /orders/:id/voucher），其余员工角色看全部。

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

- **员工不分职级、全部权限**——老板/管理层/财务/内勤/业务员看全部模块、做全部操作、看全部数据。
- 仅「客户」账户受限：只能下单、看自己的订单、读产品目录（后端全局守卫拦截，前端只显示「订单」页）。
- 客户增删改 / 开通账号 / 客户账号管理：仅「内勤」（及老板）有权限（前端 `isCustManager()` + 后端 `requireManage`）。

---

## 九、订单状态流转（最新，2026-09-22 调整）

```
下单（同时上传付款凭证，客户必传） → 待审核
    ↓ 员工点「审核通过」
  待发货
    ↓ 员工点「发货」
  已发货（终点，已去掉「已签收」环节）
```

- 客户在「新建订单」必须上传付款凭证才能提交；发货前（待审核/待发货）可重新上传凭证，**发货后不可再改**。
- 员工代下单时凭证选填。
- 对应代码：`server/routes/orders.js`（POST / 接收 `pay_voucher` 存 `/uploads/`；POST /:id/voucher 已发货返回 400）；`js/modules/order.js`（表单凭证上传+预览、`orderActions`/`orderActionBtns` 状态按钮）。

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

1. **验收试用**：在 http://47.94.5.75/app/ 逐模块点一遍，收集反馈。
2. **按反馈打磨**。
3. **微信小程序**：按 `微信小程序上线步骤.md` 办理域名备案、小程序账号，再搭小程序端。
4. **打包 .exe**：迁移到 Vue3 + Electron，出 Windows 桌面版（连同一云端数据库）。

---

## 十五、给接手者的开工提示

- 后端本地跑：`cd server && npm install && node index.js`（需先有 PostgreSQL，建库脚本 `server/schema.sql`；生产库已在服务器上，本地开发通常直接改完 scp 到服务器验证）。
- 改前端：直接改 `js/modules/*.js`，浏览器强刷（`index.html` 里每个 script 带 `?v=YYYYMMDD` 版本号，改完记得**升版本号**刷新缓存）。
- 数据库迁移：新增表/列时，写「一次性迁移 SQL」单独执行（参考 `server/migrate_accounts.sql`），不要直接改正在运行的库。
- 关键约定：所有账号密码 `123456`；**不要**未经明确许可重置生产账号密码或重写历史订单状态。
- 改完记得走「十一、发布/自动同步工作流」把改动上传并更新看板。
