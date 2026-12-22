import {materialAction} from './materials.mjs';
import {serviceAction} from './orders.mjs';
import {protectCounts,countAction} from './counts.mjs';
import {processTransfer} from './transfers.mjs';
export const initial = () => ({products:[], transfers:[], events:[], labs:['Laboratório A','Laboratório B']});
const fail = m => { throw new Error(m); };
const str = (v, label) => typeof v === 'string' && v.trim() && v.length <= 250 ? v.trim() : fail(`${label} inválido.`);
const qty = v => Number.isSafeInteger(v) && v > 0 && v <= 1000000 ? v : fail('Informe uma quantidade inteira positiva (até 1.000.000).');
export function reserved(s,p,l) {return s.transfers.filter(t=>t.from===l).reduce((a,t)=>a+t.items.filter(i=>i.product===p).reduce((b,i)=>b+i.sent-i.received-i.resolved,0),0);}
export function mutate(original, a, actor, now = new Date().toISOString(), id = crypto.randomUUID(), account=actor) {
 const s=structuredClone(original); let description='';
 const lab=l=>l===0||l===1?l:fail('Laboratório inválido.');
 const product=id=>s.products.find(p=>p.id===id)||fail('Produto não encontrado.');
 function validateItems(lines){
  if(!Array.isArray(lines)||!lines.length||lines.length>100)fail('Adicione de 1 a 100 produtos.');
  const seen=new Set();
  return lines.map(i=>{
   const p=product(i.product);
   if(seen.has(p.id))fail('Produto repetido.');
   seen.add(p.id);
   return {product:p.id,quantity:qty(i.quantity)};
  });
 }
 function separate(input){
  const from=lab(input.from),to=lab(input.to);
  if(from===to)fail('Selecione laboratórios diferentes.');
  const items=validateItems(input.items).map(i=>{
   const p=product(i.product),n=i.quantity;
   if(p.stock[from]-reserved(s,p.id,from)<n)fail(`Saldo insuficiente: ${p.name}.`);
   return {product:p.id,sent:n,received:0,resolved:0};
  });
  s.transfers.unshift({id,number:s.transfers.length+1,from,to,carrier:null,actor,created:now,items,status:'Separada',notes:[],issues:[]});
 }
 if(a.type==='consume'||a.type==='returnMaterial'){
  description=materialAction(s,a,actor,now,id,account,reserved);
 }else if(['staff','toggleStaff','newOrder','orderStatus'].includes(a.type)){
  description=serviceAction(s,a,actor,now,id,account);
 }else if(['startCount','saveCount','finishCount','reviewCount'].includes(a.type)){
  description=countAction(s,a,actor,now,id);
 }else if(a.type==='lab'){
  const l=lab(a.lab),name=str(a.name,'Nome');
  if(name.localeCompare(s.labs[1-l],'pt-BR',{sensitivity:'base'})===0)fail('Escolha nomes diferentes para as unidades.');
  s.managers??=[null,null];
  description='Unidade '+s.labs[l]+' atualizada para '+name;
  s.labs[l]=name;s.managers[l]=a.manager;
 }else if(a.type==='place'){
  const l=lab(a.lab);
  s.places??=[];
  const location={id:a.id||id,lab:l,sector:a.sector,cabinet:a.cabinet,shelf:a.shelf};
  const previous=s.places.find(x=>x.id===a.id&&x.lab===l);
  if(a.id&&!previous)fail('Local não encontrado nesta unidade.');
  if(s.places.some(x=>x.lab===l&&x.id!==location.id&&['sector','cabinet','shelf'].every(k=>x[k].toLowerCase()===location[k].toLowerCase())))fail('Este local já existe nesta unidade.');
  if(previous)Object.assign(previous,location);else s.places.push(location);
  description=s.labs[l]+' · Local '+(previous?'atualizado':'criado')+' — '+placeName(location);
 }else if(a.type==='assign'){
  const l=lab(a.lab),p=product(a.product);
  const location=s.places?.find(x=>x.id===a.place&&x.lab===l);
  if(a.place&&!location)fail('Escolha um local desta unidade.');
  p.locations??=[null,null];p.locations[l]=a.place;
  description=s.labs[l]+' · '+p.name+' — '+placeName(location);
 }else if(a.type==='editProduct') {const p=product(a.product);const code=str(a.code,'Código');if(s.products.some(other=>other.id!==p.id&&other.code.toLowerCase()===code.toLowerCase())) fail('Código já cadastrado.');const minimum=Number(a.minimum||0);if(!Number.isSafeInteger(minimum)||minimum<0) fail('Estoque mínimo inválido.');Object.assign(p,{code,name:str(a.name,'Nome'),category:str(a.category||'Sem categoria','Categoria'),details:str(a.details||'Não informado','Características'),minimum});description=`Cadastro atualizado: ${p.code} — ${p.name}`;
 } else if(a.type==='product') {const code=str(a.code,'Código'); if(s.products.some(p=>p.code.toLowerCase()===code.toLowerCase())) fail('Código já cadastrado.'); const minimum=Number(a.minimum||0); if(!Number.isSafeInteger(minimum)||minimum<0) fail('Estoque mínimo inválido.'); s.products.push({id,code,name:str(a.name,'Nome'),category:str(a.category||'Sem categoria','Categoria'),unit:str(a.unit||'un','Unidade'),details:str(a.details||'Não informado','Características'),minimum,stock:[0,0]}); description=`Produto cadastrado: ${code} — ${a.name}`;
 } else if(a.type==='movement') {const p=product(a.product), l=lab(a.lab), n=qty(a.quantity); const reason=str(a.reason,'Motivo'); if(!['in','out'].includes(a.direction)) fail('Movimento inválido.'); if(a.direction==='out'&&p.stock[l]-reserved(s,p.id,l)<n) fail('Saldo disponível insuficiente.'); p.stock[l]+=a.direction==='in'?n:-n; description=`${a.direction==='in'?'Entrada':'Saída'} de ${n} ${p.unit} de ${p.name} em ${s.labs[l]}: ${reason}`;
 } else if(a.type==='transfer') {
  separate(a);
  description=`Transferência #${s.transfers.length} separada de ${s.labs[a.from]} para ${s.labs[a.to]}`;
 } else if(a.type==='request'){
  const target=lab(a.lab);
  const items=validateItems(a.items);
  s.requests??=[];
  const number=s.requests.length+1;
  s.requests.unshift({id,number,lab:target,supplier:1-target,items,priority:a.priority,note:a.note,actor,created:now,status:'Aguardando aprovação'});
  description=`Solicitação #${number} · ${s.labs[target]} solicitou produtos a ${s.labs[1-target]} · ${a.priority}`;
 } else if(['approveRequest','rejectRequest','cancelRequest'].includes(a.type)){
  const r=s.requests?.find(x=>x.id===a.request);
  if(!r||r.status!=='Aguardando aprovação')fail('Solicitação indisponível ou já decidida.');
  if(a.type==='approveRequest'){
   if(a.quantities.length!==r.items.length)fail('Confira todos os produtos.');
   const items=r.items.map((i,k)=>{
    const quantity=a.quantities[k];
    if(!Number.isSafeInteger(quantity)||quantity<0||quantity>i.quantity)fail('Quantidade acima do pedido ou inválida.');
    return {product:i.product,quantity};
   });
   if(!items.some(i=>i.quantity))fail('Aprove pelo menos uma peça ou recuse a solicitação.');
   separate({from:r.supplier,to:r.lab,items:items.filter(i=>i.quantity)});
   r.transfer=id;
   r.transferNumber=s.transfers[0].number;
   s.transfers[0].requestNumber=r.number;
   r.approved=a.quantities.slice();
   r.status=items.every((i,k)=>i.quantity===r.items[k].quantity)?'Aprovada':'Aprovada parcialmente';
  }else{
   str(a.note,'Motivo');
   r.status=a.type==='rejectRequest'?'Recusada':'Cancelada';
  }
  r.decision={actor,date:now,note:a.note,status:r.status};
  description=`Solicitação #${r.number} · ${r.status}`+(r.transfer?' · Transferência #'+r.transferNumber:'')+(a.note?' · '+a.note:'');

 } else if(['pickup','cancel','receive','settle','resolve'].includes(a.type)){
 description=processTransfer(s.transfers.find(t=>t.id===a.transfer),a,actor,now,id,product);
 const r=s.requests?.find(x=>x.transfer===a.transfer);
 if(r){
  const t=s.transfers.find(x=>x.id===a.transfer);
  if(t.status==='Cancelada'||t.status==='Concluída'){
   r.status=t.status==='Cancelada'?'Cancelada':'Atendida';
   r.finished={date:now,actor,note:a.note};
   r.received=r.items.map(i=>t.items.find(x=>x.product===i.product)?.received??0);
  }
 }
 } else fail('Operação desconhecida.');
 protectCounts(original,s,a);
 const changes=[];
 if(a.type==='movement')changes.push({product:a.product,lab:a.lab,delta:a.direction==='in'?a.quantity:-a.quantity});
 if(a.transfer||a.type==='reviewCount'||a.type==='consume'||a.type==='returnMaterial'){
  const before=new Map(original.products.map(p=>[p.id,p.stock]));
  for(const p of s.products)for(const l of [0,1]){
   const delta=p.stock[l]-before.get(p.id)[l];
   if(delta)changes.push({product:p.id,lab:l,delta});
  }
 }
 s.events.unshift({id,date:now,actor,description,transferId:a.transfer,changes}); return s;
}

export function placeName(x){return x?[x.sector,x.cabinet&&'Armário '+x.cabinet,x.shelf&&'Prateleira '+x.shelf].filter(Boolean).join(' / '):'Sem local definido';}
