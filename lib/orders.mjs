import {consumption} from './materials.mjs';
const fail=message=>{throw Error(message)};
const key=value=>value.trim().toUpperCase();
export function nextNumber(orders,lab){
 const local=orders.filter(o=>o.lab===lab);
 const used=new Set(local.map(o=>key(o.number)));
 let sequence=local.reduce((max,o)=>Math.max(max,o.sequence??0),0);
 let number;
 do{number=['CF','IT'][lab]+'-'+String(++sequence).padStart(6,'0');}while(used.has(number));
 return {sequence,number};
}
export function serviceAction(s,a,actor,date,id,account){
 s.staff??=[];
 s.orders??=[];
 if(a.type==='staff'){
  if(s.staff.some(x=>x.lab===a.lab&&key(x.name)===key(a.name)))fail('Nome já cadastrado nesta unidade. Use o sobrenome para diferenciar funcionários.');
  s.staff.push({id,lab:a.lab,name:a.name,active:true});
  return s.labs[a.lab]+' · Funcionário cadastrado · '+a.name;
 }
 if(a.type==='toggleStaff'){
  const person=s.staff.find(x=>x.id===a.employee&&x.lab===a.lab);
  if(!person)fail('Funcionário não encontrado.');
  person.active=!person.active;
  return s.labs[a.lab]+' · '+person.name+(person.active?' reativado':' inativado');
 }
 let order,text;
 if(a.type==='newOrder'){
  const employee=a.employee?s.staff.find(x=>x.active&&x.id===a.employee&&x.lab===a.lab):null;
  if(a.employee&&!employee)fail('Selecione um funcionário ativo desta unidade.');
  const numbers=a.number?{number:a.number.trim()}:nextNumber(s.orders,a.lab);
  if(s.orders.some(o=>o.lab===a.lab&&key(o.number)===key(numbers.number)))fail('Este número de OS já existe no laboratório.');
  order={id,...numbers,lab:a.lab,store:a.store,client:a.client,created:date,actor,
   employee:employee?.id,account:employee?undefined:account,responsible:employee?.name??actor,
   status:'Aberta',history:[]};
  s.orders.unshift(order);
  text='Aberta';
 }else{
  order=s.orders.find(o=>o.id===a.order);
  if(!order||['Concluída','Cancelada'].includes(order.status))fail('OS indisponível ou já encerrada.');
  if(a.status==='Cancelada'&&consumption(order).net>0)fail('Regularize os materiais antes de cancelar a OS. Devolva somente peças não utilizadas.');
  if(a.status==='Cancelada'&&!a.note)fail('Informe o motivo do cancelamento.');
  if(a.status==='Em produção'&&order.status!=='Aberta')fail('Produção já iniciada.');
  if(a.status==='Concluída'&&order.status!=='Em produção')fail('Inicie a produção antes de concluir.');
  order.status=a.status;
  text=a.status;
 }
 order.history.push({date,actor,account,text,note:a.note});
 return s.labs[order.lab]+' · OS '+order.number+' · '+text;
}
