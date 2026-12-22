import {counting} from './counts.mjs';
export const roles = {admin:'Administrador',manager:'Responsável',operator:'Operador'};
export function allowed(user, action, state) {
 if(!user || !user.active) return false;
 if(user.role==='admin') return true;
 if(!['manager','operator'].includes(user.role)||![0,1].includes(user.lab)) return false;
 switch(action.type){
  case 'staff':case 'toggleStaff':return user.role==='manager'&&user.lab===action.lab;
  case 'newOrder':return user.lab===action.lab;
  case 'consume':case 'returnMaterial':case 'orderStatus':return (action.status!=='Cancelada'||user.role==='manager')&&state.orders?.some(o=>o.id===action.order&&o.lab===user.lab)===true;
  case 'startCount':return action.lab===user.lab&&user.role==='manager'&&action.blind===true;
  case 'saveCount':case 'finishCount':return (action.type==='saveCount'||user.role==='manager')&&state.counts?.some(c=>c.id===action.count&&c.lab===user.lab)===true;
  case 'request':return action.lab===user.lab;
  case 'approveRequest': case 'rejectRequest': case 'cancelRequest': {
   const r=state.requests?.find(x=>x.id===action.request);
   if(!r)return false;
   if(action.type==='cancelRequest')return r.lab===user.lab&&(user.role==='manager'||r.authorId===user.id);
   return user.role==='manager'&&r.supplier===user.lab;
  }
  case 'resolve': case 'settle': {
   const t=state.transfers.find(x=>x.id===action.transfer);
   if(!t||t.status!=='Com divergência')return false;
   if(action.type==='resolve'){
    if(user.role!=='manager')return false;
    if(action.resolution==='correction')return t.to===user.lab;
    return t.from===user.lab&&['forgot','return','resend','reportLoss'].includes(action.resolution);
   }
   const issue=t.issues?.find(x=>x.id===action.issue&&!x.resolution);
   if(issue?.reason==='resend')return t.to===user.lab&&action.resolution==='arrived';
   return issue?.reason==='return'&&user.role==='manager'&&t.from===user.lab&&action.resolution==='return';
  }
  case 'movement': return user.role==='manager' && action.lab===user.lab;
  case 'transfer': return action.from===user.lab;
  case 'pickup': case 'cancel': return state.transfers.some(t=>t.id===action.transfer&&t.from===user.lab);
  case 'receive': return state.transfers.some(t=>t.id===action.transfer&&t.to===user.lab);
  default:return false;
 }
}
export function visibleState(state,user){
 if(user.role==='admin') return state;
 const l=user.lab;
 if(!user.active||!['operator','manager'].includes(user.role)||![0,1].includes(l))throw Error('Unidade inválida.');
 const own=v=>v?.map((x,i)=>i===l?x:null);
 const transfers=state.transfers.filter(t=>t.from===l||
  (t.to===l&&!['Separada','Cancelada'].includes(t.status)));
 const privateIds=new Set(state.transfers.filter(t=>t.from!==l&&['Separada','Cancelada'].includes(t.status)).map(t=>t.id));
 return {
  orders:state.orders?.filter(o=>o.lab===l),staff:state.staff?.filter(x=>x.lab===l),
  counts:state.counts?.filter(c=>c.lab===l).map(c=>c.blind&&counting(c)?{...c,lines:c.lines.map(({expected,...line})=>line),history:c.history.map(({values,...event})=>event)}:c),
  labs:state.labs,managers:own(state.managers),places:state.places?.filter(x=>x.lab===l),
  products:state.products.map(({id,name,code,category,details,unit,minimum,stock,locations,lowSince})=>
   ({id,name,code,category,details,unit,minimum,stock:own(stock),lowSince:own(lowSince),locations:own(locations)})),
  transfers,requests:state.requests?.filter(r=>r.lab===l||r.supplier===l),
  events:state.events.filter(e=>e.labs?.includes(l)&&!privateIds.has(e.transferId??e.id)).map(e=>e.changes?{...e,changes:e.changes.filter(c=>c.lab===l)}:e)
 };
}
export function actionLabs(action,state){
 if(action.order)return [state.orders.find(o=>o.id===action.order).lab];
 if(['staff','toggleStaff','newOrder'].includes(action.type))return [action.lab];
 if(action.count)return [state.counts.find(c=>c.id===action.count).lab];
 if(action.type==='startCount')return [action.lab];
 if(['lab','place','assign','movement'].includes(action.type)) return [action.lab];
 if(action.type==='transfer') return [action.from];
 const transfer=state.transfers.find(t=>t.id===action.transfer);
 if(transfer&&action.type==='cancel')return [transfer.from];
 if(transfer) return [transfer.from,transfer.to];
 return [0,1];
}
