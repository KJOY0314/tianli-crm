const { get, post, patch, del } = require('../../utils/request');

const ROLE_LABELS = {
  customer_owner: '企业管理员',
  customer_purchaser: '采购员',
  customer_finance: '财务',
  customer_viewer: '查看成员',
  staff_boss: '老板',
  staff_director: '销售总监',
  staff_manager: '经理',
  staff_office: '内勤',
  staff_finance: '财务',
  staff_sales: '业务员',
  staff_warehouse: '仓库',
};

const CUSTOMER_ROLE_OPTIONS = [
  { value: 'customer_purchaser', label: '采购员' },
  { value: 'customer_finance', label: '财务' },
  { value: 'customer_viewer', label: '查看成员' },
  { value: 'customer_owner', label: '企业管理员' },
];

const MANAGER_ROLES = ['customer_owner', 'staff_boss', 'staff_office'];

Page({
  data: {
    loading: true,
    err: '',
    org: null,
    orgs: [],
    orgIndex: 0,
    members: [],
    invites: [],
    isManager: false,
    roleText: '',
    roleOptions: CUSTOMER_ROLE_OPTIONS,
    roleIndex: 0,
    roleLabel: '采购员',
    invitePhone: '',
    creating: false,
    newCode: '',
  },

  onShow() {
    this.load();
  },

  onPullDownRefresh() {
    this.load().then(() => wx.stopPullDownRefresh());
  },

  async load() {
    const seq = this._loadSeq = (this._loadSeq || 0) + 1;
    this.setData({ loading: true, err: '' });
    try {
      const rows = await get('/api/orgs/mine');
      if (seq !== this._loadSeq) return;
      const list = Array.isArray(rows) ? rows : [];
      const orgs = list.filter(o => o.type === 'dealer');
      if (!orgs.length) {
        this.setData({ loading: false, org: null, orgs: [] });
        return;
      }
      const orgIndex = Math.min(this.data.orgIndex, orgs.length - 1);
      this.setData({ orgs, orgIndex, org: orgs[orgIndex] });
      await this.loadOrg(orgs[orgIndex], seq);
    } catch (e) {
      if (seq !== this._loadSeq) return;
      this.setData({ loading: false, err: e.message || '加载失败' });
    }
  },

  async loadOrg(org, seq) {
    const s = seq !== undefined ? seq : (this._loadSeq = (this._loadSeq || 0) + 1);
    this.setData({ loading: true, err: '', org, newCode: '', invites: [] });
    try {
      const res = await get('/api/orgs/' + org.id + '/members');
      if (s !== this._loadSeq) return;
      const members = (res.members || []).map(m => ({
        ...m,
        roleLabel: ROLE_LABELS[m.role] || m.role,
        statusText: m.status === 'active' ? '正常' : '已停用',
        avatar: String(m.name || m.username || '?').slice(0, 1),
        is_self: String(m.user_id) === String((getApp().globalData.user || {}).id),
      }));
      const isManager = MANAGER_ROLES.includes(org.role) && org.status === 'active';
      this.setData({
        loading: false,
        org: res.org || org,
        members,
        isManager,
        roleText: ROLE_LABELS[org.role] || org.role,
      });
      if (isManager) this.loadInvites(org.id);
      else this.setData({ invites: [] });
    } catch (e) {
      if (s !== this._loadSeq) return;
      this.setData({ loading: false, err: e.message || '加载失败' });
    }
  },

  onOrgChange(e) {
    const orgIndex = Number(e.detail.value);
    const org = this.data.orgs[orgIndex];
    if (!org) return;
    this.setData({ orgIndex, org });
    this.loadOrg(org);
  },

  async loadInvites(orgId) {
    try {
      const rows = await get('/api/orgs/' + orgId + '/invitations');
      this.setData({
        invites: (rows || []).map(i => ({
          ...i,
          roleLabel: ROLE_LABELS[i.role] || i.role,
          phoneText: i.phone ? i.phone.slice(0, 3) + '****' + i.phone.slice(-4) : '不限手机号',
          expiresText: (i.expires_at || '').slice(0, 10),
        })),
      });
    } catch (e) {
      this.setData({ invites: [] });
    }
  },

  onRoleChange(e) {
    const roleIndex = Number(e.detail.value);
    this.setData({
      roleIndex,
      roleLabel: this.data.roleOptions[roleIndex].label,
    });
  },

  onPhone(e) {
    this.setData({ invitePhone: e.detail.value });
  },

  async createInvite() {
    if (this.data.creating || !this.data.org) return;
    const phone = (this.data.invitePhone || '').replace(/[^\d]/g, '');
    if (phone && !/^1\d{10}$/.test(phone)) {
      wx.showToast({ title: '手机号格式不对', icon: 'none' });
      return;
    }
    this.setData({ creating: true });
    try {
      const role = this.data.roleOptions[this.data.roleIndex].value;
      const res = await post('/api/orgs/' + this.data.org.id + '/invitations', { role, phone });
      this.setData({ newCode: res.code, invitePhone: '' });
      this.loadInvites(this.data.org.id);
    } catch (e) { /* toast shown */ }
    this.setData({ creating: false });
  },

  copyCode() {
    if (!this.data.newCode) return;
    wx.setClipboardData({
      data: this.data.newCode,
      success: () => wx.showToast({ title: '邀请码已复制', icon: 'success' }),
    });
  },

  revoke(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '撤销邀请',
      content: '撤销后该邀请码立即失效，确定？',
      success: async (r) => {
        if (!r.confirm) return;
        try {
          await del('/api/orgs/' + this.data.org.id + '/invitations/' + id);
          this.loadInvites(this.data.org.id);
        } catch (e2) { /* toast shown */ }
      },
    });
  },

  toggleMember(e) {
    const id = e.currentTarget.dataset.id;
    const status = e.currentTarget.dataset.status;
    const next = status === 'active' ? 'disabled' : 'active';
    wx.showModal({
      title: next === 'disabled' ? '停用成员' : '启用成员',
      content: next === 'disabled' ? '停用后该成员将无法再进入本企业。' : '启用后该成员可重新进入本企业。',
      success: async (r) => {
        if (!r.confirm) return;
        try {
          await patch('/api/orgs/' + this.data.org.id + '/members/' + id, { status: next });
          wx.showToast({ title: next === 'disabled' ? '已停用' : '已启用', icon: 'success' });
          this.load();
        } catch (e2) { /* toast shown */ }
      },
    });
  },
});
