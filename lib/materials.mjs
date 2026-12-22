export function consumption(order){
 const rows=new Map();
 let taken=0,returned=0;
 for(const event of order.history){
  for(const item of event.materials??[]){
   rows.set(item.id,{...item,remaining:item.quantity,date:event.date,responsible:event.responsible});
   taken+=item.quantity;
  }
  if(event.refund){
   const row=rows.get(event.refund.line);
   row.remaining-=event.refund.quantity;
   returned+=event.refund.quantity;
  }
 }
 return {rows:[...rows.values()],taken,returned,net:taken-returned};
}

export function materialAction(s,a,actor,date,id,account,reserved){
 const order=s.orders?.find(o=>o.id===a.order);
 if(order?.status!=='Em produção')throw Error('A OS precisa estar em produção.');
 const lab=order.lab;
 const products=new Map(s.products.map(p=>[p.id,p]));
 const base={date,actor,account,note:a.note};
 const label=s.labs[lab]+' · OS '+order.number+' · ';
 const valid=n=>Number.isSafeInteger(n)&&n>0;
 if(a.type==='returnMaterial'){
  const row=consumption(order).rows.find(x=>x.id===a.line);
  if(!a.note?.trim())throw Error('Justifique a devolução.');
  if(!row||!valid(a.quantity)||a.quantity>row.remaining)throw Error('Confira a quantidade ainda disponível para devolução nesta retirada.');
  const p=products.get(row.product);
  if(!p||!Number.isSafeInteger(p.stock[lab]+a.quantity))throw Error('Saldo de devolução inválido.');
  p.stock[lab]+=a.quantity;
  const text='Devolução · '+row.label+' · '+row.eye+' × '+a.quantity;
  order.history.push({...base,text,refund:{line:row.id,quantity:a.quantity}});
  return label+text;
 }
 const employee=a.employee?s.staff?.find(x=>x.active&&x.lab===lab&&x.id===a.employee):null;
 if(a.employee&&!employee)throw Error('Funcionário indisponível neste laboratório.');
 if(!a.items?.length)throw Error('Adicione um produto.');
 const materials=a.items.map((i,k)=>{
  const p=products.get(i.product);
  if(!p||!valid(i.quantity)||!['OD','OE','Não aplicável'].includes(i.eye))throw Error('Confira produto, quantidade e olho.');
  if(i.quantity>p.stock[lab]-reserved(s,p.id,lab))throw Error('Saldo disponível insuficiente para '+p.code+'. Confira o total das linhas e as reservas.');
  p.stock[lab]-=i.quantity;
  return {id:id+'-'+k,product:p.id,label:p.code+' — '+p.name,eye:i.eye,quantity:i.quantity};
 });
 const text='Consumo registrado';
 order.history.push({...base,text,materials,responsible:employee?.name??actor,employee:employee?.id,responsibleAccount:employee?undefined:account});
 return label+text+' · '+materials.map(i=>i.label.split(' — ')[0]+' × '+i.quantity).join(', ');
}
