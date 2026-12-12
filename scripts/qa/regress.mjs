const BASE='https://tianlidl.cn';
const L=async(u,p)=>{const r=await fetch(BASE+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:u,password:p})});return (await r.json()).token};
const G=(t,p)=>fetch(BASE+p,{headers:{Authorization:'Bearer '+t}}).then(r=>r.status);
const nq=await L('neiqin','Tianli@2026');
console.log('员工读订单日志 102 →', await G(nq,'/api/orders/102/logs'));
console.log('员工读订单详情 102 →', await G(nq,'/api/orders/102'));
console.log('订单列表 →', await G(nq,'/api/orders'));
