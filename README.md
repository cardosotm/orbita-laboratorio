# Órbita · Demonstração

Aplicação de estoque e produção para dois laboratórios. Esta versão usa React, Cloudflare Workers e PostgreSQL no Supabase. O código é público. O acesso à aplicação exige login.

## Preparação

Use Node.js 24 e execute `npm ci`, `npm test` e `npm run build`. Os testes usam um banco PostgreSQL temporário com PGlite. A execução de `npx wrangler deploy --dry-run` confere o pacote sem publicar.

## Ambiente de demonstração

Use um projeto Supabase exclusivo. Aplique `sql/001.sql` no editor SQL como proprietário. A função de integração exige acesso de servidor. Mantenha as tabelas no esquema privado e o pgcrypto em extensions.

Configure SUPABASE_URL e SUPABASE_SECRET_KEY como segredos do Worker. Use uma chave de servidor exclusiva desse projeto. Não coloque segredos nas variáveis do frontend ou em arquivos versionados.

A carga inicial usa `node seed.mjs` com as mesmas variáveis de ambiente e um arquivo local privado em `private/seed.json`. A operação recusa sobrescrever um banco já populado. Nunca publique o arquivo de carga, senhas, cópias SQLite ou dados pessoais. A configuração inicial pela interface está desabilitada.

## Atualizações

Conecte o repositório ao Workers Builds com produção na branch main. Use `npm test && npm run build` para compilar e `npx wrangler deploy` para publicar. Desative builds de branches externas com acesso a segredos. Uma publicação de código não executa carga de dados nem migrações.

Para atualizar as telas e regras a partir de um projeto local irmão chamado orbita, use `node sync-local.mjs`, revise o diff e teste antes de enviar. O servidor da demonstração tem integração própria em worker.ts. Revise mudanças nas APIs separadamente.

A versão de demonstração armazena o estado de estoque em um documento JSONB com controle de revisão. Antes do uso operacional, valide volume, concorrência, restauração de backups e limites de recursos.

