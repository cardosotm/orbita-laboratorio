import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {mutate} from '../lib/inventory.mjs';

test('Migration, partial delivery, order consumption and rollback',async()=>{
 const pg=new PGlite();
 try{
  await pg.exec(`create role anon; create role authenticated;
   create schema orbita;
   create table orbita.inventory(singleton boolean primary key, revision bigint, data jsonb);`);
  let state={labs:['A','B'],products:[{id:'p',code:'P',name:'Teste',stock:[12,1]}],
   transfers:[],events:[],orders:[{id:'os',lab:1,number:'B1',status:'Em produção',history:[]}]};
  await pg.query('insert into orbita.inventory values(true,1,$1)',[JSON.stringify(state)]);
  const sql=readFileSync('sql/002.sql','utf8');
  for(let i=0;i<2;i++)assert.equal((await pg.exec(sql)).at(-1).rows[0].dados_identicos,true);
  const save=s=>pg.query('update orbita.inventory set data=$1, revision=revision+1',[JSON.stringify(s)]);
  async function check(){
   const {rows:[r]}=await pg.query('select orbita_v2.snapshot() as doc, data, revision from orbita.inventory');
   assert.deepEqual(r.doc,JSON.parse(JSON.stringify(state)));
   assert.deepEqual(r.data,r.doc);
   assert.equal(r.revision,state.events.length+1);
  }
  async function apply(action,stock){
   state=mutate(state,action,'Teste');
   await save(state);
   await check();
   assert.deepEqual(state.products[0].stock,stock);
  }
  const items=[{product:'p',quantity:10}];
  await apply({type:'transfer',from:0,to:1,items},[12,1]);
  const transfer=state.transfers[0].id;
  await apply({type:'pickup',transfer,carrier:'Teste'},[12,1]);
  await apply({type:'receive',transfer,items:[{product:'p',quantity:8}],note:'Faltam duas'},[4,9]);
  await apply({type:'resolve',transfer,product:'p',quantity:2,resolution:'forgot',note:'Na origem'},[4,9]);
  await apply({type:'consume',order:'os',items:[{product:'p',quantity:1,eye:'OD'}]},[4,8]);
  const bad=structuredClone(state);
  bad.products[0].stock[1]=-1;
  await assert.rejects(save(bad),/check constraint/);
  await assert.rejects(save({...state,events:[]}),/Relational validation/);
  await check();
  await pg.exec('set role authenticated');
  await assert.rejects(pg.query('select * from orbita_v2.stock'),/permission denied/);
 }finally{await pg.close()}
});
