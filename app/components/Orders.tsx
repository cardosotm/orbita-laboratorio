import Materials from './Materials';
import {consumption} from '../../lib/materials.mjs';
import {useState} from 'react';
import {FileText,ChevronRight,Users} from 'lucide-react';
import {nextNumber} from '../../lib/orders.mjs';

type Person={id:string;name:string;lab:number;active:boolean};
type Order={id:string;number:string;sequence?:number;lab:number;store:number;created:string;client:string;responsible:string;status:string;history:{materials?:{id:string;label:string;eye:string;quantity:number}[];responsible?:string;date:string;actor:string;text:string;note:string}[]};
export default function Orders({s,user,lab,view,modal,save,busy,date,error,close}:any){
 const [query,search]=useState('');
 const [status,filter]=useState('');
 const staff:Person[]=s.staff??[];
 const orders:Order[]=s.orders??[];
 const rows=orders.filter(o=>(lab<0||o.lab===lab)&&(!status||o.status===status)&&
  [o.number,o.client,o.responsible,s.labs[o.store]].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
 const order=orders.find(o=>o.id===modal?.id);
 const manage=user.role!=='operator';
 return <>
 <section className="panel">
  <div className="sectionhead"><h2>Ordens de serviço <span className="total">{rows.length}</span></h2>
   {manage&&<button className="secondary" onClick={()=>view('staff')}><Users size={16}/> Funcionários</button>}</div>
  <div className="toolbar os-search"><input aria-label="Buscar OS" placeholder="Número, cliente, loja ou responsável" value={query} onChange={e=>search(e.target.value)}/>
   <select aria-label="Situação" value={status} onChange={e=>filter(e.target.value)}><option value="">Todas as situações</option>{['Aberta','Em produção','Concluída','Cancelada'].map(x=><option key={x}>{x}</option>)}</select>
  </div>
  {rows.length?<div className="tablewrap"><table><thead><tr><th>OS / abertura</th><th>Laboratório</th><th>Cliente / loja</th><th>Produção</th><th>Situação</th><th/></tr></thead>
   <tbody>{rows.map(o=><tr key={o.id}><td><b>{o.number}</b><small>{date(o.created)}</small></td><td>{s.labs[o.lab]}</td><td>{o.client||'—'}<small>{s.labs[o.store]}</small></td><td>{o.responsible}</td><td><span className={'badge '+(o.status==='Concluída'?'green':o.status==='Cancelada'?'orange':'blue')}>{o.status}</span></td>
    <td><button className="textbutton" onClick={()=>view(o.id)}>Detalhes <ChevronRight size={15}/></button></td></tr>)}</tbody></table></div>:
   <div className="empty"><FileText/><h3>Nenhuma OS nesta lista</h3><p>{query||status?'Ajuste os filtros.':'Clique em Nova OS para registrar um pedido.'}</p></div>}
 </section>
 {modal&&<OrderDialog key={modal.id??'new'} {...{s,lab,staff,orders,order,user,manage,save,busy,error,date,close}} team={modal.id==='staff'} labs={s.labs}/>}
 </>;
}
function OrderDialog({s,lab,staff,orders,order:o,user,manage,save,busy,error,date,close,team,labs}:any){
 const [unit,setUnit]=useState(lab<0?0:lab);
 const [manual,setManual]=useState(false);
 const [cancel,setCancel]=useState(false);
 const people=staff.filter((p:Person)=>p.lab===unit);
 const [mode,setMode]=useState('');
 const summary=o?consumption(o):null;
 const done=o&&['Concluída','Cancelada'].includes(o.status);
 function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();
  const f=Object.fromEntries(new FormData(e.currentTarget));
  if(team)return save({type:'staff',lab:unit,name:f.name});
  if(o)return save({type:'orderStatus',order:o.id,status:cancel?'Cancelada':o.status==='Aberta'?'Em produção':'Concluída',note:f.note});
  return save({type:'newOrder',lab:unit,store:Number(f.store),employee:f.employee||undefined,number:manual?f.number:undefined,client:f.client,note:f.note});
 }
 return <div className="overlay"><section className="modal count-dialog" role="dialog" aria-modal="true" aria-label="Ordens de serviço">
  <div className="modalhead"><div><p className="eyebrow">{o?labs[o.lab]+' · '+o.status:'PRODUÇÃO'}</p>
   <h2>{team?'Funcionários':o?'OS '+o.number:'Nova ordem de serviço'}</h2></div><button className="secondary" disabled={busy} onClick={close}>Fechar</button></div>
  {mode?<><Materials {...{s,user,busy,save,date}} order={o} back={{mode,close:()=>setMode('')}}/>{error&&<div role="alert" className="error">{error}</div>}</>:<form onSubmit={submit}>
   {!o&&<label>Laboratório de produção<select disabled={user.role!=='admin'} value={unit} onChange={e=>setUnit(Number(e.target.value))}>
    {labs.map((name:string,i:number)=>(user.role==='admin'||user.lab===i)&&<option key={i} value={i}>{name}</option>)}</select></label>}
   {team?<><p>Cadastre quem usa um login compartilhado. O cadastro não cria uma senha de acesso.</p>
    <label>Nome do funcionário<input required name="name" maxLength={60}/></label><button disabled={busy}>Cadastrar funcionário</button>
    {people.map((p:Person)=><div className="count-line" key={p.id}><b>{p.name}<small>{p.active?'Ativo':'Inativo'}</small></b>
     <button type="button" disabled={busy} className="secondary" onClick={()=>save({type:'toggleStaff',lab:unit,employee:p.id})}>{p.active?'Inativar':'Reativar'}</button></div>)}</>:!o?<>

    <div className="formgrid"><label>Numeração<select value={manual?'manual':'auto'} onChange={e=>setManual(e.target.value==='manual')}><option value="auto">Automática</option><option value="manual">Manual</option></select></label>
     {manual?<label>Número da OS<input name="number" required maxLength={60}/></label>:<label>Próximo número<input readOnly value={nextNumber(orders,unit).number}/></label>}</div>
    <label>Loja própria solicitante<select key={'store'+unit} name="store" defaultValue={unit}>{labs.map((name:string,i:number)=><option key={i} value={i}>{name}</option>)}</select></label>
    <label>Responsável pela produção<select name="employee" key={'person'+unit}>
     <option value="">Meu login · {user.name} ({user.username})</option>
     {people.filter((p:Person)=>p.active).map((p:Person)=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    <small>Em um login compartilhado, selecione o funcionário que vai executar o serviço.</small>
    <label>Cliente (opcional)<input name="client" maxLength={100}/></label>
    <label>Observações (opcional)<textarea name="note" maxLength={250}/></label>
    <button disabled={busy}>Abrir OS</button>
   </>:<>
    <div className="formgrid"><div><small>Loja solicitante</small>{labs[o.store]}</div><div><small>Responsável pela produção</small>{o.responsible}</div>
    <div><small>Cliente</small>{o.client||'Não informado'}</div><div><small>Numeração</small>{o.sequence?'Automática':'Manual'}</div></div>
    {summary&&<section className="os-materials">
     <h3>Materiais da OS</h3>
     <div className="notebox">Retirado {summary.taken} · Devolvido {summary.returned} · <b>Consumo líquido {summary.net}</b>
      {summary.rows.map(row=><small key={row.id}>{row.label} · {row.eye} · {row.remaining} de {row.quantity} em uso</small>)}
     </div>
     {o.status==='Em produção'&&!cancel&&<div className="actions">
      <button type="button" onClick={()=>setMode('consume')}>Registrar consumo</button>
      {summary.net>0&&<button type="button" className="secondary" onClick={()=>setMode('return')}>Devolver material</button>}
     </div>}
     {manage&&summary.net>0&&!done&&<small>Cancelamento bloqueado enquanto houver consumo. Devolva peças não utilizadas antes de concluir.</small>}
    </section>}
    <h3>Histórico da OS</h3>
    <div>{o.history.map((h:Order['history'][number],i:number)=><div key={i} className="notebox"><b>{h.text}</b><small>Registrado por {h.actor} · {date(h.date)}</small>
     {h.materials&&<><small>Responsável · {h.responsible}</small>{h.materials.map(i=><p key={i.id}>{i.label} · {i.eye} × {i.quantity}</p>)}</>}{h.note&&<p>{h.note}</p>}</div>)}</div>
    {!done&&<><label>{cancel?'Motivo do cancelamento':'Observação (opcional)'}<textarea name="note" key={String(cancel)} required={cancel} maxLength={250}/></label>
     <div className="modalfooter">{manage&&!summary?.net&&<button className="secondary" type="button" onClick={()=>setCancel(!cancel)}>{cancel?'Voltar':'Cancelar OS'}</button>}
      <button disabled={busy}>{cancel?'Confirmar cancelamento':o.status==='Aberta'?'Iniciar produção':'Concluir OS'}</button></div></>}
   </>}
   {error&&<div className="error" role="alert">{error}</div>}
  </form>}
 </section></div>;
}
