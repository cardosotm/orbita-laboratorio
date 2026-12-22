import test from 'node:test';
import assert from 'node:assert/strict';
import {notices,trackMinimum} from './notifications.mjs';
import {initial,mutate} from './inventory.mjs';
import {visibleState} from './permissions.mjs';

const admin={role:'admin',active:1};
const unit=lab=>({role:'operator',active:1,lab});
const feed=(s,u,time)=>notices(visibleState(s,u),u,time);
test('low alerts are scoped and renew after replenishment',()=>{
 let s=initial();
 let tick=0;
 function act(action){
  const after=mutate(s,action,'Admin',new Date(++tick*1000).toISOString());
  trackMinimum(s,after);
  s=after;
 }
 act({type:'product',name:'Lente',code:'A',minimum:2,unit:'un'});
 assert.equal(feed(s,admin).length,2);
 const first=feed(s,unit(0))[0];
 assert.equal(first.lab,0);
 const product=s.products[0].id;
 act({type:'movement',direction:'in',lab:0,product,quantity:5,reason:'Teste'});
 assert.equal(feed(s,unit(0)).length,0);
 act({type:'transfer',from:0,to:1,items:[{product,quantity:3}]});
 assert.notEqual(feed(s,unit(0))[0].id,first.id);
 assert.deepEqual(feed(s,unit(1)).map(n=>n.lab),[1]);
});
test('delay replaces arrival after 24h and clears on receipt',()=>{
 const s=initial();
 const t={from:0,to:1,id:'t',number:1,notes:[],items:[],pickedAt:new Date(0).toISOString(),status:'Em trânsito'};
 s.transfers.push(t);
 assert.equal(feed(s,unit(1),86399999)[0].kind,'arrival');
 assert.equal(feed(s,unit(0),86399999).length,0);
 for(const user of [admin,unit(0),unit(1)])assert.deepEqual(feed(s,user,86400000).map(n=>n.kind),['late']);
 t.status='Concluída';
 assert.equal(feed(s,unit(0))[0].kind,'received');
 assert.equal(feed(s,unit(1)).length,0);
});
