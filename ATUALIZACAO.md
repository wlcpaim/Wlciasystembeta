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

## Rodada 3 — remarketing
- O timeout agora conta da ÚLTIMA ATIVIDADE (mensagem do lead OU resposta do bot). Antes contava só da mensagem do lead, então com 2 min o remarketing saía colado atrás da resposta do bot.
- Texto do remarketing (quando não há mensagens fixas): continua o último assunto da conversa, no nível de safadeza do lead, usando o estilo HOT; não usa "sumiu/ainda está aí".
- Mensagens fixas no painel são enviadas literalmente (sem contexto). Para seguir a conversa, deixe o campo vazio.

## Rodada 4 — horário exato do remarketing
- 1º envio = última atividade + timeout; seguintes = envio anterior + intervalo (ancorado no horário programado, sem acumular atraso). Precisão ±30 s (cron de 1 min). Simulado: timeout 2 min / loop 2 min → envios a cada 120 s.

## Rodada 5 — nicho +18 explícito
- `hot-style.ts`: estilo explícito e humanizado (1ª pessoa/presente, sem eufemismo, vocabulário do lead, minúsculas/"kkk"/"tô"), usado no atendimento, na frase do Pix e no remarketing (HOT e LINK HOT).
- Fallbacks do Pix mais diretos. A persona salva no painel continua valendo; o estilo vem por cima.
- Rodada 6: MODO PUTARIA no hot-style (conduz a cena, palavrão liberado, venda no auge).
- Rodada 7: balões com tempo de digitação proporcional (mín 1,8s, máx 7s, 'digitando' contínuo), máx 3 balões, pausa entre eles, mídia com atraso; HOT_STYLE: tesão como produto, venda só quando ele pedir/no auge.
- Rodada 8 (auditoria): Gemini com safetySettings BLOCK_NONE (adulto) + temperatura 1.1; bloqueio de segurança não invalida mais a key; falha da IA responde em personagem (não 'probleminha técnico'); regra de venda do motor cognitivo não corta mais o clima.

## Atualização HOT — humanização e conversão responsável (2026-12-07)

- Refeito o prompt-base HOT para respostas curtas (1–2 frases), linguagem brasileira informal e menos repetição.
- Personagem definida como virtual/operada por IA; responde com transparência se perguntarem.
- Venda VIP orientada por intenção real, com preço, benefícios e condições cadastradas; sem falsa escassez ou insistência após recusa.
- Envio de mídia deixou de ter disparo aleatório por temperatura: prioriza pedido explícito ou sinal forte de interesse comercial, usando apenas arquivos autorizados e não repetidos.
- Ajustados os tempos de leitura/digitação no Telegram para reduzir esperas artificiais e manter variação moderada.
- Reforçada a interrupção do conteúdo sexual se houver dúvida ou sinal de menoridade.

Observação: a verificação completa de build depende da instalação das dependências do projeto. Nesta cópia, a checagem TypeScript não pôde ser concluída porque `node_modules` não está presente.
