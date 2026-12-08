# WlcBot Official 11

Sistema de vendas no Telegram com agentes de IA, múltiplas chaves Gemini, PIX SyncPay e gestão de leads.

## Stack e deploy

- Next.js 15 + React 19
- Prisma ORM 6.19 com PostgreSQL
- Supabase PostgreSQL e Storage
- Cloudflare Workers via OpenNext (não usar o adaptador legado `@cloudflare/next-on-pages`)
- Runner Telegram em processo separado (VPS/serviço persistente)

## Configuração local

```bash
npm install
cp .env.example .env
# Preencha DATABASE_URL com a senha real do PostgreSQL Supabase.
# Preencha SUPABASE_SERVICE_ROLE_KEY para habilitar upload de mídia.
npm run db:generate
npm run db:migrate
npm run dev
```

O arquivo `.env` nunca deve ser enviado ao Git. A `SUPABASE_SERVICE_ROLE_KEY` e a senha PostgreSQL são segredos de servidor.

## Supabase

1. Abra o projeto `dafaaqwlaqvwntevhjhp` no Supabase.
2. Em **Project Settings → Database**, copie a connection string PostgreSQL e substitua `YOUR_DATABASE_PASSWORD` em `DATABASE_URL`.
3. Aplique as migrations versionadas com `npx prisma migrate deploy`.
4. Em **Storage**, crie um bucket público chamado `wlc-media` (ou altere `SUPABASE_STORAGE_BUCKET`).
5. Em **Project Settings → API**, copie a `service_role` key para `SUPABASE_SERVICE_ROLE_KEY`. Ela é somente servidor e nunca pode receber prefixo `NEXT_PUBLIC_`.

A `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` fornecida é usada pelos helpers SSR/browser. A aplicação mantém o Prisma como camada principal de acesso aos dados; não foi feita uma reescrita de todas as consultas para Supabase JS.

## Migração do banco atual

O projeto recebido continha um único `prisma/schema.prisma` usando SQLite. Ele foi convertido para PostgreSQL e a migration inicial está em `prisma/migrations/20261201000000_init_postgresql/`.

Se já houver dados no `dev.db`, exporte-os e migre-os antes de apontar a aplicação para produção. `prisma migrate deploy` cria a estrutura, mas não copia automaticamente os dados do SQLite.

## Cloudflare Workers

Este projeto usa Next.js com APIs dinâmicas, Prisma e dependências Node. Para preservar essas funcionalidades, o alvo configurado é **Cloudflare Workers com OpenNext**, não um Pages estático nem o adaptador legado `@cloudflare/next-on-pages`.

```bash
npm run preview
npm run deploy
```

Configure no Worker, em **Settings → Variables and Secrets**:

- `DATABASE_URL` — secret com a connection string PostgreSQL Supabase.
- `NEXT_PUBLIC_SUPABASE_URL` — URL do projeto (já declarada como variável pública no `wrangler.jsonc`).
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — publishable key (já declarada como variável pública no `wrangler.jsonc`).
- `SUPABASE_SERVICE_ROLE_KEY` — secret de servidor para Storage.
- `SUPABASE_STORAGE_BUCKET` — `wlc-media` (já declarado no `wrangler.jsonc`).

Para builds executados em CI, cadastre também as duas variáveis `NEXT_PUBLIC_*` no ambiente de build, pois o Next.js incorpora variáveis públicas no bundle durante a compilação.
- As demais chaves de Gemini/SyncPay conforme os módulos usados.

Também é possível cadastrar segredos via Wrangler:

```bash
npx wrangler secret put DATABASE_URL
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
```

## Cenário da landing (Cenário Studio → landing)

A landing (`/`) é um iframe de `/cenario2/index.html`: o pacote exportado pelo **Cenário Studio** (projeto `wallacebuilderiso`) ligado a dados reais de `/api/cenario`.

```bash
# 1. No Cenário Studio: "Baixar página" (ZIP). Não precisa extrair.
# 2. Na raiz do WlcBot:
npm run cenario:install -- ./cenario-pagina.zip   # troca public/cenario2 inteiro (backup em .cenario-backup/) e valida
npm run deploy
npm run cenario:check                             # a qualquer momento: arquivos, PNGs, conexão e contrato today/health
```

- O ZIP já vem completo: header com funil do dia, gráfico, preloader, comportamento, navegação e conexão. Nada para configurar.
- `connection` (`endpoint`, `pollMs`, `retryMs`, `pauseWhenHidden`) está embutido no `index.html` do pacote; `?api=URL` troca o endpoint em teste.
- `public/_headers` mantém `/cenario2/` sem cache (index, js, css, json) para a atualização aparecer logo após o deploy.
- `public/cenario/` e `src/components/cenario` são a landing antiga, mantidas só para voltar se precisar.

## Bot do Telegram (duas formas)

### 1. Webhook no Cloudflare (recomendado para deploy)

Após o deploy:

1. Vá em `/configurar` → cole e **Conecte** o token do BotFather.
2. Clique em **Ativar Webhook**.

Isso registra `https://SEU_DOMINIO/api/telegram/webhook` no Telegram.
Mensagens (`/start`, texto, mídia) passam a ser processadas pelo Worker.

Endpoint manual:
```bash
curl -X POST https://SEU_DOMINIO/api/telegram/set-webhook
```

#### Keepalive 24h (reconecta sozinho a cada 1 min)

O endpoint `/api/telegram/keepalive` verifica se o webhook está online e reconecta se necessário.

**Opção mais fácil (sem servidor):**  
Crie um job em [cron-job.org](https://cron-job.org) (grátis) apontando:

- URL: `https://SEU_DOMINIO/api/telegram/keepalive`
- Intervalo: a cada 1 minuto
- Método: GET

**Ou script local/VPS:**
```bash
* * * * * node /caminho/scripts/keep-bot-alive.mjs https://SEU_DOMINIO
```

### 2. Runner com polling (VPS / serviço persistente)

Necessário se você quiser **follow-ups automáticos** e expiração periódica de PIX em background.

```bash
npm run bot
```

O runner remove o webhook automaticamente e usa long-polling.
A API web e o runner compartilham o mesmo PostgreSQL.

### SyncPay (PIX)

Campos obrigatórios da API (`name`, `document/CPF`, `email`, `phone`) são preenchidos automaticamente com dados fictícios válidos.  
Não é necessário pedir CPF/e-mail/telefone ao lead. Basta ter `client_id` + `client_secret` salvos no painel.

O webhook de pagamento fica em `/api/webhook/syncpay` e usa a URL pública salva ao ativar o webhook do Telegram.

## Armazenamento de mídia

Uploads novos são enviados ao Supabase Storage e a URL pública é salva no campo `Media.localPath`. O runner envia a URL ao Telegram. Registros antigos que apontam para `public/uploads` continuam sendo legados locais e precisam ser enviados ao Storage se forem necessários no ambiente de produção.

## Mais bancos/esquemas

O ZIP recebido contém apenas um schema Prisma (SQLite), não nove arquivos ou nove schemas independentes. A migration incluída cobre somente os modelos encontrados nesse arquivo. Os demais oito schemas precisam ser enviados para que sejam integrados sem inventar tabelas nem misturar estruturas.
