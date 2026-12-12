const B='https://tianlidl.cn';
const L=async(u,p)=>{const r=await fetch(B+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:u,password:p})});return (await r.json()).token};
const t=await L('neiqin','Tianli@2026');
const r=await fetch(B+'/api/contracts',{headers:{Authorization:'Bearer '+t}});
const j=await r.json();
console.log('条数', j.length);
console.log(j.slice(0,2).map(x=>({no:x.contract_no,start:x.start_date,end:x.end_date,status:x.status_calc})));
