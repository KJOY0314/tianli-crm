const { get, post } = require('../../utils/request');

const ROLE_LABELS = {
  customer_owner: '企业管理员',
  customer_purchaser: '采购员',
  customer_finance: '财务',
  customer_viewer: '查看成员',
};

Page({
  data: {
    code: '',
    preview: null,
    loading: false,
    accepting: false,
    err: '',
    isLoggedIn: false,
    currentUser: null,
    needsPhone: false,
    phone: '',
    username: '',
    password: '',
    name: '',
    roleText: '',
    expiresText: '',
  },

  onLoad(options) {
    const code = String((options && options.code) || '').trim().toUpperCase();
    const app = getApp();
    const user = app.globalData.user || wx.getStorageSync('user') || null;
    this.setData({
      code,
      isLoggedIn: !!app.globalData.token,
      currentUser: user,
      phone: (user && user.phone) || '',
    });
    if (code) this.preview();
  },

  onCode(e) { this.setData({ code: String(e.detail.value || '').toUpperCase(), err: '' }); },
  onPhone(e) { this.setData({ phone: e.detail.value, err: '' }); },
  onUsername(e) { this.setData({ username: e.detail.value, err: '' }); },
  onPassword(e) { this.setData({ password: e.detail.value, err: '' }); },
  onName(e) { this.setData({ name: e.detail.value, err: '' }); },

  async preview() {
    const code = (this.data.code || '').trim().toUpperCase();
    if (!code) {
      this.setData({ err: '请输入邀请码' });
      return;
    }
    this.setData({ loading: true, err: '', preview: null });
    try {
      const p = await get('/api/invitations/' + encodeURIComponent(code), null, { silent: true });
      this.setData({
        preview: p,
        roleText: ROLE_LABELS[p.role] || p.role,
        needsPhone: !!p.phone_masked,
        expiresText: (p.expires_at || '').slice(0, 10),
      });
    } catch (e) {
      this.setData({ err: e.message || '邀请码无效' });
    }
    this.setData({ loading: false });
  },

  async accept() {
    if (this.data.accepting || !this.data.preview) return;
    const phone = (this.data.phone || '').replace(/[^\d]/g, '');
    if (this.data.needsPhone && !/^1\d{10}$/.test(phone)) {
      this.setData({ err: '请输入受邀手机号' });
      return;
    }
    const body = { phone };
    if (!this.data.isLoggedIn) {
      const username = (this.data.username || '').trim();
      const password = this.data.password || '';
      const name = (this.data.name || '').trim();
      if (!username || !password) {
        this.setData({ err: '请填写账号和密码' });
        return;
      }
      if (password.length < 10) {
        this.setData({ err: '密码至少 10 位' });
        return;
      }
      Object.assign(body, { username, password, name: name || username });
    }
    this.setData({ accepting: true, err: '' });
    try {
      const res = await post('/api/invitations/' + encodeURIComponent(this.data.code) + '/accept', body, { silent: true });
      const app = getApp();
      app.globalData.token = res.token;
      app.globalData.user = res.user;
      wx.setStorageSync('token', res.token);
      wx.setStorageSync('user', res.user);
      wx.showToast({ title: res.created ? '账号已创建' : '已加入企业', icon: 'success' });
      setTimeout(() => wx.reLaunch({ url: '/pages/home/home' }), 500);
    } catch (e) {
      this.setData({ err: e.message || '加入失败' });
    }
    this.setData({ accepting: false });
  },

  goLogin() {
    wx.reLaunch({ url: '/pages/login/login' });
  },
});
