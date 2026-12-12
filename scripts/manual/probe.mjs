// 探针：打印每页所有按钮/可点文字的文本与坐标，供挑红框目标
import { chromium } from 'file:///C:/Users/Administrator/.dsh/profiles/desktop/node_modules/playwright/index.mjs';
import fs from 'node:fs';

const cfg = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const browser = await chromium.launch({ headless: true, executablePath: EDGE });
const page = await browser.newPage({ viewport: { width: 1440, height: 860 } });
await page.goto(cfg.base || 'https://tianlidl.cn/app/', { waitUntil: 'domcontentloaded' });
await page.fill('#loginUser', cfg.user);
await page.fill('#loginPass', cfg.pass);
await page.click('.btn-login');
await page.waitForTimeout(2500);

for (const p of cfg.pages) {
  await page.click(`.nav-item[data-page="${p}"]`);
  await page.waitForTimeout(1600);
  const items = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('button, .btn, a, .tool, .tab').forEach(el => {
      const r = el.getBoundingClientRect();
      const t = (el.innerText || '').trim().replace(/\s+/g, ' ');
      if (!t || t.length > 14 || r.width < 8 || r.height < 8) return;
      if (r.top < 60) return; // 跳过顶栏
      out.push({ t, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) });
    });
    return out;
  });
  console.log('##', p, JSON.stringify(items.slice(0, 14)));
}
await browser.close();
