import {useState} from 'react';
import {ChevronRight,ClipboardList,Trash2} from 'lucide-react';
import {allowed} from '../../lib/permissions.mjs';
import {reserved} from '../../lib/inventory.mjs';

const code=(n:number)=>'SOL-'+String(n).padStart(4,'0');
const waiting='Aguardando aprovação';
export default function Requests(props:any){
 const {s,user,view,modal,date}=props;
 const [filter,setFilter]=useState(props.initialFilter||'Todas');
 const requests=s.requests??[];
 const rows=requests.filter((r:any)=>filter==='Todas'||(filter==='Pendentes'?r.status===waiting:r.status===filter));
 const current=requests.find((r:any)=>r.id===modal?.id);
 return <section className="panel">
  <div className="sectionhead"><h2>Solicitações <span className="total">{rows.length}</span></h2>
   <select aria-label="Filtrar por situação" style={{width:'auto'}} value={filter} onChange={e=>setFilter(e.target.value)}>
    {['Todas','Pendentes','Aprovada','Aprovada parcialmente','Recusada','Cancelada','Atendida'].map(x=><option key={x}>{x}</option>)}
   </select>
  </div>
  {rows.length?<div className="tablewrap"><table><thead><tr><th>Solicitação</th><th>Solicitante</th><th>Prioridade</th><th>Situação</th><th/></tr></thead>
   <tbody>{rows.map((r:any)=><tr key={r.id}>
    <td><b>{code(r.number)}</b><small>{date(r.created)}</small></td>
    <td>{s.labs[r.lab]}<small>Solicitada a {s.labs[r.supplier]}</small></td>
    <td className={r.priority==='Normal'?'':'orange'}>{r.priority}</td>
    <td><span className={'badge '+(r.status===waiting?'orange':r.status.startsWith('Aprovada')||r.status==='Atendida'?'green':'blue')}>{r.status}</span></td>
    <td><button className="textbutton" onClick={()=>view(r.id)}>{r.status===waiting&&allowed(user,{type:'approveRequest',request:r.id},s)?'Analisar':'Detalhes'}<ChevronRight size={15}/></button></td>
   </tr>)}</tbody></table></div>:<div className="empty"><ClipboardList/><h3>Nenhuma solicitação nesta lista</h3><p>Use Nova solicitação para pedir produtos ao outro laboratório.</p></div>}
  {modal&&<RequestDialog key={modal.id??'new'} {...props} r={current}/>}
 </section>;
}
function RequestDialog({s,user,lab,r,save,busy,date,error,close,transfer}:any){
 const [target,setTarget]=useState(user.lab??(lab<0?0:lab));
 const [lines,setLines]=useState([{product:'',quantity:'1'}]);
 const [mode,setMode]=useState('approveRequest');
 const [amounts,setAmounts]=useState<string[]>(()=>r?.items.map((i:any)=>String(i.quantity))??[]);
 const can=(type:string)=>r?.status===waiting&&allowed(user,{type,request:r.id},s);
 const review=can('approveRequest');
 const cancel=can('cancelRequest');
 const action=review?mode:'cancelRequest';
 const linked=r&&s.transfers.find((t:any)=>t.id===r.transfer);
 const partial=review&&amounts.some((v,k)=>Number(v)<r.items[k].quantity);
 function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();
  const data=new FormData(e.currentTarget);
  const note=String(data.get('note')??'').trim();
  if(!r)return save({type:'request',lab:target,priority:data.get('priority'),note,items:lines.map(i=>({...i,quantity:Number(i.quantity)}))});
  if(review||cancel)return save({type:action,request:r.id,note,quantities:amounts.map(Number)});
 }
 return <div className="overlay"><section className="modal request-dialog" role="dialog" aria-modal="true" aria-label="Solicitação de produtos">
  <div className="modalhead"><div><p className="eyebrow">{r?code(r.number)+' · '+r.status:'SOLICITAÇÕES'}</p><h2>{r?s.labs[r.lab]+' solicita a '+s.labs[r.supplier]:'Nova solicitação'}</h2></div><button className="secondary" disabled={busy} onClick={close}>Fechar</button></div>
  <form onSubmit={submit}>
   {!r?<><div className="formgrid">
    <label>Quem precisa dos produtos<select disabled={user.role!=='admin'} value={target} onChange={e=>setTarget(Number(e.target.value))}>{s.labs.map((l:string,k:number)=><option key={k} value={k}>{l}</option>)}</select></label>
    <label>Prioridade<select name="priority"><option>Normal</option><option>Urgente</option><option>Muito urgente</option></select></label>
   </div>
   <div className="notebox">O pedido será enviado a <b>{s.labs[1-target]}</b>. A reserva só ocorre após aprovação.</div>
   {lines.map((line,k)=><div key={k} className="request-line">
    <label>Produto<select required value={line.product} onChange={e=>setLines(lines.map((x,j)=>j===k?{...x,product:e.target.value}:x))}><option value="">Selecione</option>{s.products.map((p:any)=><option key={p.id} value={p.id} disabled={lines.some((x,j)=>j!==k&&x.product===p.id)}>{p.code} — {p.name}</option>)}</select></label>
    <label>Quantidade<input required type="number" min="1" max="1000000" value={line.quantity} onChange={e=>setLines(lines.map((x,j)=>j===k?{...x,quantity:e.target.value}:x))}/></label>
    <button className="secondary" type="button" aria-label="Remover produto" disabled={lines.length===1} onClick={()=>setLines(lines.filter((_,j)=>j!==k))}><Trash2 size={15}/></button>
   </div>)}
   <button className="textbutton" type="button" disabled={lines.length>=Math.min(100,s.products.length)} onClick={()=>setLines([...lines,{product:'',quantity:'1'}])}>+ Adicionar produto</button>
   <label>Observação opcional<textarea name="note" maxLength={250}/></label>
   </>:<>
    <p>{r.priority} · {r.actor} · {date(r.created)}</p>{r.note&&<div className="notebox">{r.note}</div>}
    {review&&<label>Decisão<select value={mode} onChange={e=>setMode(e.target.value)}><option value="approveRequest">Aprovar quantidades</option><option value="rejectRequest">Recusar pedido</option>{cancel&&<option value="cancelRequest">Cancelar pedido</option>}</select></label>}
    {r.items.map((i:any,k:number)=>{
     const p=s.products.find((x:any)=>x.id===i.product);
     const approve=review&&mode==='approveRequest';
     const stock=approve?p.stock[r.supplier]-reserved(s,p.id,r.supplier):0;
     return <div key={i.product} className="notebox"><b>{p.code} — {p.name}</b>
      <small>Solicitado {i.quantity}{r.approved&&' · Aprovado '+r.approved[k]}{r.received&&' · Recebido '+r.received[k]}</small>
      {approve&&<label>Quantidade a aprovar · Disponível em {s.labs[r.supplier]} — {stock}
       <input type="number" required min="0" max={Math.min(i.quantity,stock)} value={amounts[k]} onChange={e=>setAmounts(amounts.map((v,j)=>j===k?e.target.value:v))}/></label>}
     </div>;
    })}
    {r.decision&&<div className="notebox">{r.decision.status} · {r.decision.actor} · {date(r.decision.date)}<p>{r.decision.note}</p></div>}
    {r.finished&&<p>{r.status} · {r.finished.actor} · {date(r.finished.date)} · {r.finished.note}</p>}
    {linked?<button type="button" className="secondary" onClick={()=>transfer(linked)}>Ver TR-{String(linked.number).padStart(4,'0')} · {linked.status}</button>:r.status.startsWith('Aprovada')&&<p>Aguardando retirada na origem.</p>}
    {(review||cancel)&&<>{action==='approveRequest'&&<p>{partial?'A aprovação parcial encerra o pedido das quantidades restantes.':'A aprovação cria uma transferência e reserva as peças.'}</p>}
     <label>{action==='approveRequest'?'Observação opcional':'Motivo obrigatório'}<textarea name="note" required={action!=='approveRequest'} maxLength={250}/></label></>}
   </>}
   {error&&<div role="alert" className="error">{error}</div>}
   {(!r||review||cancel)&&<div className="modalfooter"><button disabled={busy||(!r&&!s.products.length)}>{!r?'Enviar solicitação':action==='cancelRequest'?'Cancelar solicitação':action==='rejectRequest'?'Recusar solicitação':partial?'Aprovar parcialmente':'Aprovar e gerar transferência'}</button></div>}
  </form>
 </section></div>;
}
