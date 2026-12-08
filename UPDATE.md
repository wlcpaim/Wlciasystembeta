# UPDATE — BUILD 56 DASH-FINTECH (2026-12-08)

- Dashboard: visual fintech; menus só das rotas existentes (removidos Clientes/Remarketing duplicados, badge e dados fictícios).

# UPDATE — BUILD 55 FIX-ROUTES (2026-12-08)

- Dashboard novo em `(panel)/dashboard`; `(app)/dashboard` removido no build (clean-routes).
- globals.css atualizado com estilos `sb-*` do novo layout (páginas estavam sem CSS).
- Mantém o dashboard novo em `(panel)/dashboard`; remove o antigo `(app)/dashboard` (mesma rota /dashboard).
- Páginas bots/fluxos/gateways/mais mantidas.

# UPDATE — BUILD 53 PLAN-LADDER-1000 (2026-12-08)

- Catálogo **1000 planos** em escada de valor (entrada → meio → premium/vitalício).
- Preço final sempre derivado do **min/max do bot** (tier relativo 1–100).
- Menu 3–5 botões com valores **distintos**, cores por degrau e menos repetição de tema.
- Labels comerciais (completo + mimo, VIP 7/14/30, vitalício) para converter.

# UPDATE — BUILD 52 PLAN-MENU (2026-12-08)

- Intent: `isPlanAsk` detecta "quais planos / pacotes / opções / menu".
- Pedido de planos dispara menu de **3 a 5 botões** contextuais (não só texto).
- Modo IA ignora PlanButton solitário no banco; usa catálogo adaptado ao min/max.
- Reenvio do menu se o lead pedir planos de novo.

# UPDATE — BUILD 51 PLANOS-500 (2026-12-08)

- Catálogo expandido para **520 planos** distintos (packs, VIP, ao vivo, áudio, custom).
- Preços **escalam** para o min/max do painel (não colapsam em um valor só).
- Menu contextual garante preços diferentes entre os botões.
- PIX no clique usa o mesmo preço adaptado do botão.

# UPDATE — BUILD 50 MOTORS-8 (2026-12-08)

Meta ≥8/10 por motor (código):
- Gemini: timeout 14s, max 4 attempts, budget 28s, exhaustive off
- Webhook UX: typing delay menor (menos risco de timeout Telegram)
- Media: prioriza fileId pronto + heat match
- Intent: mais sinais de compra/valor
- Remarketing/psych/postprocess (49) mantidos

# UPDATE — BUILD 49 RE (2026-12-08)

Engenharia reversa:
- Remarketing: não convida Pix no silêncio; strip preço; fallback silenceCopy.
- Postprocess: strip admissão de IA/bot/personagem virtual.
- Psych + vendas (builds anteriores) mantidos.

# UPDATE — BUILD 48 PSYCH (2026-12-08)

- Novo motor `sales-psychology.ts`: fase (hook→close), readiness 0–10, quando enviar mídia, soft tease VIP, silêncio.
- Integrado em conversation (amostra psicológica + beat humano no prompt).

# UPDATE — BUILD 47 E2E (2026-12-08)

Ponta a ponta:
- Cognitive: mustSell não manda inventar Pix; fechamento só com ask_price/ready_to_buy no texto.
- HOT_STYLE + postprocess: remove R$/Pix inventados em conversa normal.
- Builds anteriores: 1 rewrite, planos clamp, catálogo, explicitBuy, humano, 10k HOT.

# UPDATE — BUILD 46 PRO (2026-12-08)

Auditoria → código:
- HOT agent: humana real; proibido inventar preço/Pix; conversão só com pedido do lead.
- 1 reescrita IA por turno (precision XOR real-context) → menos 503/timeout.
- Catálogo de planos clampado no min/max do painel.
- Pipeline/dynamicContext sem empurrar preço; intents de compra ampliados (builds anteriores).

# UPDATE — BUILD 45 SALES-LOCK (2026-12-08)

- Fluxo de venda cruzado: compra explícita inclui preço/acesso; "já paguei" não gera PIX novo.
- READY ampliado (quero vip/pack/pix/fechar); PRICE sem confusão com barato/caro.
- Menu/PIX sobem stage para closing; catálogo + callback cat: operacionais.

# UPDATE — BUILD 44+++ ALIGN HOT (2026-12-08)

- Cognitive HOT alinhado: se o lead pergunta, responde com afirmação (não devolve pergunta).
- pickBest penaliza contra-pergunta; compose não empilha pull interrogativo em cima de pergunta.
- matchContext prioriza tópicos específicos e respostas afirmativas; reduz genéricos put_/x_/y_.

# UPDATE — BUILD 44++ MVP PLANOS (2026-12-08)

- Catálogo MVP `plan-catalog.ts`: **103 planos** (packs, vídeos, ao vivo+zap, VIP 7/15/30/60, personalizados) com tags de contexto.
- Menu de planos contextual: escolhe até 6 planos alinhados ao que o lead falou; callback `cat:` gera PIX.
- Cognitive HOT mantém ~10k contextos; planos e HOT passam a trabalhar no mesmo vocabulário (cuzinho, buceta, ao vivo, VIP…).

# UPDATE — BUILD 44+ (2026-12-08)

- Cognitive HOT ampliado para **~10.000 contextos** (3304 tópicos × 3): partes A–G, putaria explícita e variações avançadas.

# UPDATE — BUILD 44 (2026-12-08)

- Cognitive HOT: +1089 contextos explícitos (total 3510). Putaria progressiva sem censura.
- Planos inteligentes: ao vivo+WhatsApp (~R$80), packs cuzinho/buceta/foto+vídeo, VIP 7/15/30/60 dias. Desconto só sob objeção/Pix anterior.
- PIX continua só com pedido explícito. Gemini: +1 modelo por key no fallback (503/timeout).

# UPDATE — BUILD 43++++ (2026-12-08)

- BUG MÁXIMO: plano/PIX sem pedido — removido. `shouldCreatePix` só com compra explícita (ask_price, ready_to_buy, isBuySignal).
- Funil: `forceOffer` desligado (não força mais PIX no 4º–7º turno).
- BUY_SIGNAL mais restrito (não dispara em "valor"/"pago" soltos).

# UPDATE — BUILD 43+++ (2026-12-08)

- URGENTE conversão: identidade SEMPRE humana. Removido "personagem virtual/IA" de cognitive-hot, hot-style, agents/hot, cognitive, precision-gate.
- Precision gate agora REJEITA resposta que admite IA/bot/virtual quando o lead pergunta.
- +1152 contextos (total 2421): identidade humana, videochamada/áudio/pack venda, closes, objeções, pontes de conversão.
- Ofertas por serviço + low-ticket (build anterior) mantidas.

# UPDATE — BUILD 43++ (2026-12-08)

- Ofertas adaptativas por serviço: detecta videochamada, áudio, vídeo, foto, pack, personalizado e VIP; preços realistas a partir do low-ticket (ex.: videochamada ~3–6,5× o mínimo).
- Labels de plano contextualizadas ao serviço pedido; sem restrição de conteúdo (+18).
- Unique constraint /start: 8 tentativas de reencontro + fallback final (corrige log de P2002).
- Precision gate: âncora mais tolerante a respostas curtas provocantes (menos "sem âncora → cog").

# UPDATE — BUILD 43+ (2026-12-08)

- Cognitive HOT: +726 contextos (total 1269 = 423 tópicos × 3). Novo `cog-contexts-d.ts` (conversa fluida, desejo, fantasia, roleplay, objeções, mídia, closes).
- Removidas restrições duras de resposta (áudio, videochamada, encontro, endereço, rosto): respostas mais abertas e fluídas, redirecionando ao VIP sem recusa seca.

# UPDATE — BUILD 43 (2026-12-07)

- O JSON de auditoria agora inclui `historico_conversas` (todas as mensagens lead/bot de cada conversa do período) e `status_log`.
- Novo `GET /api/trace?format=status`: mostra se o log está gravando (total, último evento, último erro de gravação). Painel `/auditoria` avisa quando não há eventos.
- Falha de gravação do log não é mais silenciosa (fica no status) e a tabela é recriada/alterada na próxima tentativa.

# UPDATE — BUILD 42 (2026-12-07)

- Corrige erro "Unique constraint failed (telegramUserId, chatId, botId)" no /start: ao perder a corrida de criação, a conversa é reencontrada com até 5 leituras espaçadas (antes 1 só, falhava com cache/réplica).

# UPDATE — BUILD 41 LOG DE AUDITORIA COMPLETO (2026-12-07)

- Cada passo depois do /start é gravado em `EngineTrace` (coluna nova `data` com texto/decisões completos, hora real de cada etapa). Motores: webhook, start, ia (API×chat), cognitive, funnel, media, precision, realctx, humanize, context, pix, plans, send (leitura, digitação, cada balão, mídia), remarketing, retry.
- Baixar o JSON: painel `/auditoria` (botão **Baixar JSON**) ou `GET /api/trace?format=json&download=1[&hours=24][&lead=<id>][&bot=<id|main>][&since=<ISO>]`.
- O JSON traz: `diagnostico` (problemas + sugestão), `sessoes_resumo` (1 linha por /start), `motores`, `apis_x_chats`, `leads → sessoes → turnos → eventos` passo a passo.
- Diagnósticos automáticos: start_delay_fora, start_sem_saudacao, latencia_alta, turno_sem_resposta, humanize_repetida/sem_ancora, contexto_final_falhou, balao_longo, envio_falhou, pix_falhou, midia_pedida_nao_enviada, api_instavel, api_lenta, cog_muito_usado, muitas_reescritas.
- Rodada de testes: `Zerar log` no painel (ou `DELETE /api/trace`) → rodar os 4 leads com 10+ /start → baixar o JSON → enviar para ajuste.
- Lógica pura em `src/lib/audit-analysis.ts`; limites ajustáveis em `LIMITS`. Auditoria nunca derruba o atendimento (erros engolidos). Retenção 7 dias.

# UPDATE — BUILD 40 COGNITIVE HOT 543 CONTEXTOS + ÚLTIMA OPÇÃO (2026-12-07)

- Funil da resposta: TODAS as APIs × TODOS os 4 chats (7×4, `exhaustive`) → precisão → contexto real → só então Cognitive HOT. Orçamento 50s (limite do webhook do Telegram), 9s por tentativa; 429/quota passam na hora para a próxima.
- Cognitive HOT nunca mais assume o turno antes da IA (`COG_ONLY_LAST_RESORT`); removido o pulo antecipado do BUILD 39.
- Filtro inteligente `cog-contexts*.ts`: 181 tópicos × 3 faixas de calor = 543 contextos (conversa/pessoal, flerte +18, vendas/objeções/suporte). Normaliza o texto (acento, letras repetidas), escolhe o tópico mais específico, evita repetir o que o bot já disse, responde dois assuntos na mesma fala e no fechamento acrescenta o fecho de venda. Sem preço/link nas respostas.
- Sem tópico casado, segue a árvore antiga do painel.

# UPDATE — BUILD 39 OTIMIZAÇÃO (2026-12-07)

- Resposta do lead não espera mais 40s com as APIs fora: se nenhuma API está disponível, o Cognitive HOT responde direto; com cog ligado o orçamento da IA caiu para 20s (antes 40s).
- Cognitive HOT ancora em mais perguntas reais dos chats: "fuder/fudeu/meter", "peladinha/calcinha/roupa", "cuzinho/bunda", idade, nome, cidade, namorado(a) (antes caíam em "o que você imagina que tem lá dentro?").

# UPDATE — BUILD 38 IDs + FUNIL DE AUDITORIA DOS MOTORES (2026-12-07)

- IDs: cada API = `api001…` (posição na lista de keys); cada chat = `cht-gem3.8`, `cht-gem3.6`, `cht-gem3.5l`, `cht-gem3.1l` (`ai-models.ts`).
- Nova tabela `EngineTrace` (criada sozinha, retenção 7 dias) — `src/lib/trace.ts`. Cada resposta registra: funil (fase/intent/calor), tentativa de chat (apiId, chatId, ms, erro), origem (ia/cog), precisão, contexto real, humanize e checagem final de contexto (`context/final` ok=false → resposta fora do contexto ou repetida).
- Motores etiquetados: ia, start, precision, realctx, pix, remarketing, audit.
- Rota `GET /api/trace?lead=<conversationId>&hours=24&limit=100` → resumo por motor/etapa, por API+chat (falhas e tempo médio) e eventos.

# UPDATE — BUILD 37 SÓ 4 MODELOS (2026-12-07)

- Modelos permitidos, do mais avançado ao mais limitado: gemini-3.8-flash → gemini-3.6-flash → gemini-3.5-flash-lite → gemini-3.1-flash-lite.
- Cada key começa pela melhor versão que responde; ao falhar desce para a seguinte (e o robô de saúde volta a testar as mais avançadas).
- Estado de saúde reiniciado (`ai_health_v2`) porque os índices das versões mudaram.

# UPDATE — BUILD 36 AUDITORIA DOS MOTORES (2026-12-07)

Divergências achadas e corrigidas:
1. Uma chamada podia durar até ~130s por key (6 versões × 22s) e estourar o watchdog de 120s do lead → agora há ORÇAMENTO TOTAL por chamada (`budgetMs`, padrão 40s) e no máximo 2 versões por key por chamada (o robô de saúde testa as demais).
2. Timeouts de quem chamava (precisão 6s, contexto real 6s, Pix 8s) abandonavam a chamada, mas ela seguia rodando em segundo plano gastando cota e penalizando keys → agora o `budgetMs` encerra a chamada junto e `budget_exhausted` NUNCA penaliza a key.
3. Reescritas (precisão/contexto real) rodavam mesmo com todas as APIs fora, e sobre respostas já prontas do Cognitive HOT → agora são puladas (`aiAvailable()` e `usedCog`).
4. Estado de saúde (cron × atendimento) podia se sobrescrever → merge por slot (`upd`), vence a alteração mais recente.
5. Orçamentos: /start IA 25s, remarketing 12s, audit 30s, Pix 8s.

# UPDATE — BUILD 35 UMA API POR /START (2026-12-07)

- Cada /start gera um `startId` (ST-…) e reserva a API usada há MAIS tempo (LRU), de forma atômica no Postgres (`FOR UPDATE SKIP LOCKED`): /starts simultâneos pegam APIs diferentes.
- Tabelas novas (criadas sozinhas): `ApiUse` (último uso por API) e `ApiAssign` (conversa → API/startId).
- A conversa usa a API reservada primeiro; as outras seguem de fallback. Se outra responder no lugar, a conversa passa a ficar nela.
- APIs em lista de espera/estabilizando (build 34) nunca são reservadas, salvo se todas estiverem fora.
- Log `start.api` mostra `startId → API n`.

# UPDATE — BUILD 34 ROBÔ DE SAÚDE DAS APIs (2026-12-07)

- `ai-health.ts` / `ai-health-runner.ts`: estado por key (ok → lista de espera → estabilizando → ok), persistido em Setting `ai_health_v1`.
- /start dispara check de TODAS as APIs em paralelo e posta no canal de registro (`ok ok ok ... 7/7 OK`), intervalo mínimo 2 min; não atrasa o lead.
- Falha: key sai do fallback, é retestada trocando a versão do chat (modelo) até responder; após 3 testes OK seguidos volta ao fallback.
- Cron (1/min): retesta fila de espera; varredura geral a cada 10 min (só avisa se houver problema).
- `gemini.ts`: cada key começa pela versão que está funcionando; keys em espera vão para o fim da ordem (último recurso).
- Cognitive HOT: respostas ancoradas para "tudo bem / e vc", "o que faz", "já gozou" (antes caíam em "me diz com detalhe").
- Rotas: GET /api/ai-health (estado), POST /api/ai-health (rodar check agora).

# UPDATE — BUILD 32 OTIMIZADO (2026-12-07)

## Correções e melhorias aplicadas

### 1. Race condition /start (Unique constraint)
- `getOrCreateConversation` agora sempre re-busca após falha de create (P2002 ou qualquer erro de concorrência).
- Evita crash em leads simultâneos no mesmo bot.

### 2. Fallback Gemini free-tier (4+ modelos)
- Ordem prioritária: `gemini-2.0-flash` → `gemini-1.5-flash` → `gemini-1.5-flash-8b` → `gemini-2.0-flash-lite` → `gemini-3.5-flash` → `gemini-3.1-flash-lite`.
- Mais tentativas (MAX_ATTEMPTS = 6) e timeout por tentativa 22s.
- Preferência por modelos com maior cota gratuita.

### 3. Tempo de resposta
- Timeout AI no /start: 5s → 28s.
- Lead-lock watchdog: 75s → 120s (cobre fallbacks completos).
- Cognitive HOT entra após 2 falhas de IA (antes 3).

### 4. Cognitive HOT expandida
- Adicionado MORE3 com dezenas de novos intents: media_ask, plan_ask, scarcity, social_proof, soft/hard_close, objection_*, teasing, after_media/plan, hesitation, compliment, goodbye.
- Centenas de reações/puxadas/closes profissionais de vendas + humanização.

### 5. Objetivos de fluxo
- Leads simultâneos sem travamento (lock por lead + recovery de unique).
- /start estável sob carga.
- Fallback multi-modelo + Cognitive HOT autônoma com contexto de vendas.
- Presets de planos e geração Pix mantidos (estrutura já funcional).

## Correções extras (relatório 19:51 + chats)
- Fallback de modelo troca também em 429/quota (não fica preso no gemini-3.5-flash).
- /start usa AI só em 8% (recepção estática prioritária).
- Cognitive HOT assume na 1ª falha de IA no HOT — resposta imediata, sem timeout Telegram.
- Observabilidade de modelos free no health.

## Próximos
- Ajustar prompts de persona após testes.
- Validar Pix em produção.


