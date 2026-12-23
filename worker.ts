import {z} from 'zod';
import {inventoryRequest} from './lib/contracts';
import {mutate} from './lib/inventory.mjs';
import {visibleState,actionLabs,allowed} from './lib/permissions.mjs';
import {notices,trackMinimum} from './lib/notifications.mjs';

const username=z.string().trim().regex(/^[a-zA-Z0-9._-]{3,60}$/);
const password=z.string().min(12).refine(x=>new TextEncoder().encode(x).length<=72,'Use até 72 bytes.');
const person=z.object({id:z.string().optional(),username,name:z.string().trim().min(2).max(100),active:z.boolean(),role:z.enum(['operator','manager','admin']),lab:z.union([z.literal(0),z.literal(1),z.null()]),password:password.or(z.literal('')).optional()}).refine(x=>(x.role==='admin')===(x.lab===null));
const hex=(v:ArrayBuffer|Uint8Array)=>Array.from(new Uint8Array(v)).map(b=>b.toString(16).padStart(2,'0')).join('');
const digest=async(t:string)=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)));
const messages={400:'Confira os dados informados.',401:'Usuário ou senha inválidos ou sessão expirada.',403:'Acesso não permitido.',409:'Conflito de dados. Atualize a página e confira o cadastro.',429:'Muitas tentativas. Aguarde 15 minutos.'};
function json(value:any,status=200,cookie?:string){
 const headers=new Headers({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
 if(cookie!==undefined)headers.set('Set-Cookie','__Host-orbita='+cookie+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+(cookie?28800:0));
 return Response.json(value,{status,headers});
}
const error=(status:number,msg?:string)=>json({error:msg||messages[status]||'Não foi possível concluir a operação.'},status);
async function remote(bindings:any,op:string,p:any){
 const env={SUPABASE_URL:bindings.SUPABASE_URL?.trim(),SUPABASE_SECRET_KEY:bindings.SUPABASE_SECRET_KEY?.trim()};
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(env.SUPABASE_URL)||!env.SUPABASE_SECRET_KEY?.startsWith('sb_secret_'))throw Error();
 const r=await fetch(env.SUPABASE_URL+'/rest/v1/rpc/orbita_demo',{method:'POST',redirect:'manual',headers:{'Content-Type':'application/json','User-Agent':'OrbitaWorker/1.0',apikey:env.SUPABASE_SECRET_KEY},body:JSON.stringify({op,p})});
 if(!r.ok)throw Error();
 return r.json();
}
export async function serve(req:Request,call:any){
 try{
  const url=new URL(req.url),path=url.pathname,write=req.method==='POST';
  if(!write&&req.method!=='GET')return error(405);
  if(write&&(req.headers.get('origin')!==url.origin||!req.headers.get('content-type')?.startsWith('application/json')))return error(403);
  if(Number(req.headers.get('content-length'))>32000)return error(413);
  const raw=write?await req.text():'{}';
  if(raw.length>32000)return error(413);
  const input=JSON.parse(raw);
  const session=req.headers.get('cookie')?.match(/(?:^|;\s*)__Host-orbita=([a-f0-9]{64})(?:;|$)/)?.[1];
  const token=session?await digest(session):'';
  async function rpc(op:string,data:any={}){
   const result=await call(op,{...data,token});
   if(result?.status)throw error(result.status);
   if(!result)throw error(503);
   return result;
  }
  if(path==='/api/auth'){
   if(!write){
    const data=token?await call('me',{token}):null;
    return json({setup:false,user:data?.user??null});
   }
   if(input.action==='login'){
    const value=z.object({username,password:z.string().min(1).max(72)}).parse(input);
    const secret=hex(crypto.getRandomValues(new Uint8Array(32)));
    const result=await call('login',{...value,token:await digest(secret)});
    return result.status?error(result.status):json(result,200,secret);
   }
   if(input.action==='logout'){await rpc('logout');return json({ok:true},200,'');}
   if(input.action==='password'){
    await rpc('password',z.object({current:z.string().min(1).max(72),password}).parse(input));
    return json({ok:true},200,'');
   }
   return error(403);
  }
  if(!token)return error(401);
  if(path==='/api/users')return json(write?await rpc('manage',person.parse(input)):await rpc('users'));
  if(!['/api/inventory','/api/notifications'].includes(path))return error(404);
  const {user,state:original,revision}=await rpc('load');
  if(path==='/api/notifications'){
   const list=notices(visibleState(original,user),user);
   const ids=new Set(write?z.array(z.string()).max(100).parse(input.ids):[]);
   const read=await rpc('read',{mark:list.filter(n=>ids.has(n.id)).map(n=>n.id)});
   const seen=new Set(read.ids??[]);
   return json({userId:user.id,revision,items:list.map(n=>({...n,read:seen.has(n.id)}))});
  }
  if(!write)return json({userId:user.id,state:inventoryView(original,user),revision});
  const {action,revision:expected}=inventoryRequest.parse(input);
  return await saveInventory(rpc,{user,state:original,revision},action,expected);
 }catch(e){
  if(e instanceof Response)return e;
  if(e instanceof z.ZodError||e instanceof SyntaxError)return error(400);
  return error(503,'Falha na conexão com a demonstração.');
 }
}

// A stock key is local to one lab. A transfer also owns its workflow,
// including partial receipts that may change no physical balance.
type Action=z.infer<typeof inventoryRequest>['action'];
type WriteScope={stock:[number,string][];transfer?:string};
function inventoryView(state:any,user:any){
 const view=visibleState(state,user);
 return {...view,events:view.events.map(({writeScope,...event}:any)=>event)};
}
function scopeOf(action:Action,state:any):WriteScope|null{
 if(action.type==='movement')return {stock:[[action.lab,action.product]]};
 if(action.type==='transfer')return {stock:action.items.map(i=>[action.from,i.product])};
 if('transfer' in action){
  const t=state.transfers.find((item:any)=>item.id===action.transfer);
  if(t)return {transfer:t.id,stock:t.items.flatMap((i:any)=>[[t.from,i.product],[t.to,i.product]])};
 }
 return null;
}

function independent(state:any,action:Action,expected:number,revision:number){
 if(expected===revision)return true;
 const count=revision-expected;
 if(count<1||count>state.events.length)return false;
 const scope=scopeOf(action,state);
 if(!scope)return false;
 const keys=new Set(scope.stock.map((key:any)=>JSON.stringify(key)));
 // Only replay across a complete, consecutive history with known effects.
 for(let i=0;i<count;i++){
  const prior=state.events[i].writeScope;
  if(prior?.revision!==revision-i||!Array.isArray(prior.stock))return false;
  if(prior.transfer&&prior.transfer===scope.transfer)return false;
  if(prior.stock.some((key:any)=>keys.has(JSON.stringify(key))))return false;
 }
 return true;
}

async function saveInventory(rpc:(op:string,data?:any)=>Promise<any>,snapshot:any,action:Action,expected:number){
 const conflict=()=>error(409,'Outra operação atualizou os dados. Esta operação não foi registrada. Feche o formulário, confira os dados atualizados e tente novamente se necessário.');
 const actor=snapshot.user.id;
 for(let attempt=0;attempt<4;attempt++){
  const {user,state:original,revision}=snapshot;
  if(user.id!==actor||!allowed(user,action,original))return error(403);
  if(!independent(original,action,expected,revision))return conflict();
  let state;
  try{state=mutate(original,action,user.name+' ('+user.username+')',undefined,undefined,user.id);}
  catch(e){return error(400,e instanceof Error?e.message:undefined);}
  const scope=scopeOf(action,original);
  if(scope)state.events[0].writeScope={revision:revision+1,...scope};
  Object.assign(state.events[0],{actorId:user.id,labs:actionLabs(action,original)});
  if(action.type==='request')state.requests[0].authorId=user.id;
  if(action.type==='transfer'||action.type==='approveRequest')state.transfers[0].actorId=user.id;
  if('transfer' in action)state.transfers.find(t=>t.id===action.transfer).notes.at(-1).actorId=user.id;
  trackMinimum(original,state);
  try{
   await rpc('save',{state,revision,uid:user.id,...(action.type==='lab'?{manager:action.manager,lab:action.lab}:{})});
   return json({state:inventoryView(state,user),revision:revision+1});
  }catch(e){
   // Never retry timeouts or unknown outcomes. Only a rejected compare-and-swap is safe.
   if(!(e instanceof Response))return error(503,'Não foi possível confirmar a gravação. Consulte o histórico antes de repetir a operação.');
   if(e.status!==409||!scope)throw e;
   snapshot=await rpc('load');
   if(snapshot.revision<=revision)throw e;
  }
 }
 return conflict();
}
export default {fetch:(req:Request,env:any)=>serve(req,(op:string,p:any)=>remote(env,op,p))};

