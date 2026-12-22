import test from 'node:test';
import assert from 'node:assert/strict';
import {report,day,startDay,balances,matches} from './dashboard.mjs';
import {initial,mutate} from './inventory.mjs';
import {visibleState} from './permissions.mjs';

test('São Paulo date boundaries and inclusive rolling period',()=>{
 assert.equal(day('2026-12-17T02:59:59Z'),'2026-12-16');
 assert.equal(day('2026-12-17T03:00:00Z'),'2026-12-17');
 assert.equal(startDay('2027-01-01',7),'2026-12-26');
});
test('reservations, partial deliveries, ranking and restricted access',()=>{
 let s=initial();
 const act=(a,d=1)=>{s=mutate(s,a,'Test',new Date(Date.UTC(2026,11,d,12)).toISOString());s.events[0].labs=[0,1];};
 act({type:'product',code:'L',name:'Lens',minimum:2});
 const product=s.products[0].id;
 act({type:'movement',lab:0,direction:'in',product,quantity:10,reason:'Initial'});
 act({type:'transfer',from:0,to:1,items:[{product,quantity:8}]});
 const transfer=s.transfers[0].id;
 assert.equal(balances(s,0)[0].free,2);
 assert.ok(matches(s.products[0],0,'Estoque baixo',8));
 act({type:'pickup',transfer,carrier:'Ana'});
 act({type:'receive',transfer,items:[{product,quantity:5}],note:'Partial'},2);
 act({type:'receive',transfer,items:[{product,quantity:3}]},3);
 const full=report(s,-1,'2026-12-01','2026-12-03');
 assert.equal(full.incoming,18);
 assert.equal(full.outgoing,8);
 assert.equal(full.ranking[0][1],18);
 assert.deepEqual(full.months,[['2026-12',1]]);
 const restricted=visibleState(s,{lab:1,role:'operator',active:1});
 assert.ok(restricted.events.every(e=>e.changes.every(c=>c.lab===1)));
 const partial=report(restricted,1,'2026-12-02','2026-12-02');
 assert.equal(partial.incoming,5);
 assert.equal(partial.outgoing,0);
 assert.equal(partial.months.length,0);
});
