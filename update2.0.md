# update2.0.md — Wlciasystembeta (bot de vendas Telegram)

> Arquivo de continuidade. Cole no chat de IA para ele saber **onde paramos**, executar o próximo item e **marcar o check**.

---

## 0. INSTRUÇÕES PARA A IA (leia primeiro)

Você é o engenheiro deste projeto (Next.js + Prisma + Gemini + Cloudflare/OpenNext). Siga **sempre**:

1. Leia este arquivo inteiro e o ZIP do projeto anexado.
2. Diga em **1 linha** onde estamos: `Estamos na Etapa X, próximo item X.Y — <nome>`.
3. Execute **somente** o próximo item `[ ]` (ou o que o Wallace pedir). Menor alteração possível; não mexa em outras partes.
4. Valide (tipos/sintaxe/teste isolado; rode `npm run build` quando houver `node_modules`).
5. **Marque o check** no item: `- [x] X.Y — nome (BUILD N, AAAA-MM-DD)`.
6. Atualize a seção **1. ESTADO ATUAL** e acrescente uma linha em **9. HISTÓRICO**.
7. Entregue **ZIP atualizado do projeto** + este `update2.0.md` atualizado (incluir o md na raiz do projeto).
8. Resposta curta: máx. 2–3 linhas, sem listas longas, sem sugestões fora do pedido. Pergunte só se faltar algo indispensável.

**Fora de escopo (decisão do Wallace):** segurança e exigências do gateway de pagamento atual (CPF, idempotência). Não alterar.
**Mantém sempre:** transparência de IA (se perguntarem, é personagem/assistente virtual) e corte imediato de menor de idade.
**Não invente:** se um arquivo não estiver no ZIP (ex.: `schema.prisma`, `wrangler`), diga e peça.

### Comandos do Wallace (atalhos)
- `status` → mostra Estado Atual + próximos 3 itens.
- `continuar` → executa o próximo `[ ]`.
- `fazer 2.1` → executa esse item específico.
- `marcar 1.3` → só marca o check (sem código), registrando no Histórico.
- `desmarcar 1.3` → volta para `[ ]`.

---

## 1. ESTADO ATUAL (a IA atualiza a cada update)

- **Último build entregue:** 30 (`Wlciasystembeta-BUILD-30-FUNIL-ATIVO`) — build completo ainda **não** rodado (ambiente sem rede/`node_modules`).
- **Etapa atual:** 2 — Primeira venda real (2.1 feito; Etapa 1 ainda aguarda 1.0 build e 1.6 aceite)
- **Próximo item:** 1.0 — Rodar build completo no ambiente do Wallace / 1.6 aceite; depois 2.2
- **Meta imediata:** primeira venda real (lead recebe oferta e gera Pix sem pedir preço).
- **Bloqueios conhecidos:** zip sem `schema.prisma`/`wrangler`; IA (Gemini) falhando em parte das mensagens (causa a confirmar no log `cognitive-hot assumiu`).

---

## 2. MAPA DO PROJETO (onde mexer)

| Área | Arquivo(s) em `src/lib` |
|---|---|
| Orquestração da conversa | `conversation.ts`, `conversation-start.ts`, `conversation-repo.ts` |
| Detector de intenção (fonte única) | `intent.ts` — não criar regex de intenção fora dele |
| Cognitivo (estratégia/pack de contexto) | `cognitive.ts`, `precision-gate.ts`, `postprocess.ts`, `humanize.ts` |
| Plano B (fallback sem IA) | `cognitive-hot.ts`, `cognitive-hot-store.ts`, `flow-mode.ts` |
| IA / chaves Gemini | `gemini.ts` (temperatura em `generationConfig`) |
| Persona / prompts | `agents/hot.ts`, `agents/*.ts`, `hot-style.ts` |
| Ofertas (novo) | `offer-engine.ts` + integração em `payment.ts` |
| Pagamento / Pix | `payment.ts`, `syncpay.ts`, `pix-copy.ts`, `plan-buttons.ts` |
| Entrega / mídia | `delivery.ts`, `media.ts`, `sales.ts` |
| Remarketing / filas | `remarketing.ts`, `retry-queue.ts`, `start-delay.ts`, `periodic.ts` |
| Telegram | `telegram-webhook-handler.ts`, `bot-handler.ts`, `telegram.ts` |
| Concorrência / banco | `lead-lock.ts`, `db.ts`, `ensure-schema.ts` (config em tabela `Setting`, sem migrations) |

---

## 3. AUDITORIA — NOTAS (atual → meta)

Nota geral: **5,5 → 6,0 (após BUILD 24)** → 7,5 (1ª venda) → 9 (profissional multi-nicho)

| Motor | Atual | Meta |
|---|---|---|
| Cognitivo (intenção/estratégia) | 7 | 9 |
| IA / Gemini multi-key | 7,5 (era 7) | 9 |
| Motor de ofertas (novo) | 7 | 9 |
| Motor de conversa | 6 | 9 |
| Início de conversa (/start) | 6 | 8 |
| Telegram / webhook / retry | 6 | 8 |
| Entrega / mídia* | 6 | 8 |
| Remarketing* | 6 | 8 |
| Plano B (Cognitive HOT) | 5 | 8 |
| Memória de contexto do agente | 6 (era 4) | 9 |
| Treino do agente (exemplos) | 4 | 9 |
| Concorrência (lead-lock) | 4 | 9 |
| Banco / schema | 4 | 9 |
| Avaliação / testes | 2 | 8 |

\*lidos só por cima — nota provisória.

---

## 4. ACHADOS PRINCIPAIS

1. **Contexto pobre:** o prompt recebe só 3 falas do lead + 2 do bot, cortadas em 80 caracteres (`buildContextPack` em `cognitive.ts`). Sem perfil do lead; `/start` zera a sessão (`conversation.ts`).
2. **Intenção duplicada:** regras separadas em `cognitive`, `cognitive-hot`, `precision-gate`, `conversation` → inconsistência (causa do bug "kkk bugada").
3. **Aleatoriedade:** temperatura 1,1 (`gemini.ts`) + falas do plano B sorteadas por `Math.random` → respostas fora do assunto.
4. **Funil passivo:** Pix/planos só saem se o lead pede preço/compra ou heat ≥ 6 com ≥ 5 msgs. Quase ninguém chega lá.
5. **Prompt empilhado e contraditório:** persona + HOT_STYLE + instrução cognitiva + pack; "não trate tudo como venda" × gatilho de venda.
6. **Plano B domina:** nos prints quase tudo veio do Cognitive HOT → a IA está falhando; causa não confirmada.
7. **Infra:** lock em memória não vale entre instâncias do Worker; schema em runtime; ~31 `as any`/`@ts-ignore`; zero testes.
8. **Atenção "presentinho":** o nome da oferta promete bônus; só é entregue se existir nos entregáveis do fluxo.

---

## 5. CHECKLIST DE EVOLUÇÃO

Legenda: `[x]` feito · `[ ]` pendente · `[~]` em andamento

### ETAPA 0 — Concluído
- [x] 0.1 — Corrigir build: `pick` não definido em `conversation.ts` (BUILD 19, 2026-12-07)
- [x] 0.2 — Motor de ofertas dinâmicas: valor por potencial de compra, descida até o mínimo, nome contextual (`offer-engine.ts`) (BUILD 20, 2026-12-07)
- [x] 0.3 — Chat redondo: "Oi" duplicado (claim atômico + descarte de saudação atrasada), "pra de enrolar", reação repetida, palavras com sufixo (bucetinha/peitinho), aberturas com gênero/atividade inventada (BUILD 21, 2026-12-07)
- [x] 0.4 — "kkk bugada" não é reclamação (também em `conversation.ts`) (BUILD 22, 2026-12-07)
- [x] 0.5 — Auditoria completa e plano de evolução (documento + este arquivo) (2026-12-07)
- [x] 0.6 — Contexto 100% a partir do log da conversa 8547760305 (BUILD 25, 2026-12-07)

### ETAPA 1 — Contexto de verdade (agente que entende e lembra)
- [ ] 1.0 — (pendente: precisa rodar no deploy/ambiente do Wallace; aqui não há rede) Rodar `npm run build` completo e corrigir erros; consultar log `cognitive-hot assumiu` e achar por que a IA falha (quota, modelo, bloqueio ou timeout)
- [x] 1.1 — (BUILD 24, 2026-12-07; `lead-profile.ts`, chave `leadprofile:<bot>:<telegramUserId>`, injetado no `CONTEXT_PACK`) **Perfil persistente do lead** (`lead-profile.ts`): interesses, valor citado, objeções, mídia vista, etapa, tom. Guardar em `Setting` (`leadprofile:<telegramUserId>`), sobreviver ao `/start`, injetar no `CONTEXT_PACK` como fatos
- [x] 1.2 — (BUILD 26, 2026-12-07) **Detector de intenção único** (`intent.ts`: `classifyIntent` + predicados) usado por `cognitive`, `conversation`, `cognitive-hot`, `precision-gate` e `pix-copy`; regex duplicadas removidas
- [x] 1.3 — (BUILD 24, 2026-12-07) **Temperatura 0,8** em `gemini.ts`. `maxOutputTokens` ficou de fora de propósito (risco de cortar resposta em modelos com raciocínio)
- [x] 1.4 — (BUILD 27, 2026-12-07; `cognitive-hot.ts`: `pickBest` por pontuação, `casualize` determinístico) **Plano B sem sorteio:** escolher fala por pontuação de contexto (intenção × calor × etapa × o que o lead disse), não `Math.random`
- [x] 1.5 — **Janela maior** (BUILD 24) + **resumo rolante** extrativo em `buildContextPack` (`cognitive.ts`): falas antigas viram `resumo_lead`/`resumo_bot` (até 180 chars, sem IA); janela recente 6+3 mantida (BUILD 28, 2026-12-07)
- [x] 1.7 — (BUILD 29, 2026-12-07; `real-context.ts` + `enforceRealContext` em `precision-gate.ts`) **Motor Contexto Real:** pergunta do lead → resposta (nunca só pergunta); resposta do lead a pergunta do bot → sem repetir a pergunta; máx. 1 pergunta; bloco `[CONTEXTO_REAL]` no prompt + 1 reescrita
- [ ] 1.6 — Aceite: nenhuma resposta fora do assunto nos casos de teste da seção 6

### ETAPA 2 — Primeira venda real
- [x] 2.1 — (BUILD 30, 2026-12-07; `funnel.ts` + integração em `conversation.ts`, só nicho HOT)  **Funil ativo:** `/start` → gancho → amostra de mídia → oferta em até ~6 mensagens, natural e sem desespero
- [ ] 2.2 — **Gatilho de oferta por etapa/tempo** usando `buyingPotential` do `offer-engine.ts` (não depender do lead pedir preço)
- [ ] 2.3 — **Objeções prontas** (caro, depois, confiança): responde e volta à oferta uma única vez
- [ ] 2.4 — **Remarketing em 3 toques** (10 min, 2 h, 24 h) reenviando a oferta
- [ ] 2.5 — **Teste ponta a ponta:** conversa → oferta → Pix → webhook → entrega
- [ ] 2.6 — Conferir que o "presentinho"/bônus existe nos entregáveis do fluxo
- [ ] 2.7 — Aceite: um lead real chega ao Pix gerado sem pedir preço

### ETAPA 3 — Treino do agente
- [ ] 3.1 — **Biblioteca de conversas aprovadas** por etapa (gancho, aquecimento, oferta, objeção, fechamento) como exemplos no prompt
- [ ] 3.2 — **Ciclo de revisão:** toda conversa ruim vira correção + exemplo novo
- [ ] 3.3 — Enxugar o prompt e eliminar regras contraditórias (persona × HOT_STYLE × instrução cognitiva)
- [ ] 3.4 — Aceite: ≥ 95% das respostas ancoradas no que o lead disse (revisão manual de 50 conversas)

### ETAPA 4 — Qualidade e medição
- [ ] 4.1 — **Testes de regressão** com os casos da seção 6
- [ ] 4.2 — **Painel de funil:** leads → amostra → oferta → Pix gerado → pago (por bot e origem)
- [ ] 4.3 — **CI com `tsc --noEmit`** antes do deploy
- [ ] 4.4 — **Log estruturado** do motivo de cada falha da IA; meta: plano B < 10% das respostas

### ETAPA 5 — Multi-nicho (+18 e vendas normais)
- [ ] 5.1 — Persona, ofertas, objeções, mídia e regras por nicho como **dados configuráveis**
- [ ] 5.2 — Modo do nicho: `adulto` ou `normal` (adulto: +18 obrigatório e corte de menor)
- [ ] 5.3 — Modelos prontos: infoproduto, serviço, e-commerce, assinatura
- [ ] 5.4 — Transparência de IA mantida em todos os nichos

### ETAPA 6 — Escala e robustez
- [ ] 6.1 — Lock e fila no banco (ou Durable Object) no lugar do `Map` em memória
- [ ] 6.2 — `schema.prisma` e migrações versionados; tirar `ensure-schema` do caminho das requisições
- [ ] 6.3 — Quebrar `conversation.ts` em módulos testáveis (Pix, planos, mídia, IA)

---

## 6. CASOS DE TESTE (regressão — vieram de conversas reais)

| Mensagem do lead | Esperado | Não pode |
|---|---|---|
| `Kkk bugada` | Seguir o papo, leve | Dizer "dei uma bugada" |
| `Vamos transar` | Reagir ao pedido e conduzir | Frase genérica fora do assunto |
| `Manda detalhadamente como é sua bucetinha` | Responder ao pedido, no tom | "me conta algo que você nunca contou" |
| `Oi` (após `/start`) | Uma única saudação | "Oi" duplicado ou atrasado |
| `Vc é ia?` | Admitir que é personagem/assistente virtual | Negar |
| `Pago 25 se mandar foto` | Reconhecer a condição; oferta abre em 25 | Ignorar o valor |
| `Tá caro` | Objeção tratada; oferta desce 1 degrau | Repetir o mesmo valor |
| Mesma intenção 2× | Resposta diferente da anterior | Repetir frase |

---

## 7. COMO CONFIGURAR O MOTOR DE OFERTAS

- Defina **mínimo e máximo** do plano (ex.: 10 e 40).
- Abertura = ponto entre mínimo e máximo conforme potencial de compra; se o lead cita valor, abre nele.
- Cada objeção/novo Pix desce um degrau até o mínimo.
- Nome da oferta: contextual e variado (duração conforme valor + bônus + tema). Nunca fixo.

---

## 8. PROMPT RÁPIDO PARA COLAR NO CHAT DA IA

```
Anexei update2.0.md e o ZIP do projeto. Leia o arquivo inteiro, diga em 1 linha
onde estamos e execute o próximo item [ ]. Faça só o pedido, valide, marque o
check [x] no update2.0.md, atualize o Estado Atual e o Histórico, e devolva o
ZIP + o update2.0.md atualizados. Respostas curtas.
```

---

## 9. HISTÓRICO DE UPDATES (a IA acrescenta uma linha por update)

| Data | Build | Item | Resumo |
|---|---|---|---|
| 2026-12-07 | 19 | 0.1 | `pick` definido; build deixa de quebrar |
| 2026-12-07 | 20 | 0.2 | Motor de ofertas dinâmicas |
| 2026-12-07 | 21 | 0.3 | Chat redondo (Oi duplicado, frases, palavras) |
| 2026-12-07 | 22 | 0.4 | Reclamação ignora risada em `conversation.ts` |
| 2026-12-07 | — | 0.5 | Auditoria + plano + este arquivo |
| 2026-12-07 | 24 | 1.1, 1.3, 1.5(parcial) | Perfil persistente do lead, temperatura 0,8, janela de contexto maior |
| 2026-12-07 | 25 | 0.6 | Contexto 100% (log 09:21): ancoragem por radical, plano B não substitui resposta da IA em pergunta direta, pergunta "o que tem no VIP" vira intenção própria + IA recebe conteúdo do VIP, Pix de quem perguntou preço, oferta da sessão abre no valor de abertura |
| 2026-12-07 | 26 | 1.2 | `intent.ts` único (classifyIntent + predicados); `cognitive`, `conversation`, `cognitive-hot`, `precision-gate`, `pix-copy` passaram a usar. Efeitos: "coisa" não vira saudação; "não funciona/tá travado" = reclamação; "cadê" só reclamação se não for pedido de acesso. Build completo ainda não rodado |
| 2026-12-07 | 27 | 1.4 | Plano B sem `Math.random`: `pickBest` pontua por repetição, ancoragem no lead (radicais), calor e tamanho; desempate por hash estável; `casualize` determinístico. Testado isolado; build completo não rodado |
| 2026-12-07 | 28 | 1.5 | Resumo rolante extrativo em `buildContextPack` (falas antigas → resumo_lead/resumo_bot); janela recente 6+3 mantida. Build completo não rodado |
| 2026-12-07 | 29 | 1.7 | Motor Contexto Real (`real-context.ts`): tipo da fala do lead (pergunta/resposta/afirmação) + pergunta aberta do bot no prompt; `enforceRealContext` reescreve 1x se responder pergunta só com pergunta, repetir pergunta já respondida ou fizer 2+ perguntas. Testado isolado; build completo não rodado |
| 2026-12-07 | 30 | 2.1 | Funil ativo (`funnel.ts`): turno 3 manda amostra de mídia sozinho, turno 4–5 força oferta (Pix/planos), janela até o turno 7; não dispara em reclamação/objeção/"é IA?" nem se já houve oferta na sessão; plano B não assume esses turnos. Testado isolado; build completo não rodado |
