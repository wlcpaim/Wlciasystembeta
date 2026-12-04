# Cenário 1 — Pacote da Engine

Abra `index.html` em um navegador. Tudo funciona offline: todos os PNGs estão na pasta `assets/`.

## Estrutura do pacote

| Arquivo | Função |
|---|---|
| `index.html` | Página com preloader e o palco do cenário |
| `styles.css` | Visual do palco, do chão isométrico e do preloader |
| `viewer.js` | Preloader + checker de imagens, desenha o chão e os motores, zoom e arraste |
| `engine.js` | Motor de scripts: registra cada motor e expõe `window.SceneEngine` |
| `connector.js` | Conexão com dados reais (`/api/cenario`): leads nascem e saem conforme os dados; status "Ao vivo" e receita |
| `scene-data.json` | Cenário completo no formato da landing do WlcBot (formatVersion 2, com bloco `connection`) |
| `scene-engine.json` | Manifesto com todos os motores, IDs, eixos, massas, spawns e rotas |
| `assets/*.png` | Imagens usadas no cenário (baixadas junto, sem buscas externas) |

## Carregamento (preloader + checker + tampão de 2 s)

1. A tela de carregamento cobre o palco.
2. Cada PNG é carregado e decodificado (`img.decode()`); a barra mostra o progresso.
3. O checker confirma que **todas** as imagens carregaram e que o chão foi desenhado. Se alguma falhar, a tela informa qual.
4. Com tudo ok, espera **2 segundos** (tampão de segurança) e só então libera o cenário com um fade, evitando falhas visuais.
5. Ao final dispara o evento `scene:ready` em `window`.

## Chão isométrico (fixo)

- Grade de losangos 2:1, como um mapa vazio do editor do Warcraft 3.
- Tile: 160x80 px. Origem (tile 0,0) no topo central do mundo (1600, 0).
- O chão é um elemento fixo: não se move e não tem script.
- Conversão pixel → tile: `SceneEngine.pixelToTile(x, y)`.

## Motores

Cada item do cenário é um **motor** com: ID único, categoria, **eixo** (ponto de base, onde o item toca o chão, convertido em tile), **massa** (quantos tiles ocupa, estilo The Sims; serve de referência, não bloqueia) e um **script** já configurado mas **não chamado**.

Categorias: **Leads** (clientes), **Agentes** (equipe/IA com tokens), **Bots** (vendas via Telegram), **Assets** (decoração/estrutura).

Total: 8 leads, 3 agentes, 0 bots, 49 assets.

### Leads (8)

| ID | Nome | Tile (col,row) | Eixo px (x,y) | Massa | Chamada |
|---|---|---|---|---|---|
| `lead_001` | assets/persona homem em pé/persona homem em pé 05.png | (33, 100) | -3730, 5349 | 1x1 | `SceneEngine.call("lead_001", "spawn")` |
| `lead_002` | assets/persona homem em pé/persona homem em pé 01.png | (-145, -49) | -6031, -7727 | 1x1 | `SceneEngine.call("lead_002", "spawn")` |
| `lead_003` | assets/persona homem em pé/persona homem em pé 02.png | (-146, -47) | -6282, -7659 | 1x1 | `SceneEngine.call("lead_003", "spawn")` |
| `lead_004` | assets/persona homem em pé/persona homem em pé 03.png | (-141, -45) | -6128, -7403 | 1x1 | `SceneEngine.call("lead_004", "spawn")` |
| `lead_005` | assets/persona homem em pé/persona homem em pé 04.png | (-138, -44) | -5897, -7238 | 1x1 | `SceneEngine.call("lead_005", "spawn")` |
| `lead_006` | assets/persona homem em pé/persona homem em pé 06.png | (-136, -40) | -6081, -6993 | 1x1 | `SceneEngine.call("lead_006", "spawn")` |
| `lead_007` | assets/persona homem em pé/persona homem em pé 07.png | (-141, -48) | -5799, -7521 | 1x1 | `SceneEngine.call("lead_007", "spawn")` |
| `lead_008` | assets/persona homem em pé/persona homem em pé 08.png | (-142, -42) | -6358, -7322 | 1x1 | `SceneEngine.call("lead_008", "spawn")` |

### Agentes (3)

| ID | Nome | Tile (col,row) | Eixo px (x,y) | Massa | Chamada |
|---|---|---|---|---|---|
| `agent_001` | assets/persona mulher loira em pé/persona mulher loira em pé 01.png | (-141, -55) | -5247, -7791 | 1x1 | `SceneEngine.call("agent_001", "init")` |
| `agent_002` | assets/persona mulher loira em pé/persona mulher loira em pé 05.png | (-143, -52) | -5672, -7794 | 1x1 | `SceneEngine.call("agent_002", "init")` |
| `agent_003` | assets_persona mulher loira em pé_persona mulher loira em pé 02_2.png | (-142, -54) | -5471, -7786 | 1x1 | `SceneEngine.call("agent_003", "init")` |

### Bots (0)

| ID | Nome | Tile (col,row) | Eixo px (x,y) | Massa | Chamada |
|---|---|---|---|---|---|
| — | nenhum motor desta categoria | | | | |

### Assets (49)

| ID | Nome | Tile (col,row) | Eixo px (x,y) | Massa | Chamada |
|---|---|---|---|---|---|
| `asset_001` | assets_árvore pequena_árvore pequena 02_2.png | (-10, 44) | -2674, 1387 | 9x9 | `SceneEngine.call("asset_001", "init")` |
| `asset_002` | assets_parede com rodapé_parede com rodapé 01_2_2_2_2.png | (26, -57) | 8285, -1196 | 11x11 | `SceneEngine.call("asset_002", "init")` |
| `asset_003` | assets_parede com rodapé_parede com rodapé 02_2_2.png | (-61, 74) | -9191, 556 | 11x11 | `SceneEngine.call("asset_003", "init")` |
| `asset_004` | assets_parede com rodapé_parede com rodapé 02_2.png | (-39, 75) | -7518, 1459 | 11x11 | `SceneEngine.call("asset_004", "init")` |
| `asset_005` | assets/porta de vidro/porta de vidro 04.png | (1, 62) | -3258, 2571 | 3x3 | `SceneEngine.call("asset_005", "init")` |
| `asset_006` | assets_parede com rodapé_parede com rodapé 01_2_2_2.png | (27, -35) | 6599, -289 | 11x11 | `SceneEngine.call("asset_006", "init")` |
| `asset_007` | assets/árvore pequena/árvore pequena 02.png | (-22, 56) | -4653, 1380 | 9x9 | `SceneEngine.call("asset_007", "init")` |
| `asset_008` | assets/porta de vidro/porta de vidro 02.png | (-4, 68) | -4124, 2579 | 3x3 | `SceneEngine.call("asset_008", "init")` |
| `asset_009` | assets/parede com rodapé/parede com rodapé 02.png | (-17, 76) | -5840, 2366 | 11x11 | `SceneEngine.call("asset_009", "init")` |
| `asset_010` | assets/coluna estrutural/coluna estrutural 02.png | (-9, 69) | -4686, 2426 | 1x1 | `SceneEngine.call("asset_010", "init")` |
| `asset_011` | assets_coluna estrutural_coluna estrutural 02_2.png | (-8, 68) | -4459, 2426 | 1x1 | `SceneEngine.call("asset_011", "init")` |
| `asset_012` | assets_coluna estrutural_coluna estrutural 02_2_2_2_2_2_2_2.png | (2, 58) | -2918, 2426 | 1x1 | `SceneEngine.call("asset_012", "init")` |
| `asset_013` | assets_coluna estrutural_coluna estrutural 02_2_2_2_2_2_2_2_2.png | (3, 57) | -2681, 2426 | 1x1 | `SceneEngine.call("asset_013", "init")` |
| `asset_014` | assets_coluna estrutural_coluna estrutural 02_2_2_2_2_2_2_2_2_2.png | (5, 55) | -2444, 2426 | 1x1 | `SceneEngine.call("asset_014", "init")` |
| `asset_015` | assets_parede com rodapé_parede com rodapé 01_2_2.png | (28, -14) | 4921, 611 | 11x11 | `SceneEngine.call("asset_015", "init")` |
| `asset_016` | assets_coluna estrutural_coluna estrutural 02_2_2_2.png | (23, -9) | 4157, 635 | 1x1 | `SceneEngine.call("asset_016", "init")` |
| `asset_017` | assets_parede com rodapé_parede com rodapé 01_2.png | (29, 8) | 3240, 1511 | 11x11 | `SceneEngine.call("asset_017", "init")` |
| `asset_018` | assets_coluna estrutural_coluna estrutural 02_2_2.png | (24, 13) | 2499, 1514 | 1x1 | `SceneEngine.call("asset_018", "init")` |
| `asset_019` | assets/parede com rodapé/parede com rodapé 01.png | (29, 30) | 1579, 2400 | 11x11 | `SceneEngine.call("asset_019", "init")` |
| `asset_020` | assets_meio-fio_meio-fio 08_2_2_2_2_2_2_2_2_2.png | (37, -25) | 6517, 522 | 4x4 | `SceneEngine.call("asset_020", "init")` |
| `asset_021` | assets/portão de garagem/portão de garagem 01.png | (15, 44) | -777, 2410 | 20x20 | `SceneEngine.call("asset_021", "init")` |
| `asset_022` | assets_coluna estrutural_coluna estrutural 02_3.png | (-11, 71) | -4919, 2426 | 1x1 | `SceneEngine.call("asset_022", "init")` |
| `asset_023` | assets/asfalto/asfalto 01.png | (93, 38) | 6010, 5263 | 56x56 | `SceneEngine.call("asset_023", "init")` |
| `asset_024` | assets_meio-fio_meio-fio 08_2_2_2_2_2_2_2_2.png | (37, -18) | 6007, 819 | 4x4 | `SceneEngine.call("asset_024", "init")` |
| `asset_025` | assets_parede com rodapé_parede com rodapé 01_3.png | (-127, -89) | -1428, -8614 | 9x9 | `SceneEngine.call("asset_025", "init")` |
| `asset_026` | assets_meio-fio_meio-fio 08_2_2_2_2_2_2_2.png | (38, -11) | 5496, 1122 | 4x4 | `SceneEngine.call("asset_026", "init")` |
| `asset_027` | assets_meio-fio_meio-fio 08_2_2_2_2_2_2.png | (38, -4) | 4984, 1421 | 4x4 | `SceneEngine.call("asset_027", "init")` |
| `asset_028` | assets_meio-fio_meio-fio 08_2_2_2_2_2.png | (39, 3) | 4469, 1728 | 4x4 | `SceneEngine.call("asset_028", "init")` |
| `asset_029` | assets_meio-fio_meio-fio 08_2_2_2_2.png | (40, 10) | 3951, 2035 | 4x4 | `SceneEngine.call("asset_029", "init")` |
| `asset_030` | assets_meio-fio_meio-fio 08_2_2_2.png | (40, 17) | 3435, 2335 | 4x4 | `SceneEngine.call("asset_030", "init")` |
| `asset_031` | assets_meio-fio_meio-fio 08_2_2.png | (41, 24) | 2920, 2642 | 4x4 | `SceneEngine.call("asset_031", "init")` |
| `asset_032` | assets_meio-fio_meio-fio 08_2.png | (41, 31) | 2403, 2944 | 4x4 | `SceneEngine.call("asset_032", "init")` |
| `asset_033` | assets/meio-fio/meio-fio 08.png | (42, 38) | 1884, 3252 | 4x4 | `SceneEngine.call("asset_033", "init")` |
| `asset_034` | assets_asfalto_asfalto 01_2.png | (89, -30) | 11154, 2391 | 56x56 | `SceneEngine.call("asset_034", "init")` |
| `asset_035` | assets_cerca de madeira_cerca de madeira 02_2_2.png | (38, -60) | 9472, -859 | 7x7 | `SceneEngine.call("asset_035", "init")` |
| `asset_036` | assets_coluna estrutural_coluna estrutural 02_2_2_2_2_2.png | (35, -56) | 8931, -791 | 1x1 | `SceneEngine.call("asset_036", "init")` |
| `asset_037` | assets_cerca de madeira_cerca de madeira 02_2.png | (39, -46) | 8395, -256 | 7x7 | `SceneEngine.call("asset_037", "init")` |
| `asset_038` | assets_coluna estrutural_coluna estrutural 02_2_2_2_2.png | (36, -42) | 7852, -190 | 1x1 | `SceneEngine.call("asset_038", "init")` |
| `asset_039` | assets/cerca de madeira/cerca de madeira 02.png | (40, -32) | 7315, 343 | 7x7 | `SceneEngine.call("asset_039", "init")` |
| `asset_040` | assets/placa de rua com desenho de ônibus/placa de rua com desenho de ônibus 08.png | (37, -28) | 6816, 377 | 3x3 | `SceneEngine.call("asset_040", "init")` |
| `asset_041` | assets/parede com rodapé/parede com rodapé 01.png | (-126, -72) | -2787, -7881 | 9x9 | `SceneEngine.call("asset_041", "init")` |
| `asset_042` | assets/balcão de recepção vazio/balcão de recepção vazio 01.png | (-125, -43) | -4951, -6647 | 5x5 | `SceneEngine.call("asset_042", "init")` |
| `asset_043` | assets_parede com rodapé_parede com rodapé 02_4.png | (-117, -62) | -2835, -7135 | 9x9 | `SceneEngine.call("asset_043", "init")` |
| `asset_044` | assets/parede com rodapé/parede com rodapé 02.png | (-100, -61) | -1469, -6394 | 9x9 | `SceneEngine.call("asset_044", "init")` |
| `asset_045` | assets_parede com rodapé_parede com rodapé 02_3.png | (-82, -60) | -118, -5658 | 9x9 | `SceneEngine.call("asset_045", "init")` |
| `asset_046` | assets/porta de madeira simples/porta de madeira simples 04.png | (-89, -64) | -412, -6062 | 2x2 | `SceneEngine.call("asset_046", "init")` |
| `asset_047` | assets/smart tv/smart tv 02.png | (-106, -66) | -1567, -6858 | 4x4 | `SceneEngine.call("asset_047", "init")` |
| `asset_048` | assets/sofá 2 lugares/sofá 2 lugares 05.png | (-90, -31) | -3119, -4782 | 4x4 | `SceneEngine.call("asset_048", "init")` |
| `asset_049` | assets_sofá 2 lugares_sofá 2 lugares 05_2.png | (-85, -35) | -2420, -4782 | 4x4 | `SceneEngine.call("asset_049", "init")` |

## Scripts e chamadas

Nada é chamado automaticamente. Para acionar um motor:

```js
window.addEventListener('scene:ready', () => {
  SceneEngine.call('lead_001', 'spawn');      // cria o lead no spawn e percorre a rota
  SceneEngine.get('bot_001').script.config;   // lê a configuração
  SceneEngine.on('lead_001', 'arrive', (motor) => console.log('chegou', motor.id));
});
```

- `SceneEngine.list(category?)` — lista motores (`'lead' | 'agent' | 'bot' | 'asset'`).
- `SceneEngine.get(id)` — retorna um motor.
- `SceneEngine.call(id, event, payload?)` — dispara um evento do script.
- `SceneEngine.on(id, event, handler)` — escuta eventos (use `'*'` como id para todos).
- `SceneEngine.spawnMotor(id, route?)` — spawn e movimento de leads, bots e agentes; `spawnLead` continua compatível.

### Scripts por categoria

| Categoria | Script | Eventos | Configuração |
|---|---|---|---|
| Lead | `lead.spawn` | spawn, walk, arrive, despawn | autoSpawn, speed, stage |
| Agente | `agent.engine` | init, assign, consumeTokens | role, tokenBudget, serveTime, range |
| Bot | `bot.telegram` | init, click, message | telegramUsername, startMessage, serveTime, range |
| Asset | `asset.static` | init, click | solid |

## Spawn configurado no editor (engrenagem)

Leads, bots e agentes têm regras de spawn salvas em `config`: ligado/desligado, quantidade (`count`), intervalo (`interval`) e tile fixo (`tile`). O editor permite arrastar a entrada verde e a saída vermelha e desenhar uma trilha. Assets são estáticos, sem spawn. Motores ativos recebem `spawn`, `spawnRule`, `route` e, quando configurada, `exit`. Quantidade e intervalo são metadados para o motor externo; as chamadas não são disparadas automaticamente.

## Spawn e jornada dos Leads

- Todo lead tem um `spawn` (tile onde nasce) — por padrão o próprio eixo dele no cenário.
- `route` é a jornada desenhada no editor: lista de tiles `{ col, row }` conectados automaticamente à entrada e à saída.
- A saída (`exit`) é opcional. Com saída, o motor desaparece ao chegar e dispara `despawn`. Sem saída, ele fica parado no fim da trilha (dispara só `arrive`). A mesma regra vale para leads, bots e agentes.
- A rota pode ser substituída na chamada:

```js
SceneEngine.spawnLead('lead_001', [{ col: 4, row: 6 }, { col: 8, row: 6 }]);
```

- O lead fica invisível até o spawn; ao ser acionado aparece no tile de spawn, anda tile a tile pela rota e dispara `arrive` no fim.
- A área de circulação é o chão inteiro por enquanto; a massa dos assets serve de referência para futuras áreas bloqueadas.

## Integração com a landing page (WlcBot)

1. Extraia este ZIP em uma pasta (ex.: `pagina/`).
2. No projeto da landing, rode `npm run cenario:install -- ./pagina`. O comando copia `scene-data.json`, `scene-engine.json` e `assets/` para `public/cenario/` e valida tudo.
3. Rode `npm run cenario:check` quando quiser conferir: assets existentes, papéis do cenário e bloco `connection`.
4. Faça o deploy. A landing lê `/cenario/scene-data.json` e conecta em `connection.endpoint` (padrão `/api/cenario`, atualização a cada `pollMs`).

## Conexão real (connector.js)

- Aberta por http(s), a página já tenta conectar em `connection.endpoint`. Em `file://` fica em "Modo demonstração".
- Parâmetros de URL: `?live=1` força conectar, `?live=0` desliga e `?api=https://seu-dominio/api/cenario` troca o endpoint.
- Contrato esperado: `{ serverTime, revenue, secretaries, bots: [{id}], leads: [{id, botId, status, createdAt}] }`.
- Cada lead real ocupa um motor de lead com spawn configurado; ao sair dos dados, o motor despawna. O evento `scene:data` entrega cada resposta ao seu código.

## Comportamento de teste (behavior.js)

- Os "personas" são os **lados** de um mesmo personagem: lead = 8 lados (01 S, 02 SE, 03 E, 04 NE, 05 N, 06 NW, 07 W, 08 SW); agente = 3 lados (01 frente, 02 3/4 direita, 05 costas; o resto é espelho).
- Fluxo: **Start** → lead entra pelo spawn e anda a rota → a agente sai ao encontro (alcance `agentRange`) → param a `gap` px, um de frente para o outro (lados opostos) → diálogo → timeout → os dois andam aleatório (giro passo a passo entre os 8 lados).
- Controles: botão **Start**, tecla `S`, ou `SceneBehavior.start()`. URL: `?fast=3` acelera, `?auto=1` inicia sozinho, `?live=0` desliga o connector.
- Com dados reais (`/api/cenario`), cada lead novo dispara o Start (o connector chama o spawn do lead, interceptado pelo behavior).
- Ajustes em `SceneBehavior.config` (gap, velocidades, falas, área de caminhada).
