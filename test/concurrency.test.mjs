import {PGlite} from '@electric-sql/pglite';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';
import assert from 'node:assert/strict';
import test from 'node:test';

test('Concurrent inventory writes', {timeout:45000}, async t=>{
 // The optional local runner provides a fresh PostgreSQL cluster with multiple connections.
 const db=await (globalThis.startOrbitaTestCluster?.() ?? new PGlite({extensions:{pgcrypto}}));
 try{
  await db.exec('create role anon; create role authenticated; create role service_role;');
  const migrate=n=>db.exec(readFileSync('sql/'+n+'.sql','utf8'));
  await migrate('001');
  const rpc=async(op,p)=>(await db.query('select public.orbita_demo($1,$2) as r',[op,JSON.stringify(p)])).rows[0].r;
  const password=crypto.randomUUID();
  const accounts=['admin','cf1','cf2','it1','it2'].map((id,i)=>({
   id,name:id,username:id,password,role:i?'manager':'admin',lab:i?(i>2?1:0):null
  }));
  const state={labs:['Cabo Frio','Itaperuna'],products:[{id:'p',code:'TST-01',name:'Teste',unit:'un',minimum:0,stock:[15,34]},{id:"q",code:"TST-02",name:"Outro",unit:"un",minimum:0,stock:[8,9]}],transfers:[],events:[]};
  assert.ok((await rpc('seed',{accounts,state,revision:64})).ok);
  await migrate('002');await migrate('003');
  const code=await build({entryPoints:['worker.ts'],bundle:true,platform:'browser',format:'esm',write:false});
  const {serve}=await import('data:text/javascript;base64,'+Buffer.from(code.outputFiles[0].contents).toString('base64'));
  async function login(username){
   let cookie='';
   async function request(path,data,call=rpc){
    const origin='https://test.invalid';
    const res=await serve(new Request(origin+'/api/'+path,{method:data?'POST':'GET',
     headers:{origin,cookie,'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined}),call);
    if(res.headers.has('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0];
    return {status:res.status,...await res.json()};
   }
   assert.equal((await request('auth',{action:'login',username,password})).status,200);
   return (data,call)=>request('inventory',data,call);
  }
  const [admin,cf1,cf2,it1,it2]=await Promise.all(accounts.map(a=>login(a.id)));
  async function check(revision,stock){
   const result=await admin();
   assert.equal(result.revision,revision);
   assert.ok(result.state.events.every(e=>!('writeScope' in e)));
   assert.deepEqual(result.state.products[0].stock,stock);
   assert.equal(result.state.events.length,revision-64);
   const {rows}=await db.query('select i.data=orbita_v2.snapshot() and i.revision=m.revision as ok from orbita.inventory i cross join orbita_v2.metadata m');
   assert.equal(rows[0].ok,true);
   return result.state;
  }
  // Both requests must have passed validation before either can write.
  async function race(revision,clients,actions,both=false){
   const gate=Promise.withResolvers();
   let arrivals=0;
   const call=async(op,p)=>{
    if(op==='save'&&p.revision===revision){

     if(++arrivals===2)gate.resolve();
     await gate.promise;
    }
    return rpc(op,p);
   };
   const results=await Promise.all(clients.map((client,i)=>client({revision,action:actions[i]},call)));
   assert.equal(arrivals,2);
   if(both){
    assert.deepEqual(results.map(r=>r.status),[200,200]);
    assert.deepEqual(results.map(r=>r.revision).sort((a,b)=>a-b),[revision+1,revision+2]);
    return;
   }
   assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
   assert.match(results.find(r=>r.status===409).error,/não foi registrada/);
   return results.findIndex(r=>r.status===409);
  }
  const out={type:'movement',direction:'out',product:'p',lab:0,quantity:10,reason:'Teste'};
  await t.test('Only one withdrawal of 10 from 15 succeeds',async()=>{
   const loser=await race(64,[cf1,cf2],[out,out]);
   const retry=await [cf1,cf2][loser]({revision:65,action:out});
   assert.equal(retry.status,400);
   assert.match(retry.error,/insuficiente/);
   await check(65,[5,34]);
  });
  await t.test('Two receipts debit and credit only once',async()=>{
   const items=[{product:'p',quantity:3}];
   const created=await cf1({revision:65,action:{type:'transfer',from:0,to:1,items}});
   const transfer=created.state.transfers[0].id;
   assert.equal((await cf1({revision:66,action:{type:'pickup',transfer,carrier:'Teste'}})).status,200);
   await check(67,[5,34]);
   const receive={type:'receive',transfer,items};
   await race(67,[it1,it2],[receive,receive]);
   assert.equal((await it1({revision:68,action:receive})).status,400);
   const final=await check(68,[2,37]);
   assert.equal(final.transfers[0].status,'Concluída');
   assert.equal(final.transfers[0].items[0].received,3);
  });
  await t.test('Same product, different labs: both succeed without manual retry',async()=>{
   const actions=[0,1].map(lab=>({...out,lab,direction:'in',quantity:lab+1}));
   await race(68,[cf1,it1],actions,true);
   await check(70,[3,39]);
   for(const i of [0,1])assert.equal((await [cf1,it1][i]({revision:68,action:actions[i]})).status,409);
  });
  await t.test('Different products in one lab can be withdrawn together',async()=>{
   await race(70,[cf1,cf2],[{...out,quantity:1},{...out,product:'q',quantity:2}],true);
   const s=await check(72,[2,39]);
   assert.deepEqual(s.products[1].stock,[6,9]);
  });
  await t.test('Stale form across two independent updates; overlapping history still blocks replay',async()=>{
   const action={...out,lab:1,product:'q',quantity:1};
   assert.equal((await it1({revision:70,action})).status,200);
   assert.equal((await it1({revision:70,action})).status,409);
   assert.equal((await cf1({revision:70,action})).status,403);
   assert.deepEqual((await check(73,[2,39])).products[1].stock,[6,8]);
  });
  await t.test('Transfer and unrelated withdrawal both survive; stale reservation is rejected',async()=>{
   const transfer={type:'transfer',from:0,to:1,items:[{product:'p',quantity:2}]};
   await race(73,[cf1,it1],[transfer,{...out,lab:1,product:'q',quantity:1}],true);
   assert.equal((await cf1({revision:73,action:{...out,quantity:1}})).status,409);
   assert.equal((await cf1({revision:75,action:{...out,quantity:1}})).status,400);
   const s=await check(75,[2,39]);
   assert.deepEqual(s.products[1].stock,[6,7]);
   assert.equal(s.transfers.length,2);
  });
  await t.test('Unknown write outcome never triggers an automatic second write',async()=>{
   let writes=0;
   const call=async(op,p)=>{
    const result=await rpc(op,p);
    if(op==='save'){writes++;throw Error('connection lost');}
    return result;
   };
   const data={revision:75,action:{...out,lab:1,quantity:1}};
   assert.equal((await it1(data,call)).status,503);
   assert.equal(writes,1);
   assert.equal((await it1(data)).status,409);
   await check(76,[2,38]);
  });
  await t.test('Unclassified updates and future revisions require review',async()=>{
   const action={...out,lab:1,quantity:1};
   assert.equal((await cf1({revision:76,action:{type:'staff',name:'Teste',lab:0}})).status,200);
   assert.equal((await it1({revision:76,action})).status,409);
   assert.equal((await it1({revision:78,action})).status,409);
   await check(77,[2,38]);
  });
  await t.test('A changed permission is rechecked before retry',async()=>{
   let writes=0;
   const call=async(op,p)=>{
    if(op==='save'){
     writes++;
     assert.equal((await cf1({revision:77,action:{...out,product:'q',quantity:1}})).status,200);
    }
    const result=await rpc(op,p);
    if(op==='load'&&writes)result.user.role='operator';
    return result;
   };
   assert.equal((await it1({revision:77,action:{...out,lab:1,quantity:1}},call)).status,403);
   assert.equal(writes,1);
   await check(78,[2,38]);
  });
 }finally{await db.close()}
});
