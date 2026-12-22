import {closed} from './transfers.mjs';

export const counting=c=>['Em contagem','Recontagem'].includes(c.status);
export const locked=c=>counting(c)||c.status==='Em análise';
export const ref=n=>'INV-'+String(n).padStart(4,'0');
const fail=message=>{throw Error(message)};
export function protectCounts(before,after,action){
 const active=(before.counts??[]).filter(locked);
 if(!active.length)return;
 const stocks=new Map(after.products.map(p=>[p.id,p.stock]));
 const created=after.transfers.length>before.transfers.length?after.transfers[0]:null;
 for(const c of active){
  if(action.type==='reviewCount'&&action.count===c.id)continue;
  for(const line of c.lines){
   if(stocks.get(line.product)[c.lab]!==line.expected||
    (created&&[created.from,created.to].includes(c.lab)&&created.items.some(i=>i.product===line.product)))
    fail(line.label+' em '+before.labs[c.lab]+' está em inventário ('+ref(c.number)+').');
  }
 }
}
export function countAction(s,a,actor,date,id){
 s.counts??=[];
 let c=s.counts.find(x=>x.id===a.count);
 let text,details={};
 if(a.type==='startCount'){
  const chosen=new Set(a.products);
  const products=s.products.filter(p=>a.scope==='Geral'||(a.scope==='Categoria'?p.category===a.category:chosen.has(p.id)));
  if(!products.length||(a.scope==='Parcial'&&products.length!==chosen.size))fail('Selecione produtos válidos.');
  const lines=products.map(p=>{
   if(s.counts.some(x=>x.lab===a.lab&&locked(x)&&x.lines.some(i=>i.product===p.id)))fail(p.code+' já está em inventário.');
   if(s.transfers.some(t=>!closed(t)&&[t.from,t.to].includes(a.lab)&&t.items.some(i=>i.product===p.id)))
    fail(p.code+' tem transferência aberta. Conclua a transferência ou faça um inventário parcial sem esse produto.');
   return {product:p.id,label:p.code+' — '+p.name,expected:p.stock[a.lab],value:null};
  });
  c={id,number:s.counts.length+1,lab:a.lab,scope:a.scope,category:a.category,blind:a.blind,actor,created:date,status:'Em contagem',lines,history:[]};
  s.counts.unshift(c);
  text='Inventário iniciado';
 }else{
  if(!c||!locked(c))fail('Inventário encerrado ou indisponível.');
  if(a.type==='saveCount'){
   if(!counting(c))fail('Contagem já finalizada.');
   const lines=new Map(c.lines.map(i=>[i.product,i]));
   if(!a.values.length||new Set(a.values.map(x=>x.product)).size!==a.values.length)fail('Confira os itens.');
   for(const item of a.values){
    const line=lines.get(item.product);
    if(!line||!Number.isSafeInteger(item.value)||item.value<0)fail('Quantidade ou produto inválido.');
    Object.assign(line,{value:item.value,actor,date});
   }
   details={values:a.values};
   text='Contagem salva';
  }else if(a.type==='finishCount'){
   if(!counting(c)||c.lines.some(i=>i.value===null))fail('Salve todas as quantidades antes de finalizar.');
   c.status=c.lines.some(i=>i.expected!==i.value)?'Em análise':'Concluído';
   text=c.status==='Em análise'?'Contagem enviada para análise':'Concluído sem diferenças';
  }else if(a.type==='reviewCount'){
   if(!a.note?.trim())fail('Informe a justificativa.');
   if(a.decision==='cancel'&&counting(c)){
    c.status='Cancelado';text='Inventário cancelado';
   }else{
    if(c.status!=='Em análise')fail('Finalize a contagem antes da decisão.');
    if(a.decision==='recount'){
     c.status='Recontagem';text='Recontagem solicitada';
     for(const line of c.lines)Object.assign(line,{value:null,actor:null,date:null});
    }else if(a.decision==='reject'){
     c.status='Rejeitado';text='Ajustes rejeitados';
    }else if(a.decision==='approve'){
     const products=new Map(s.products.map(p=>[p.id,p]));
     for(const line of c.lines){
      const p=products.get(line.product);
      if(p.stock[c.lab]!==line.expected)fail('Saldo alterado. Confira o inventário.');
      p.stock[c.lab]=line.value;
     }
     c.status='Ajustado';text='Ajustes aprovados';
    }else fail('Decisão inválida.');
   }
   details={note:a.note};
  }else fail('Ação inválida.');
 }
 c.history.push({text,date,actor,...details});
 return ref(c.number)+' · '+s.labs[c.lab]+' · '+text;
}
