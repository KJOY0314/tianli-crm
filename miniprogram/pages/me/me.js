Page({
  onShow() {
    const app = getApp();
    if (!app.globalData.token) wx.reLaunch({ url: '/pages/login/login' });
  },
});
