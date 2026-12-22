import test from 'node:test';
import assert from 'node:assert/strict';
import {initial,mutate} from './inventory.mjs';
function setup(){
 const s=initial();
 s.products=['p','q','r'].map(id=>({id,code:id,name:id,stock:[6,8],category:id==='r'?'B':'A'}));
 return s;
}
const act=(s,a)=>mutate(s,a,'Test');
const start={type:'startCount',scope:'Parcial',products:['p'],lab:0,blind:true};
const move={type:'movement',lab:0,product:'p',direction:'out',quantity:1,reason:'Test'};
const send={type:'transfer',from:1,to:0,items:[{product:'p',quantity:1}]};
test('locks isolate one product and unit, including incoming and requested transfers',()=>{
 const s=act(setup(),start);
 assert.throws(()=>act(s,move));
 assert.throws(()=>act(s,start));
 assert.throws(()=>act(s,send));
 assert.throws(()=>act(act(setup(),send),start));
 assert.equal(act(s,{...move,lab:1}).products[0].stock[1],7);
 assert.equal(act(s,{...move,product:'q'}).products[1].stock[0],5);
 const request=act(s,{type:'request',lab:0,items:send.items,priority:'Normal'});
 assert.throws(()=>act(request,{type:'approveRequest',request:request.requests[0].id,quantities:[1]}));
 const end=act(s,{type:'reviewCount',count:s.counts[0].id,decision:'cancel',note:'Erro'});
 assert.equal(act(end,move).products[0].stock[0],5);
});
test('category, partial save, zero, rejection, adjustment and event deltas',()=>{
 let s=act(setup(),{...start,scope:'Categoria',category:'A',blind:false});
 const count=s.counts[0].id;
 assert.equal(s.counts[0].lines.length,2);
 const save=(product,value)=>{s=act(s,{type:'saveCount',count,values:[{product,value}]})};
 save('p',0);
 assert.throws(()=>act(s,{type:'finishCount',count}));
 save('q',7);
 s=act(s,{type:'finishCount',count});
 assert.throws(()=>act(s,move));
 const review={type:'reviewCount',count,decision:'approve',note:'Teste'};
 assert.deepEqual(act(s,{...review,decision:'reject'}).products,setup().products);
 const result=act(s,review);
 assert.deepEqual(result.products.map(p=>p.stock),[[0,8],[7,8],[6,8]]);
 assert.deepEqual(result.events[0].changes.map(x=>x.delta),[-6,1]);
});
test('matching count closes and unlocks without approval',()=>{
 let s=act(setup(),start);
 const count=s.counts[0].id;
 s=act(s,{type:'saveCount',count,values:[{product:'p',value:6}]});
 s=act(s,{type:'finishCount',count});
 assert.equal(s.counts[0].status,'Concluído');
 assert.equal(act(s,move).products[0].stock[0],5);
});
