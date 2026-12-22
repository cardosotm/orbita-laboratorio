import {reserved} from './inventory.mjs';

const delay = 24 * 60 * 60 * 1000;

export function trackMinimum(before,after){
 const old = new Map(before.products.map(p=>[p.id,p]));
 for(const p of after.products){
  const previous=old.get(p.id);
  for(const lab of [0,1]){
   const low=p.stock[lab]-reserved(after,p.id,lab)<=p.minimum;
   const wasLow=previous && previous.stock[lab]-reserved(before,p.id,lab)<=previous.minimum;
   if(low&&!wasLow){
    p.lowSince??=[null,null];
    p.lowSince[lab]=after.events[0].date;
   }else if(!low&&p.lowSince)p.lowSince[lab]=null;
  }
 }
}

// Use only transfers and balances visible to this account.
export function notices(state,user,now=Date.now()){
 const list=[];
 const admin=user.role==='admin';
 for(const c of state.counts??[]){
  if(!(admin&&c.status==='Em análise')&&!(c.status==='Recontagem'&&(admin||user.lab===c.lab)))continue;
  const date=c.history.at(-1).date;
  list.push({id:['count',c.id,date].join('/'),kind:'count',count:c.id,date,title:c.status==='Em análise'?'Inventário aguardando decisão':'Recontagem solicitada',detail:'INV-'+String(c.number).padStart(4,'0')+' · '+state.labs[c.lab]});
 }
 for(const r of state.requests??[]){
  const waiting=r.status==='Aguardando aprovação';
  const cancelled=r.status==='Cancelada';
  if(!admin&&user.lab!==(waiting||cancelled&&!r.finished?r.supplier:r.lab))continue;
  if(waiting&&!admin&&user.role!=='manager')continue;
  if(r.status==='Atendida')continue;
  const date=r.finished?.date??r.decision?.date??r.created;
  list.push({id:['request',r.id,r.status,date].join('/'),kind:'request',request:r.id,date,
   title:waiting?'Nova solicitação · '+r.priority:'Solicitação · '+r.status,
   detail:'SOL-'+String(r.number).padStart(4,'0')+' · '+state.labs[r.lab]+' solicita a '+state.labs[r.supplier]});
 }
 for(const t of state.transfers){
  const dest=admin||user.lab===t.to;
  if(!dest&&user.lab!==t.from)continue;
  const detail='TR-'+String(t.number).padStart(4,'0')+' · '+state.labs[t.from]+' → '+state.labs[t.to];
  const last=t.notes.at(-1)?.date??t.created;
  const add=(kind,title,date=last)=>list.push({id:[kind,t.id,date].join('/'),kind,title,detail,date,transfer:t.id});
  if(t.status==='Em trânsito'){
   const due=Date.parse(t.pickedAt)+delay;
   if(now>=due)add('late','Em trânsito há 24 horas ou mais',new Date(due).toISOString());
   else if(dest)add('arrival','Aguardando recebimento');
  }else if(t.status==='Com divergência'){
   const open=t.issues?.filter(i=>!i.resolution)??[];
   if(open.some(i=>i.reason==='resend')&&dest)add('resend','Reenvio aguardando recebimento');
   else if(open.some(i=>i.reason==='reportLoss')&&admin)add('loss','Perda aguardando autorização');
   else add('mismatch','Divergência em aberto');
  }else if(t.status==='Concluída'){
   if(t.notes.length>2||t.items.some(i=>i.resolved>0))add('resolved','Divergência resolvida');
   else if(admin||user.lab===t.from)add('received','Recebimento confirmado');
  }
 }
 for(const p of state.products){
  for(const lab of admin?[0,1]:[user.lab]){
   if(p.stock[lab]==null)continue;
   const available=p.stock[lab]-reserved(state,p.id,lab);
   if(available>p.minimum)continue;
   const date=p.lowSince?.[lab]??null;
   list.push({id:['low',p.id,lab,date].join('/'),kind:'low',title:available===0?'Sem estoque disponível':'Estoque no mínimo ou abaixo',
    detail:state.labs[lab]+' · '+p.code+' — '+p.name+' · Disponível '+available+' · Mínimo '+p.minimum,date,lab,code:p.code});
  }
 }
 return list.sort((a,b)=>(b.date??'').localeCompare(a.date??''));
}
