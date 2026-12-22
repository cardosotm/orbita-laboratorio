'use client';
import {useEffect,useState,useRef} from 'react';
import {LayoutDashboard,Boxes,ArrowLeftRight,History,Building2,Plus,ArrowUpRight,ArrowDownLeft,Search,X,Check,ChevronRight,Package,Download,RefreshCw,AlertTriangle,LogOut,Orbit} from 'lucide-react';
import Labs from './components/Labs';
import {placeName} from '../lib/inventory.mjs';
import Notifications from './components/Notifications';
import Orders from './components/Orders';
import {FileText} from 'lucide-react';
import Counts from './components/Counts';
import {ListChecks} from 'lucide-react';
import Dashboard from './components/Dashboard';
import {matches} from '../lib/dashboard.mjs';
import Requests from './components/Requests';
import {ClipboardList} from 'lucide-react';
import ActivityHistory from './components/ActivityHistory';
import Review from './components/Review';
import {closed} from '../lib/transfers.mjs';
import AuthGate, {type SessionUser} from './components/AuthGate';
import UsersPanel, {PasswordPanel} from './components/UsersPanel';
import {allowed,roles} from '../lib/permissions.mjs';
import {initial,reserved} from '../lib/inventory.mjs';
const date=(v:string)=>new Date(v).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'});
const basePages=['Visão geral','Estoque','Transferências','Solicitações','Inventários','Ordens de serviço','Histórico'];
const icons=[LayoutDashboard,Boxes,ArrowLeftRight,ClipboardList,ListChecks,FileText,History];
export default function Page(){return <AuthGate>{(user,logout)=><InventoryApp key={`${user.id}:${user.role}:${user.lab}`} user={user} logout={logout}/>}</AuthGate>;}
function InventoryApp({user,logout}:{user:SessionUser;logout:()=>Promise<void>}){
 const isAdmin=user.role==='admin';
 const pages=[...basePages,...(isAdmin?['Laboratórios','Usuários']:[]),'Minha conta'];
 const can=(action:any)=>allowed(user,action,s);
 const ownLabs=(i:number)=>isAdmin||i===user.lab;
 const [s,S]=useState<any>(initial()),[revision,R]=useState(0),[page,P]=useState('Visão geral'),[lab,L]=useState(isAdmin?-1:user.lab!),[query,Q]=useState(''),[modal,M]=useState<any>(null),[error,E]=useState(''),[busy,B]=useState(false),[loaded,Loaded]=useState(false),[toast,T]=useState(''),[lines,Lines]=useState<any[]>([{product:'',quantity:1}]);
 const [signal,notify]=useState({revision:0});
 const [syncFailed,syncError]=useState(false);
 const latest=useRef(0);
 const paused=!!modal||busy||page==='Laboratórios';
 useEffect(()=>{
  if(paused||!loaded||signal.revision<=revision)return;
  const controller=new AbortController();
  async function refresh(){
   try{
    const r=await fetch('/api/inventory',{cache:'no-store',signal:controller.signal});
    if(r.status===401)window.dispatchEvent(new Event('orbita-session-expired'));
    if(!r.ok)throw Error();
    const d=await r.json() as {userId:string;state:any;revision:number};
    if(controller.signal.aborted)return;
    if(d.userId!==user.id){window.location.reload();return;}
    if(!d.state||!Number.isSafeInteger(d.revision)||d.revision<signal.revision)throw Error();
    if(d.revision<=latest.current)return;
    latest.current=d.revision;
    S(d.state);R(d.revision);syncError(false);
   }catch{if(!controller.signal.aborted)syncError(true);}
  }
  void refresh();
  return ()=>controller.abort();
 },[signal,revision,paused,loaded,user.id]);
 async function load(){try{const r=await fetch('/api/inventory');const d=await r.json() as {error?:string,state:any,revision:number};if(!r.ok){if(r.status===401)window.dispatchEvent(new Event('orbita-session-expired'));throw Error(d.error);}if(d.revision<latest.current)return;latest.current=d.revision;S(d.state);R(d.revision);syncError(false);Loaded(true);E('');return d.state;}catch(e:any){E(e.message);}}
 useEffect(()=>{load();},[]);
 async function save(action:any){if(busy)return;B(true);E('');try{const r=await fetch('/api/inventory',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision,action})});const d=await r.json() as {error?:string,state:any,revision:number};if(!r.ok){if(r.status===401)window.dispatchEvent(new Event('orbita-session-expired'));throw Error(d.error);}latest.current=d.revision;S(d.state);R(d.revision);syncError(false);M(null);T('Operação registrada com sucesso.');setTimeout(()=>T(''),4500);}catch(e:any){E(e.message);}finally{B(false);}}
 function open(type:string,t?:any){E('');Lines([{product:'',quantity:1}]);M({type,t});}
 function exportData(){const u=URL.createObjectURL(new Blob([JSON.stringify({exportedAt:new Date().toISOString(),revision,...s},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download=`orbita-estoque-${new Date().toISOString().slice(0,10)}.json`;a.click();URL.revokeObjectURL(u);}
 const [scope,scopeTo]=useState('');
 function navigate(next:string,filter='',unit=lab){P(next);Q('');L(unit);scopeTo(filter);}
 const stockLabs=(p:any)=>(lab<0?[0,1]:[lab]).filter(l=>matches(p,l,scope,reserved(s,p.id,l)));
 const products=s.products.filter((p:any)=>stockLabs(p).length).filter((p:any)=>`${p.name} ${p.code} ${p.category}`.toLowerCase().includes(query.toLowerCase()));
 const transfers=s.transfers.filter((t:any)=>(!scope||t.status===scope)&&(lab<0||t.from===lab||t.to===lab)&&`${t.number} ${t.carrier} ${t.status}`.toLowerCase().includes(query.toLowerCase()));
 const active=s.transfers.filter((t:any)=>!closed(t)&&(lab<0||t.from===lab||t.to===lab));

 
 const badge=(status:string)=><span className={`badge ${status==='Concluída'?'green':status==='Com divergência'?'orange':'blue'}`}><span/> {status}</span>;
 function transferRows(list:any[]){return list.length?<div className="tablewrap"><table><thead><tr><th>Transferência / rota</th><th>Retirada por</th><th>Retirada ou separação</th><th>Situação</th><th/></tr></thead><tbody>{list.map(t=><tr key={t.id}><td><b>TR-{String(t.number).padStart(4,'0')}</b><small>{s.labs[t.from]} → {s.labs[t.to]}</small></td><td>{t.carrier||"—"}</td><td>{date(t.pickedAt||t.created)}</td><td>{badge(t.status)}</td><td><button className="textbutton" onClick={()=>open('receive',t)}>Detalhes <ChevronRight size={15}/></button></td></tr>)}</tbody></table></div>:<div className="empty"><ArrowLeftRight/><h3>Nenhuma transferência por aqui</h3><p>Envie produtos entre os laboratórios e acompanhe cada recebimento.</p><button onClick={()=>open('transfer')} disabled={!s.products.length||!loaded}>Criar transferência <ArrowUpRight size={16}/></button></div>;}
 function submit(e:any){e.preventDefault();const f=Object.fromEntries(new FormData(e.currentTarget));const type=modal.type;if(type==='product')save({type:modal.t?'editProduct':'product',product:modal.t?.id,...f,minimum:Number(f.minimum)});if(type==='movement')save({type,...f,lab:Number(f.lab),quantity:Number(f.quantity)});if(type==='transfer')save({type,...f,from:Number(f.from),to:Number(f.to),items:lines.map(i=>({...i,quantity:Number(i.quantity)}))});}
 return <div className="app"><aside><a className="brand" href="/"><span className="brandmark"><Orbit size={27}/></span>órbita<span className="branddot">.</span></a><div className="workspace"><span className="workspaceicon"><Building2 size={19}/></span><div><b>{isAdmin?'Meus laboratórios':s.labs[user.lab!]}</b><small>Gestão de estoque</small></div><span className="online"/></div><p className="navlabel">PRINCIPAL</p><nav>{pages.map((p,i)=>{const Icon=icons[i]||Building2;return <button className={page===p?'selected':''} onClick={()=>{navigate(p);}} key={p}><Icon size={19}/>{p}{p==='Transferências'&&active.length>0&&<span className="count">{active.length}</span>}</button>;})}</nav><div className="sidebarbottom"><div className="connected" hidden={!isAdmin}><span className="online"/><b>Dois estoques. Uma visão.</b><p>Seus laboratórios conectados, do envio ao recebimento.</p></div><button className="textbutton" onClick={logout}><LogOut size={16}/> Sair da conta</button><small>ÓRBITA · GESTÃO DE LABORATÓRIOS</small></div></aside><div className="main"><header><div className="breadcrumb">{isAdmin?'Administração geral':s.labs[user.lab!]} <ChevronRight size={13}/> <b>{page}</b></div><div className="headeractions"><span className="private">{user.name} · {(roles as any)[user.role]}</span><Notifications onRevision={notify} userId={user.id} revision={revision} date={date} onSelect={async n=>{
  const fresh=await load();
  if(!fresh)return;
  if(n.count){navigate('Inventários','',fresh.counts.find((c:any)=>c.id===n.count)?.lab??lab);M({type:'count',id:n.count});}
  else if(n.request){navigate('Solicitações');M({type:'request',id:n.request});}
  else if(n.transfer){
   const t=fresh.transfers.find((item:any)=>item.id===n.transfer);
   if(t)open('receive',t);
  }else{navigate('Estoque','',n.lab!);Q(n.code!);}
 }}/><button className="avatar"  title="Minha conta" onClick={()=>navigate('Minha conta')}>{user.name.slice(0,2).toUpperCase()}</button><button className="textbutton" onClick={logout}>Sair</button></div></header><main><div className="pagetitle"><div><p className="eyebrow">CONTROLE QUE CONECTA</p><h1>{page}</h1><p>{page==='Ordens de serviço'?'Acompanhe os pedidos de produção e a equipe de cada laboratório.':page==='Inventários'?'Confira o estoque físico e acompanhe os ajustes.':page==='Solicitações'?'Solicite produtos e acompanhe as decisões entre laboratórios.':page==='Laboratórios'?'Configure as unidades e indique onde encontrar cada produto.':page==='Visão geral'?'Saldos atuais e atividade dos laboratórios.':page==='Estoque'?'Produtos e saldos da unidade selecionada.':page==='Transferências'?'Acompanhe o caminho de cada peça, do envio à confirmação.':'Cada movimentação, com responsável, data e motivo.'}</p></div><div className="actions"><button className="secondary iconbutton" title="Atualizar dados" onClick={load}><RefreshCw size={17}/></button><button hidden={(page==='Inventários'&&user.role==='operator')||page==='Histórico'||!basePages.includes(page)||(page==='Estoque'&&!isAdmin)} disabled={!loaded||(page==='Estoque'&&!isAdmin)} onClick={()=>open(page==='Ordens de serviço'?'os':page==='Inventários'?'count':page==='Solicitações'?'request':page==='Estoque'?'product':'transfer')}><Plus size={17}/>{page==='Ordens de serviço'?'Nova OS':page==='Inventários'?'Novo inventário':page==='Solicitações'?'Nova solicitação':page==='Estoque'?'Novo produto':'Nova transferência'}</button></div></div>
 <div className="scopebar"><div className="tabs">{['Todos os laboratórios',...s.labs].map((n:string,i:number)=>(isAdmin||i-1===user.lab)&&<button className={lab===i-1?'active':''} onClick={()=>L(i-1)} key={n}>{i===0?<Building2 size={15}/>:<span className={`labdot lab${i}`}/>} {n}</button>)}</div><span className="timezone">Horário de Brasília</span></div>
 {syncFailed&&!paused&&<div className="error" role="status">Não foi possível atualizar os dados. Vamos tentar novamente automaticamente.</div>}
 {signal.revision>revision&&paused&&!busy&&<div className="formhint" role="status">Há alterações em outro dispositivo. Os dados serão atualizados ao fechar a janela ou sair de Laboratórios.</div>}
 {error&&!modal&&<div className="error">{error}  <button className="textbutton" onClick={load}>Atualizar</button></div>}{toast&&<div role="status" className="success"><Check size={17}/>{toast}</div>}
 {page==='Transferências'&&(!scope||scope==='Com divergência')&&active.filter((t:any)=>t.status==='Com divergência').map((t:any)=><div className="error" key={t.id}><b>TR-{String(t.number).padStart(4,'0')} · Divergência em aberto</b> · {s.labs[t.from]} → {s.labs[t.to]} <button className="textbutton" onClick={()=>open('receive',t)}>Ver pendências</button></div>)}
 {scope&&page!=='Solicitações'&&<button className="secondary dash-tag" onClick={()=>scopeTo('')}>{scope} · Limpar filtro <X size={14}/></button>}
 {page==='Visão geral'&&<><Dashboard {...{s,lab,active}} go={navigate}/><section className="panel"><div className="sectionhead"><div><h2>Transferências recentes</h2><p>Visibilidade de ponta a ponta entre suas unidades.</p></div><button className="textbutton" onClick={()=>{P('Transferências');Q('');}}>Ver todas <ChevronRight size={16}/></button></div>{transferRows(transfers.slice(0,5))}</section></>}
 {page==='Estoque'&&<section className="panel"><div className="sectionhead"><div><h2>Catálogo de produtos <span className="total">{products.length}</span></h2><p>{isAdmin?'Catálogo compartilhado entre as unidades.':'Saldos e locais de '+s.labs[user.lab!] +'.'}</p></div><button className="secondary" hidden={user.role==='operator'} disabled={!loaded||!s.products.length||user.role==='operator'} onClick={()=>open('movement')}><Plus size={16}/> Entrada ou saída</button></div><div className="toolbar"><Search size={18}/><input aria-label="Buscar produtos" placeholder="Buscar por nome, código ou categoria..." value={query} onChange={e=>Q(e.target.value)}/><button className="textbutton" disabled={!loaded} hidden={!isAdmin} onClick={exportData}><Download size={16}/> Exportar dados</button></div>{products.length?<div className="tablewrap"><table><thead><tr><th>Produto</th><th>Categoria / unidade</th><th>Laboratório</th><th>Saldo</th><th>Reservado</th><th>Disponível</th></tr></thead><tbody>{products.flatMap((p:any)=>stockLabs(p).map(l=><tr key={p.id+l}><td><button className="productlink" disabled={!isAdmin} onClick={()=>open('product',p)}>{p.name}</button><small>{p.code} · {p.details}</small></td><td>{p.category}<small>{p.unit}</small></td><td><span className={`labdot lab${l+1}`}/> {s.labs[l]}<small>{placeName(s.places?.find((x:any)=>x.id===p.locations?.[l]))}</small></td><td>{p.stock[l]}</td><td>{reserved(s,p.id,l)}</td><td><b className={p.stock[l]-reserved(s,p.id,l)<=p.minimum?'orange':''}>{p.stock[l]-reserved(s,p.id,l)}</b></td></tr>))}</tbody></table></div>:<div className="empty"><Boxes/><h3>{query||scope?'Nenhum produto encontrado':'Seu estoque começa aqui'}</h3><p>{query||scope?'Altere a busca ou limpe o filtro.':'Cadastre o primeiro produto. Você pode detalhar tipos e materiais depois.'}</p><button hidden={!isAdmin} disabled={!loaded||!isAdmin} onClick={()=>open('product')}><Plus size={16}/> Cadastrar produto</button></div>}</section>}
 {page==='Transferências'&&<section className="panel"><div className="sectionhead"><h2>Todas as transferências</h2><span className="muted">{transfers.length} registros</span></div><div className="toolbar"><Search size={18}/><input aria-label="Buscar transferências" placeholder="Buscar número, responsável ou situação..." value={query} onChange={e=>Q(e.target.value)}/></div>{transferRows(transfers)}</section>}
 {page==='Ordens de serviço'&&<Orders {...{s,user,lab,save,busy,date,error}} modal={modal?.type==='os'?modal:null} close={()=>{M(null);E('')}} view={(id:string)=>{E('');M({type:'os',id})}}/>}
 {page==='Inventários'&&<Counts {...{s,user,lab,save,busy,date,error}} modal={modal?.type==='count'?modal:null} close={()=>{M(null);E('')}} view={(id:string)=>{E('');M({type:'count',id})}}/>}
 {page==='Solicitações'&&<Requests initialFilter={scope} {...{s,user,lab,save,busy,date,error}} modal={modal?.type==='request'?modal:null} close={()=>{M(null);E('')}} view={(id:string)=>{E('');M({type:'request',id})}} transfer={(t:any)=>open('receive',t)}/>}
 {page==='Histórico'&&<section className="panel"><div className="sectionhead"><div><h2>Registro de atividades</h2><p>Clique em uma transferência para ver todas as etapas.</p></div><button className="secondary" hidden={!isAdmin} onClick={exportData} disabled={!loaded}><Download size={16}/> Exportar</button></div>{s.events.length?<ActivityHistory events={s.events} transfers={s.transfers} labs={s.labs} date={date}/>:<div className="empty"><History/><h3>Uma história que começa agora</h3><p>As entradas, saídas e transferências aparecerão aqui.</p></div>}</section>}
 {page==='Laboratórios'&&isAdmin&&loaded&&<Labs state={s} filter={lab} save={save} busy={busy} revision={revision}/>}
 {page==='Usuários'&&isAdmin&&<UsersPanel current={user} labs={s.labs}/>}
 {page==='Minha conta'&&<PasswordPanel/>}
 <footer><span><span className="online"/> {loaded?'Registros salvos · atualize para consultar o saldo atual':'Conectando ao estoque'}</span><span>Órbita · Cada peça no lugar certo.</span></footer></main></div>
 {modal?.type==='os'||modal?.type==='count'||modal?.type==='request'?null:modal?.type==='receive'?<Review t={modal.t} {...{s,user,save,busy,date,error}} close={()=>{M(null);E('')}}/>:modal&&<div className="overlay" onClick={e=>{if(e.target===e.currentTarget&&!busy)M(null);}}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modalhead"><div><p className="eyebrow">GESTÃO DE ESTOQUE</p><h2 id="modal-title">{({product:modal.t?'Editar produto':'Cadastrar produto',movement:'Registrar movimentação',transfer:'Nova transferência'} as any)[modal.type]}</h2></div><button className="close" aria-label="Fechar" disabled={busy} onClick={()=>M(null)}><X size={22}/></button></div><form onSubmit={submit}>{error&&<div role="alert" className="error">{error}</div>}
 {modal.type==='product'&&<><p className="formhint">Um cadastro para os dois laboratórios. O saldo inicial é registrado em “Entrada ou saída”.</p><div className="formgrid"><label>Código interno<input autoFocus name="code" defaultValue={modal.t?.code} maxLength={80} required placeholder="Ex.: PROD-001"/></label><label>Nome do produto<input name="name" defaultValue={modal.t?.name} maxLength={120} required placeholder="Como você identifica este item"/></label><label>Categoria<input name="category" defaultValue={modal.t?.category} placeholder="Pode definir depois"/></label><label>Unidade de medida<select name="unit" defaultValue={modal.t?.unit||'un'} disabled={!!modal.t}><option value="un">Unidade</option><option value="par">Par</option><option value="caixa">Caixa</option><option value="frasco">Frasco</option></select></label><label>Mínimo por laboratório<input name="minimum" type="number" min="0" step="1" defaultValue={modal.t?.minimum??0}/></label><label>Características (opcional)<input name="details" defaultValue={modal.t?.details} maxLength={250} placeholder="Material, tipo, medidas..."/></label></div></>}
 {modal.type==='movement'&&<div className="formgrid"><label>Produto<select name="product" required><option value="">Selecione</option>{s.products.map((p:any)=><option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}</select></label><label>Laboratório<select name="lab" defaultValue={lab<0?0:lab}>{s.labs.map((l:string,i:number)=>ownLabs(i)&&<option key={l} value={i}>{l}</option>)}</select></label><label>Operação<select name="direction"><option value="in">Entrada / saldo inicial</option><option value="out">Saída / consumo / perda</option></select></label><label>Quantidade<input name="quantity" type="number" min="1" max="1000000" step="1" required/></label><label className="full">Motivo<input name="reason" maxLength={250} placeholder="Ex.: Saldo inicial contado ou consumo na produção" required/></label></div>}
 {modal.type==='transfer'&&<><div className="notice">As peças ficarão reservadas. O saldo só será movimentado quando o destino confirmar.</div><div className="formgrid"><label>Origem<select name="from" defaultValue={isAdmin?0:user.lab!}>{s.labs.map((l:string,i:number)=>ownLabs(i)&&<option key={l} value={i}>{l}</option>)}</select></label><label>Destino<select name="to" defaultValue={user.lab===1?0:1}>{s.labs.map((l:string,i:number)=>(isAdmin||i!==user.lab)&&<option key={l} value={i}>{l}</option>)}</select></label></div><h3 className="formsection">Produtos do envio</h3>{lines.map((line,i)=><div className="itemline" key={i}><select aria-label={`Produto ${i+1}`} required value={line.product} onChange={e=>Lines(lines.map((r,j)=>j===i?{...r,product:e.target.value}:r))}><option value="">Selecione um produto</option>{s.products.map((p:any)=><option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}</select><input aria-label={`Quantidade ${i+1}`} type="number" min="1" max="1000000" step="1" required value={line.quantity} onChange={e=>Lines(lines.map((r,j)=>j===i?{...r,quantity:e.target.value}:r))}/><button type="button" className="close" aria-label="Remover produto" disabled={lines.length===1} onClick={()=>Lines(lines.filter((_,j)=>j!==i))}><X size={17}/></button></div>)}<button type="button" className="textbutton" onClick={()=>Lines([...lines,{product:'',quantity:1}])}><Plus size={16}/> Adicionar produto</button></>}
 <div className="modalfooter"><button type="button" className="secondary" disabled={busy} onClick={()=>M(null)}>Fechar</button>{<button disabled={busy||!loaded} type="submit"><Check size={17}/>{busy?'Salvando...':modal.type==='transfer'?'Confirmar separação':'Salvar registro'}</button>}</div></form></section></div>}</div>;
}
