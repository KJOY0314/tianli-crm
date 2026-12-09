#!/usr/bin/env node
// 天立小程序：一次命令完成「上传开发版 + 生成预览二维码」
//
// 用法：
//   node tools/mp-release.mjs --desc "售后详情页" [--version 1.2.3] [--robot 1]
//
// 需要：
//   .mpcache/private.<appid>.key   后台「开发管理→开发设置→小程序代码上传」下载的上传密钥
//   .mpcache/private.<appid>.key 对应 IP 已加入白名单（同页面「IP白名单」）
//
// 产物：
//   .mpcache/qrcode-<时间戳>.png   预览二维码（发给业务员扫）
//   控制台打印二维码绝对路径，可直接贴到对话里

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');            // crm-project
const MP = path.join(ROOT, 'miniprogram');         // 小程序根（miniprogramRoot=./）
const CACHE = path.join(ROOT, '.mpcache');

function arg(name, def = '') {
  const i = process.argv.indexOf('--' + name);
  if (i === -1) return def;
  const v = process.argv[i + 1];
  return v && !v.startsWith('--') ? v : def;
}

function stamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

const cfg = JSON.parse(fs.readFileSync(path.join(MP, 'project.config.json'), 'utf8'));
const appid = cfg.appid;
if (!appid) {
  console.error('✗ miniprogram/project.config.json 里没有 appid');
  process.exit(1);
}

const keyPath = arg('key', path.join(CACHE, `private.${appid}.key`));
if (!fs.existsSync(keyPath)) {
  console.error(`✗ 找不到上传密钥：${keyPath}`);
  console.error('  请到 mp.weixin.qq.com → 开发管理 → 开发设置 → 小程序代码上传 → 生成/下载密钥，');
  console.error(`  保存为 ${keyPath}（或 --key <路径> 指定）`);
  process.exit(2);
}

const robot = Number(arg('robot', '1')) || 1;
const desc = arg('desc', '自动上传');
const version = arg('version', '') || (() => {
  // 没指定版本号时，用时间戳生成一个稳定递增的版本号，避免与已上传版本冲突
  const d = new Date();
  return `1.${d.getMonth() + 1}.${d.getDate()}${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
})();

const setting = {
  es6: true,
  es7: true,
  minify: false,
  minifyWXML: false,
  minifyWXSS: false,
  codeProtect: false,
  autoPrefixWXSS: true,
  urlCheck: false,
};

const ci = (await import('miniprogram-ci')).default;

const project = new ci.Project({
  appid,
  type: 'miniProgram',
  projectPath: MP,
  privateKeyPath: keyPath,
  ignores: ['node_modules/**/*', '**/*.bak*', '**/*.map'],
});

fs.mkdirSync(CACHE, { recursive: true });

console.log(`→ 上传：${appid} v${version}（robot ${robot}）`);
console.log(`  ${desc}`);

await ci.upload({
  project,
  version,
  desc,
  setting,
  robot,
  onProgressUpdate: (t) => {
    if (t && typeof t === 'string') process.stdout.write(`  ${t}\n`);
    else if (t && t.message) process.stdout.write(`  ${t.message}\n`);
  },
});

console.log('✓ 上传完成');

const qr = path.join(CACHE, `qrcode-${stamp()}.png`);
console.log('→ 生成预览二维码…');

await ci.preview({
  project,
  desc,
  setting,
  robot,
  qrcodeFormat: 'image',
  qrcodeOutputDest: qr,
  onProgressUpdate: (t) => {
    if (t && typeof t === 'string') process.stdout.write(`  ${t}\n`);
    else if (t && t.message) process.stdout.write(`  ${t.message}\n`);
  },
});

if (fs.existsSync(qr)) {
  console.log('✓ 二维码已生成：' + qr);
  console.log('  把这个文件发给业务员，扫码即进（体验成员/项目成员才可扫）');
} else {
  console.log('✗ 二维码没有生成，检查上面的报错');
  process.exit(3);
}
