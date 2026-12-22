import {reserved} from './inventory.mjs';
const calendar=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'});
export const day=value=>calendar.format(new Date(value));
export function startDay(end,days){
 const d=new Date(end+'T00:00:00Z');
 d.setUTCDate(d.getUTCDate()-days+1);
 return d.toISOString().slice(0,10);
}
export function matches(p,l,filter,held){
 const free=p.stock[l]-held;
 switch(filter){
  case 'Saldo físico':return p.stock[l]>0;
  case 'Disponíveis':return free>0;
  case 'Reservadas':return held>0;
  case 'Estoque baixo':return free<=p.minimum;
  default:return true;
 }
}
export function balances(s,lab){
 return (lab<0?[0,1]:[lab]).map(l=>{
  let total=0,held=0;
  const low=[];
  for(const p of s.products){
   const quantity=reserved(s,p.id,l);
   total+=p.stock[l];
   held+=quantity;
   if(matches(p,l,'Estoque baixo',quantity))low.push(p.id);
  }
  return {l,name:s.labs[l],total,held,free:total-held,low};
 });
}
export function report(s,lab,start,end){
 const series=new Map(),ranking=new Map(),months=new Map();
 let incoming=0,outgoing=0,omitted=0;
 const inRange=d=>d>=start&&d<=end;
 const record=(d,changes)=>{
  if(!inRange(d))return;
  const counts=new Map();
  for(const {product,lab:l,delta} of changes){
   if(lab!==-1&&lab!==l)continue;
   const key=start.slice(0,7)===end.slice(0,7)||Date.parse(end)-Date.parse(start)<31*86400000?d:d.slice(0,7);
   const row=series.get(key)??{in:0,out:0};
   if(delta>0){row.in+=delta;incoming+=delta;}
   else{row.out-=delta;outgoing-=delta;}
   series.set(key,row);
   const pair=counts.get(product)??[0,0];
   pair[delta>0?0:1]+=Math.abs(delta);
   counts.set(product,pair);
  }
  for(const [id,pair] of counts)ranking.set(id,(ranking.get(id)??0)+Math.max(...pair));
 };
 const tracked=new Set();
 for(const e of s.events){
  const d=day(e.date);
  if(e.changes){
   record(d,e.changes);
   if(e.transferId)tracked.add(e.transferId+'|'+e.date);
   continue;
  }
  // Older manual entries only stored the rendered description.
  const m=/^(Entrada|Saída) de (\d+) /.exec(e.description);
  if(!m||!inRange(d))continue;
  const l=e.labs?.[0];
  if(lab!==-1&&lab!==l)continue;
  const products=s.products.filter(p=>e.description.startsWith(m[0]+p.unit+' de '+p.name+' em '+s.labs[l]+':'));
  if(products.length!==1){omitted++;continue;}
  record(d,[{product:products[0].id,lab:l,delta:Number(m[2])*(m[1]==='Entrada'?1:-1)}]);
 }
 for(const t of s.transfers){
  if(lab!==-1&&lab!==t.from&&lab!==t.to)continue;
  if(t.status==='Concluída'){
   const d=day(t.notes.at(-1)?.date??t.created);
   if(inRange(d))months.set(d.slice(0,7),(months.get(d.slice(0,7))??0)+1);
  }
  for(const n of t.notes){
   if(tracked.has(t.id+'|'+n.date)||!n.text.startsWith('Conferência · '))continue;
   const d=day(n.date);
   if(!inRange(d))continue;
   for(const item of t.items){
    const p=s.products.find(x=>x.id===item.product);
    const segment=p&&n.text.split(' · '+p.code+' — '+p.name+' · aceitas ')[1];
    const m=segment&&/^(\d+),/.exec(segment);
    if(!m){omitted++;continue;}
    if(Number(m[1]))record(d,[{product:p.id,lab:t.from,delta:-Number(m[1])},{product:p.id,lab:t.to,delta:Number(m[1])}]);
   }
  }
 }
 return {incoming,outgoing,omitted,series:[...series].sort(),months:[...months].sort(),ranking:[...ranking].sort((a,b)=>b[1]-a[1]).slice(0,5)};
}
