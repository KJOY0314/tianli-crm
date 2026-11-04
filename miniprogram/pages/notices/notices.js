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
    this.setData({ onlyUnread: !this.data.onlyUnread });
    this.load();
  },

  async load() {
    this.setData({ loading: true, err: '' });
    try {
      const res = await get('/api/mall/notifications', {
        unread: this.data.onlyUnread ? 1 : '',
      });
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
      this.setData({ loading: false, err: e.message || '加载失败' });
    }
  },

  readOne(e) {
    const id = e.currentTarget.dataset.id;
    const row = this.data.rows.find(x => x.id === id);
    if (!row || !row.unread) return;
    post('/api/mall/notifications/' + id + '/read', {}).then(() => this.load());
  },

  readAll() {
    if (!this.data.unread) return;
    post('/api/mall/notifications/read_all', {}).then(() => this.load());
  },
});
