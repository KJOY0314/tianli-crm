const BASE = 'https://tianlidl.cn';

async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: res.status, data };
}

async function login(username) {
  const r = await api('/api/login', { method: 'POST', body: { username, password: '123456' } });
  if (r.status !== 200) throw new Error('login ' + username + ' -> ' + r.status + ' ' + JSON.stringify(r.data));
  return r.data;
}

const out = {};
try {
  const boss = await login('boss');
  const office = await login('内勤1');
  const customer = await login('客户1');
  const orgs = await api('/api/orgs/mine', { token: customer.token });
  out.customerOrgs = { status: orgs.status, rows: orgs.data };
  const org = (orgs.data || []).find((x) => x.type === 'dealer');
  if (!org) throw new Error('no dealer org for customer1');

  const inv = await api(`/api/orgs/${org.id}/invitations`, {
    method: 'POST', token: office.token, body: { role: 'customer_purchaser' },
  });
  out.invite = { status: inv.status, code: inv.data && inv.data.code, org: org.id };
  if (inv.status !== 200 || !inv.data.code) throw new Error('invite failed ' + JSON.stringify(inv));

  const preview = await api('/api/invitations/' + inv.data.code);
  out.preview = { status: preview.status, org: preview.data && preview.data.org, role: preview.data && preview.data.role };

  const username = 'p1test_' + Date.now();
  const accepted = await api('/api/invitations/' + inv.data.code + '/accept', {
    method: 'POST',
    body: { username, password: 'P1test-123456', name: 'P1测试成员' },
  });
  out.accept = {
    status: accepted.status,
    user: accepted.data && accepted.data.user,
    role: accepted.data && accepted.data.role,
    hasToken: !!(accepted.data && accepted.data.token),
  };
  if (accepted.status !== 200 || !accepted.data.token) throw new Error('accept failed ' + JSON.stringify(accepted));

  const mine = await api('/api/orgs/mine', { token: accepted.data.token });
  out.newMemberOrgs = { status: mine.status, rows: mine.data };

  const products = await api('/api/mall/products', { token: accepted.data.token });
  out.newMemberMall = { status: products.status, count: Array.isArray(products.data) ? products.data.length : null };

  const patch = await api(`/api/orgs/${org.id}/members/${accepted.data.user.id}`, {
    method: 'PATCH', token: office.token, body: { status: 'disabled' },
  });
  out.disable = { status: patch.status, data: patch.data };

  const after = await api('/api/mall/products', { token: accepted.data.token });
  out.afterDisable = { status: after.status, error: after.data && after.data.error };

  const del = await api('/api/users/' + accepted.data.user.id, { method: 'DELETE', token: boss.token });
  out.cleanupUser = { status: del.status, data: del.data };
} catch (e) {
  out.error = e.message;
}
console.log(JSON.stringify(out, null, 2));
