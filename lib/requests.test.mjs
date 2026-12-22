import test from 'node:test';
import assert from 'node:assert/strict';
import {initial,mutate,reserved} from './inventory.mjs';
import {allowed} from './permissions.mjs';

const ask={type:'request',lab:0,priority:'Normal',note:'',items:[{product:'p',quantity:4},{product:'q',quantity:2}]};
function setup(){
 const s=initial();
 s.products=['p','q'].map(id=>({id,name:id,stock:[0,4]}));
 return mutate(s,ask,'A');
}
test('full approval reserves once and cancellation releases both products',()=>{
 const s=setup();
 const request=s.requests[0].id;
 assert.equal(reserved(s,'p',1),0);
 const approve={type:'approveRequest',request,quantities:[4,2],note:''};
 const result=mutate(s,approve,'B');
 assert.equal(result.requests[0].status,'Aprovada');
 assert.equal(reserved(result,'p',1),4);
 assert.equal(reserved(result,'q',1),2);
 assert.throws(()=>mutate(result,approve,'B'));
 const end=mutate(result,{type:'cancel',transfer:result.transfers[0].id,note:'Teste'},'B');
 assert.equal(end.requests[0].status,'Cancelada');
 assert.equal(reserved(end,'p',1)+reserved(end,'q',1),0);
 assert.deepEqual(end.products,s.products);
});
test('partial approval excludes zero lines and enforces available balances',()=>{
 const s=setup();
 s.products[0].stock[1]=1;
 const decide=quantities=>mutate(s,{type:'approveRequest',request:s.requests[0].id,quantities,note:''},'B');
 assert.throws(()=>decide([4,2]),/Saldo insuficiente/);
 assert.throws(()=>decide([0,0]));
 assert.throws(()=>decide([1]));
 assert.equal(s.transfers.length,0);
 assert.deepEqual(decide([0,2]).transfers[0].items.map(i=>i.product),['q']);
});
test('author or requesting manager may cancel, supplier may not',()=>{
 const s=setup();
 s.requests[0].authorId='A';
 const action={type:'cancelRequest',request:s.requests[0].id};
 const can=(id,role,lab)=>allowed({active:1,id,role,lab},action,s);
 assert.ok(can('A','operator',0));
 assert.ok(!can('C','operator',0));
 assert.ok(can('C','manager',0));
 assert.ok(!can('B','manager',1));
});
