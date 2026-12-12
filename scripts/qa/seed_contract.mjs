const B='https://tianlidl.cn';
const L=async(u,p)=>{const r=await fetch(B+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:u,password:p})});return (await r.json()).token};
const C=(t,m,p,b)=>fetch(B+p,{method:m,headers:Object.assign({'Content-Type':'application/json'},t?{Authorization:'Bearer '+t}:{}),body:b?JSON.stringify(b):undefined}).then(async r=>({s:r.status,b:await r.json().catch(()=>null)}));
const t=await L('neiqin','Tianli@2026');
if(process.argv[2]==='del'){
  const id=process.argv[3]; console.log('删除', id, (await C(t,'DELETE','/api/contracts/'+id)).s); process.exit(0);
}
const r=await C(t,'POST','/api/contracts',{customer_id:1,contract_no:'QA-TMP-'+Date.now(),name:'QA临时合同',start_date:'2026-12-01',end_date:'2027-12-01'});
console.log('建', r.s, r.b&&r.b.id);
