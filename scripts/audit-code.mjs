// audit-code.mjs —— 找可删代码：不可达文件、没人用的导出、重复函数体
// 用法：node scripts/audit-code.mjs [--json]
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const ENTRY = ['server/index.js'];
const SCAN_DIRS = ['server', 'js'];
const SKIP = new Set(['node_modules', '.git', 'docs', 'uploads', 'photo-inbox']);

const walk = dir => {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (/\.(js|mjs)$/.test(e.name)) out.push(p);
  }
  return out;
};

const files = SCAN_DIRS.filter(d => fs.existsSync(path.join(ROOT, d))).flatMap(d => walk(path.join(ROOT, d)));
const src = new Map(files.map(f => [f, fs.readFileSync(f, 'utf8')]));
const rel = f => path.relative(ROOT, f).replace(/\\/g, '/');
const loc = s => s.split('\n').length;

// 1) 可达性：从入口顺着 require/import 走
const resolve = (from, spec) => {
  const base = spec.startsWith('.') ? path.resolve(path.dirname(from), spec) : null;
  if (!base) return null;
  for (const cand of [base, base + '.js', base + '.mjs', path.join(base, 'index.js')]) {
    if (fs.existsSync(cand) && fs.statSync(cand).isFile()) return cand;
  }
  return null;
};
const reachable = new Set();
const queue = ENTRY.map(e => path.resolve(ROOT, e)).filter(fs.existsSync);
// 前端入口：index.html 的 <script src>
const htmlPath = path.resolve(ROOT, 'index.html');
if (fs.existsSync(htmlPath)) {
  const html = fs.readFileSync(htmlPath, 'utf8');
  for (const m of html.matchAll(/<script[^>]+src=["']([^"'?]+)/g)) {
    const p = path.resolve(ROOT, m[1]);
    if (fs.existsSync(p)) queue.push(p);
  }
}
// 后端动态装载：mount('/api/x', './routes/x')
if (fs.existsSync(path.resolve(ROOT, 'server/index.js'))) {
  const idx = fs.readFileSync(path.resolve(ROOT, 'server/index.js'), 'utf8');
  for (const m of idx.matchAll(/mount\([^,]+,\s*['"]([^'"]+)['"]\)/g)) {
    const p = resolve(path.resolve(ROOT, 'server/index.js'), m[1]);
    if (p) queue.push(p);
  }
}
while (queue.length) {
  const f = queue.pop();
  if (reachable.has(f)) continue;
  reachable.add(f);
  const text = src.get(f) || fs.readFileSync(f, 'utf8');
  for (const m of text.matchAll(/require\(\s*['"]([^'"]+)['"]\s*\)/g)) {
    const r = resolve(f, m[1]);
    if (r && !reachable.has(r)) queue.push(r);
  }
}
const orphans = files.filter(f => !reachable.has(f) && !f.includes(`${path.sep}scripts${path.sep}`));

// 2) 导出但全仓无人引用
const exported = [];
for (const [f, text] of src) {
  if (orphans.includes(f)) continue;
  const names = [];
  for (const m of text.matchAll(/module\.exports\s*=\s*\{([^}]*)\}/g)) {
    for (const piece of m[1].split(',')) {
      const n = piece.split(':')[0].trim();
      if (n) names.push(n);
    }
  }
  for (const m of text.matchAll(/^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/gm)) {
    if (text.includes(`module.exports.${m[1]}`) || /module\.exports\s*=/.test(text)) names.push(m[1]);
  }
  for (const n of new Set(names)) {
    const used = [...src.entries()].some(([g, t]) => g !== f && new RegExp(`\\b${n}\\b`).test(t));
    if (!used) exported.push({ file: rel(f), name: n });
  }
}

// 3) 重复函数体：同名/同体函数在多个文件里
const bodies = new Map();
for (const [f, text] of src) {
  const re = /function\s+([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{([\s\S]*?)\n\}/g;
  for (const m of text.matchAll(re)) {
    const norm = m[2].replace(/\s+/g, ' ').trim();
    if (norm.length < 120) continue;
    const key = norm.slice(0, 400);
    if (!bodies.has(key)) bodies.set(key, []);
    bodies.get(key).push({ file: rel(f), name: m[1], lines: m[2].split('\n').length });
  }
}
const dups = [...bodies.values()].filter(g => new Set(g.map(x => x.file)).size > 1);

const totalFiles = files.length;
const totalLoc = [...src.values()].reduce((a, s) => a + loc(s), 0);
const orphanLoc = orphans.reduce((a, f) => a + loc(src.get(f)), 0);

const report = {
  totalFiles, totalLoc,
  orphanFiles: orphans.map(rel),
  orphanLoc,
  unreferencedExports: exported,
  duplicateGroups: dups.map(g => g.map(x => `${x.file}:${x.name}(${x.lines}行)`))
};

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(`扫描 ${totalFiles} 个文件 / ${totalLoc} 行`);
  console.log(`\n不可达文件 ${orphans.length} 个，共 ${orphanLoc} 行`);
  for (const f of report.orphanFiles) console.log('  -', f, `${loc(src.get(path.resolve(ROOT, f)))} 行`);
  console.log(`\n导出但无人引用 ${exported.length} 处`);
  for (const x of exported.slice(0, 40)) console.log('  -', `${x.file} → ${x.name}`);
  console.log(`\n跨文件重复函数体 ${dups.length} 组`);
  for (const g of report.duplicateGroups.slice(0, 15)) console.log('  -', g.join(' | '));
}
