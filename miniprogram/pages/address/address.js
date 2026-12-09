const { get, post, put } = require('../../utils/request');

Page({
  data: {
    id: 0,
    form: { name: '', contact: '', phone: '', region: '', addr: '', is_default: false },
    saving: false,
    err: '',
  },

  onLoad(q) {
    const id = Number(q.id || 0);
    this.setData({ id });
    if (id) {
      get('/api/mall/addresses').then((list) => {
        const a = (list || []).find(x => x.id === id);
        if (a) this.setData({ form: { ...a } });
      });
    }
  },

  onInput(e) {
    const k = e.currentTarget.dataset.k;
    const form = { ...this.data.form, [k]: e.detail.value };
    this.setData({ form });
  },

  onDefault(e) {
    this.setData({ form: { ...this.data.form, is_default: !this.data.form.is_default } });
  },

  async save() {
    if (this.data.saving) return;
    const f = this.data.form;
    if (!f.name.trim()) return wx.showToast({ title: '请填收货人 / 单位', icon: 'none' });
    if (!f.contact.trim()) return wx.showToast({ title: '请填联系人', icon: 'none' });
    const phone = f.phone.split('-').join('').split(' ').join('');
    if (!/^1\d{10}$/.test(phone) && !/^0\d{9,11}$/.test(phone)) {
      return wx.showToast({ title: '联系电话格式不对', icon: 'none' });
    }
    if (!f.addr.trim()) return wx.showToast({ title: '请填详细地址', icon: 'none' });

    this.setData({ saving: true });
    try {
      const body = {
        name: f.name.trim(),
        contact: f.contact.trim(),
        phone,
        region: (f.region || '').trim(),
        addr: f.addr.trim(),
        is_default: !!f.is_default,
      };
      if (this.data.id) await put('/api/mall/addresses/' + this.data.id, body);
      else await post('/api/mall/addresses', body);
      wx.setStorageSync('address_need_refresh', 1);
      wx.showToast({ title: '已保存', icon: 'success' });
      setTimeout(() => wx.navigateBack(), 500);
    } catch (e) {
      this.setData({ saving: false, err: e.message || '保存失败' });
    }
  },
});
