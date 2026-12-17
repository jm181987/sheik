import test from 'node:test';
import assert from 'node:assert/strict';
import {seed,renderSite,validate} from './content.mjs';
import {createServer} from './server.mjs';
test('seed and safe rendering',()=>{const s=validate(seed);const html=renderSite(s);assert.match(html,/Sheik Biju/);assert.match(html,/Bijuterias e acessórios/);assert.doesNotMatch(html,/\{\{f\d+\}\}/);s.products[0].name='</script><script>alert(1)</script>';assert.doesNotMatch(renderSite(s),/<script>alert\(1\)<\/script>/);s.products[0].img='javascript:alert(1)';assert.throws(()=>validate(s));});
test('authentication, CSRF, publication and revision',async()=>{let row={data:structuredClone(seed),revision:1};const db={get:async()=>row,save:async(data,revision)=>revision===row.revision?(row={data,revision:revision+1}):undefined};const server=createServer(db,{password:'test-password-123',secure:false});await new Promise(r=>server.listen(0,'127.0.0.1',r));try{const url='http://127.0.0.1:'+server.address().port;assert.equal((await fetch(url+'/api/content')).status,401);const login=await fetch(url+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:'test-password-123'})});assert.equal(login.status,200);const {csrf}=await login.json();const cookie=login.headers.get('set-cookie').split(';')[0];assert.equal((await fetch(url+'/api/content',{headers:{cookie}})).status,200);const data=structuredClone(seed);data.products[0].name='Nuevo producto de prueba';const body=JSON.stringify({data,revision:1});assert.equal((await fetch(url+'/api/content',{method:'PUT',headers:{cookie,'Content-Type':'application/json'},body})).status,403);const headers={cookie,'Content-Type':'application/json','X-CSRF-Token':csrf};assert.equal((await fetch(url+'/api/content',{method:'PUT',headers,body})).status,200);assert.match(await (await fetch(url)).text(),/Nuevo producto de prueba/);assert.equal((await fetch(url+'/api/content',{method:'PUT',headers,body})).status,409)}finally{server.close()}});

test('exclusão de produto é imediata e respeita a revisão do catálogo',async t=>{
  let row={data:structuredClone(seed),revision:1};
  const db={
    get:async()=>row,
    save:async(data,r)=>r===row.revision?(row={data,revision:r+1}):undefined
  };
  const password='local-test-only';
  const server=createServer(db,{password,secure:false});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  const login=await fetch(base+'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password})});
  const {csrf}=await login.json();
  const cookie=login.headers.get('set-cookie').split(';')[0];
  const [first,second]=seed.products;
  const remove=(id,headers)=>fetch(base+'/api/products/'+id,{method:'DELETE',headers});
  const headers={cookie,'X-CSRF-Token':csrf,'X-Content-Revision':'1'};
  assert.equal((await remove(first.id,{})).status,401);
  assert.equal((await remove(first.id,{cookie})).status,403);
  assert.equal((await remove('missing-product',headers)).status,404);
  assert.deepEqual(await (await remove(first.id,headers)).json(),{revision:2});
  assert.equal((await remove(second.id,headers)).status,409);
  const saved=await (await fetch(base+'/api/content',{headers:{cookie}})).json();
  assert.deepEqual(saved.data,{...seed,products:seed.products.slice(1)});
  const html=await (await fetch(base)).text();
  assert.ok(!html.includes('"id":"'+first.id+'"'));
});
