import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initial,mutate,reserved} from './inventory.mjs';
function setup(){let s=mutate(initial(),{type:'product',code:'P1',name:'Teste'},'admin','2026-11-04','p1');return mutate(s,{type:'movement',product:'p1',lab:0,quantity:100,direction:'in',reason:'Inicial'},'admin');}
const ship={type:'transfer',from:0,to:1,carrier:'Transportador',items:[{product:'p1',quantity:10}]};
test('envio preserva saldo; recebimento parcial movimenta apenas o conferido',()=>{let s=mutate(setup(),ship,'admin','2026-11-04','t1');s=pickup(s);assert.deepEqual(s.products[0].stock,[100,0]);assert.equal(reserved(s,'p1',0),10);s=mutate(s,{type:'receive',transfer:'t1',note:'Faltam duas',items:[{product:'p1',quantity:8}]},'recebedor');assert.deepEqual(s.products[0].stock,[92,8]);assert.equal(reserved(s,'p1',0),2);assert.equal(s.transfers[0].status,'Com divergência');s=mutate(s,{type:'receive',transfer:'t1',note:'Restante recebido',items:[{product:'p1',quantity:2}]},'recebedor');assert.deepEqual(s.products[0].stock,[90,10]);assert.equal(reserved(s,'p1',0),0);assert.equal(s.transfers[0].status,'Concluída');assert.throws(()=>mutate(s,{type:'receive',transfer:'t1',note:'Duplicado',items:[{product:'p1',quantity:2}]},'recebedor'));});
test('reserva impede consumo ou envio maior que disponível',()=>{const s=mutate(setup(),ship,'admin');assert.throws(()=>mutate(s,{type:'movement',product:'p1',lab:0,quantity:91,direction:'out',reason:'Consumo'},'admin'));assert.throws(()=>mutate(s,{...ship,items:[{product:'p1',quantity:91}]},'admin'));assert.deepEqual(s.products[0].stock,[100,0]);});

test('rejeita código duplicado, quantidades inválidas, mesma origem e recebimento excessivo',()=>{const s=setup();assert.throws(()=>mutate(s,{type:'product',code:'p1',name:'Outro'},'admin'));for(const quantity of [-1,0,1.2,NaN])assert.throws(()=>mutate(s,{...ship,items:[{product:'p1',quantity}]},'admin'));assert.throws(()=>mutate(s,{...ship,to:0},'admin'));const t=pickup(mutate(s,ship,'admin','2026-11-04','t1'));assert.throws(()=>mutate(t,{type:'receive',transfer:'t1',note:'Excedente',items:[{product:'p1',quantity:11}]},'admin'));assert.deepEqual(t.products[0].stock,[100,0]);});
test('falha no segundo item não altera o primeiro nem o registro original',()=>{let s=setup();s=mutate(s,{type:'product',code:'P2',name:'Outro'},'admin','now','p2');s=mutate(s,{type:'movement',product:'p2',lab:0,quantity:5,direction:'in',reason:'Inicial'},'admin');s=mutate(s,{...ship,items:[{product:'p1',quantity:10},{product:'p2',quantity:5}]},'admin','now','t1');s=pickup(s);const before=JSON.stringify(s);assert.throws(()=>mutate(s,{type:'receive',transfer:'t1',note:'Conferência',items:[{product:'p1',quantity:10},{product:'p2',quantity:6}]},'admin'));assert.equal(JSON.stringify(s),before);});
function pickup(s){return mutate(s,{type:'pickup',transfer:'t1',carrier:'Rui'},'Origem')}
test('separação, avaria e itens inesperados',()=>{
 const s=mutate(setup(),ship,'A','now','t1');
 const receipt={type:'receive',transfer:'t1',items:[{product:'p1',quantity:8,damaged:2}],extras:[{kind:'Produto incorreto',label:'Outro',quantity:1},{kind:'Excedente',label:'P1',quantity:1}],note:'Conferido'};
 assert.throws(()=>mutate(s,receipt,'B'));
 assert.equal(reserved(mutate(s,{type:'cancel',transfer:'t1',note:'Cancelado'},'A'),'p1',0),0);
 const transit=pickup(s);
 assert.throws(()=>pickup(transit));
 let r=mutate(transit,receipt,'B');
 assert.equal(reserved(r,'p1',0),2);
 assert.throws(()=>mutate(r,receipt,'B'));
 const [damage,wrong,extra]=r.transfers[0].issues;
 const settle=(issue,resolution)=>mutate(r,{type:'settle',transfer:'t1',issue:issue.id,resolution,note:'Inspeção'},'Admin');
 assert.throws(()=>settle(wrong,'accept'));
 assert.deepEqual(settle(damage,'loss').products[0].stock,[90,8]);
 assert.deepEqual(settle(damage,'return').products[0].stock,[92,8]);
 r=settle(damage,'accept');
 assert.throws(()=>settle(damage,'accept'));
 r=settle(wrong,'return');
 assert.equal(r.transfers[0].status,'Com divergência');
 r=settle(extra,'correct');
 assert.equal(r.transfers[0].status,'Concluída');
 assert.deepEqual(r.products[0].stock,[90,10]);
});
test('observação só é obrigatória para divergências da entrega atual',()=>{
 const start=pickup(mutate(setup(),ship,'A','now','t1'));
 const receive=(s,n,d=0,extras=[],note)=>mutate(s,{type:'receive',transfer:'t1',items:[{product:'p1',quantity:n,damaged:d}],extras,note},'B');
 assert.throws(()=>receive(start,8),/observação/);
 assert.throws(()=>receive(start,8,2,[],'  '),/observação/);
 for(const kind of ['Excedente','Produto incorreto'])assert.throws(()=>receive(start,10,0,[{kind,label:'Outro',quantity:1}]),/observação/);
 assert.equal(receive(start,10).transfers[0].status,'Concluída');
 const partial=receive(start,8,0,[],'Faltam duas');
 assert.deepEqual(receive(partial,2).products[0].stock,[90,10]);
});
test('apuração de faltas preserva a reserva até o desfecho e não duplica baixas',()=>{
 const original=pickup(mutate(setup(),ship,'A','now','t1'));
 const partial=mutate(original,{type:'receive',transfer:'t1',items:[{product:'p1',quantity:8}],note:'Faltam 2'},'B');
 for(const resolution of ['forgot','correction','resend','return','reportLoss']){
 const action={type:'resolve',resolution,transfer:'t1',quantity:2,product:'p1',carrier:'Rui',note:'Verificado'};
 let s=mutate(partial,action,'Responsável');
 assert.throws(()=>mutate(s,action,'Duplicado'));
 const result={resend:'arrived',return:'return',reportLoss:'loss'}[resolution];
 if(result){
 assert.equal(reserved(s,'p1',0),2);
 const decision={type:'settle',transfer:'t1',issue:s.transfers[0].issues[0].id,note:'Confirmado',resolution:result};
 const reopened=mutate(s,{...decision,resolution:'reject'},'Admin');
 assert.equal(reserved(reopened,'p1',0),2);
 assert.equal(mutate(reopened,{...action,resolution:'forgot'},'A').transfers[0].status,'Concluída');
 s=mutate(s,decision,'Conferente');
 assert.throws(()=>mutate(s,decision,'Duplicado'));
 }
 assert.deepEqual(s.products[0].stock,resolution==='reportLoss'?[90,8]:['correction','resend'].includes(resolution)?[90,10]:[92,8]);
 assert.equal(reserved(s,'p1',0),0);
 assert.equal(s.transfers[0].status,'Concluída');
 }
});
