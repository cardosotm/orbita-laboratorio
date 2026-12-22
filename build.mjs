import {build} from 'esbuild';
import {mkdirSync,writeFileSync} from 'node:fs';
mkdirSync('dist',{recursive:true});
await build({entryPoints:['main.tsx'],bundle:true,jsx:'automatic',minify:true,outfile:'dist/app.js',define:{'process.env.NODE_ENV':'"production"'}});
writeFileSync('dist/index.html','<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Órbita | Gestão de Laboratórios · Demonstração</title><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"></head><body><div id="root"></div><script src="/app.js" defer></script></body></html>');
writeFileSync('dist/_headers',`/*
  X-Robots-Tag: noindex, nofollow
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
  Content-Security-Policy: default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'
`);
