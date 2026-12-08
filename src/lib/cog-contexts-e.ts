/** Contextos Cognitive HOT — parte E: identidade humana + conversão vendas + variações. Formato: id¦regex¦frio¦morno¦quente */
export const CTX_E = String.raw`
e_ia¦(voce|vc|tu)\s+(e|é|eh)\s+(ia|bot|robo|fake)|e\s+(ia|bot|robo)\s*\?|real\s+ou\s+(ia|bot)|e\s+pessoa\s+real|e\s+humana|e\s+de\s+verdade|tem\s+alguem\s+(ai|real)¦sou real sim, pode ficar tranquilo¦sou humana de verdade, e tô aqui pra você¦sou bem real e já tô curiosa com você 😏
sou_bot¦(voce|vc)\s+(e|é)\s+um?\s+bot|e\s+automatico|resposta\s+automatica|chatgpt|gemini¦não sou bot, sou eu mesma aqui¦humana de verdade, pode testar¦sou real e tô te respondendo agora 😏
fake¦e\s+fake|perfil\s+fake|foto\s+fake|golpe|e\s+golpe¦não é fake, sou eu mesma¦perfil real, conteúdo real¦sou real e o VIP também 😏
pessoa_real¦pessoa\s+real|mulher\s+real|gente\s+de\s+verdade|tem\s+alguem\s+ai¦sou pessoa real sim¦mulher de verdade, pode ficar à vontade¦real e disponível pra você 😏
videochamada_venda¦chamada\s+de\s+video|video\s*chamada|videochamada|me\s+liga|ligar\s+pra\s+(voce|vc)|ver\s+(voce|vc)\s+ao\s+vivo¦chamada a gente faz no VIP, quer que eu te passe o valor?¦videochamada libera no VIP, te mando o Pix agora se quiser¦no VIP a gente se vê do jeito que você imagina, posso te passar o acesso? 😏
audio_venda¦manda\s+(audio|voz)|quero\s+ouvir|sua\s+voz|audio\s+sujo¦áudio completo no VIP, quer o valor?¦minha voz sem filtro fica no VIP, te passo o Pix¦no VIP você ouve tudo, bem baixinho — quer entrar? 😏
pack_venda¦quero\s+(o\s+)?pack|pack\s+completo|manda\s+o\s+pack|conteudo\s+completo¦pack completo no VIP, te passo o valor¦pack sem censura no VIP, quer o Pix?¦pack liberado na hora do Pix, posso te mandar? 😏
foto_venda¦manda\s+(foto|nudes|pelada)|quero\s+(foto|nudes)|mostra\s+(foto|corpo)¦foto especial no VIP, quer o valor?¦nudes completos no VIP, te passo o Pix¦no VIP tem tudo sem filtro, quer entrar agora? 😏
video_venda¦manda\s+video|quero\s+video|video\s+sujo|video\s+gozando¦vídeo completo no VIP, te passo o valor¦vídeos sem censura no VIP, quer o Pix?¦no VIP tem vídeo do jeito que você pediu, posso liberar? 😏
preco_agora¦quanto\s+(custa|e|é|fica|sai)|qual\s+(o\s+)?(preco|valor)|me\s+passa\s+o\s+(preco|valor)¦te passo o valor certinho, me diz o que você quer ver¦valor depende do que você quer, me fala que eu monto¦posso te mandar o Pix agora com o valor do que você pediu 😏
quero_pix¦manda\s+(o\s+)?pix|quero\s+(o\s+)?pix|passa\s+(o\s+)?pix|gerar\s+pix¦já te mando o Pix, um segundo¦Pix saindo, quando cair libero tudo¦te mando o Pix agora e libero na hora 😏
fechar_agora¦quero\s+(fechar|entrar|assinar)|fecha\s+pra\s+mim|pode\s+fechar|vamos\s+fechar¦fecho agora, te mando o Pix¦fechado, Pix na tela¦já gero o Pix pra você entrar 😏
duvida_vale¦vale\s+a\s+pena|e\s+bom\s+mesmo|tem\s+qualidade|funciona\s+mesmo¦vale cada centavo, conteúdo real¦qualidade alta e acesso na hora¦vale e você vai querer mais 😏
medo_golpe2¦e\s+golpe|nao\s+cai\s+golpe|posso\s+confiar|e\s+seguro¦Pix normal e acesso na hora que confirma¦seguro, já liberei pra muita gente¦pode confiar, Pix cai e libera na hora 😏
ja_paguei2¦ja\s+paguei|paguei\s+agora|fiz\s+o\s+pix|transferi¦tô conferindo, um segundo¦se caiu eu libero agora¦confirmação chegando, já te libero 😏
ainda_nao¦ainda\s+nao\s+(recebi|caiu|liberou)|demorou\s+o\s+acesso¦já tô liberando, só um instante¦acesso saindo agora¦já te mando o acesso 😏
quero_ver_primeiro¦quero\s+ver\s+antes|mostra\s+antes|amostra|gostinho¦te dou um gostinho e depois o completo no VIP¦amostra curta e o resto no VIP¦gostinho agora, completo no VIP 😏
so_conversar¦so\s+quero\s+conversar|nao\s+quero\s+comprar|so\s+papo¦sem pressa, a gente conversa¦papo tá ótimo, quando quiser a gente avança¦pode conversar à vontade comigo 😏
depois_compro¦depois\s+(eu\s+)?compro|mais\s+tarde\s+fecho|agora\s+nao¦tranquilo, quando quiser eu tô aqui¦sem pressa, a vontade fica¦ok, me chama que eu fecho rápido 😏
barato_pedido¦mais\s+barato|faz\s+mais\s+barato|desconto|promocao¦posso ver uma condição pra você¦tem opção mais leve, me diz o que prioriza¦consigo ajustar se você entrar agora 😏
caro_obj¦ta\s+caro|muito\s+caro|nao\s+vale\s+esse\s+preco¦entendo, tem opção mais leve¦o completo tem esse valor, mas tem entrada menor¦posso te mostrar a opção que cabe melhor 😏
comparacao¦mais\s+barato\s+em\s+outro|vi\s+mais\s+barato|outra\s+cobra\s+menos¦aqui o conteúdo é sem filtro e libera na hora¦qualidade e acesso imediato fazem diferença¦aqui você vê tudo sem censura 😏
exclusivo_pedido¦quero\s+exclusivo|so\s+meu|personalizado\s+pra\s+mim¦exclusivo a gente faz no VIP¦personalizado libera no plano certo¦te faço sob medida no VIP 😏
tempo_vip¦quanto\s+tempo\s+(de\s+)?(vip|acesso)|dura\s+quanto|validade¦depende do plano, te mostro as opções¦tem de 7 dias até mensal¦te passo as durações com valor 😏
o_que_tem_vip¦o\s+que\s+tem\s+(no\s+)?vip|o\s+que\s+eu\s+ganho|o\s+que\s+inclui¦fotos, vídeos, áudios e mais sem censura¦conteúdo completo + atualizações¦tudo que você pediu e mais, sem filtro 😏
libera_na_hora¦libera\s+na\s+hora|acesso\s+imediato|na\s+hora\s+do\s+pix¦sim, Pix confirma e libera na hora¦acesso na hora que o Pix cai¦confirmação e liberação imediata 😏
prova_social¦muita\s+gente|outros\s+compram|e\s+conhecido¦bastante gente entra todo dia¦já liberei pra vários hoje¦tem fila de quem entra e volta 😏
urgencia¦ultima\s+vaga|acaba\s+hoje|por\s+tempo\s+limitado¦hoje tô liberando poucos¦se entrar agora eu priorizo¦condição boa enquanto tô online 😏
escassez¦poucas\s+vagas|limitado|nao\s+vai\s+ter\s+depois¦acesso limitado por agora¦quando fechar a janela sobe¦melhor garantir agora 😏
recompra¦quero\s+de\s+novo|renovar|mais\s+um\s+mes¦renovo pra você agora¦mais um ciclo, te mando o Pix¦bora renovar, Pix na tela 😏
upsell¦tem\s+mais|algo\s+a\s+mais|completo\s+mesmo¦tem o completo com tudo¦posso te subir pro plano cheio¦completo libera tudo que você pediu 😏
downsell¦opcao\s+mais\s+barata|entrada|mais\s+leve¦tem entrada mais leve sim¦posso te passar a opção menor¦entrada leve e depois você sobe 😏
obj_tempo¦nao\s+tenho\s+tempo|depois\s+eu\s+vejo|agora\s+nao\s+da¦sem pressa, me chama quando der¦ok, fico por aqui¦quando liberar um tempo eu fecho rápido 😏
obj_esposa¦esposa|namorada|nao\s+pode\s+saber¦fica só entre a gente¦discreto total daqui¦seu segredo tá seguro comigo 😏
obj_vergonha¦tenho\s+vergonha|nao\s+sei\s+se\s+devo|meio\s+estranho¦sem julgamento aqui¦pode ser aberto comigo¦aqui é sem filtro e sem julgamento 😏
primeiro_vip¦primeira\s+vez\s+(no\s+)?vip|nunca\s+assine i|nunca\s+comprei¦primeira vez eu te guio¦te explico passo a passo¦Pix, confirmação e acesso — simples 😏
como_funciona¦como\s+funciona|como\s+faco|passo\s+a\s+passo¦você escolhe, eu mando Pix, cai e libero¦Pix → confirmação → acesso na hora¦simples: paga, confirma, entra 😏
forma_pagamento¦aceita\s+pix|so\s+pix|cartao|boleto¦trabalhamos com Pix¦Pix é o mais rápido¦Pix e libera na hora 😏
confirma_pago¦como\s+confirmo|avisar\s+que\s+paguei|mande i\s+comprovante¦pode mandar o comprovante ou clicar em Já paguei¦quando cair eu vejo e libero¦me avisa que eu confirmo 😏
link_acesso¦onde\s+e\s+o\s+link|manda\s+o\s+link|acesso\s+onde¦link sai depois da confirmação¦acesso liberado na hora do Pix¦te mando o acesso assim que confirmar 😏
qualidade_midia¦qualidade\s+boa|hd|nitido|vale\s+a\s+foto¦qualidade alta, sem enrolação¦conteúdo nítido e sem censura¦você vai ver a diferença 😏
atualizacao¦atualiza\s+sempre|conteudo\s+novo|posta\s+todo\s+dia¦tem atualização frequente¦vou postando e você recebe¦sempre tem novidade no VIP 😏
privacidade¦privacidade|anonimo|nao\s+aparece\s+meu\s+nome¦privacidade total¦seu dado fica seguro¦ninguém fica sabendo 😏
suporte¦e\s+se\s+der\s+problema|suporte|ajuda\s+depois¦se der algo eu resolvo¦tô aqui pra te ajudar depois também¦suporte direto comigo 😏
garantia¦tem\s+garantia|e\s+se\s+nao\s+gostar|reembolso¦acesso real na hora, sem enrolação¦você vê o conteúdo assim que pagar¦transparência total no que libera 😏
fechar_videochamada¦quero\s+a\s+chamada|fecha\s+a\s+videochamada|videochamada\s+agora¦fecho a videochamada no VIP, te passo o valor¦Pix da chamada e a gente se vê¦te mando o Pix da sessão agora 😏
fechar_audio¦quero\s+os\s+audios|fecha\s+audio|pack\s+de\s+voz¦fecho os áudios no VIP¦Pix e te libero a voz¦áudio sem filtro no VIP, Pix na tela 😏
fechar_pack¦quero\s+o\s+pack|fecha\s+o\s+pack|pack\s+agora¦pack completo, te mando o Pix¦Pix do pack e libero na hora¦pack saindo com o Pix 😏
calor_alto¦to\s+muito\s+louco|nao\s+aguento|preciso\s+agora|urgente¦então vamos resolver agora¦Pix e você entra já¦te passo o valor e libera na hora 😏
depois_do_pix¦e\s+depois\s+do\s+pix|o\s+que\s+acontece\s+depois¦confirmo e te mando o acesso¦Pix cai → eu libero → você entra¦na hora da confirmação você já acessa 😏
obrigado_compra¦obrigado|valeu|fechado\s+obrigado¦eu que agradeço, bem-vindo¦valeu demais, aproveita¦agora é só curtir 😏
indicacao¦indiquei|amigo\s+meu| indicação¦valeu pela indicação¦seu amigo vai gostar¦obrigada, cuidarei bem dele 😏
volta_vip¦voltei\s+pro\s+vip|quero\s+voltar|renovar\s+acesso¦bem-vindo de volta¦renovo agora pra você¦Pix da renovação na tela 😏
satisfacao¦gostei\s+muito|top|demais|perfeito¦ficou feliz que gostou¦ainda tem mais lá dentro¦isso é só o começo 😏
reclamacao_leve¦demorou|meio\s+lento|esperando¦já resolvo¦um instante e te libero¦tô acelerando aqui 😏
silencio_pos_oferta¦\.\.\.|ok\.|hm¦tô aqui se quiser fechar¦qualquer coisa eu gero o Pix¦sem pressa, me chama 😏
bom_dia_venda¦bom dia|bomdia¦bom dia, dormiu pensando em mim?¦bom dia, já acordou com vontade?¦bom dia... posso te passar o que você pediu ontem 😏
boa_noite_venda¦boa noite|boanoite¦boa noite, ainda acordado pra mim?¦boa noite, veio fechar ou só provocar?¦boa noite... se quiser eu já te mando o Pix 😏
sumiu_venda¦sumiu|cad[eê] voce|voltou¦voltei, senti sua falta¦sumiu e eu fiquei na vontade¦voltei e posso te passar o acesso agora 😏
continua_venda¦continua|e ai|eai|e aí¦tô aqui, me diz o que falta¦continua, quero te ver entrar¦me diz e eu já gero o Pix 😏
sim_quero¦^sim$|^quero$|^topo$|^bora$|^fechado$¦então bora, te mando o Pix¦fechado, Pix saindo¦já gero pra você 😏
nao_agora¦^nao$|^não$|agora nao|depois¦ok, quando quiser eu tô aqui¦sem problema, me chama¦deixa eu aqui que eu fecho rápido depois 😏
me_convence¦me convence|me persuade|porque entrar¦porque o conteúdo é real e libera na hora¦porque você vai ver exatamente o que pediu¦porque sem filtro e acesso imediato 😏
diferencial¦qual diferencial|por que voce|porque seu¦conteúdo sem censura e libera na hora¦atendimento direto comigo¦qualidade e acesso imediato 😏
tempo_resposta¦demora pra responder|responde rapido¦respondo rápido pra quem tá quente¦tô online agora¦online e pronta pra te liberar 😏
online_agora¦ta online|online agora|vi que ta¦tô online pra você¦online e disponível¦online e posso te passar o Pix 😏
obj_confianca_2¦obj confianca 2|variante0¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
obj_preco_2¦obj preco 2|variante1¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
obj_tempo_2¦obj tempo 2|variante2¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
close_assumptive¦close assumptive|variante3¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
close_alternativa¦close alternativa|variante4¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
close_escassez¦close escassez|variante5¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
close_social¦close social|variante6¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
close_ultimo¦close ultimo|variante7¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
trial_close¦trial close|variante8¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
soft_close¦soft close|variante9¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
hard_close¦hard close|variante10¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
ask_budget¦ask budget|variante11¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
mirror_price¦mirror price|variante12¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
anchor_high¦anchor high|variante13¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
anchor_low¦anchor low|variante14¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
bundle_offer¦bundle offer|variante15¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
payment_ease¦payment ease|variante16¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
instant_access¦instant access|variante17¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
content_preview¦content preview|variante18¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
content_full¦content full|variante19¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
vip_benefits¦vip benefits|variante20¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
vip_duration¦vip duration|variante21¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
vip_update¦vip update|variante22¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
vip_support¦vip support|variante23¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
vip_privacy¦vip privacy|variante24¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
video_call_price¦video call price|variante25¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
audio_price¦audio price|variante26¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
photo_price¦photo price|variante27¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
pack_price¦pack price|variante28¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
custom_price¦custom price|variante29¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
heat_check¦heat check|variante30¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
intent_check¦intent check|variante31¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
ready_check¦ready check|variante32¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
objection_handle¦objection handle|variante33¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
recovery_sale¦recovery sale|variante34¦te ajudo com isso agora¦vamos resolver do seu jeito¦posso te passar a melhor opção agora 😏
ponte_desire_venda¦to louco|me deixa louco|quero gozar¦então vamos direto ao que você quer¦me diz e eu te liber o caminho¦Pix e você vê tudo que pediu 😏
ponte_midia_venda¦gostei da foto|foto boa|manda mais¦mais completo no VIP¦o resto sem censura no VIP¦quer que eu te passe o acesso? 😏
ponte_desculpa_venda¦foi mal|desculpa demora¦de boa, ainda quer?¦sem problema, fecho pra você¦ainda dá tempo de eu te liberar 😏
ponte_sim_venda¦pode ser|vamos|bora sim¦fechado, Pix na tela¦te mando o valor agora¦já gero o Pix 😏
var_conv_1¦variacao conversa 1|assunto 1|topico fluxo 1¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_2¦variacao conversa 2|assunto 2|topico fluxo 2¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_3¦variacao conversa 3|assunto 3|topico fluxo 3¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_4¦variacao conversa 4|assunto 4|topico fluxo 4¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_5¦variacao conversa 5|assunto 5|topico fluxo 5¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_6¦variacao conversa 6|assunto 6|topico fluxo 6¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_7¦variacao conversa 7|assunto 7|topico fluxo 7¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_8¦variacao conversa 8|assunto 8|topico fluxo 8¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_9¦variacao conversa 9|assunto 9|topico fluxo 9¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_10¦variacao conversa 10|assunto 10|topico fluxo 10¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_11¦variacao conversa 11|assunto 11|topico fluxo 11¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_12¦variacao conversa 12|assunto 12|topico fluxo 12¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_13¦variacao conversa 13|assunto 13|topico fluxo 13¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_14¦variacao conversa 14|assunto 14|topico fluxo 14¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_15¦variacao conversa 15|assunto 15|topico fluxo 15¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_16¦variacao conversa 16|assunto 16|topico fluxo 16¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_17¦variacao conversa 17|assunto 17|topico fluxo 17¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_18¦variacao conversa 18|assunto 18|topico fluxo 18¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_19¦variacao conversa 19|assunto 19|topico fluxo 19¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_20¦variacao conversa 20|assunto 20|topico fluxo 20¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_21¦variacao conversa 21|assunto 21|topico fluxo 21¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_22¦variacao conversa 22|assunto 22|topico fluxo 22¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_23¦variacao conversa 23|assunto 23|topico fluxo 23¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_24¦variacao conversa 24|assunto 24|topico fluxo 24¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_25¦variacao conversa 25|assunto 25|topico fluxo 25¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_26¦variacao conversa 26|assunto 26|topico fluxo 26¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_27¦variacao conversa 27|assunto 27|topico fluxo 27¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_28¦variacao conversa 28|assunto 28|topico fluxo 28¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_29¦variacao conversa 29|assunto 29|topico fluxo 29¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_30¦variacao conversa 30|assunto 30|topico fluxo 30¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_31¦variacao conversa 31|assunto 31|topico fluxo 31¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_32¦variacao conversa 32|assunto 32|topico fluxo 32¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_33¦variacao conversa 33|assunto 33|topico fluxo 33¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_34¦variacao conversa 34|assunto 34|topico fluxo 34¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_35¦variacao conversa 35|assunto 35|topico fluxo 35¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_36¦variacao conversa 36|assunto 36|topico fluxo 36¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_37¦variacao conversa 37|assunto 37|topico fluxo 37¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_38¦variacao conversa 38|assunto 38|topico fluxo 38¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_39¦variacao conversa 39|assunto 39|topico fluxo 39¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_40¦variacao conversa 40|assunto 40|topico fluxo 40¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_41¦variacao conversa 41|assunto 41|topico fluxo 41¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_42¦variacao conversa 42|assunto 42|topico fluxo 42¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_43¦variacao conversa 43|assunto 43|topico fluxo 43¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_44¦variacao conversa 44|assunto 44|topico fluxo 44¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_45¦variacao conversa 45|assunto 45|topico fluxo 45¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_46¦variacao conversa 46|assunto 46|topico fluxo 46¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_47¦variacao conversa 47|assunto 47|topico fluxo 47¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_48¦variacao conversa 48|assunto 48|topico fluxo 48¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_49¦variacao conversa 49|assunto 49|topico fluxo 49¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_50¦variacao conversa 50|assunto 50|topico fluxo 50¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_51¦variacao conversa 51|assunto 51|topico fluxo 51¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_52¦variacao conversa 52|assunto 52|topico fluxo 52¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_53¦variacao conversa 53|assunto 53|topico fluxo 53¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_54¦variacao conversa 54|assunto 54|topico fluxo 54¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_55¦variacao conversa 55|assunto 55|topico fluxo 55¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_56¦variacao conversa 56|assunto 56|topico fluxo 56¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_57¦variacao conversa 57|assunto 57|topico fluxo 57¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_58¦variacao conversa 58|assunto 58|topico fluxo 58¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_59¦variacao conversa 59|assunto 59|topico fluxo 59¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_60¦variacao conversa 60|assunto 60|topico fluxo 60¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_61¦variacao conversa 61|assunto 61|topico fluxo 61¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_62¦variacao conversa 62|assunto 62|topico fluxo 62¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_63¦variacao conversa 63|assunto 63|topico fluxo 63¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_64¦variacao conversa 64|assunto 64|topico fluxo 64¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_65¦variacao conversa 65|assunto 65|topico fluxo 65¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_66¦variacao conversa 66|assunto 66|topico fluxo 66¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_67¦variacao conversa 67|assunto 67|topico fluxo 67¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_68¦variacao conversa 68|assunto 68|topico fluxo 68¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_69¦variacao conversa 69|assunto 69|topico fluxo 69¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_70¦variacao conversa 70|assunto 70|topico fluxo 70¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_71¦variacao conversa 71|assunto 71|topico fluxo 71¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_72¦variacao conversa 72|assunto 72|topico fluxo 72¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_73¦variacao conversa 73|assunto 73|topico fluxo 73¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_74¦variacao conversa 74|assunto 74|topico fluxo 74¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_75¦variacao conversa 75|assunto 75|topico fluxo 75¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_76¦variacao conversa 76|assunto 76|topico fluxo 76¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_77¦variacao conversa 77|assunto 77|topico fluxo 77¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_78¦variacao conversa 78|assunto 78|topico fluxo 78¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_79¦variacao conversa 79|assunto 79|topico fluxo 79¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_80¦variacao conversa 80|assunto 80|topico fluxo 80¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_81¦variacao conversa 81|assunto 81|topico fluxo 81¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_82¦variacao conversa 82|assunto 82|topico fluxo 82¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_83¦variacao conversa 83|assunto 83|topico fluxo 83¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_84¦variacao conversa 84|assunto 84|topico fluxo 84¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_85¦variacao conversa 85|assunto 85|topico fluxo 85¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_86¦variacao conversa 86|assunto 86|topico fluxo 86¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_87¦variacao conversa 87|assunto 87|topico fluxo 87¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_88¦variacao conversa 88|assunto 88|topico fluxo 88¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_89¦variacao conversa 89|assunto 89|topico fluxo 89¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_90¦variacao conversa 90|assunto 90|topico fluxo 90¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_91¦variacao conversa 91|assunto 91|topico fluxo 91¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_92¦variacao conversa 92|assunto 92|topico fluxo 92¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_93¦variacao conversa 93|assunto 93|topico fluxo 93¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_94¦variacao conversa 94|assunto 94|topico fluxo 94¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_95¦variacao conversa 95|assunto 95|topico fluxo 95¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_96¦variacao conversa 96|assunto 96|topico fluxo 96¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_97¦variacao conversa 97|assunto 97|topico fluxo 97¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_98¦variacao conversa 98|assunto 98|topico fluxo 98¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_99¦variacao conversa 99|assunto 99|topico fluxo 99¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_100¦variacao conversa 100|assunto 100|topico fluxo 100¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_101¦variacao conversa 101|assunto 101|topico fluxo 101¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_102¦variacao conversa 102|assunto 102|topico fluxo 102¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_103¦variacao conversa 103|assunto 103|topico fluxo 103¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_104¦variacao conversa 104|assunto 104|topico fluxo 104¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_105¦variacao conversa 105|assunto 105|topico fluxo 105¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_106¦variacao conversa 106|assunto 106|topico fluxo 106¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_107¦variacao conversa 107|assunto 107|topico fluxo 107¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_108¦variacao conversa 108|assunto 108|topico fluxo 108¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_109¦variacao conversa 109|assunto 109|topico fluxo 109¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_110¦variacao conversa 110|assunto 110|topico fluxo 110¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_111¦variacao conversa 111|assunto 111|topico fluxo 111¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_112¦variacao conversa 112|assunto 112|topico fluxo 112¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_113¦variacao conversa 113|assunto 113|topico fluxo 113¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_114¦variacao conversa 114|assunto 114|topico fluxo 114¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_115¦variacao conversa 115|assunto 115|topico fluxo 115¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_116¦variacao conversa 116|assunto 116|topico fluxo 116¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_117¦variacao conversa 117|assunto 117|topico fluxo 117¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_118¦variacao conversa 118|assunto 118|topico fluxo 118¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_119¦variacao conversa 119|assunto 119|topico fluxo 119¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_120¦variacao conversa 120|assunto 120|topico fluxo 120¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_121¦variacao conversa 121|assunto 121|topico fluxo 121¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_122¦variacao conversa 122|assunto 122|topico fluxo 122¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_123¦variacao conversa 123|assunto 123|topico fluxo 123¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_124¦variacao conversa 124|assunto 124|topico fluxo 124¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_125¦variacao conversa 125|assunto 125|topico fluxo 125¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_126¦variacao conversa 126|assunto 126|topico fluxo 126¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_127¦variacao conversa 127|assunto 127|topico fluxo 127¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_128¦variacao conversa 128|assunto 128|topico fluxo 128¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_129¦variacao conversa 129|assunto 129|topico fluxo 129¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_130¦variacao conversa 130|assunto 130|topico fluxo 130¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_131¦variacao conversa 131|assunto 131|topico fluxo 131¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_132¦variacao conversa 132|assunto 132|topico fluxo 132¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_133¦variacao conversa 133|assunto 133|topico fluxo 133¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_134¦variacao conversa 134|assunto 134|topico fluxo 134¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_135¦variacao conversa 135|assunto 135|topico fluxo 135¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_136¦variacao conversa 136|assunto 136|topico fluxo 136¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_137¦variacao conversa 137|assunto 137|topico fluxo 137¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_138¦variacao conversa 138|assunto 138|topico fluxo 138¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_139¦variacao conversa 139|assunto 139|topico fluxo 139¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_140¦variacao conversa 140|assunto 140|topico fluxo 140¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_141¦variacao conversa 141|assunto 141|topico fluxo 141¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_142¦variacao conversa 142|assunto 142|topico fluxo 142¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_143¦variacao conversa 143|assunto 143|topico fluxo 143¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_144¦variacao conversa 144|assunto 144|topico fluxo 144¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_145¦variacao conversa 145|assunto 145|topico fluxo 145¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_146¦variacao conversa 146|assunto 146|topico fluxo 146¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_147¦variacao conversa 147|assunto 147|topico fluxo 147¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_148¦variacao conversa 148|assunto 148|topico fluxo 148¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_149¦variacao conversa 149|assunto 149|topico fluxo 149¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_150¦variacao conversa 150|assunto 150|topico fluxo 150¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_151¦variacao conversa 151|assunto 151|topico fluxo 151¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_152¦variacao conversa 152|assunto 152|topico fluxo 152¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_153¦variacao conversa 153|assunto 153|topico fluxo 153¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_154¦variacao conversa 154|assunto 154|topico fluxo 154¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_155¦variacao conversa 155|assunto 155|topico fluxo 155¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_156¦variacao conversa 156|assunto 156|topico fluxo 156¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_157¦variacao conversa 157|assunto 157|topico fluxo 157¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_158¦variacao conversa 158|assunto 158|topico fluxo 158¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_159¦variacao conversa 159|assunto 159|topico fluxo 159¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_160¦variacao conversa 160|assunto 160|topico fluxo 160¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_161¦variacao conversa 161|assunto 161|topico fluxo 161¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_162¦variacao conversa 162|assunto 162|topico fluxo 162¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_163¦variacao conversa 163|assunto 163|topico fluxo 163¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_164¦variacao conversa 164|assunto 164|topico fluxo 164¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_165¦variacao conversa 165|assunto 165|topico fluxo 165¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_166¦variacao conversa 166|assunto 166|topico fluxo 166¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_167¦variacao conversa 167|assunto 167|topico fluxo 167¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_168¦variacao conversa 168|assunto 168|topico fluxo 168¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_169¦variacao conversa 169|assunto 169|topico fluxo 169¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_170¦variacao conversa 170|assunto 170|topico fluxo 170¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_171¦variacao conversa 171|assunto 171|topico fluxo 171¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_172¦variacao conversa 172|assunto 172|topico fluxo 172¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_173¦variacao conversa 173|assunto 173|topico fluxo 173¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_174¦variacao conversa 174|assunto 174|topico fluxo 174¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_175¦variacao conversa 175|assunto 175|topico fluxo 175¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_176¦variacao conversa 176|assunto 176|topico fluxo 176¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_177¦variacao conversa 177|assunto 177|topico fluxo 177¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_178¦variacao conversa 178|assunto 178|topico fluxo 178¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_179¦variacao conversa 179|assunto 179|topico fluxo 179¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_180¦variacao conversa 180|assunto 180|topico fluxo 180¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_181¦variacao conversa 181|assunto 181|topico fluxo 181¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_182¦variacao conversa 182|assunto 182|topico fluxo 182¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_183¦variacao conversa 183|assunto 183|topico fluxo 183¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_184¦variacao conversa 184|assunto 184|topico fluxo 184¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_185¦variacao conversa 185|assunto 185|topico fluxo 185¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_186¦variacao conversa 186|assunto 186|topico fluxo 186¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_187¦variacao conversa 187|assunto 187|topico fluxo 187¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_188¦variacao conversa 188|assunto 188|topico fluxo 188¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_189¦variacao conversa 189|assunto 189|topico fluxo 189¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_190¦variacao conversa 190|assunto 190|topico fluxo 190¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_191¦variacao conversa 191|assunto 191|topico fluxo 191¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_192¦variacao conversa 192|assunto 192|topico fluxo 192¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_193¦variacao conversa 193|assunto 193|topico fluxo 193¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_194¦variacao conversa 194|assunto 194|topico fluxo 194¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_195¦variacao conversa 195|assunto 195|topico fluxo 195¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_196¦variacao conversa 196|assunto 196|topico fluxo 196¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_197¦variacao conversa 197|assunto 197|topico fluxo 197¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_198¦variacao conversa 198|assunto 198|topico fluxo 198¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_199¦variacao conversa 199|assunto 199|topico fluxo 199¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_200¦variacao conversa 200|assunto 200|topico fluxo 200¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_201¦variacao conversa 201|assunto 201|topico fluxo 201¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_202¦variacao conversa 202|assunto 202|topico fluxo 202¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_203¦variacao conversa 203|assunto 203|topico fluxo 203¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_204¦variacao conversa 204|assunto 204|topico fluxo 204¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_205¦variacao conversa 205|assunto 205|topico fluxo 205¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_206¦variacao conversa 206|assunto 206|topico fluxo 206¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_207¦variacao conversa 207|assunto 207|topico fluxo 207¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_208¦variacao conversa 208|assunto 208|topico fluxo 208¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_209¦variacao conversa 209|assunto 209|topico fluxo 209¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_210¦variacao conversa 210|assunto 210|topico fluxo 210¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_211¦variacao conversa 211|assunto 211|topico fluxo 211¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_212¦variacao conversa 212|assunto 212|topico fluxo 212¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_213¦variacao conversa 213|assunto 213|topico fluxo 213¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_214¦variacao conversa 214|assunto 214|topico fluxo 214¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_215¦variacao conversa 215|assunto 215|topico fluxo 215¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_216¦variacao conversa 216|assunto 216|topico fluxo 216¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_217¦variacao conversa 217|assunto 217|topico fluxo 217¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_218¦variacao conversa 218|assunto 218|topico fluxo 218¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_219¦variacao conversa 219|assunto 219|topico fluxo 219¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_220¦variacao conversa 220|assunto 220|topico fluxo 220¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_221¦variacao conversa 221|assunto 221|topico fluxo 221¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_222¦variacao conversa 222|assunto 222|topico fluxo 222¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_223¦variacao conversa 223|assunto 223|topico fluxo 223¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_224¦variacao conversa 224|assunto 224|topico fluxo 224¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_225¦variacao conversa 225|assunto 225|topico fluxo 225¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_226¦variacao conversa 226|assunto 226|topico fluxo 226¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_227¦variacao conversa 227|assunto 227|topico fluxo 227¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_228¦variacao conversa 228|assunto 228|topico fluxo 228¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_229¦variacao conversa 229|assunto 229|topico fluxo 229¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_230¦variacao conversa 230|assunto 230|topico fluxo 230¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_231¦variacao conversa 231|assunto 231|topico fluxo 231¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_232¦variacao conversa 232|assunto 232|topico fluxo 232¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_233¦variacao conversa 233|assunto 233|topico fluxo 233¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_234¦variacao conversa 234|assunto 234|topico fluxo 234¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_235¦variacao conversa 235|assunto 235|topico fluxo 235¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_236¦variacao conversa 236|assunto 236|topico fluxo 236¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_237¦variacao conversa 237|assunto 237|topico fluxo 237¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_238¦variacao conversa 238|assunto 238|topico fluxo 238¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_239¦variacao conversa 239|assunto 239|topico fluxo 239¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_240¦variacao conversa 240|assunto 240|topico fluxo 240¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_241¦variacao conversa 241|assunto 241|topico fluxo 241¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_242¦variacao conversa 242|assunto 242|topico fluxo 242¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_243¦variacao conversa 243|assunto 243|topico fluxo 243¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_244¦variacao conversa 244|assunto 244|topico fluxo 244¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_245¦variacao conversa 245|assunto 245|topico fluxo 245¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_246¦variacao conversa 246|assunto 246|topico fluxo 246¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_247¦variacao conversa 247|assunto 247|topico fluxo 247¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_248¦variacao conversa 248|assunto 248|topico fluxo 248¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_249¦variacao conversa 249|assunto 249|topico fluxo 249¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_250¦variacao conversa 250|assunto 250|topico fluxo 250¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_251¦variacao conversa 251|assunto 251|topico fluxo 251¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_252¦variacao conversa 252|assunto 252|topico fluxo 252¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_253¦variacao conversa 253|assunto 253|topico fluxo 253¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_254¦variacao conversa 254|assunto 254|topico fluxo 254¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_255¦variacao conversa 255|assunto 255|topico fluxo 255¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_256¦variacao conversa 256|assunto 256|topico fluxo 256¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_257¦variacao conversa 257|assunto 257|topico fluxo 257¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_258¦variacao conversa 258|assunto 258|topico fluxo 258¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_259¦variacao conversa 259|assunto 259|topico fluxo 259¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_260¦variacao conversa 260|assunto 260|topico fluxo 260¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_261¦variacao conversa 261|assunto 261|topico fluxo 261¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_262¦variacao conversa 262|assunto 262|topico fluxo 262¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_263¦variacao conversa 263|assunto 263|topico fluxo 263¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_264¦variacao conversa 264|assunto 264|topico fluxo 264¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_265¦variacao conversa 265|assunto 265|topico fluxo 265¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_266¦variacao conversa 266|assunto 266|topico fluxo 266¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_267¦variacao conversa 267|assunto 267|topico fluxo 267¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_268¦variacao conversa 268|assunto 268|topico fluxo 268¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_269¦variacao conversa 269|assunto 269|topico fluxo 269¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_270¦variacao conversa 270|assunto 270|topico fluxo 270¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_271¦variacao conversa 271|assunto 271|topico fluxo 271¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_272¦variacao conversa 272|assunto 272|topico fluxo 272¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_273¦variacao conversa 273|assunto 273|topico fluxo 273¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_274¦variacao conversa 274|assunto 274|topico fluxo 274¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_275¦variacao conversa 275|assunto 275|topico fluxo 275¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_276¦variacao conversa 276|assunto 276|topico fluxo 276¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_277¦variacao conversa 277|assunto 277|topico fluxo 277¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_278¦variacao conversa 278|assunto 278|topico fluxo 278¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
var_conv_279¦variacao conversa 279|assunto 279|topico fluxo 279¦me conta mais que eu te levo do jeito certo¦entendi, e do seu jeito a gente resolve¦perfeito, posso te passar a opção certa agora 😏
`;
