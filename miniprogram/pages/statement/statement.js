const { get, post } = require('../../utils/request');
const fmt = require('../../utils/fmt');

const KIND_LABEL = { order: '订货', payment: '回款', rebate: '返利', adjust: '调整' };

Page({
  data: {
    id: 0,
    st: null,
    items: [],
    err: '',
    confirming: false,
  },

  onLoad(q) {
    const id = Number(q.id || 0);
    this.setData({ id });
    if (!id) return;
    this.load();
  },

  async load() {
    const seq = this._loadSeq = (this._loadSeq || 0) + 1;
    try {
      const st = await get('/api/mall/statements/' + this.data.id);
      if (seq !== this._loadSeq) return;
      this.setData({
        st: { ...st, statusStyle: fmt.statusStyle(st.status) },
        items: (st.items || []).map(it => ({
          ...it,
          kindLabel: KIND_LABEL[it.kind] || it.kind_name || it.kind,
        })),
      });
    } catch (e) {
      if (seq !== this._loadSeq) return;
      this.setData({ err: e.message || '加载失败' });
    }
  },

  confirm() {
    if (this.data.confirming) return;
    wx.showModal({
      title: '确认对账',
      content: '确认本期账目无误？',
      success: async (r) => {
        if (!r.confirm) return;
        this.setData({ confirming: true });
        try {
          await post('/api/mall/statements/' + this.data.id + '/confirm', {});
          wx.showToast({ title: '已确认', icon: 'success' });
          this.load();
        } catch (e2) { /* toast shown */ }
        this.setData({ confirming: false });
      },
    });
  },
});
