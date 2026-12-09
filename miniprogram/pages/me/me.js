const { get, put } = require('../../utils/request');
const fmt = require('../../utils/fmt');
const share = require('../../utils/share');

Page({
  onShareAppMessage: share.onShareAppMessage,
  onShareTimeline: share.onShareTimeline,
  data: {
    tab: 'info',
    me: null,
    addresses: [],
    notices: [],
    unread: 0,
    err: '',
    contact: '',
    phone: '',
    editing: false,
    saving: false,
  },

  onShow() {
    const app = getApp();
    if (!app.globalData.token) {
      wx.reLaunch({ url: '/pages/login/login' });
      return;
    }
    this.load();
  },

  onPullDownRefresh() {
    this.load().then(() => wx.stopPullDownRefresh());
  },

  switchTab(e) {
    const tab = e.currentTarget.dataset.tab;
    if (tab === this.data.tab) return;
    this.setData({ tab });
    if (tab === 'notice') this.loadNotices();
  },

  async load() {
    const seq = this._loadSeq = (this._loadSeq || 0) + 1;
    try {
      const [me, addrs] = await Promise.all([
        get('/api/mall/me'),
        get('/api/mall/addresses'),
      ]);
      if (seq !== this._loadSeq) return;
      this.setData({
        me,
        addresses: (addrs || []).map(a => ({
          ...a,
          area: [a.region, a.addr].filter(Boolean).join(' '),
        })),
        contact: (me.customer && me.customer.contact) || '',
        phone: (me.customer && me.customer.phone) || '',
        creditPercent: (me.credit && me.credit.limit > 0)
          ? Math.min(100, Math.round(me.credit.used / me.credit.limit * 100))
          : 0,
      });
      this.loadNotices();
    } catch (e) {
      if (seq !== this._loadSeq) return;
      this.setData({ err: e.message || '加载失败' });
    }
  },

  async loadNotices() {
    const seq = this._noticeSeq = (this._noticeSeq || 0) + 1;
    try {
      const res = await get('/api/mall/notifications');
      if (seq !== this._noticeSeq) return;
      const rows = (res.rows || []).map(n => ({
        ...n,
        time: fmt.dateTime(n.created_at),
        readText: n.read_at ? '已读' : '未读',
      }));
      this.setData({ notices: rows, unread: res.unread || 0 });
    } catch (e) { /* silent */ }
  },

  startEdit() {
    this.setData({ editing: true });
  },

  cancelEdit() {
    this.setData({
      editing: false,
      contact: (this.data.me.customer && this.data.me.customer.contact) || '',
      phone: (this.data.me.customer && this.data.me.customer.phone) || '',
    });
  },

  onContact(e) { this.setData({ contact: e.detail.value }); },
  onPhone(e) { this.setData({ phone: e.detail.value }); },

  async saveContact() {
    if (this.data.saving) return;
    const phone = (this.data.phone || '').split('-').join('').split(' ').join('');
    if (phone && !/^1\d{10}$/.test(phone) && !/^0\d{9,11}$/.test(phone)) {
      wx.showToast({ title: '手机号格式不对', icon: 'none' });
      return;
    }
    this.setData({ saving: true });
    try {
      await put('/api/mall/me', { contact: this.data.contact.trim(), phone });
      wx.showToast({ title: '已保存', icon: 'success' });
      this.setData({ editing: false });
      this.load();
    } catch (e) { /* toast shown */ }
    this.setData({ saving: false });
  },

  callSales() {
    const s = this.data.me && this.data.me.salesperson;
    if (!s || !s.phone) {
      wx.showToast({ title: '暂无业务员电话', icon: 'none' });
      return;
    }
    wx.makePhoneCall({ phoneNumber: s.phone });
  },

  goAftersales() {
    wx.navigateTo({ url: '/pages/aftersales/aftersales' });
  },

  goNotices() {
    wx.navigateTo({ url: '/pages/notices/notices' });
  },

  goAddress() {
    wx.navigateTo({ url: '/pages/address/address' });
  },

  goOrg() {
    wx.navigateTo({ url: '/pages/org/org' });
  },

  delAddress(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '删除地址',
      content: '确定删除这个收货地址？',
      success: async (r) => {
        if (!r.confirm) return;
        try {
          const { del } = require('../../utils/request');
          await del('/api/mall/addresses/' + id);
          wx.showToast({ title: '已删除', icon: 'success' });
          this.load();
        } catch (e2) { /* toast shown */ }
      },
    });
  },

  setDefault(e) {
    const id = e.currentTarget.dataset.id;
    put('/api/mall/addresses/' + id, { is_default: true }).then(() => {
      wx.showToast({ title: '已设为默认', icon: 'success' });
      this.load();
    }).catch(() => {});
  },

  readAll() {
    const { post } = require('../../utils/request');
    post('/api/mall/notifications/read_all', {}).then(() => {
      const app = getApp();
      if (app.refreshBadge) app.refreshBadge();
      this.loadNotices();
    });
  },

  readOne(e) {
    const id = e.currentTarget.dataset.id;
    const n = this.data.notices.find(x => String(x.id) === String(id));
    if (!n || n.read_at) return;
    const { post } = require('../../utils/request');
    post('/api/mall/notifications/' + id + '/read', {}).then(() => {
      const app = getApp();
      if (app.refreshBadge) app.refreshBadge();
      this.loadNotices();
    });
  },

  logout() {
    wx.showModal({
      title: '退出登录',
      content: '确定退出当前账号？',
      success: (r) => {
        if (!r.confirm) return;
        getApp().clearLogin();
        wx.reLaunch({ url: '/pages/login/login' });
      },
    });
  },
});
