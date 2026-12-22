'use client';
import {useEffect,useState} from 'react';
import {placeName} from '../../lib/inventory.mjs';
import type {SessionUser} from './AuthGate';

export default function Labs({state,filter,save,busy,revision}:any){
 const [users,setUsers]=useState<SessionUser[]>([]);
 const [error,setError]=useState('');
 useEffect(()=>{
  fetch('/api/users').then(async r=>{
   if(!r.ok)throw Error();
   const d=await r.json() as {users:SessionUser[]};
   setUsers(d.users);
  }).catch(()=>setError('Não foi possível consultar os responsáveis. Reabra Laboratórios.'));
 },[]);
 return <div className="labsettings">{error&&<p className="error">{error}</p>}
 {state.labs.map((name:string,l:number)=>(filter<0||filter===l)&&
 <Unit key={l} {...{name,l,state,users,save,busy,revision}}/>)}</div>
}

function Unit({name,l,state,users,save,busy,revision}:any){
 const [editing,edit]=useState(''),[product,select]=useState('');
 const places=(state.places||[]).filter((x:any)=>x.lab===l);
 const selected=places.find((x:any)=>x.id===editing);
 const current=state.products.find((p:any)=>p.id===product);
 const candidates=users.filter((u:SessionUser)=>u.active&&(u.role==='admin'||(u.role==='manager'&&u.lab===l)));
 const manager=state.managers?.[l];
 const valid=candidates.some((u:SessionUser)=>u.id===manager);
 const missing=manager&&!valid&&users.length>0;
 function submit(type:string){
  return (e:React.FormEvent<HTMLFormElement>)=>{
   e.preventDefault();
   const fields=Object.fromEntries(new FormData(e.currentTarget));
   if(type==='lab')save({type,lab:l,name:fields.name,manager:fields.manager||null});
   if(type==='place')save({type,lab:l,...fields,id:editing||undefined});
   if(type==='assign')save({type,lab:l,product,place:fields.place||null});
  };
 }
 return <section className="panel unit">
 <div className="sectionhead"><div><p className="eyebrow">UNIDADE {l===0?'A':'B'}</p><h2>{name}</h2></div><span className="muted">{places.length} locais</span></div>
 <form onSubmit={submit('lab')} key={JSON.stringify([name,manager,valid])}>
 <label>Nome do laboratório<input name="name" defaultValue={name} required maxLength={60}/></label>
 <label>Responsável principal<select name="manager" defaultValue={valid?manager:''}>
 <option value="">Sem responsável</option>{candidates.map((u:SessionUser)=><option key={u.id} value={u.id}>{u.name} ({u.username})</option>)}</select></label>
 {missing&&<p className="error">O responsável anterior perdeu o acesso a esta unidade. Escolha outro e salve.</p>}
 <small>Escolha um administrador ou responsável ativo desta unidade. A seleção mantém as permissões atuais.</small>
 <button disabled={busy||!users.length}>Salvar unidade</button></form>
 <form onSubmit={submit('place')}>
 <h3>Locais de armazenamento</h3>
 <label>Local<select value={editing} onChange={e=>edit(e.target.value)}><option value="">Cadastrar novo local</option>{places.map((x:any)=><option key={x.id} value={x.id}>{placeName(x)}</option>)}</select></label>
 <div key={editing+revision} className="formgrid">
 <label className="full">Setor<input name="sector" required maxLength={60} defaultValue={selected?.sector} placeholder="Ex. Lentes prontas"/></label>
 <label>Armário<input name="cabinet" maxLength={60} defaultValue={selected?.cabinet} placeholder="Ex. 02"/></label>
 <label>Prateleira<input name="shelf" maxLength={60} defaultValue={selected?.shelf} placeholder="Ex. B"/></label></div>
 <button disabled={busy}>{editing?'Salvar alterações do local':'Cadastrar local'}</button></form>
 <form onSubmit={submit('assign')}>
 <h3>Local principal do produto</h3>
 {!state.products.length?<small>Cadastre um produto em Estoque para definir seu local.</small>:<>
 <label>Produto<select required value={product} onChange={e=>select(e.target.value)}><option value="">Selecione um produto</option>{state.products.map((p:any)=><option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}</select></label>
 <label>Armazenamento<select name="place" key={product+revision} defaultValue={current?.locations?.[l]||''}><option value="">Sem local definido</option>{places.map((x:any)=><option key={x.id} value={x.id}>{placeName(x)}</option>)}</select></label>
 <button disabled={busy||!product}>Salvar localização</button></>}
 </form></section>
}
