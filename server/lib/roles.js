// 角色工具：生产库实际角色 = 老板 / 管理层 / 财务 / 内勤 / 业务员 / 客户（+ 新增 仓库），
// 同时兼容历史种子数据里的 销售总监 / 销售经理 / 销售内勤。
const MANAGERS = ['老板', '管理层', '销售总监', '销售经理'];
const FINANCE = ['财务'];
const OFFICE = ['内勤', '销售内勤'];
const SALES = ['业务员'];
const WAREHOUSE = ['仓库'];
const ALL_STAFF = [...MANAGERS, ...FINANCE, ...OFFICE, ...SALES, ...WAREHOUSE];

const is = (role, list) => list.includes(role);
const isBoss = role => role === '老板';
const isManager = role => is(role, MANAGERS);
const isFinance = role => is(role, FINANCE);
const isOffice = role => is(role, OFFICE);
const isSales = role => is(role, SALES);
const isWarehouse = role => is(role, WAREHOUSE);
const isCustomer = role => role === '客户';
// 价格体系维护：管理岗 + 财务 + 内勤
const canManagePrice = role => isBoss(role) || isManager(role) || isFinance(role) || isOffice(role);
// 系统设置：老板 + 管理层
const canManageSettings = role => isBoss(role) || isManager(role);
// 客户档案增删改（沿用旧规则：内勤 + 老板）
const canManageCustomer = role => isOffice(role) || isBoss(role);
// 订单审核：管理岗 + 内勤 + 业务员
const canAuditOrder = role => isBoss(role) || isManager(role) || isOffice(role) || isSales(role);
// 发货：管理岗 + 仓库 + 内勤
const canShip = role => isBoss(role) || isManager(role) || isWarehouse(role) || isOffice(role);
// 售后审核
const canReviewAfterSale = role => isBoss(role) || isManager(role) || isOffice(role) || isSales(role) || isWarehouse(role);
// 财务类
const canFinance = role => isBoss(role) || isManager(role) || isFinance(role);

module.exports = {
  MANAGERS, FINANCE, OFFICE, SALES, WAREHOUSE, ALL_STAFF,
  isBoss, isManager, isFinance, isOffice, isSales, isWarehouse, isCustomer,
  canManagePrice, canManageSettings, canManageCustomer,
  canAuditOrder, canShip, canReviewAfterSale, canFinance,
};
