const BASE='https://tianlidl.cn';
const L=async(u,p)=>{const r=await fetch(BASE+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:u,password:p})});return (await r.json()).token};
const C=(t,m,p,b)=>fetch(BASE+p,{method:m,headers:Object.assign({'Content-Type':'application/json'},t?{Authorization:'Bearer '+t}:{}),body:b?JSON.stringify(b):undefined}).then(async r=>({code:r.status,b:await r.json().catch(()=>null)}));
const cust=await L('qa_cust','Tianli@2026');
const nq=await L('neiqin','Tianli@2026');
const as=await C(nq,'GET','/api/aftersales');const al=Array.isArray(as.b)?as.b:(as.b&&as.b.rows||[]);console.log('售后条数',al.length);
if(al[0]){const r=await C(cust,'GET','/api/aftersales/'+al[0].id);console.log('客户读售后详情',r.code);}
const f=await C(cust,'GET','/api/files/1');console.log('客户读文件1',f.code);
const f2=await C(cust,'POST','/api/files',{});console.log('客户上传文件',f2.code);
const o=await C(cust,'PUT','/api/orders/103',{remark:'hack'});console.log('客户改他人订单',o.code);
const o2=await C(cust,'POST','/api/orders/103/cancel',{reason:'hack'});console.log('客户取消他人订单',o2.code);
const c=await C(cust,'GET','/api/contracts');console.log('客户读合同列表',c.code);
const u=await C(cust,'GET','/api/users/1');console.log('客户读用户1',u.code);
