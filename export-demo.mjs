import {DatabaseSync} from 'node:sqlite';
import {writeFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
const db=new DatabaseSync(process.argv[2],{readOnly:true});
const {data,revision}=db.prepare("select data,revision from inventory where id='main'").get();
const users=db.prepare('select id,role,lab from users where active=1').all();
const accounts=users.map(u=>{
 const username=u.role==='admin'?'admin.demo':(u.role==='manager'?'responsavel':'operador')+(u.lab===0?'.cf':'.it');
 return {...u,username,name:username,password:randomBytes(18).toString('base64url')};
});
const state=JSON.parse(data);
if(!state.orders.every(o=>/^Cliente Teste \d+$/.test(o.client))||!state.products.every(p=>p.code.startsWith('TST-')))throw Error('Revise os dados antes de exportar.');
writeFileSync('private/seed.json',JSON.stringify({state,revision,accounts}),{flag:'wx'});
console.log(revision,accounts.length);
