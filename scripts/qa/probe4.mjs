const BASE='https://tianlidl.cn';
const L=async(u,p)=>{const r=await fetch(BASE+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:u,password:p})});return (await r.json()).token};
const C=(t,m,p,b)=>fetch(BASE+p,{method:m,headers:Object.assign({'Content-Type':'application/json'},t?{Authorization:'Bearer '+t}:{}),body:b?JSON.stringify(b):undefined}).then(async r=>({code:r.status,b:await r.json().catch(()=>null)}));
const cust=await L('qa_cust','Tianli@2026');
const nq=await L('neiqin','Tianli@2026');
const all=await C(nq,'GET','/api/orders');const list=Array.isArray(all.b)?all.b:(all.b.rows||[]);
const mine=new Set();const me=await C(cust,'GET','/api/orders');const myl=Array.isArray(me.b)?me.b:(me.b.rows||[]);
myl.forEach(o=>mine.add(o.id));
const other=list.find(o=>!mine.has(o.id) && o.customer_id!==1);
console.log('我的订单数',myl.length,'全库',list.length,'取他单',other&&other.id,'属于客户',other&&other.customer_id);
if(other){
  const d=await C(cust,'GET','/api/orders/'+other.id);console.log('读他人订单详情',d.code,JSON.stringify(d.b||{}).slice(0,60));
  const lg=await C(cust,'GET',`/api/orders/${other.id}/logs`);console.log('读他人订单日志',lg.code);
  const v=await C(cust,'GET',`/api/statements?customer_id=${other.customer_id}`);console.log('读他人对账',v.code);
}
