# Atualização — Pix humanizado, fotos, canal de registro e remarketing

## Passo a passo depois do deploy
1. `npm run deploy` (o `wrangler.jsonc` agora usa `custom-worker.ts` + Cron Trigger de 1 min).
2. Configurar → Remarketing: o topo mostra "Cron ativo · último ciclo há Xs". Se ficar vermelho, o cron não está rodando.
3. Configurar → Mídia → **Canal de registro**: crie o canal, adicione o bot como admin (permitir postar), cole o @ ou ID e conecte.
   O banco se corrige sozinho (colunas novas em `ensure-schema.ts`); a migration `20261207000000_registry` também está incluída.
4. Rode `/api/telegram/keepalive` uma vez (ou espere o cron): ele reconecta o webhook com `channel_post` liberado.

## Legenda de mídia no canal
```
#hot p5 Danoninho
Legenda que o lead vai ver (opcional)
```
Categorias `#hot #mkt #linkhot #freefire` · prioridade `p1`–`p10` · resto da 1ª linha = label.
Sem tags: categoria padrão do robô, prioridade 5. Editar a legenda atualiza a mídia. Bot reage 👍.

## Campanha no registro de vendas
`https://t.me/SEU_BOT?start=nome_da_campanha` → aparece em "📢 Campanha". Sem parâmetro = Orgânico/Direto.

## Rodada 2 (chat da Aline, 05/12 23h)
- Mídia: procura em todas as chaves (fluxo ativo, robô, base) e, se nada, em qualquer mídia do robô. Falha de envio ou "nenhuma mídia cadastrada" vai para Logs e, com o canal conectado, para o canal (⚠️).
- Prévia grátis: 1 mídia por lead (constante `FREE_MEDIA_PER_LEAD` em conversation.ts). Depois disso o bot fecha com o Pix.
- "Me passa o vip", "como entro", "passa seu pix" fecham na hora; lead quente que pede para ver 3x também.
- HOT/LINK HOT: bloco de estilo no prompt (espelha o nível do lead, responde primeiro o que ele disse, sem desvio vazio, sem mandar "procurar o link no perfil"). A persona gravada no painel continua valendo; o bloco vem por cima.
