// 分角色说明书截图器：登录 → 逐页截图 → 记录红框目标坐标
// 用法: node shoot.mjs <role.json>
import { chromium } from 'file:///C:/Users/Administrator/.dsh/profiles/desktop/node_modules/playwright/index.mjs';
import fs from 'node:fs';
import path from 'node:path';

const cfgPath = process.argv[2];
const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
const OUT = cfg.out || 'shot';
fs.mkdirSync(OUT, { recursive: true });

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const BASE = cfg.base || 'https://tianlidl.cn/app/';

const browser = await chromium.launch({ headless: true, executablePath: EDGE });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();

async function login(user, pass) {
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#loginUser', { timeout: 15000 });
  await page.fill('#loginUser', user);
  await page.fill('#loginPass', pass);
  await page.click('.btn-login');
  await page.waitForFunction(() => { const el = document.querySelector('#login'); return !el || getComputedStyle(el).display === 'none' || el.offsetParent === null; }, { timeout: 20000 });
  await page.waitForTimeout(1200);
}

function xp(text) {
  return `xpath=//*[self::button or self::a or self::div][contains(normalize-space(.), '${text}')]`;
}

async function findBox(sel) {
  const l = page.locator(sel).first();
  if (await l.count() === 0) return null;
  const b = await l.boundingBox();
  return b ? { x: b.x, y: b.y, w: b.width, h: b.height } : null;
}

const manifest = [];
await login(cfg.user, cfg.pass);

for (const shot of cfg.shots) {
  if (shot.script) { await page.evaluate(shot.script); await page.waitForTimeout(600); }
  if (shot.page) {
    await page.click(`.nav-item[data-page="${shot.page}"]`);
    await page.waitForTimeout(shot.wait || 1600);
  }
  if (shot.before) { await shot.before.split(';').forEach(async s => {}); }
  if (shot.click) {
    try { await page.click(xp(shot.click), { timeout: 5000 }); await page.waitForTimeout(900); } catch (e) { console.log('click miss', shot.id, shot.click); }
  }
  const file = path.join(OUT, `${shot.id}.png`);
  await page.screenshot({ path: file, fullPage: !!shot.full });
  const boxes = [];
  for (const t of shot.marks || []) {
    const b = await findBox(t.sel || xp(t.text));
    if (b) boxes.push({ ...b, label: t.label || t.text });
    else console.log('mark miss', shot.id, t.label || t.text);
  }
  manifest.push({ id: shot.id, title: shot.title, file, boxes, note: shot.note || '' });
  console.log('shot', shot.id, boxes.length);
  if (shot.after) { await page.waitForTimeout(400); }
}

fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2));
await browser.close();
console.log('done', manifest.length);
