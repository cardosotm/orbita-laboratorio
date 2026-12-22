import {useState} from 'react';
import {Boxes,Package,CheckCircle,Clock,ArrowLeftRight,ClipboardList,AlertTriangle,PackageSearch,ArrowUpRight} from 'lucide-react';
import {balances,day,report,startDay} from '../../lib/dashboard.mjs';

function Bars({rows,dual=false}:{rows:[string,number,number?][];dual?:boolean}){
 const max=rows.reduce((n,[,a,b])=>Math.max(n,a,b??0),1);
 return rows.length?<div className="dash-bars">{rows.map(([label,a,b])=><div key={label}>
  <span>{label}</span><div>{(dual?[a,b??0]:[a]).map((v,i)=><div className="dash-track" key={i}>
   <i style={{width:v/max*100+'%'}}/><b>{v}</b>
  </div>)}</div>
 </div>)}</div>:<p className="dash-none">Sem movimentação neste período.</p>;
}
export default function Dashboard({s,lab,go,active}:any){
 const today=day(Date.now());
 const [period,setPeriod]=useState('30');
 const [from,setFrom]=useState(startDay(today,30));
 const [to,setTo]=useState(today);
 const start=period==='custom'?from:startDay(today,Number(period));
 const end=period==='custom'?to:today;
 const data=start&&end&&start<=end?report(s,lab,start,end):null;
 const units=balances(s,lab);
 const total=units.reduce((n,u)=>n+u.total,0);
 const held=units.reduce((n,u)=>n+u.held,0);
 const pending=(s.requests??[]).filter((r:any)=>r.status==='Aguardando aprovação').length;
 const cards=[
  ['Produtos cadastrados',s.products.length,Boxes,'purple','Estoque',''],
  ['Peças em estoque',total,Package,'green','Estoque','Saldo físico'],
  ['Peças disponíveis',total-held,CheckCircle,'green','Estoque','Disponíveis'],
  ['Peças reservadas',held,Clock,'blue','Estoque','Reservadas'],
  ['Transferências em trânsito',active.filter((t:any)=>t.status==='Em trânsito').length,ArrowLeftRight,'blue','Transferências','Em trânsito'],
  ['Solicitações pendentes',pending,ClipboardList,'purple','Solicitações','Pendentes'],
  ['Divergências abertas',active.filter((t:any)=>t.status==='Com divergência').length,AlertTriangle,'orange','Transferências','Com divergência'],
  ['Produtos com estoque baixo',new Set(units.flatMap(u=>u.low)).size,PackageSearch,'orange','Estoque','Estoque baixo']
 ];
 return <div className="dashboard">
  <div className="metrics">{cards.map(([label,value,Icon,color,page,filter]:any)=>
   <button key={label} className="metric" onClick={()=>go(page,filter)}>
    <div>{label}<Icon size={18} className={color}/></div><strong>{value.toLocaleString('pt-BR')}<ArrowUpRight size={15}/></strong>
   </button>)}</div>
  <section className="panel dash-stock"><h2>Estoque atual</h2>
   {units.map(u=><button key={u.l} onClick={()=>go('Estoque','',u.l)}>
    <span>{u.name}<small>{u.free} disponíveis · {u.held} reservadas</small></span>
    <span className="stock-track"><i style={{width:u.free/Math.max(total,1)*100+'%'}}/><i style={{width:u.held/Math.max(total,1)*100+'%'}}/></span>
    <b>{u.total} peças</b><ArrowUpRight size={16}/>
   </button>)}
  </section>
  <div className="dash-period"><h2>Atividade no período</h2>
   <select aria-label="Período dos gráficos" value={period} onChange={e=>setPeriod(e.target.value)}>
    <option value="1">Hoje</option><option value="7">Últimos 7 dias</option><option value="30">Últimos 30 dias</option><option value="custom">Personalizado</option>
   </select>
   {period==='custom'&&<><label>De<input type="date" value={from} max={to||today} onChange={e=>setFrom(e.target.value)}/></label>
   <label>Até<input type="date" value={to} min={from} max={today} onChange={e=>setTo(e.target.value)}/></label></>}
  </div>
  {data?<><div className="dash-charts">
   <section className="panel"><h3>Entradas e saídas</h3>
    <p className="dash-legend"><b>● {data.incoming} entradas</b> <b>● {data.outgoing} saídas</b></p>
    <Bars dual rows={data.series.map(([d,v])=>[d.split('-').reverse().join('/'),v.in,v.out])}/>
    <small>Em peças, incluindo transferências recebidas. Só aparecem datas com movimento.</small>
   </section>
   <section className="panel"><h3>Produtos mais movimentados</h3>
    <Bars rows={data.ranking.map(([id,n])=>{const p=s.products.find((p:any)=>p.id===id);return [p?p.code+' · '+p.name:id,n]})}/>
    <small>Até cinco produtos. Cada peça transferida conta uma vez.</small>
   </section>
   <section className="panel"><h3>Transferências concluídas por mês</h3>
    <Bars rows={data.months.map(([m,n])=>[m.split('-').reverse().join('/'),n])}/>
   </section>
  </div>{data.omitted>0&&<p className="notice">Registros antigos sem identificação suficiente ficaram fora dos gráficos ({data.omitted}).</p>}</>:<p role="alert" className="error">Informe as duas datas em ordem cronológica.</p>}
 </div>;
}
