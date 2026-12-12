const B='https://tianlidl.cn';
const j=async(p,o={})=>{const r=await fetch(B+p,o);return {s:r.status,b:await r.json().catch(()=>null)}};
for(const [u,p] of [['wxtest01','WxTest@2026']]){
  const r=await j('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:u,password:p})});
  console.log('登录',u,p,r.s, r.b&&r.b.must_change_password!==undefined?('must_change='+r.b.must_change_password):'');
  if(r.s===200&&r.b.token){
    const t={headers:{Authorization:'Bearer '+r.b.token}};
    for(const path of ['/api/me','/api/mall/products','/api/orders','/api/statements']){
      const x=await j(path,t); console.log('  ',path,x.s, Array.isArray(x.b)?x.b.length:(x.b&&x.b.rows?x.b.rows.length:''));
    }
    break;
  }
}
