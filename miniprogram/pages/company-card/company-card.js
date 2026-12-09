Page({
  saveCard() {
    const src = '/images/company-card.png';
    wx.getImageInfo({
      src,
      success: (res) => {
        wx.saveImageToPhotosAlbum({
          filePath: res.path,
          success: () => wx.showToast({ title: '已保存到相册', icon: 'success' }),
          fail: (err) => {
            const msg = (err && err.errMsg) || '';
            if (/auth deny|authorize|permission/i.test(msg)) {
              wx.showModal({
                title: '需要相册权限',
                content: '请在设置中允许保存图片，或长按名片选择「保存图片」。',
                confirmText: '去设置',
                success: (r) => {
                  if (r.confirm) wx.openSetting();
                },
              });
            } else {
              wx.showToast({ title: '保存失败，请长按名片保存', icon: 'none' });
            }
          },
        });
      },
      fail: () => wx.showToast({ title: '名片读取失败', icon: 'none' }),
    });
  },
});
