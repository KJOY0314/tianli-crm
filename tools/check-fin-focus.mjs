// 校验「首页待对账 → 对账页只看待确认」这条跳转胶水（不依赖微信开发者工具）。
// 用最小 stub 加载 home.js / fin.js：伪造 utils/request 的网络层，直接断言 setStorage 标记与 setData 结果。
import path from 'node:path'
import { createRequire } from 'node:module'

const root = path.resolve(import.meta.dirname, '..', 'miniprogram')
const require = createRequire(import.meta.url)

// —— 网络层 stub：先占住 require.cache，页面里的 require('../../utils/request') 就会拿到它
const requestPath = path.join(root, 'utils/request.js')
const STUB = {
  '/api/mall/home': {
    customer: { name: '测试客户', credit_limit: 100000, credit_used: 22000, level: '金卡' },
    todo: { pending_audit: 2, pending_pay: 1, pending_ship: 3, shipped: 4, pending_statement: 5, aftersale_pending: 0 },
    announcements: [{ title: '测试公告' }],
    salesperson: { phone: '13800000000' },
  },
  '/api/mall/statements': [
    { id: 1, status: '待确认', period: '2026-11' },
    { id: 2, status: '已确认', period: '2026-10' },
    { id: 3, status: '待确认', period: '2026-09' },
  ],
  '/api/mall/rebates': { rows: [], summary: null },
}
const stubModule = { exports: { get: async url => STUB[url] ?? null, post: async () => null } }
require.cache[requestPath] = { id: requestPath, filename: requestPath, loaded: true, exports: stubModule.exports }

const store = new Map()
const calls = []
let pageDef = null

globalThis.wx = {
  setStorageSync: (k, v) => { store.set(k, v); calls.push(['setStorage', k, v]) },
  getStorageSync: k => (store.has(k) ? store.get(k) : ''),
  removeStorageSync: k => { store.delete(k); calls.push(['removeStorage', k]) },
  switchTab: opt => { calls.push(['switchTab', opt.url]) },
  navigateTo: opt => { calls.push(['navigateTo', opt.url]) },
  reLaunch: opt => { calls.push(['reLaunch', opt.url]) },
  showToast: () => {},
  stopPullDownRefresh: () => {},
}
const APP = { globalData: { token: 'test-token', customer: { name: '测试客户' } } }
globalThis.getApp = () => APP
globalThis.Page = def => { pageDef = def }

function loadPage(rel) {
  pageDef = null
  const file = path.join(root, rel)
  delete require.cache[file]
  require(file)
  if (pageDef === null) throw new Error(`${rel} 没有调用 Page()`)
  const inst = Object.create(pageDef)
  inst.data = JSON.parse(JSON.stringify(pageDef.data ?? {}))
  inst.setData = (patch, cb) => { Object.assign(inst.data, patch); if (cb) cb() }
  for (const [k, v] of Object.entries(pageDef)) if (typeof v === 'function') inst[k] = v.bind(inst)
  return inst
}

let failed = 0
function check(name, cond, detail = '') {
  const ok = Boolean(cond)
  if (!ok) failed += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail === '' ? '' : `  (${detail})`}`)
}

// 1) 首页加载后，待办里有「待对账」且带 focus 标记
const home = loadPage('pages/home/home.js')
await home.load()
const todo = (home.data.todoList ?? []).find(t => t.k === 'pending_statement')
check('首页待办含 pending_statement 条目', todo !== undefined)
check('数量取后端 todo.pending_statement', todo?.n === 5, JSON.stringify(todo))
check('该条目带 focus=1（进对账页要打开筛选）', todo?.focus === 1)
check('该条目跳 fin 页', todo?.page === 'fin')

// 2) 点它：写标记 + 切到 fin
store.clear(); calls.length = 0
home.goTab({ currentTarget: { dataset: { page: 'fin', focus: 1 } } })
check('写入了 fin_focus_pending', store.get('fin_focus_pending') === 1)
check('切到了 /pages/fin/fin', calls.some(c => c[0] === 'switchTab' && c[1] === '/pages/fin/fin'), JSON.stringify(calls))

// 3) 对账页：读到标记 → focus 打开、落在对账单 tab、标记被消费
const fin = loadPage('pages/fin/fin.js')
fin.onShow()
await new Promise(r => setTimeout(r, 30))
check('对账页 focus=true', fin.data.focus === true)
check('对账页 tab=stmt', fin.data.tab === 'stmt')
check('标记已被消费（不会重复触发）', store.has('fin_focus_pending') === false)

// 4) 筛选：focus 开只留待确认；关掉恢复全部
check('focus 开启时只留待确认（2/3）', fin.pickStatements().length === 2, String(fin.pickStatements().length))
fin.toggleFocus({ currentTarget: { dataset: { on: '0' } } })
check('关掉后返回全部（3/3）', fin.data.statements.length === 3, String(fin.data.statements.length))

console.log(`\n${failed === 0 ? 'ALL PASS' : `${failed} FAILED`}`)
process.exit(failed === 0 ? 0 : 1)
