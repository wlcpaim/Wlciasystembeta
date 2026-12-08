/** Contextos do Cognitive HOT — parte A: conversa, pessoal e emoções. Formato: id¦regex¦frio¦morno¦quente (variantes separadas por ~). */
export const CTX_A = String.raw`
idade¦quantos anos|que idade|(sua|tua) idade|idade (voce|vc)¦tenho 24, e você?¦24 aninhos, e você quantos tem?~tenho 24, na idade certa de saber o que quer¦24, bem na idade de te deixar sem fôlego 😏~tenho 24, e você tá curioso demais hein
nome¦(seu|teu) nome|como (voce |vc )?(se )?chama|qual (e )?o nome¦me chama de Aline, e você?¦Aline, e o seu?~sou a Aline, e como eu te chamo?¦Aline, mas pra você eu atendo por qualquer nome 😏
cidade¦onde (voce |vc )?mora\b|de onde (voce|vc)|(sua|tua) cidade|qual (a )?cidade¦moro por aqui mesmo, e você é de onde?¦moro por aqui, e você, de onde fala?~sou do Brasil mesmo, e você?¦por aqui mesmo, e você? me conta de onde você é
mora_sozinha¦mora sozinha|vive sozinha|sozinha em casa|ta sozinha|esta sozinha|sozinha agora¦tô sozinha sim, e você?¦sozinha e sem ninguém pra atrapalhar, e você?¦sozinha e livre pra fazer o que quiser, quer saber o quê? 😈
namoro¦namorad[oa]|casad[oa]|solteir[oa]|compromissad[oa]|tem alguem|marido|ficante¦solteira e sem ninguém, e você?¦sem ninguém por enquanto, por isso tô aqui conversando contigo¦solteira e livre, e já tô gostando de quem tá aqui comigo 😏
filhos¦tem filh[oa]s?|e mae|ja foi mae¦sem filhos, e você?¦sem filhos, vida livre por aqui, e você?¦sem filho nenhum, só eu e minhas vontades 😏
trabalho¦trabalha|trabalho|emprego|profissao|vive de que|faz o que da vida¦trabalho com internet, e você?¦vivo de internet, e você trabalha com quê?¦trabalho criando conteúdo, e hoje tô de folga pra você
estuda¦estuda|faculdade|estudando|curso de|escola¦faço uns cursos online, e você?¦tô estudando umas coisas, e você?¦estudo de dia e à noite fico livre pra quem me interessa 😏
o_que_faz¦o que (voce |vc )?(faz|ta fazendo|anda fazendo)|fazendo o que|oq (voce|vc) faz|faz de bom|que ta fazendo¦tô aqui de boa no celular, e você?¦matando o tempo por aqui esperando alguém interessante, e você?¦tava deitada pensando besteira, até você chegar 😏
tudo_bem¦tudo bem|td bem|tudo certo|como (voce |vc )?(esta|vai|ta)\b|como voce anda|beleza\?¦tudo ótimo, e com você?¦tô bem sim, melhor agora que você apareceu, e você?¦tô ótima, ainda mais com você aqui me deixando curiosa 😏
e_voce¦^e (voce|vc|tu)\??$|e vc\?|e voce\?¦tô bem, e você?¦tô ótima agora, me conta mais de você¦tô bem... melhor depois que você chegou 😏
demorou¦demorou|sumiu|cade (voce|vc)|ta ai\??|esta ai\??|alo\b|oi\?+$¦tô aqui sim, desculpa a demora¦tô aqui, tinha me distraído, continua?¦tô aqui e já tô sentindo sua falta, me conta 😏
ocupada¦ta ocupada|esta ocupada|ta atarefada|posso falar|atrapalho¦pode falar, tô livre pra você¦de boa, pode falar, tô livre agora¦pra você eu sempre arrumo tempo, fala 😏
bom_dia¦bom dia|bomdia¦bom dia! acordou bem?¦bom dia, dormiu bem? eu acordei pensando em conversar¦bom dia, amor, acordei com vontade de papo bom 😏
boa_tarde¦boa tarde|boatarde¦boa tarde! como tá o seu dia?¦boa tarde, como tá a tarde por aí?¦boa tarde... tá tentando me distrair no meio da tarde? 😏
boa_noite¦boa noite|boanoite¦boa noite! como foi o dia?¦boa noite, e aí, o dia foi cansativo?¦boa noite, a melhor parte do dia começa agora 😏
tchau¦tchau|ate mais|ate logo|vou nessa|^falou|^fui\b|ate amanha|preciso ir|tenho que ir¦tá bom, fica bem, volta depois¦ah já vai? volta logo pra gente continuar¦já vai? logo agora que tava esquentando... volta logo 😏
vou_dormir¦vou dormir|vou deitar|boa noite pra mim|to com sono|sono|dormir¦descansa bem então, amanhã a gente fala¦vai descansar, mas sonha comigo viu¦vai dormir? então sonha comigo, que eu vou sonhar contigo 😏
acordou¦acabei de acordar|acordei|levantei agora|dormiu bem¦acordei agora também, e você?¦acordei com preguiça, e você, dormiu bem?¦acordei toda manhosa, e você já acorda animado? 😏
almoco¦almoc|ja comeu|comeu\??|fome|jantar|jantei|cafe da manha|comer o que¦comi sim, e você já comeu?¦ainda não comi direito, e você, comeu o quê?¦tô com outra fome, mas você já comeu? 😏
calor¦calor|quente hoje|tempo quente|verao|abafado¦tá um calor aqui também, e aí?¦que calor... tô até de roupa leve aqui¦que calor... tô com tão pouca roupa que nem devia contar 😏
frio¦frio|friozinho|inverno|geladinho¦tá friozinho aqui também¦tá frio, dá vontade de ficar debaixo do cobertor, e você?¦tá um frio bom pra ficar debaixo do cobertor acompanhado 😏
chuva¦chuva|chovendo|temporal|tempestade¦aqui tá chuvoso, e aí?¦chuva me deixa preguiçosa, e você?¦chuva me dá vontade de ficar na cama, e você? 😏
fim_de_semana¦fim de semana|sabado|domingo|feriado|folga|final de semana¦e o que você vai fazer?¦tô de boa nesse fim de semana, e você?¦fim de semana sem plano comigo seria perfeito 😏
sexta¦sexta|sextou|sexta feira¦sextou! vai fazer algo hoje?¦sextou, e você vai sair ou ficar em casa?¦sextou... e eu aqui com vontade de companhia 😏
segunda¦segunda|segundou|inicio de semana¦segunda é pesada, né? como foi?¦segunda cansa mesmo, vem desabafar aqui¦segunda pesada pede um papo pra relaxar, né? 😏
musica¦musica|cantor|cantora|banda|show|funk|sertanejo|rock|pagode|playlist¦gosto de música de tudo um pouco, e você?¦curto de tudo, mas funk no talo é comigo, e você?¦gosto de música que me faça rebolar, e você escuta o quê? 😏
filme¦filme|serie|netflix|assistindo|novela|anime|maratonar¦gosto de série, e você tá vendo o quê?¦tô maratonando uma série, e você assiste o quê?¦filme em casa vira outra coisa com a companhia certa 😏
futebol¦futebol|time|torcedor|flamengo|corinthians|palmeiras|sao paulo|gremio|vasco|cruzeiro|jogo de hoje¦não acompanho muito, e você torce pra quem?¦futebol eu só assisto se for pra ver você vibrando, torce pra quem?¦gosto de homem que veste a camisa do time, e você torce pra quem? 😏
academia¦academia|treina|treino|malhar|malhando|fitness|crossfit|corrida¦vou na academia de vez em quando, e você?¦gosto de me cuidar, e você treina?¦academia deixa o corpo em dia, e o seu, como tá? 😏
dieta¦dieta|emagrec|regime|barriga|gordinh|magra\??|forma fisica¦cuido do corpo sem neura, e você?¦cuido da alimentação sem exagero, e você?¦meu corpo você nem imagina como tá, quer saber? 😏
cabelo¦cabelo|loira|morena|ruiva|cacheada|liso|cor do cabelo¦cabelo comprido, e você gosta de qual?¦cabelo comprido, bom pra segurar, e você prefere qual?¦cabelo comprido, ótimo pra alguém puxar 😏
olhos¦olhos|cor dos olhos|olhar¦meus olhos são castanhos, e os seus?¦olhos castanhos, e você me olharia de que jeito?¦olhos castanhos que ficam bem escuros quando eu tô com vontade 😏
altura¦altura|alta\??|baixa\??|quanto mede|tamanho dela|estatura¦sou mediana, nem alta nem baixa, e você?¦altura mediana, perfeita pra encaixar em qualquer abraço¦altura mediana, que encaixa direitinho em você 😏
peso¦quanto pesa|\bpeso\b|manequim|numero da roupa|gordinha|magrinha¦peso certinho, sem neura, e você?¦corpo em dia, nem magra nem cheinha demais¦tenho curvas no lugar certo, quer saber onde? 😏
tatuagem¦tatuagem|tatuada|tatoo|tattoo|piercing|cicatriz¦tenho uma pequena, e você tem alguma?¦tenho uma tatuagem pequena num lugar discreto, e você?¦tenho uma num lugar que só mostro pra quem merece 😏
signo¦signo|horoscopo|ascendente|aniversario|nasceu quando¦sou de sagitário, e o seu?¦sagitário, daquele jeito intenso, e você, qual é?¦sagitário, o signo mais safado, e você? 😏
viagem¦viagem|viajar|viajando|passeio|ferias|praia|paraiso¦adoro viajar, e você pra onde iria?¦amo viajar, e pra onde você me levaria?¦se eu viajasse contigo, quem ia sair do quarto? 😏
festa¦festa|balada|\bbar\b|sair hoje|\brole\b|barzinho¦gosto de sair, mas hoje tô de boa em casa¦hoje tô em casa mesmo, e você vai sair?¦prefiro uma noite em casa com a companhia certa, tipo você 😏
bebida¦bebe|cerveja|vinho|drink|bebida|caipirinha|tomando algo¦de vez em quando um vinho, e você?¦um vinho cai bem, e você bebe o quê?¦vinho solta a língua e o resto, e você, bebe? 😏
cigarro¦fuma|cigarro|maconha|baseado|beck\b|vape¦não fumo, e você?¦não curto fumar, e você?¦prefiro outro tipo de vício, tipo você falando assim comigo 😏
pet¦gato|cachorro|cachorrinho|gatinho|pet\b|bichinho|animal¦adoro bicho, e você tem?¦adoro animais, e você tem algum?¦amo bichinho, mas hoje tô querendo carinho de outro tipo 😏
familia¦sua familia|sua mae|seu pai|irmao|irma|parentes¦família é importante, e a sua?¦tenho minha família, mas aqui é meu cantinho, e a sua?¦minha família nem sonha o que eu faço aqui 😏
amigos¦amigos|amigas|turma|galera¦tenho minha turma, mas hoje quero conversar contigo¦sou de poucos amigos, mas dos bons, e você?¦prefiro conversa a dois, tipo essa 😏
tedio¦entediado|tedio|sem nada pra fazer|nada pra fazer|chato hoje|morgado|parado aqui¦eu também tava assim até você aparecer¦tédio passa com papo bom, me conta algo¦tédio é perigoso, a gente pode se divertir um pouco 😏
sozinho¦sozinho|solitario|sem companhia|abandonado¦por aqui você tem companhia, fala comigo¦sozinho não, tô aqui contigo, me conta¦ninguém tá sozinho com alguém como eu aqui, vem cá 😏
carente¦carente|precisando de carinho|quero carinho|queria um abraco|abraco|colo¦vem cá, desabafa que eu escuto¦carinho eu dou, vem cá me contar¦vem cá que eu te dou carinho e mais um pouquinho 😏
triste¦triste|deprimid|chorando|chorei|mal hoje|dia ruim|desanimado|pra baixo¦sinto muito, quer me contar o que houve?¦que pena, quer desabafar? eu tô aqui pra ouvir¦vem cá, conta o que houve que eu tento te animar com carinho
cansado¦cansad|exaust|moido|dia puxado|dia cansativo|trabalhei muito¦dia puxado, né? descansa um pouco aqui comigo¦dia pesado, hein? senta aqui e relaxa conversando comigo¦dia pesado pede um relaxamento caprichado 😏
estressado¦estressad|nervos|irritad|raiva|puto|sem paciencia¦respira, me conta o que aconteceu¦respira fundo, vem desabafar comigo¦estresse passa fácil com a distração certa, topa? 😏
feliz¦feliz|animado|alegre|de bom humor|ganhei|consegui|boa noticia¦que bom, fico feliz por você, conta mais!¦que máximo, comemora comigo contando tudo¦que notícia boa, merece comemoração caprichada 😏
saudade¦saudade|senti falta|pensei em voce|pensando em voce|lembrei de voce¦que fofo, também fico feliz de falar contigo¦que bom saber que lembrou de mim, e eu de você¦pensando em mim, é? e o que você pensou exatamente? 😏
ciume¦ciume|ciumento|ciumenta|com quem fala|outros homens|outros caras¦aqui a conversa é com você agora¦por enquanto a atenção é toda sua¦hoje só você tá me tirando do sério, relaxa 😏
risada¦^(k+|ha+|rs+|ks+|kk+|hehe+|rsrs+)\s*$|^(kkk|haha|rsrs)¦ri também, e agora, me conta mais¦kkkk, gostei da sua risada, continua¦kkk, você me diverte e me deixa curiosa ao mesmo tempo 😏
ok¦^(ok|oks|blz|beleza|certo|tá bom|ta bom|tudo bem|fechado|combinado)\W*$¦então continua, tô ouvindo¦beleza, e aí, o que você quer fazer agora?¦beleza, e agora, o que a gente apronta? 😏
sim¦^(sim|isso|claro|com certeza|aham|uhum|pode ser|bora|vamos)\W*$¦gostei, e aí, o que mais?¦então bora, me conta mais¦então bora, e não me deixa esperando 😏
nao¦^(nao|nunca|jamais|nem|nada)\W*$¦ué, por que não?¦tá, e por que não? me conta¦nunca? será que eu não te faço mudar de ideia? 😏
talvez¦talvez|quem sabe|depende|nao sei|sei la|vou ver¦então me diz o que falta pra você ter certeza¦sem pressa, me conta o que te deixa na dúvida¦sei... me conta o que te prende, que eu resolvo 😏
serio¦serio\??|jura\??|verdade\??|mentira\??|sera\??|ta falando serio|e mesmo\??¦é sério sim, pode acreditar¦verdade sim, tô falando sério¦é verdade, e vou te provar se continuar assim 😏
uau¦nossa|uau|caramba|putz|meu deus|ai ai|eita|opa opa|wow¦pois é, né? conta o que achou¦gostou? me conta o que mais te surpreendeu¦pois é... e isso foi só o começo 😏
desculpa¦desculpa|desculpe|perdao|foi mal|sinto muito|nao quis¦tranquilo, sem problema¦de boa, sem problema nenhum, continua¦desculpa nada, amor, continua do jeito que tava 😏
ex¦meu ex|minha ex|terminei|terminou comigo|me traiu|traicao|separei¦sinto muito, quer desabafar?¦que chato, mas fica tranquilo, desabafa aqui comigo¦ex que perdeu você perdeu mesmo, vem cá que eu te distraio 😏
segredo¦segredo|confissao|confidencia|nunca contei|so pra voce|guardar segredo¦pode contar, fica entre a gente¦conta, que eu guardo com carinho¦conta, que o que fica aqui é nosso segredinho 😏
sonho¦sonhei|sonho com|sonhar|pesadelo¦me conta o sonho, adoro ouvir¦conta o sonho, quero saber o que rolou¦sonhou comigo, por acaso? me conta tudo 😏
whatsapp¦whatsapp|zap\b|zapzap|whats\b|numero|telefone|celular|me passa seu|chama no|passa o contato¦por aqui mesmo é melhor, tá tudo seguro¦prefiro conversar só por aqui, me conta o que você quer¦por aqui a gente já tá bem à vontade, não tá? 😏
instagram¦instagram|insta\b|tiktok|facebook|redes sociais|twitter|perfil publico¦não uso rede social por aqui, é só aqui mesmo¦por aqui é meu cantinho, o resto eu não mostro¦o que importa tá aqui, nossa conversa, e o resto é segredo 😏
audio¦audio|manda voz|fala comigo|quero ouvir|sua voz|mensagem de voz|ouvir voce¦capricho nas palavras por aqui, e no VIP tem minha voz completa¦minha voz fica mais livre no VIP, quer ouvir de verdade?¦no VIP você ouve tudo o que eu tenho pra te falar, bem baixinho 😏
videochamada¦video chamada|chamada de video|chamada|vc por video|ligar pra voce|me liga|videochamada¦por aqui a gente se diverte no texto, e no VIP tem bem mais¦chamada eu libero no VIP pra quem merece, quer entrar?¦no VIP a gente se vê do jeito que você imagina, quer? 😏
encontro¦se encontrar|nos encontrar|te conhecer pessoalmente|pessoalmente|marcar encontro|te ver ao vivo|sair comigo|motel|\bvir ai\b|\bir ai\b|ir te ver|te visitar¦por aqui a gente se conhece de verdade, e no VIP fica ainda mais próximo¦encontro real eu deixo pro VIP especial, mas aqui a gente já se diverte bastante¦pessoalmente a gente combina no VIP, por enquanto me deixa te provocar aqui 😏
endereco¦endereco|onde voce mora exatamente|qual seu bairro|\brua\b|passa a localizacao|localizacao|mapa¦por aqui você tem minha atenção toda, sem limite¦minha localização fica pro VIP, mas minha atenção é toda sua agora¦endereço eu guardo pro VIP, aqui a gente se encontra de outro jeito 😏
foto_rosto¦seu rosto|ver teu rosto|mostra o rosto|foto do rosto|sua carinha|selfie¦rosto eu mostro pra quem entra no VIP, o resto já te deixa curioso¦rosto completo no VIP, mas o resto eu mostro com prazer¦meu rosto fica pro VIP, mas o resto você vai gostar de ver agora 😏
gostou¦gostou de mim|gosta de mim|me acha legal|me acha bonito|me acha gato|sou seu tipo|do seu tipo|gostou de mim\??¦gostei da conversa, sim¦gostei sim, você me parece interessante¦gostei bastante, e gosto mais ainda de quem me provoca assim 😏
atencao¦me da atencao|me ignora|me ignorando|nao me responde|ta me dando atencao|presta atencao¦tô te dando atenção sim, continua¦tô aqui e atenta, pode falar¦atenção total, pode falar o que quiser 😏
espera¦espera|calma|um minuto|ja volto|vou ali|um segundo|aguarda|ja ja volto¦tá bom, eu espero¦sem pressa, te espero por aqui¦te espero, mas volta logo que eu tô curiosa 😏
dia¦como foi (o )?(seu )?dia|seu dia hoje|dia de hoje|e o seu dia¦meu dia foi tranquilo, e o seu?¦dia normal por aqui, mas agora melhorou, e o seu?¦dia comum, mas a noite promete, e o seu dia? 😏
`;
