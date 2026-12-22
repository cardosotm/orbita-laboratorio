import {readFileSync} from 'node:fs';
const {SUPABASE_URL:url,SUPABASE_SECRET_KEY:key}=process.env;
if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)||!key?.startsWith('sb_secret_'))throw Error('Configure o projeto de demonstração e a chave do servidor.');
const seed=JSON.parse(readFileSync('private/seed.json','utf8'));
const response=await fetch(url+'/rest/v1/rpc/orbita_demo',{method:'POST',redirect:'error',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({op:'seed',p:seed})});
if(!response.ok)throw Error('Falha na carga inicial. HTTP '+response.status);
const result=await response.json();
if(!result.ok)throw Error('Carga recusada. Verifique se o banco já foi inicializado.');
console.log('Demonstração inicializada.');
