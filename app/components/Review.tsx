'use client';
import {useState} from 'react';
import {closed,pending,outcomes,reasons,receiptSummary} from '../../lib/transfers.mjs';
import {allowed} from '../../lib/permissions.mjs';

export default function Review({t,s,user,save,busy,date,close,error}:any){
 const separated=t.status==='Separada';
 const can=(type:string)=>allowed(user,{type,transfer:t.id},s);
 const missing=t.items.filter((i:any)=>pending(t,i)>0);
 const [mode,set]=useState(separated?'pickup':'receive');
 const [issue,choose]=useState<any>(null);
 const [extras,update]=useState<number[]>([]);
 const [values,change]=useState<Record<string,string>>({});
 const counts=t.items.map((i:any,k:number)=>({product:i.product,quantity:Number(values['q'+k]??0),damaged:Number(values['d'+k]??0)}));
 const summary=receiptSummary(t,counts,extras);
 const field=(key:string)=>({value:values[key]??'0',onChange:(e:React.ChangeEvent<HTMLInputElement>)=>change({...values,[key]:e.target.value})});
 const label=(i:any)=>{const p=s.products.find((p:any)=>p.id===i.product);return p.code+' — '+p.name};
 const receiving=!closed(t)&&!separated&&can('receive')&&missing.length>0;
 const pickup=separated&&can('pickup');
 const admin=user.role==='admin'&&!closed(t)&&!separated;
 const [reason,changeReason]=useState('');
 const options=Object.keys(reasons).filter(resolution=>allowed(user,{type:'resolve',transfer:t.id,resolution},s));
 const investigate=t.status==='Com divergência'&&options.length>0&&missing.length>0;
 function decisions(x:any){
  const keys=x.reason?[( {resend:'arrived',return:'return',reportLoss:'loss'} as any)[x.reason],'reject']:x.kind==='Avaria'?['return','loss','accept']:['return','correct'];
  return keys.filter(resolution=>allowed(user,{type:'settle',transfer:t.id,issue:x.id,resolution},s));
 }
 const enabled=mode==='resolve'?investigate:mode==='settle'?!!issue&&decisions(issue).length>0:mode==='receive'?receiving:separated?pickup:admin;
 function submit(e:any){
  e.preventDefault();
  const f=new FormData(e.currentTarget);
  const data:any={type:mode,transfer:t.id,...Object.fromEntries(f)};
  if(mode==='receive'){
   data.items=counts;
   data.extras=extras.map(k=>({kind:f.get('kind'+k),label:f.get('label'+k),quantity:Number(f.get('extra'+k))}));
  }
  if(mode==='resolve')data.quantity=Number(data.quantity);
  if(mode==='settle')data.issue=issue.id;
  save(data);
 }
 return <div className="overlay"><section className="modal review" role="dialog" aria-modal="true" aria-label="Conferência">
 <div className="modalhead"><div><p className="eyebrow">TR-{String(t.number).padStart(4,'0')} · {t.status}{t.requestNumber&&` · SOL-${String(t.requestNumber).padStart(4,"0")}`}</p><h2>{s.labs[t.from]} → {s.labs[t.to]}</h2></div><button className="secondary" disabled={busy} onClick={close}>Fechar</button></div>
 <div className="reviewbody">
 <small>{t.pickedAt||!t.carrier?'Separação':'Envio'} · {t.actor} · {date(t.created)}</small>
 {t.carrier&&<p>Retirada por <b>{t.carrier}</b> · {date(t.pickedAt||t.created)}</p>}
 {t.pickedBy&&<small>Registrada por {t.pickedBy}</small>}
 {t.items.map((i:any)=><div className="notebox" key={i.product}><b>{label(i)}</b><small>{separated||t.status==='Cancelada'?'Separado':'Enviado'} {i.sent} · Aceito {i.received} · Resolvido {i.resolved} · A conferir {pending(t,i)}</small></div>)}
 {t.issues?.map((x:any)=><div className="notice" key={x.id}><b>{x.kind} · {x.label} × {x.quantity}</b><br/>{x.resolution?(outcomes as any)[x.resolution]:({resend:'Aguardando recebimento no destino',reportLoss:'Aguardando autorização administrativa',return:'Aguardando confirmação na origem'} as any)[x.reason]||'Bloqueado para conferência'} {decisions(x).length>0&&!x.resolution&&<button className="textbutton" onClick={()=>{choose(x);set('settle')}}>Resolver ocorrência</button>}</div>)}
 {pickup&&<button className="textbutton" onClick={()=>set(mode==='pickup'?'cancel':'pickup')}>{mode==='pickup'?'Cancelar separação e liberar reserva':'Voltar à retirada'}</button>}
 {investigate&&<button className="textbutton" onClick={()=>set(mode==='resolve'?'receive':'resolve')}>{mode==='resolve'?'Voltar à conferência':'Apurar divergência'}</button>}
 {mode==='settle'&&<button className="secondary" onClick={()=>set('receive')}>Voltar</button>}
 {enabled&&<form key={mode+issue?.id} onSubmit={submit}>
 {mode==='pickup'&&<label>Quem está retirando as peças?<input required name="carrier" maxLength={120}/></label>}
 {mode==='receive'&&<>
 <p className="notice">Informe só as peças desta entrega. Separe as avariadas das aceitas. Para trocas, deixe o item esperado em falta e registre o que chegou abaixo.</p>
 {t.items.map((i:any,k:number)=>pending(t,i)>0&&<div key={i.product}><b>{label(i)} · pendentes {pending(t,i)}</b><div className="formgrid"><label>Aceitas agora<input required name={'q'+k} type="number" min="0" max={pending(t,i)} {...field("q"+k)}/></label><label>Avariadas agora<input required name={'d'+k} type="number" min="0" max={pending(t,i)} {...field("d"+k)}/></label></div></div>)}
 {extras.map(k=><div key={k} className="notebox"><select aria-label="Tipo de divergência" name={'kind'+k}><option>Excedente</option><option>Produto incorreto</option></select><label>Produto encontrado ou código<input required name={'label'+k} maxLength={120}/></label><label>Quantidade<input name={'extra'+k} required type="number" min="1" max="1000000"/></label><button type="button" className="textbutton" onClick={()=>update(extras.filter(x=>x!==k))}>Remover</button></div>)}
 <button className="secondary" disabled={extras.length>=50} type="button" onClick={()=>update([...extras,Date.now()])}>+ Excedente ou produto incorreto</button></>}
 {mode==='resolve'&&<><label>Produto<select name="product">{missing.map((i:any)=><option value={i.product} key={i.product}>{label(i)} · {pending(t,i)} pendentes</option>)}</select></label><label>Quantidade<input name="quantity" type="number" required min="1"/></label><label>Motivo<select required name="resolution" value={reason} onChange={e=>changeReason(e.target.value)}><option value="">Selecione</option>{options.map(k=><option key={k} value={k}>{(reasons as any)[k]}</option>)}</select></label>
 {reason==='resend'&&<label>Quem retirou o reenvio?<input name="carrier" required maxLength={120}/></label>}
 {reason&&<div className="notice">{({forgot:'Confirme a contagem física na origem. A reserva será liberada sem alterar os saldos.',resend:'Registre na retirada. A reserva permanece até o destino confirmar o reenvio.',return:'A reserva permanece até a origem confirmar a devolução em Detalhes.',reportLoss:'O administrador precisa aprovar a baixa. Até lá, as peças continuam reservadas.',correction:'Confirme apenas peças encontradas no destino. A origem terá baixa e o destino receberá a quantidade indicada.'} as any)[reason]}</div>}</>}
 {mode==='settle'&&<><b>{issue.kind} · {issue.label} × {issue.quantity}</b><label>Resultado<select name="resolution" required defaultValue=""><option value="" disabled>Selecione</option>{decisions(issue).map((k:string)=><option key={k} value={k}>{(outcomes as any)[k]}</option>)}</select></label><small>{issue.reason?'Confirme a quantidade inteira desta ocorrência. Para corrigir uma apuração, o administrador pode reabrir a pendência.':issue.kind==='Avaria'?'Aprovar transfere ao destino. Perda reduz a origem. Devolução libera a reserva.':'A resolução não altera saldos. Para aceitar peças extras, registre uma transferência própria.'}</small></>}
 {mode==='receive'&&<div aria-live="polite" className={summary.invalid||summary.needsNote?'error':'notice'}>
 <b>Resumo desta entrega</b>
 {summary.rows.map((r:any,k:number)=>pending(t,t.items[k])>0&&<p key={k}>{label(t.items[k])} · {r.invalid?'Confira as quantidades. Informe peças a mais em Excedente.':<>{r.accepted} aceitas · {r.damaged} avariadas · <strong>{r.left===1?'Falta 1 peça':r.left?'Faltam '+r.left+' peças':'Sem faltas'}</strong></>}</p>)}
 {extras.length>0&&<p>Ocorrências adicionais: {extras.length}. Esses itens ficam fora do saldo.</p>}
 {!summary.invalid&&<p>{summary.needsNote?'Descreva a divergência abaixo.':'Conferência sem novas divergências.'}</p>}
 </div>}
 {mode!=='pickup'&&<label>{mode==='receive'?'Observação da conferência '+(summary.needsNote?'(obrigatória)':'(opcional)'):'Justificativa'}<textarea name="note" required={mode!=='receive'||summary.needsNote} maxLength={250}/></label>}
 <button disabled={busy||(mode==='receive'&&summary.invalid)}>{busy?'Salvando…':({pickup:'Confirmar retirada',cancel:'Cancelar separação',receive:'Confirmar recebimento',resolve:'Registrar apuração',settle:'Registrar resolução'} as any)[mode]}</button>
 </form>}
 {error&&<div role="alert" className="error">{error}</div>}
 {t.notes.map((n:any,k:number)=><div key={k} className="notebox">{n.text}<small>{n.actor} · {date(n.date)}</small></div>)}
 </div></section></div>
}
