Page({
  data: { title: '我的订单' },
  onShow() {
    const app = getApp();
    if (!app.globalData.token) wx.reLaunch({ url: '/pages/login/login' });
  },
});
