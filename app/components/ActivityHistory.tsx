import {ArrowLeftRight, ChevronRight, History} from 'lucide-react';

type Activity = {id:string; transferId?:string; description:string; date:string; actor:string};
type Transfer = {
  id:string; number:number; from:number; to:number; status:string; created:string; actor:string;
  notes:{text:string; date:string; actor:string}[];
};

export default function ActivityHistory({events,transfers,labs,date}:{
  events:Activity[]; transfers:Transfer[]; labs:string[]; date:(time:string)=>string;
}){
  const byId = new Map(transfers.map(t=>[t.id,t]));
  // Older pickup and receipt events lack transferId. Match the original note exactly.
  const legacy = new Map<string, Transfer>();
  for(const t of transfers){
    for(const note of t.notes){
      legacy.set(JSON.stringify([note.date,note.actor,`Transferência #${t.number} · ${note.text}`]),t);
    }
  }
  const shown = new Set<string>();
  return <div className="timeline">{events.map(e=>{
    // Creation shares the transfer ID. Later events carry it in transferId.
    const t = byId.get(e.transferId ?? e.id) ?? (!e.transferId && legacy.get(JSON.stringify([e.date,e.actor,e.description])));
    if(!t) return <div key={e.id}>
      <span className="eventicon"><History size={17}/></span>
      <div><b>{e.description}</b><small>{e.actor} · {date(e.date)}</small></div>
    </div>;
    if(shown.has(t.id)) return null;
    shown.add(t.id);
    return <details name="transfer-history" className="history-transfer" key={t.id}>
      <summary>
        <span className="eventicon"><ArrowLeftRight size={17}/></span>
        <span><strong>TR-{String(t.number).padStart(4,'0')}</strong> · {labs[t.from]} → {labs[t.to]}
          <small>{t.status} · {date(e.date)}</small>
        </span>
        <ChevronRight size={18} aria-hidden="true"/>
      </summary>
      <ol>
        <li>Separação<small>{t.actor} · {date(t.created)}</small></li>
        {t.notes.map((note,index)=><li key={index}>{note.text}
          <small>{note.actor} · {date(note.date)}</small>
        </li>)}
      </ol>
    </details>;
  })}</div>;
}
