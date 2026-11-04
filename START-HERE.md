# 从这开始（给接手部署的工程师）

这个包里是「天津天立独流老醋 · 经销商订货平台」的**全部源码 + 文档 + 部署脚本**。
你需要的所有信息都在 **`docs/项目交接文档.md`**，建议先花 10 分钟读完第 0、1、6、12 节。

## 一、这套东西是什么

一个 Node.js(Express) + PostgreSQL 的 B2B 订货系统，一套代码同时服务三种界面：

- 电脑后台：`/app/`（工厂内部：客户、价格、库存、订单、对账、返利、售后、公告）
- 手机网页：同样 `/app/`，经销商登录后自动进入手机版 5 个页面
- 微信小程序：`miniprogram/` 目录，未发布（缺 AppID 和备案域名）

## 二、最快跑起来（本地验证）

```bash
cd server && npm install                 # 只有 4 个依赖
createdb crm_dev && psql -d crm_dev -f schema.sql && psql -d crm_dev -f migrate_v2_arch.sql
PGDATABASE=crm_dev PORT=3000 node server/index.js
# 浏览器打开 http://localhost:3000/app/ ，账号 boss / 密码 123456
```

## 三、部署到服务器

现网已经跑在一台阿里云服务器上（`47.94.5.75`），如果你只是**更新代码**：

```bash
bash scripts/deploy_v2.sh files     # 传前端+后端，重启服务
bash scripts/deploy_v2.sh check     # 体检 12 个接口
```

如果是**全新服务器**，先按交接文档第 6.3 节配好 nginx + systemd，再跑：

```bash
bash scripts/deploy_v2.sh all       # 备份→迁移→传文件→重启→验证
```

脚本里的 `HOST` / `SSH_KEY` / `APP` 三个变量在文件开头，换成你的即可。

## 四、几个别踩的坑

1. **前端没有构建**，改完 `.js/.css` 要同步升 `index.html` 里的 `?v=日期`，否则浏览器缓存。
2. **数据库迁移是幂等的**（全部 `IF NOT EXISTS`），可以放心重复跑；回滚用 `server/rollback_v2_arch.sql`。
3. **JWT 密钥现在是默认值**，正式用之前务必改 `JWT_SECRET`（改了会让所有已登录用户掉线，正常）。
4. 小程序 `miniprogram/app.js` 里的 `baseUrl` 现在是 `http://47.94.5.75`，上线必须换成 `https://你的域名`。
5. `docs/品牌素材清单.md` 里是给设计出的图要求，现在是占位稿。

## 五、目录导航

| 想知道什么 | 看哪里 |
|---|---|
| 整体交接（业务、环境、部署、风险、验收） | `docs/项目交接文档.md` |
| 接口契约（状态机、定价、授信、对账公式） | `docs/api-v2.md` |
| 这一版改了什么、怎么验证 | `docs/上线说明-v2.md` |
| 小程序怎么上线、需要客户给什么 | `docs/小程序上线准备.md` |
| 经销商/业务员怎么用 | `docs/经销商操作手册.md` |
| 需要设计出什么图 | `docs/品牌素材清单.md` |
| 开发视角的逐轮记录 | `README.md` |
| 界面截图 | `docs/ui/` |

---
*有问题先看 `docs/项目交接文档.md` 第 15 节「常见问题排查」。*
