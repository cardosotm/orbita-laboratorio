import test from 'node:test';
import assert from 'node:assert/strict';
import {initial,mutate,placeName} from './inventory.mjs';
import {allowed,visibleState} from './permissions.mjs';
test('unidades independentes e endereços estáveis',()=>{
 let s=initial();
 const apply=(a,id)=>{s=mutate(s,a,'Teste','now',id)};
 apply({type:'product',name:'Lente',code:'L'},'p');
 apply({type:'movement',lab:0,product:'p',direction:'in',quantity:10,reason:'Inicial'});
 apply({type:'transfer',from:0,to:1,carrier:'Teste',items:[{product:'p',quantity:3}]},'t');
 const change={type:'lab',name:'Centro',lab:0,manager:'admin'};
 apply(change);
 assert.throws(()=>apply({...change,lab:1,name:'centro'}));
 const place={type:'place',lab:0,sector:'Lentes',cabinet:'1',shelf:'B'};
 apply(place,'x');
 assert.throws(()=>apply(place,'duplicate'));
 apply({...place,lab:1},'y');
 const assign={type:'assign',lab:0,product:'p',place:'x'};
 assert.throws(()=>apply({...assign,lab:1}));
 apply(assign);apply({...assign,lab:1,place:'y'});
 apply({...place,id:'x',shelf:'C'});
 assert.match(placeName(s.places[0]),/Prateleira C/);
 assert.deepEqual(s.products[0].locations,['x','y']);
 assert.deepEqual(s.products[0].stock,[10,0]);
 for(const role of ['operator','manager']){
 const u={role,active:1,lab:1};
 for(const a of [change,place,assign])assert.equal(allowed(u,a,s),false);
 const v=visibleState(s,u);
 assert.deepEqual(v.products[0].locations,[null,'y']);
 assert.equal(v.places.length,1);
 }
 apply({type:'pickup',transfer:'t',carrier:'Teste'});apply({type:'receive',transfer:'t',note:'OK',items:[{product:'p',quantity:3}]});
 assert.deepEqual(s.products[0].stock,[7,3]);
});
