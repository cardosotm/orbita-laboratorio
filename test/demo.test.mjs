import {PGlite} from '@electric-sql/pglite';
import {pgcrypto} from '@electric-sql/pglite/contrib/pgcrypto';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';
import assert from 'node:assert/strict';
import test from 'node:test';
test('PostgreSQL and Worker integration',async()=>{
 const pg=new PGlite({extensions:{pgcrypto}});
 try{
 await pg.exec('create role anon; create role authenticated; create role service_role;');
 const sql=readFileSync('sql/001.sql','utf8');
 await pg.exec(sql);await pg.exec(sql);
 await pg.exec('set role anon');
 await assert.rejects(pg.query("select public.orbita_demo('load','{}')"),/permission denied/);
 await pg.exec('reset role;set role service_role');
 const query=async(op,p)=>(await pg.query("select public.orbita_demo($1,$2) as r",[op,JSON.stringify(p)])).rows[0].r;
 const call=async(op,p)=>query(op,p).catch(e=>{console.error(op,e.message,e.where);throw e});
 const password=crypto.randomUUID();
 const seed={accounts:['admin','operator'].map((role,i)=>({id:role,name:role,role,username:role,password,lab:i?0:null})),state:{products:[{id:'p',code:'TEST',name:'Teste',minimum:0,stock:[10,12]}],transfers:[],events:[],labs:['A','B']},revision:1};
 assert.ok((await call('seed',seed)).ok);
 assert.equal((await call('seed',seed)).status,409);
 await pg.exec('reset role');
 await pg.exec(readFileSync('sql/002.sql','utf8'));
 const migrate=()=>pg.exec(readFileSync('sql/003.sql','utf8'));
 await pg.exec('update orbita_v2.stock set quantity=11 where pos=0');
 await assert.rejects(migrate(),/Sincronização/);
 await pg.exec('rollback; update orbita_v2.stock set quantity=10 where pos=0');
 for(let i=0;i<2;i++){
  const result=(await migrate()).at(-1).rows[0];
  assert.equal(result.leitura_relacional,true);
  assert.equal(result.dados_identicos,true);
 }
 await pg.exec('set role anon');
 await assert.rejects(pg.query("select public.orbita_demo('load','{}')"),/permission denied/);
 await pg.exec('reset role');
 await pg.exec('set role service_role');
 const code=await build({entryPoints:['worker.ts'],bundle:true,platform:'browser',format:'esm',write:false});
 const {serve}=await import('data:text/javascript;base64,'+Buffer.from(code.outputFiles[0].contents).toString('base64'));
 function client(){
  let cookie='';
  return async(path,data,status=200)=>{
   const req=new Request('https://test.invalid/api/'+path,{method:data?'POST':'GET',headers:{origin:'https://test.invalid','Content-Type':'application/json',cookie},body:data?JSON.stringify(data):undefined});
   const res=await serve(req,call);
   const body=await res.json();
   assert.equal(res.status,status,path+' '+(body.error??''));
   if(res.headers.has('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0];
   return body;
  };
 }
 const admin=client(),operator=client();
 await admin('inventory',null,401);
 await admin('auth',{action:'setup'},403);
 await admin('auth',{action:'login',username:'admin',password});
 await operator('auth',{action:'login',username:'operator',password});
 assert.deepEqual((await operator('inventory')).state.products[0].stock,[10,null]);
 await operator('users',null,403);
 // A test-only change in the relational table proves which source the Worker reads.
 await pg.exec('reset role; update orbita_v2.stock set quantity=9 where pos=0; set role service_role');
 assert.deepEqual((await admin('inventory')).state.products[0].stock,[9,12]);
 await pg.exec('reset role');
 await pg.exec(readFileSync('sql/rollback-003.sql','utf8'));
 await pg.exec('set role service_role');
 assert.deepEqual((await admin('inventory')).state.products[0].stock,[10,12]);
 await pg.exec('reset role; update orbita_v2.stock set quantity=10 where pos=0');
 await migrate();
 await pg.exec('set role service_role');
 const mutation={revision:1,action:{type:'movement',direction:'out',quantity:3,product:'p',lab:0,reason:'Teste'}};
 await operator('inventory',mutation,403);
 assert.equal((await admin('inventory',mutation)).state.products[0].stock[0],7);
 await admin('inventory',mutation,409);
 assert.equal((await operator('inventory')).revision,2);
 const alerts=await operator('notifications');
 assert.equal(alerts.revision,2);
 assert.equal(alerts.userId,'operator');
 const updated=await operator('inventory');
 assert.equal(updated.userId,alerts.userId);
 assert.deepEqual(updated.state.products[0].stock,[7,null]);
 await admin('notifications',{ids:[]});
 assert.equal(JSON.stringify(await admin('users')).includes('hash'),false);
 await admin('users',{username:'novo',name:'Novo',role:'manager',lab:1,active:true,password});
 await admin('auth',{action:'password',current:password,password:crypto.randomUUID()});
 await admin('inventory',null,401);
 await operator('auth',{action:'logout'});
 await operator('inventory',null,401);
 }finally{await pg.close()}
});

