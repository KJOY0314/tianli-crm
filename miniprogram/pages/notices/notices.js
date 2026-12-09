const { get, post } = require('../../utils/request');
const fmt = require('../../utils/fmt');

const KIND_ICON = {
  审核: '✓', 发货: '🚚', 签收: '📦', 对账: '🧾',
  返利: '%', 售后: '🛠', 公告: '📢', 系统: '🔔',
};

Page({
  data: {
    rows: [],
    unread: 0,
    loading: false,
    err: '',
    onlyUnread: false,
  },

  onShow() {
    const app = getApp();
    if (!app.globalData.token) {
      wx.reLaunch({ url: '/pages/login/login' });
      return;
    }
    this.load();
    if (app.refreshBadge) app.refreshBadge();
  },

  onPullDownRefresh() {
    this.load().then(() => wx.stopPullDownRefresh());
  },

  toggleUnread() {
    this.setData({ onlyUnread: !this.data.onlyUnread }, () => this.load());
  },

  async load() {
    const seq = this._loadSeq = (this._loadSeq || 0) + 1;
    const onlyUnread = this.data.onlyUnread;
    this.setData({ loading: true, err: '' });
    try {
      const res = await get('/api/mall/notifications', {
        unread: onlyUnread ? 1 : '',
      });
      if (seq !== this._loadSeq) return;
      this.setData({
        rows: (res.rows || []).map(n => ({
          ...n,
          time: fmt.dateTime(n.created_at),
          icon: KIND_ICON[n.kind] || '🔔',
          unread: !n.read_at,
        })),
        unread: res.unread || 0,
        loading: false,
      });
    } catch (e) {
      if (seq !== this._loadSeq) return;
      this.setData({ loading: false, err: e.message || '加载失败' });
    }
  },

  async openNotice(e) {
    const id = e.currentTarget.dataset.id;
    const row = this.data.rows.find(x => String(x.id) === String(id));
    if (!row) {
      wx.showToast({ title: '消息不存在', icon: 'none' });
      return;
    }
    if (row.unread) {
      try { await post('/api/mall/notifications/' + id + '/read', {}); } catch (err) { /* 已读失败不阻断跳转 */ }
    }
    const app = getApp();
    if (app.refreshBadge) app.refreshBadge();

    const refType = String(row.ref_type || '');
    const refId = Number(row.ref_id || 0);
    if (refType === 'order' && refId) {
      wx.navigateTo({ url: '/pages/order-detail/order-detail?id=' + refId });
      return;
    }
    if (refType === 'statement' && refId) {
      wx.navigateTo({ url: '/pages/statement/statement?id=' + refId });
      return;
    }
    wx.showToast({ title: '该消息暂无详情', icon: 'none' });
  },

  readAll() {
    if (!this.data.unread) return;
    post('/api/mall/notifications/read_all', {}).then(() => {
      const app = getApp();
      if (app.refreshBadge) app.refreshBadge();
      this.load();
    });
  },
});
