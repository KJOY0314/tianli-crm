const ci = require('miniprogram-ci');
const path = require('path');
const project = new ci.Project({
  appid: 'wxd61dea1f66473960', type: 'miniProgram',
  projectPath: path.resolve('miniprogram'),
  privateKeyPath: path.resolve('miniprogram/private.wxd61dea1f66473960.key'),
  ignores: ['node_modules/**/*'],
});
(async () => {
  try {
    const r = await ci.preview({
      project, desc: '提审前真机验收',
      qrcodeFormat: 'image', qrcodeOutputDest: path.resolve('miniprogram/qrcode-1012.jpg'),
      setting: { es6: true, minify: true },
      onProgressUpdate: () => {},
    });
    console.log('预览二维码已生成', JSON.stringify(r));
  } catch (e) { console.error('生成失败', e && (e.message || e)); process.exit(1); }
})();
