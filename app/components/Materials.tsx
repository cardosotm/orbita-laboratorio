import {useState} from 'react';
import {reserved} from '../../lib/inventory.mjs';
import {consumption} from '../../lib/materials.mjs';

type Item={product:string;quantity:string;eye:string};
type Product={id:string;code:string;name:string;stock:number[]};
type Person={id:string;name:string;active:boolean;lab:number};
export default function Materials({s,order,user,busy,save,back,date}:any){
 const [items,setItems]=useState<Item[]>([{product:'',quantity:'1',eye:''}]);
 const [line,select]=useState('');
 const rows=consumption(order).rows.filter(r=>r.remaining>0);
 const row=rows.find(r=>r.id===line);
 const people:Person[]=(s.staff??[]).filter((p:Person)=>p.lab===order.lab&&p.active);
 const products:Product[]=s.products;
 const change=(index:number,data:Partial<Item>)=>setItems(items.map((i,k)=>k===index?{...i,...data}:i));
 const available=(p:Product)=>p.stock[order.lab]-reserved(s,p.id,order.lab);
 const totals=new Map<string,number>();
 for(const i of items)totals.set(i.product,(totals.get(i.product)??0)+Number(i.quantity));
 const exceeded=products.some(p=>(totals.get(p.id)??0)>available(p));
 const refund=back.mode==='return';
 function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();
  const data=Object.fromEntries(new FormData(e.currentTarget));
  if(refund)return save({type:'returnMaterial',order:order.id,line,quantity:Number(data.amount),note:data.note});
  if(!exceeded)save({type:'consume',order:order.id,employee:data.employee||undefined,note:data.note,items:items.map(i=>({...i,quantity:Number(i.quantity)}))});
 }
 return <form onSubmit={submit}>
 <h3>{refund?'Devolver material não utilizado':'Registrar consumo'} · {s.labs[order.lab]}</h3>
 {refund?<><label>Retirada original<select required value={line} onChange={e=>select(e.target.value)}>
  <option value="">Selecione a retirada</option>
  {rows.map((r,i)=><option key={r.id} value={r.id}>{i+1}. {r.label} · {r.eye} · {date(r.date)} · {r.responsible} · Restam {r.remaining}</option>)}
 </select></label>
 <label>Quantidade a devolver{row&&' · Máximo '+row.remaining}<input key={line} name="amount" type="number" min={1} max={row?.remaining} required defaultValue={1}/></label>
 <label>Justificativa obrigatória<textarea name="note" maxLength={250} required/></label>
 <p>Confirme somente peças não utilizadas que retornaram ao estoque desta unidade.</p></>:<>
 <label>Responsável pelo consumo<select name="employee" defaultValue={people.some(p=>p.id===order.employee)?order.employee:''}>
 <option value="">Meu login · {user.name} ({user.username})</option>{people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
 </select></label>
 {items.map((i,k)=>{
  const p=products.find(x=>x.id===i.product);
  return <div key={k} className="material-line">
   <label>Produto {k+1}<select required value={i.product} onChange={e=>change(k,{product:e.target.value})}><option value="">Selecione</option>
   {products.map(x=><option key={x.id} value={x.id} disabled={available(x)<1}>{x.code} — {x.name} · {available(x)} disponíveis</option>)}</select></label>
   <div className="formgrid"><label>Olho<select required value={i.eye} onChange={e=>change(k,{eye:e.target.value})}>
   <option value="">Selecione</option><option value="OD">OD · Direito</option><option value="OE">OE · Esquerdo</option><option>Não aplicável</option></select></label>
   <label>Quantidade<input required type="number" min={1} max={Math.min(1000000,p?available(p):1000000)} value={i.quantity} onChange={e=>change(k,{quantity:e.target.value})}/></label></div>
   {p&&<small className={(totals.get(p.id)??0)>available(p)?'orange':''}>Total de {p.code} nesta retirada · {totals.get(p.id)} de {available(p)} disponíveis</small>}
   {items.length>1&&<button className="textbutton" type="button" onClick={()=>setItems(items.filter((_,j)=>k!==j))}>Remover linha</button>}
  </div>;
 })}
 <button type="button" className="secondary" disabled={items.length>=100} onClick={()=>setItems([...items,{product:'',quantity:'1',eye:''}])}>+ Adicionar produto</button>
 <label>Observação opcional<textarea name="note" maxLength={250}/></label>
 {exceeded?<p role="alert" className="error">A soma das linhas excede o saldo disponível.</p>:<p>A confirmação descontará {items.reduce((n,i)=>n+Number(i.quantity),0)} unidade(s) do estoque de {s.labs[order.lab]}.</p>}
 </>}
 <div className="modalfooter"><button className="secondary" type="button" disabled={busy} onClick={back.close}>Voltar</button>
 <button disabled={busy||(!refund&&exceeded)}>{refund?'Confirmar devolução':'Confirmar retirada'}</button></div>
 </form>;
}
