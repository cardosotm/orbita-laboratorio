import {useState} from 'react';
import {ListChecks,ChevronRight} from 'lucide-react';
import {counting,ref} from '../../lib/counts.mjs';

type Line={product:string;label:string;expected?:number;value:number|null;actor?:string;date?:string};
type Entry={text:string;actor:string;date:string;note?:string;values?:{product:string;value:number}[]};
type Count={id:string;number:number;lab:number;actor:string;created:string;scope:string;category?:string;status:string;blind:boolean;lines:Line[];history:Entry[]};
export default function Counts(props:any){
 const {s,lab,modal,view,date}=props;
 const rows:Count[]=(s.counts??[]).filter((c:Count)=>lab<0||c.lab===lab);
 return <section className="panel">
  <div className="sectionhead"><h2>Inventários <span className="total">{rows.length}</span></h2></div>
  {rows.length?<div className="tablewrap"><table><thead><tr><th>Inventário</th><th>Unidade</th><th>Iniciado por</th><th>Contados</th><th>Situação</th><th/></tr></thead>
   <tbody>{rows.map(c=><tr key={c.id}><td><b>{ref(c.number)}</b><small>{date(c.created)}</small></td>
    <td>{s.labs[c.lab]}<small>{c.scope} · {c.blind?'Cega':'Aberta'}</small></td><td>{c.actor}</td>
    <td>{c.lines.filter(l=>l.value!==null).length} de {c.lines.length}</td>
    <td><span className={'badge '+(counting(c)?'blue':c.status==='Em análise'?'orange':'green')}>{c.status}</span></td>
    <td><button className="textbutton" onClick={()=>view(c.id)}>{counting(c)?'Contar':'Detalhes'}<ChevronRight size={15}/></button></td>
   </tr>)}</tbody></table></div>:<div className="empty"><ListChecks/><h3>Nenhum inventário nesta unidade</h3><p>O responsável ou administrador pode iniciar a contagem.</p></div>}
  {modal&&<Dialog key={modal.id??'new'} {...props} c={rows.find(c=>c.id===modal.id)}/>}
 </section>;
}
function Dialog({s,user,lab,c,save,busy,date,error,close}:any){
 const [scope,setScope]=useState('Geral');
 const [decision,decide]=useState('');
 const [draft,setDraft]=useState<Record<string,string>>({});
 const admin=user.role==='admin';
 const lines:Line[]=c?.lines??[];
 const active=c&&counting(c);
 const blind=active&&c.blind;
 const changes=lines.filter(l=>draft[l.product]!==undefined&&draft[l.product]!==String(l.value??''));
 const complete=lines.every(l=>l.value!==null);
 const categories=Array.from(new Set<string>(s.products.map((p:any)=>p.category)));
 const names=new Map(lines.map(l=>[l.product,l.label]));
 const diff=lines.filter(l=>l.value!==l.expected).length;
 const review=admin&&c?.status==='Em análise';
 function submit(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();
  const data=new FormData(e.currentTarget);
  if(!c)return save({type:'startCount',lab:Number(data.get('lab')),scope,blind:data.get('mode')!=='open',category:data.get('category')??undefined,products:data.getAll('product')});
  if(decision)return save({type:'reviewCount',count:c.id,decision,note:data.get('note')});
  if(active&&changes.length)return save({type:'saveCount',count:c.id,values:changes.map(l=>({product:l.product,value:Number(draft[l.product])}))});
 }
 return <div className="overlay"><section className="modal count-dialog" role="dialog" aria-modal="true" aria-label="Inventário">
  <div className="modalhead"><div><p className="eyebrow">{c?ref(c.number)+' · '+c.status:'CONTAGEM FÍSICA'}</p>
  <h2>{c?s.labs[c.lab]:'Novo inventário'}</h2></div><button className="secondary" disabled={busy} onClick={()=>{if(!changes.length||window.confirm('Descartar as quantidades ainda não salvas?'))close()}}>Fechar</button></div>
  <form onSubmit={submit}>
  {!c?<><div className="formgrid"><label>Laboratório<select name="lab" defaultValue={lab<0?0:lab}>{s.labs.map((l:string,k:number)=>(admin||user.lab===k)&&<option key={k} value={k}>{l}</option>)}</select></label>
  <label>Tipo<select value={scope} onChange={e=>setScope(e.target.value)}><option>Geral</option><option>Parcial</option><option>Categoria</option></select></label></div>
  {scope==='Categoria'&&<label>Categoria<select required name="category">{categories.map(n=><option key={n}>{n}</option>)}</select></label>}
  {scope==='Parcial'&&<fieldset><legend>Produtos para conferir</legend>{s.products.map((p:any)=><label key={p.id}><input type="checkbox" name="product" value={p.id}/>{p.code} — {p.name}</label>)}</fieldset>}
  {admin?<label>Modo de contagem<select name="mode"><option value="blind">Cega · ocultar saldo esperado</option><option value="open">Aberta · mostrar saldo esperado</option></select></label>:<p>Contagem cega · saldo oculto durante a conferência.</p>}
  <div className="notebox">Os produtos selecionados ficarão bloqueados nesta unidade até o encerramento. Conclua as transferências em aberto antes de começar.</div>
  <button disabled={busy||!s.products.length}>Iniciar inventário</button></>:<>
  <p>{c.category??c.scope} · Contagem {c.blind?'cega':'aberta'} · {lines.filter(l=>l.value!==null).length} de {lines.length} salvos</p>
  {active?<div className="notebox">Informe zero quando não houver peças. Deixe em branco o que ainda falta contar. Salve antes de sair ou finalizar.</div>:c.status!=='Cancelado'&&<p>{diff} produto(s) com diferença</p>}
  {lines.map(l=><div className="count-line" key={l.product}>
   <div><b>{l.label}</b>{!blind&&<small>Sistema {l.expected} {l.value!==null&&!active&&<> · Físico {l.value} · Diferença <b className={l.value!==l.expected?'orange':''}>{l.value>l.expected!?'＋':''}{l.value-l.expected!}</b></>}</small>}
   {l.actor&&<small>{l.actor} · {date(l.date)}</small>}</div>
   {active&&<label>Contagem<input type="number" min="0" step="1" required={l.value!==null} value={draft[l.product]??l.value??''} onChange={e=>setDraft({...draft,[l.product]:e.target.value})}/></label>}
  </div>)}
  <details><summary>Histórico do inventário</summary>{c.history.map((h:Entry,k:number)=><div key={k} className="notebox">{h.text} · {h.actor} · {date(h.date)}
  {h.note&&<p>{h.note}</p>}{!blind&&h.values?.map(v=><small key={v.product}>{names.get(v.product)} · {v.value}</small>)}</div>)}</details>
  {active&&<div className="modalfooter"><button disabled={busy||!changes.length||!!decision}>Salvar contagem</button>
  {user.role!=='operator'&&<button className="secondary" type="button" disabled={busy||!!changes.length||!complete||!!decision} onClick={()=>{if(window.confirm('Finalizar a contagem salva e conferir as diferenças?'))save({type:'finishCount',count:c.id})}}>Finalizar contagem</button>}</div>}
  {(review||admin&&active)&&<><label>Decisão administrativa<select value={decision} onChange={e=>decide(e.target.value)} disabled={!!changes.length}><option value="">Selecione</option>
  {active?<option value="cancel">Cancelar inventário</option>:<><option value="recount">Solicitar recontagem</option><option value="reject">Rejeitar ajustes</option><option value="approve">Aprovar todos os ajustes</option></>}</select></label>
  {decision&&<><label>Justificativa<textarea required name="note" maxLength={250}/></label>
  <p>{decision==='approve'?'O saldo da unidade será atualizado para as quantidades físicas acima.':decision==='recount'?'A contagem atual ficará no histórico. Todos os itens serão recontados.':'O inventário será encerrado sem alterar os saldos.'}</p>
  <button disabled={busy}>{decision==='approve'?'Confirmar alteração do estoque':'Confirmar decisão'}</button></>}</>}
  </>}
  {error&&<div className="error" role="alert">{error}</div>}
  </form></section></div>;
}
