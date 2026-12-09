const { get, post } = require('../../utils/request');

const TYPES = ['破损', '少货', '质量问题'];
const CLAIMS = ['补发', '扣款'];

Page({
  data: {
    orderId: 0,
    order: null,
    items: [],          // [{product_id,name,unit,qty,price,claim_qty,reason}]
    types: TYPES,
    typeIndex: 0,
    claims: CLAIMS,
    claimIndex: 0,
    photos: [],         // dataURL 列表
    previews: [],
    remark: '',
    submitting: false,
    err: '',
  },

  onLoad(q) {
    const orderId = Number(q.order_id || 0);
    this.setData({ orderId });
    if (!orderId) {
      wx.showToast({ title: '缺少订单号', icon: 'none' });
      setTimeout(() => wx.navigateBack(), 600);
      return;
    }
    this.load();
  },

  async load() {
    try {
      const o = await get('/api/mall/orders/' + this.data.orderId);
      this.setData({
        order: o,
        items: (o.items || []).map(it => ({
          product_id: it.product_id,
          name: it.product_name,
          unit: it.unit,
          price: it.price,
          max: Number(it.qty || 0) + Number(it.gift || 0),
          claim_qty: 0,
          reason: '',
        })),
      });
    } catch (e) {
      this.setData({ err: e.message || '加载失败' });
    }
  },

  onQty(e) {
    const i = Number(e.currentTarget.dataset.i);
    const max = this.data.items[i].max;
    const items = this.data.items.slice();
    let v = Number(e.detail.value || 0);
    if (!(v > 0)) v = 0;
    if (v > max) v = max;
    items[i].claim_qty = v;
    this.setData({ items });
  },

  onReason(e) {
    const i = Number(e.currentTarget.dataset.i);
    const items = this.data.items.slice();
    items[i].reason = e.detail.value;
    this.setData({ items });
  },

  onType(e) {
    this.setData({ typeIndex: Number(e.detail.value) });
  },

  onClaim(e) {
    this.setData({ claimIndex: Number(e.detail.value) });
  },

  onRemark(e) {
    this.setData({ remark: e.detail.value });
  },

  addPhoto() {
    const left = 5 - this.data.photos.length;
    if (left <= 0) {
      wx.showToast({ title: '最多 5 张', icon: 'none' });
      return;
    }
    wx.chooseMedia({
      count: left,
      mediaType: ['image'],
      sizeType: ['compressed'],
      sourceType: ['camera', 'album'],
      success: (res) => {
        res.tempFiles.forEach((f) => {
          if (f.size > 3 * 1024 * 1024) {
            wx.showToast({ title: '单张图片不能超过 3MB', icon: 'none' });
            return;
          }
          wx.getFileSystemManager().readFile({
            filePath: f.tempFilePath,
            encoding: 'base64',
            success: (r) => {
              const ext = /\.(png|jpe?g|webp|gif)$/i.exec(f.tempFilePath);
              const type = ext ? ext[1].toLowerCase().replace('jpeg', 'jpg') : 'jpg';
              this.setData({
                photos: this.data.photos.concat(['data:image/' + type + ';base64,' + r.data]),
                previews: this.data.previews.concat([f.tempFilePath]),
              });
            },
          });
        });
      },
    });
  },

  delPhoto(e) {
    const i = Number(e.currentTarget.dataset.i);
    const photos = this.data.photos.slice();
    const previews = this.data.previews.slice();
    photos.splice(i, 1);
    previews.splice(i, 1);
    this.setData({ photos, previews });
  },

  async submit() {
    if (this.data.submitting) return;
    const { items, photos, remark, orderId } = this.data;
    const lines = items.filter(x => Number(x.claim_qty) > 0);
    if (!lines.length) {
      wx.showToast({ title: '请填写售后数量', icon: 'none' });
      return;
    }
    this.setData({ submitting: true, err: '' });
    try {
      const res = await post('/api/mall/aftersales', {
        order_id: orderId,
        type: TYPES[this.data.typeIndex],
        claim: CLAIMS[this.data.claimIndex],
        items: lines.map(x => ({ product_id: x.product_id, qty: Number(x.claim_qty), reason: x.reason })),
        photos,
        remark,
      });
      this.setData({ submitting: false });
      wx.showModal({
        title: '已提交售后',
        content: '售后单 ' + res.as_no + '\n金额 ' + res.amount + '\n内勤审核后会通知您处理结果',
        showCancel: false,
        success: () => wx.navigateBack(),
      });
    } catch (e) {
      this.setData({ submitting: false, err: e.message || '提交失败' });
    }
  },
});
