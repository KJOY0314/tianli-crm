const ci = require('miniprogram-ci');
const path = require('path');
const version = process.argv[2] || '1.0.2';
const desc = process.argv[3] || '天立订货：经销商下单、订单进度、对账与售后';
const project = new ci.Project({
  appid: 'wxd61dea1f66473960',
  type: 'miniProgram',
  projectPath: path.resolve('miniprogram'),
  privateKeyPath: path.resolve('miniprogram/private.wxd61dea1f66473960.key'),
  ignores: ['node_modules/**/*'],
});
(async () => {
  try {
    const r = await ci.upload({
      project, version, desc,
      setting: { es6: true, minify: true, autoPrefixWXSS: true },
      onProgressUpdate: t => { if (typeof t === 'string') console.log(t); else if (t && t._msg) console.log(t._msg); },
    });
    console.log('上传成功', JSON.stringify(r));
  } catch (e) {
    console.error('上传失败', e && (e.message || e));
    console.error('code=', e && e.code, 'errCode=', e && e.errCode);
    process.exit(1);
  }
})();
