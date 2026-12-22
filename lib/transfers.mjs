export const reasons={forgot:'Produto esquecido na origem',resend:'Enviar produtos restantes',return:'Devolução para a origem',reportLoss:'Perda ou extravio',correction:'Erro de conferência no destino'};
export const outcomes={arrived:'Reenvio recebido',reject:'Reabrir pendência',return:'Devolução confirmada',loss:'Baixa por perda',accept:'Aprovado após inspeção',correct:'Erro de conferência corrigido'};
export const closed=t=>['Concluída','Cancelada'].includes(t.status);
export function pending(t,i){
 return i.sent-i.received-i.resolved-(t.issues??[]).filter(x=>!x.resolution&&x.product===i.product).reduce((n,x)=>n+x.quantity,0);
}
export function receiptSummary(t,items,extras){
 const counts=new Map(items.map(x=>[x.product,x]));
 const rows=t.items.map(i=>{
  const entry=counts.get(i.product);
  const accepted=entry?.quantity, damaged=entry?.damaged??0;
  const left=pending(t,i)-accepted-damaged;
  const invalid=![accepted,damaged,left].every(n=>Number.isSafeInteger(n)&&n>=0);
  return {accepted,damaged,left,invalid};
 });
 return {rows,invalid:rows.some(r=>r.invalid),needsNote:extras.length>0||rows.some(r=>r.left>0||r.damaged>0)};
}
export function processTransfer(t,a,actor,now,id,product){
 const fail=m=>{throw Error(m)};
 if(!t||closed(t))fail('Transferência indisponível.');
 t.issues??=[];
 const title=i=>product(i.product).code+' — '+product(i.product).name;
 const move=(i,n)=>{
  const p=product(i.product);
  p.stock[t.from]-=n;p.stock[t.to]+=n;i.received+=n;
 };
 let text;
 if(t.status==='Separada'){
  if(a.type==='cancel'){
   for(const i of t.items)i.resolved=i.sent;
   t.status='Cancelada';text='Separação cancelada';
  }else if(a.type==='pickup'&&a.carrier?.trim()){
   t.carrier=a.carrier.trim();t.pickedAt=now;t.pickedBy=actor;t.status='Em trânsito';
   text='Retirada por '+t.carrier;
  }else fail('Confirme a retirada antes da conferência.');
 }else{
  if(a.type==='receive'){
   if(a.items.length!==t.items.length)fail('Confira todos os produtos.');
   const summary=receiptSummary(t,a.items,a.extras??[]);
   if(summary.invalid)fail('Confira as quantidades. Registre peças a mais em Excedente.');
   if(summary.needsNote&&!a.note?.trim())fail('Descreva a divergência na observação da conferência.');
   const seen=new Set(),report=[];
   for(const entry of a.items){
    const i=t.items.find(i=>i.product===entry.product)||fail('Produto fora do envio.');
    if(seen.has(i.product))fail('Produto repetido.');
    seen.add(i.product);
    const n=entry.quantity,d=entry.damaged??0;
    move(i,n);
    if(d)t.issues.push({id:id+'-'+t.issues.length,kind:'Avaria',product:i.product,label:title(i),quantity:d});
    report.push(title(i)+' · aceitas '+n+', avariadas '+d+', faltam '+pending(t,i));
   }
   for(const e of a.extras??[]){
    t.issues.push({...e,id:id+'-'+t.issues.length});
    report.push(e.kind+' · '+e.label+' × '+e.quantity);
   }
   text='Conferência · '+report.join(' | ');
  }else if(a.type==='resolve'){
   if(t.status!=='Com divergência'||!a.note?.trim())fail('Informe a justificativa de uma divergência aberta.');
   const i=t.items.find(i=>i.product===a.product)||fail('Produto inválido.');
   const n=a.quantity;
   if(!Number.isSafeInteger(n)||n<1||n>pending(t,i)||!Object.hasOwn(reasons,a.resolution))fail('Confira a quantidade pendente.');
   if(a.resolution==='forgot')i.resolved+=n;
   else if(a.resolution==='correction')move(i,n);
   else{
    if(a.resolution==='resend'&&!a.carrier?.trim())fail('Informe quem retirou o reenvio.');
    t.issues.push({id,kind:reasons[a.resolution],reason:a.resolution,product:i.product,label:title(i),quantity:n,carrier:a.carrier});
   }
   text=reasons[a.resolution]+' · '+title(i)+' × '+n+(a.resolution==='resend'?' · Retirada por '+a.carrier:'');
  }else if(a.type==='settle'){
   const issue=t.issues.find(x=>x.id===a.issue&&!x.resolution)||fail('Ocorrência indisponível.');
   if(issue.reason){
    const expected={resend:'arrived',return:'return',reportLoss:'loss'}[issue.reason];
    if(!expected||!['reject',expected].includes(a.resolution)||!a.note?.trim())fail('Resultado incompatível.');
    const i=t.items.find(x=>x.product===issue.product);
    if(a.resolution==='arrived')move(i,issue.quantity);
    else if(a.resolution!=='reject'){
     if(a.resolution==='loss')product(i.product).stock[t.from]-=issue.quantity;
     i.resolved+=issue.quantity;
    }
   }else{
   const damage=issue.kind==='Avaria';
   if(!(damage?['return','loss','accept']:['return','correct']).includes(a.resolution))fail('Resultado incompatível.');
   if(damage){
    const i=t.items.find(x=>x.product===issue.product);
    if(a.resolution==='accept')move(i,issue.quantity);
    else{
     if(a.resolution==='loss')product(i.product).stock[t.from]-=issue.quantity;
     i.resolved+=issue.quantity;
    }
   }
   }
   issue.resolution=a.resolution;
   text=issue.kind+' · '+issue.label+' × '+issue.quantity+' · '+outcomes[a.resolution];
  }else fail('A retirada já foi registrada.');
  t.status=t.items.every(i=>i.sent===i.received+i.resolved)&&t.issues.every(x=>x.resolution)?'Concluída':'Com divergência';
 }
 if(a.note)text+=' · '+a.note;
 t.notes.push({date:now,actor,text,...(a.type==='resolve'?{reason:a.resolution,quantity:a.quantity,product:a.product}:{})});
 return 'Transferência #'+t.number+' · '+text;
}
