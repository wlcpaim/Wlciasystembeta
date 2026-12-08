# Atualização HOT 2 — conversa contextual e conversão

## Alterações
- Reforçado o estilo HOT: linguagem adulta direta quando o lead adulto inicia/acompanha o flerte, sem palavrões aleatórios.
- Respostas orientadas a 1–2 frases e 2–5 linhas curtas.
- Instruções para responder ao detalhe real da última mensagem e evitar perguntas/bordões repetidos.
- Instruções para considerar histórico, mídia já enviada e sinais comerciais misturados ao flerte.
- Novo detector de intenção condicional de compra (ex.: “entro no VIP e pago X”), priorizado antes da objeção financeira.
- Reconhecimento de “pago”, “compro”, “assino” e “entro no VIP” como sinais explícitos no gatilho de compra/PIX.
- Reforçada transparência de personagem virtual e interrupção se houver indício de menoridade.

## Arquivos alterados
- `src/lib/hot-style.ts`
- `src/lib/agents/hot.ts`
- `src/lib/cognitive.ts`
- `src/lib/conversation.ts`

## Observação
Não houve alteração no schema, banco de dados, credenciais, PIX, integração Telegram ou catálogo de mídia. O build completo depende da instalação das dependências e das variáveis de ambiente do projeto.
