import test from 'node:test';
import assert from 'node:assert/strict';
import {initial,mutate} from './inventory.mjs';
const issue=(s,number,lab=0)=>mutate(s,{type:'newOrder',store:0,lab,number,client:'',note:''},'Ana');
test('manual identifiers do not collide with or advance automatic numbering',()=>{
 let s=issue(initial(),'cf-000001');
 s=issue(s,'CF-000150');
 s=issue(s);
 assert.equal(s.orders[0].number,'CF-000002');
 assert.equal(issue(s,'cf-000001',1).orders[0].number,'cf-000001');
 assert.throws(()=>issue(s,'CF-000001'));
});
test('history distinguishes account and assigned employee after deactivation',()=>{
 let s=mutate(initial(),{type:'staff',lab:0,name:'Ana'},'Admin');
 const employee=s.staff[0].id;
 s=mutate(s,{type:'newOrder',lab:0,store:1,employee,client:'',note:''},'Balcão');
 s=mutate(s,{type:'toggleStaff',lab:0,employee},'Admin');
 assert.equal(s.orders[0].responsible,'Ana');
 assert.equal(s.orders[0].history[0].actor,'Balcão');
});
