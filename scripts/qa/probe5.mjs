const BASE='https://tianlidl.cn';
const L=async(u,p)=>{const r=await fetch(BASE+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:u,password:p})});const j=await r.json();return j.token};
const C=(t,m,p)=>fetch(BASE+p,{method:m,headers:Object.assign({'Content-Type':'application/json'},t?{Authorization:'Bearer '+t}:{})}).then(async r=>({code:r.status,b:await r.json().catch(()=>null)}));
const ct=await L('qa_cust','Tianli@2026'); const nq=await L('neiqin','Tianli@2026');
const all=await C(nq,'GET','/api/orders'); const list=Array.isArray(all.b)?all.b:(all.b.rows||[]);
console.log('订单字段', Object.keys(list[0]||{}).slice(0,8).join(','));
const mine=await C(ct,'GET','/api/orders'); const myl=Array.isArray(mine.b)?mine.b:(mine.b.rows||[]);
console.log('客户可见订单', myl.length);
const myIds=new Set(myl.map(o=>o.id));
const foreign=list.find(o=>!myIds.has(o.id));
console.log('他单', foreign && foreign.id, '客户', foreign && (foreign.customer_id || foreign.customerId));
if(foreign){
  console.log('读他人订单详情', (await C(ct,'GET','/api/orders/'+foreign.id)).code);
  console.log('读他人订单日志', (await C(ct,'GET',`/api/orders/${foreign.id}/logs`)).code);
  console.log('读他人订单凭证', (await C(ct,'GET',`/api/orders/${foreign.id}/voucher`)).code);
}
