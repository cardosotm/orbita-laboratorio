import {useCallback,useEffect,useRef,useState} from 'react';
import {Bell,ArrowLeftRight,TriangleAlert,Package,CheckCheck,X} from 'lucide-react';

type Notice={id:string;title:string;detail:string;kind:string;date:string|null;read:boolean;count?:string;request?:string;transfer?:string;lab?:number;code?:string};
type Props={onRevision:(value:{revision:number})=>void;userId:string;revision:number;date:(d:string)=>string;onSelect:(n:Notice)=>Promise<void>};

export default function Notifications({onRevision,userId,revision,date,onSelect}:Props){
 const [items,setItems]=useState<Notice[]>([]);
 const [open,show]=useState(false);
 const [onlyNew,filter]=useState(false);
 const [error,fail]=useState(false);
 const [busy,saving]=useState(false);
 const root=useRef<HTMLDivElement>(null);
 const bell=useRef<HTMLButtonElement>(null);
 const seq=useRef(0);
 const sync=useCallback(async(ids?:string[])=>{
  const ticket=++seq.current;
  try{
   const response=await fetch('/api/notifications',ids?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids})}:{cache:'no-store'});
   if(response.status===401)window.dispatchEvent(new Event('orbita-session-expired'));
   if(!response.ok)throw Error();
   const data=await response.json() as {userId:string;revision:number;items:Notice[]};
   if(data.userId!==userId){window.location.reload();return;}
   if(ticket===seq.current){setItems(data.items);fail(false);if(Number.isSafeInteger(data.revision))onRevision({revision:data.revision});}
  }catch{if(ticket===seq.current)fail(true);}
 },[userId,onRevision]);
 useEffect(()=>{
  if(busy)return;
  const refresh=()=>{if(!document.hidden)void sync();};
  refresh();
  const timer=setInterval(refresh,15000);
  window.addEventListener('online',refresh);
  document.addEventListener('visibilitychange',refresh);
  return ()=>{++seq.current;clearInterval(timer);window.removeEventListener("online",refresh);document.removeEventListener('visibilitychange',refresh);};
 },[sync,revision,busy]);
 useEffect(()=>{
  if(!open)return;
  const outside=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))show(false);};
  const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){show(false);bell.current?.focus();}};
  document.addEventListener('pointerdown',outside);
  document.addEventListener('keydown',escape);
  return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
 },[open]);
 const unread=items.filter(n=>!n.read);
 const rows=onlyNew?unread:items;
 async function mark(list:Notice[]){
  saving(true);
  try{for(let i=0;i<list.length;i+=100)await sync(list.slice(i,i+100).map(n=>n.id));}
  finally{saving(false);}
 }
 return <div ref={root} className="alerts">
  <button className="alarm" ref={bell} title="Notificações" aria-label={`Notificações, ${unread.length} não lidas`} aria-expanded={open}
   onClick={()=>{if(!open&&!busy)void sync();show(!open);}}>
   <Bell size={20}/>{(unread.length>0||error)&&<span>{error?'!':unread.length>99?'99+':unread.length}</span>}
  </button>
  {open&&<section className="inbox" aria-label="Central de notificações">
   <div><h2>Notificações</h2><button className="close" aria-label="Fechar notificações" onClick={()=>show(false)}><X size={18}/></button></div>
   <div className="inbox-tools">
    <button aria-pressed={!onlyNew} onClick={()=>filter(false)}>Todas</button>
    <button aria-pressed={onlyNew} onClick={()=>filter(true)}>Não lidas ({unread.length})</button>
    <button disabled={busy||!unread.length} onClick={()=>mark(unread)}><CheckCheck size={16}/>Marcar todas como lidas</button>
   </div>
   {error&&<button className="textbutton" onClick={()=>sync()}>Falha ao atualizar. Tentar novamente</button>}
   <ul>{rows.map(n=>{
    const Icon=n.kind==='low'?Package:['late','mismatch','loss'].includes(n.kind)?TriangleAlert:ArrowLeftRight;
    return <li key={n.id} className={n.read?'':'unread'}>
     <button disabled={busy} onClick={()=>{show(false);if(!n.read)void mark([n]);void onSelect(n);}}>
      <Icon size={18}/><span><b>{n.title}</b><small>{n.detail}</small>{n.date&&<small>{date(n.date)}</small>}</span>
     </button>
    </li>;
   })}</ul>
   {!error&&!rows.length&&<p>{onlyNew?'Tudo lido.':'Nenhuma notificação por enquanto.'}</p>}
  </section>}
 </div>;
}
