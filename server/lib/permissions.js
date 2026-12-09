// 轻量角色权限表。P0 只覆盖账号管理/审计读取，P1 会迁到数据库角色表。
const PERMISSIONS = {
  'users:read': ['老板', '管理层', '销售总监'],
  'users:manage': ['老板'],
  'audit:read': ['老板', '管理层'],
  'settings:write': ['老板', '管理层'],
};

const STAFF_ROLES = ['老板', '管理层', '销售总监', '财务', '内勤', '业务员', '仓库'];

function hasPermission(user, permission) {
  if (!user) return false;
  if (user.role === '老板') return true;
  const roles = PERMISSIONS[permission];
  return Array.isArray(roles) && roles.includes(user.role);
}

function requirePermission(permission) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: '未登录' });
    if (!hasPermission(req.user, permission)) {
      return res.status(403).json({ error: '没有权限执行此操作', code: 'FORBIDDEN', permission });
    }
    next();
  };
}

module.exports = { PERMISSIONS, STAFF_ROLES, hasPermission, requirePermission };
