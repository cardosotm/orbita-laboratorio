import test from 'node:test';
import assert from 'node:assert/strict';
import {initial,mutate} from './inventory.mjs';
import {consumption} from './materials.mjs';
const act=(s,a)=>mutate(s,a,'Operador');
const make=()=>{
 const s=initial();
 s.products=['p','q'].map(id=>({id,code:id,name:id,stock:[4,5]}));
 s.orders=[{id:'o',lab:0,status:'Em produção',number:'CF-1',history:[]}];
 return s;
};
const item={product:'p',eye:'OD',quantity:2};
const take={type:'consume',order:'o',items:[item,{product:'q',eye:'Não aplicável',quantity:1}]};
const cancel={type:'orderStatus',order:'o',status:'Cancelada',note:'Teste'};
test('multiple products and partial returns, with traceable cancellation',()=>{
 let s=act(make(),take);
 assert.deepEqual(s.products.map(p=>p.stock),[[2,5],[3,5]]);
 const [a,b]=consumption(s.orders[0]).rows;
 const refund={type:'returnMaterial',order:'o',line:a.id,quantity:1,note:'Sobra'};
 assert.throws(()=>act(s,{...refund,note:' '}));
 s=act(s,refund);
 assert.throws(()=>act(s,cancel));
 assert.throws(()=>act(s,{...refund,quantity:2}));
 s=act(s,refund);
 s=act(s,{...refund,line:b.id});
 assert.deepEqual(s.products,make().products);
 assert.equal(act(s,cancel).orders[0].history.length,5);
});
test('reservation and duplicate product lines do not permit overspending',()=>{
 const s=act(make(),{type:'transfer',from:0,to:1,items:[{product:'p',quantity:1}]});
 assert.throws(()=>act(s,{...take,items:[item,{...item,eye:'OE'}]}),/insuficiente/);
 assert.equal(s.products[0].stock[0],4);
 assert.equal(s.orders[0].history.length,0);
});
test('inventory locks apply to both movements, with no partial debit',()=>{
 const lock={type:'startCount',lab:0,scope:'Parcial',products:['q'],blind:true};
 const s=act(make(),lock);
 assert.throws(()=>act(s,take),/inventário/);
 assert.equal(s.products[0].stock[0],4);
 const active=act(act(make(),take),lock);
 assert.throws(()=>act(active,{type:'returnMaterial',order:'o',line:consumption(active.orders[0]).rows[1].id,note:'Sobra',quantity:1}),/inventário/);
});
test('invalid employees and closed orders are blocked',()=>{
 const s=make();
 s.staff=[{id:'x',active:true,lab:1}];
 assert.throws(()=>act(s,{...take,employee:'x'}));
 assert.throws(()=>act(act(s,cancel),take));
 assert.throws(()=>act(act(s,{...cancel,status:'Concluída'}),take));
});
