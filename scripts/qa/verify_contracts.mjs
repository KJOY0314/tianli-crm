const B='https://tianlidl.cn';
const L=async(u,p)=>{const r=await fetch(B+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:u,password:p})});return (await r.json()).token};
const C=(t,m,p,b)=>fetch(B+p,{method:m,headers:Object.assign({'Content-Type':'application/json'},t?{Authorization:'Bearer '+t}:{}),body:b?JSON.stringify(b):undefined}).then(async r=>({s:r.status,b:await r.json().catch(()=>null)}));
const nq=await L('neiqin','Tianli@2026');
const body={customer_id:1,contract_no:'QA-'+Date.now(),name:'QA合同',start_date:'2026-12-01',end_date:'2027-12-01'};
const c1=await C(nq,'POST','/api/contracts',body);
console.log('内勤建合同', c1.s, c1.b&&c1.b.id);
const dup=await C(nq,'POST','/api/contracts',body);
console.log('重复编号', dup.s, dup.b&&dup.b.error);
console.log('内勤改合同', (await C(nq,'PUT','/api/contracts/'+(c1.b&&c1.b.id),Object.assign({},body,{name:'QA合同改'}))).s);
console.log('内勤删合同', (await C(nq,'DELETE','/api/contracts/'+(c1.b&&c1.b.id))).s);
const again=await C(nq,'DELETE','/api/contracts/'+(c1.b&&c1.b.id));
console.log('删不存在', again.s, again.b&&again.b.error);
for(const u of ['qa_cang','qa_ywy']){
  const t=await L(u,'Tianli@2026'); if(!t){console.log(u,'登录失败');continue;}
  console.log(u,'建合同',(await C(t,'POST','/api/contracts',Object.assign({},body,{contract_no:'QB-'+Date.now()}))).s);
  console.log(u,'改合同',(await C(t,'PUT','/api/contracts/1',body)).s);
  console.log(u,'删合同',(await C(t,'DELETE','/api/contracts/1')).s);
}
