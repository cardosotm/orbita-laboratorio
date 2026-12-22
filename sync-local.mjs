import {mkdirSync,copyFileSync,readdirSync,readFileSync,writeFileSync} from 'node:fs';
for(const dir of ['app/components','lib'])mkdirSync(dir,{recursive:true});
for(const file of ['app/page.tsx','app/globals.css','lib/contracts.ts',
 ...readdirSync('../orbita/app/components').filter(x=>x.endsWith('.tsx')).map(x=>'app/components/'+x),
 ...readdirSync('../orbita/lib').filter(x=>x.endsWith('.mjs')).map(x=>'lib/'+x)]){
 copyFileSync('../orbita/'+file,file);
}
const file='app/components/UsersPanel.tsx';
writeFileSync(file,readFileSync(file,'utf8').replaceAll('mínimo de 3 caracteres','mínimo de 12 caracteres').replaceAll('minLength={3} maxLength={72}','minLength={12} maxLength={72}'));
const login='app/components/AuthGate.tsx';
writeFileSync(login,readFileSync(login,'utf8').replace(/Ex\.: [a-zA-Z0-9._-]+/,'Ex.: operador'));
