// 线上 UI 探针：无头 Edge + CDP，登录 CRM 后逐页检查渲染与导入弹窗。
// 用法：node scripts/ui_probe.js [baseUrl] [outDir]
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const BASE = process.argv[2] || 'http://47.94.5.75';
const OUT = process.argv[3] || path.join(os.tmpdir(), 'crm_uiprobe');
const EDGE = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
].find(p => fs.existsSync(p));
const PORT = 9366;

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function cdp(ws, method, params = {}) {
  const id = ++cdp.id;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('cdp timeout ' + method)), 30000);
    const onMsg = ev => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.id !== id) return;
      clearTimeout(t); ws.removeEventListener('message', onMsg);
      m.error ? reject(new Error(method + ': ' + JSON.stringify(m.error))) : resolve(m.result);
    };
    ws.addEventListener('message', onMsg);
  });
}
cdp.id = 0;

async function evaluate(ws, expression, awaitPromise = true) {
  const r = await cdp(ws, 'Runtime.evaluate', { expression, awaitPromise, returnByValue: true, userGesture: true });
  if (r.exceptionDetails) throw new Error('page eval error: ' + JSON.stringify(r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text));
  return r.result.value;
}

async function shot(ws, file) {
  const r = await cdp(ws, 'Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
}

(async () => {
  if (!EDGE) throw new Error('no edge/chrome found');
  fs.mkdirSync(OUT, { recursive: true });
  const profile = path.join(os.tmpdir(), 'crm-uiprobe-profile-' + Date.now());
  const proc = spawn(EDGE, ['--disable-gpu', '--hide-scrollbars', '--remote-debugging-port=' + PORT, '--user-data-dir=' + profile, '--window-size=1440,1000', '--window-position=-32000,-32000', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
  try {
    let targets = null;
    for (let i = 0; i < 40; i++) {
      await sleep(300);
      try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); if (targets && targets.length) break; } catch { }
    }
    if (!targets) throw new Error('devtools not reachable');
    const page = targets.find(t => t.type === 'page');
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });

    const errors = [];
    ws.addEventListener('message', ev => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.method === 'Runtime.exceptionThrown') errors.push('exception: ' + JSON.stringify(m.params.exceptionDetails.text) + ' ' + (m.params.exceptionDetails.exception && m.params.exceptionDetails.exception.description || '').slice(0, 300));
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('console: ' + m.params.args.map(a => a.value || a.description || '').join(' ').slice(0, 300));
      if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push('log: ' + m.params.entry.text.slice(0, 300));
    });
    await cdp(ws, 'Runtime.enable'); await cdp(ws, 'Log.enable'); await cdp(ws, 'Page.enable');
    await cdp(ws, 'Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    await cdp(ws, 'Page.navigate', { url: BASE + '/app/' });
    for (let i = 0; i < 20; i++) {
      await sleep(300);
      const st = await evaluate(ws, `({ href: location.href, ready: document.readyState })`).catch(() => null);
      if (st && st.href.startsWith(BASE) && st.ready !== 'loading') break;
    }
    const where = await evaluate(ws, `({ href: location.href, origin: location.origin, ready: document.readyState })`);
    console.error('probe page:', where);

    // 登录
    await evaluate(ws, `(async () => {
      const r = await fetch('${BASE}/api/login', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({username:'boss',password:'123456'}) }).then(x=>x.json());
      localStorage.setItem('crm_token', r.token); localStorage.setItem('crm_user', JSON.stringify(r.user));
      return { ok: !!r.token };
    })()`);
    await cdp(ws, 'Page.navigate', { url: BASE + '/app/' });
    await sleep(3000);
    const boot = await evaluate(ws, `({ login: getComputedStyle(document.getElementById('login')).display, app: document.getElementById('app').className, user: (document.getElementById('userName')||{}).textContent })`);
    const report = { base: BASE, edge: EDGE, boot, pages: {}, errors: [] };

    for (const [id, name] of [['prod', '产品'], ['price', '价格'], ['order', '订单'], ['stock', '库存']]) {
      await evaluate(ws, `go('${id}')`);
      await sleep(2200);
      const info = await evaluate(ws, `(() => {
        const c = document.getElementById('content');
        const txt = (c.innerText || '');
        return {
          title: (document.getElementById('pageTitle')||{}).textContent,
          len: txt.length,
          head: txt.slice(0, 300),
          rows: c.querySelectorAll('table tbody tr').length,
          buttons: [...c.querySelectorAll('button')].map(b => b.textContent.trim()).slice(0, 20),
          hasImport: txt.includes('导入'),
          kpis: txt.replace(/\\s+/g, ' ').slice(0, 200),
        };
      })()`);
      await shot(ws, path.join(OUT, id + '.png'));
      report.pages[id] = { name, ...info };
    }

    // 导入弹窗：产品页
    const dlg = {};
    for (const [kind, pageId] of [['product', 'prod'], ['price', 'price'], ['order', 'order']]) {
      await evaluate(ws, `go('${pageId}')`);
      await sleep(1600);
      await evaluate(ws, `xlOpen('${kind}')`);
      await sleep(900);
      dlg[kind] = await evaluate(ws, `(() => {
        const w = document.getElementById('modalWrap');
        const t = (w.innerText || '');
        return {
          open: w.classList.contains('on') || w.innerHTML.length > 0,
          hasErp: t.includes('公司 ERP'),
          hasFile: !!w.querySelector('input[type=file]'),
          hasPreviewBtn: t.includes('预检') || t.includes('开始导入') || t.includes('导入'),
          chips: [...w.querySelectorAll('.chip-f,.chip,.tab')].map(x => x.textContent.trim()).slice(0, 10),
          text: t.replace(/\\s+/g, ' ').slice(0, 400),
        };
      })()`);
      // 切到 ERP 格式再取一次
      await evaluate(ws, `xlFmt(true)`).catch(() => {});
      await sleep(500);
      dlg[kind].erpMode = await evaluate(ws, `(() => {
        const w = document.getElementById('modalWrap');
        const t = (w.innerText || '').replace(/\\s+/g,' ');
        return { hasErpHint: t.includes('ERP'), hasFile: !!w.querySelector('input[type=file]'), text: t.slice(0, 400) };
      })()`);
      await shot(ws, path.join(OUT, 'dlg-' + kind + '.png'));
      await evaluate(ws, `closeModal && closeModal()`).catch(() => {});
    }
    report.dialogs = dlg;
    report.errors = errors.slice(0, 40);
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
    ws.close();
  } finally {
    try { proc.kill(); } catch { }
  }
})().catch(e => { console.error(e); process.exit(1); });
