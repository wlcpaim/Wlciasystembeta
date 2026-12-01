/**
 * Identidade do lead — nome + gênero heurístico
 */

const MALE_NAMES = new Set([
  "joão","joao","pedro","lucas","gabriel","matheus","mateus","rafael","bruno","felipe","guilherme",
  "gustavo","carlos","antonio","antônio","paulo","marcos","rodrigo","thiago","tiago","andre","andré",
  "leonardo","eduardo","ricardo","daniel","diego","vinicius","vinícius","caio","igor","samuel",
  "henrique","vitor","victor","alex","alexandre","fernando","roberto","sergio","sérgio","mauricio",
  "maurício","jorge","luis","luís","luiz","miguel","arthur","heitor","bernardo","davi","david",
  "enzo","lorenzo","pietro","nicolas","nicholas","yuri","kaique","kauã","kaua","ryan","bryan",
  "cauã","caua","benicio","benício","theo","théo","otavio","otávio","murilo","pablo","jonas",
  "wesley","wellington","wagner","william","willian","everton","edson","anderson","leandro","marcelo",
  "julio","júlio","cesar","césar","renato","fabio","fábio","claudio","cláudio","nelson","nilton",
  "jose","josé","antonio","antônio","francisco","manuel","manoel","sebastiao","sebastião","raimundo",
  "adriano","alessandro","allan","alan","alison","alisson","bruno","caique","danilo","douglas",
  "emerson","erick","eric","fabricio","fabrício","flavio","flávio","gilberto","hudson","ivan",
  "jackson","jefferson","jonathan","jonatas","jhonata","kleber","luciano","marcio","márcio",
  "michel","mike","nathan","natan","patrick","peterson","raphael","reginaldo","renan","rodrigo",
  "ronaldo","samuel","sidney","sydney","tulio","túlio","valter","walter","wellington","wilson",
]);

const FEMALE_NAMES = new Set([
  "maria","ana","julia","júlia","beatriz","beatriz","sofia","sophia","isabella","isabela","helena",
  "alice","laura","valentina","giovanna","giovana","manuela","loren","lorena","lila","livia","lívia",
  "larissa","larisa","amanda","bruna","camila","carla","carolina","caroline","clara","cristina",
  "daniela","debora","débora","eduarda","elisa","emily","emilly","ester","esther","fernanda",
  "flavia","flávia","gabriela","gabrielly","geovana","giovanna","helena","isadora","isis",
  "jessica","jéssica","joana","joyce","juliana","karina","karen","kate","katrina","leticia","letícia",
  "lia","lívia","luana","luiza","luíza","marcela","marina","marta","melissa","michelle","michele",
  "milena","monica","mônica","natalia","natália","nicole","olivia","olívia","patricia","patrícia",
  "paula","priscila","rafaela","raquel","rebeca","rebecca","renata","rita","roberta","sabrina",
  "samara","sandra","sara","sarah","silvia","sílvia","simone","stefany","stephanie","talita",
  "tatiana","tatiane","thais","thaís","vanessa","vera","veronica","verônica","vitoria","vitória",
  "yasmin","yasmim","alessandra","alice","aline","amelia","amélia","andreia","andréia","angela",
  "ângela","barbara","bárbara","bianca","brenda","carina","cassia","cássia","celia","célia",
  "claudia","cláudia","cristiane","denise","diana","elaine","elisangela","elizabeth","eliane",
  "fabiana","fabíola","fabiola","fatima","fátima","francisca","gisele","giselle","gloria","glória",
  "graciela","helena","ingrid","irene","isabel","ivone","jacira","janaina","janaína","joice",
  "josefa","joyce","jude","judite","julia","júlia","karen","katia","kátia","keila","kelly",
  "larissa","leia","léia","lidia","lídia","lilian","liliane","luciana","luciene","luzia",
  "magda","maisa","maísa","mara","margarida","marian","mariana","mariane","marlene","marta",
  "maura","mayara","mercedes","miriam","mônica","nadia","nádia","neusa","nilza","noemi",
  "norma","olga","paloma","pamela","pâmela","paulina","poliana","priscila","queila","quenia",
  "regina","rosana","rosangela","rosângela","rose","roseli","rosilene","salete","samira",
  "sandra","selma","silvana","solange","sonia","sônia","sueli","suzana","tania","tânia",
  "tereza","teresa","valeria","valéria","vania","vânia","vera","viviane","waleria","yara","zilda",
]);

export function inferGender(firstName?: string | null): "male" | "female" | "unknown" {
  if (!firstName) return "unknown";
  const clean = firstName
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[\s-]+/)[0]
    .trim();

  if (!clean) return "unknown";
  if (MALE_NAMES.has(clean)) return "male";
  if (FEMALE_NAMES.has(clean)) return "female";

  // Heurística leve por terminação comum em PT
  if (clean.endsWith("a") && clean.length > 3 && !["silva", "costa", "souza", "oliveira"].includes(clean)) {
    return "female";
  }
  if (clean.endsWith("o") && clean.length > 3) {
    return "male";
  }
  return "unknown";
}

export function buildDisplayName(firstName?: string | null, username?: string | null): string {
  if (firstName && firstName.trim().length >= 2) {
    return firstName.trim().split(/\s+/)[0];
  }
  if (username) return username.replace(/^@/, "");
  return "";
}

export function genderLabel(gender: string | null | undefined): string {
  if (gender === "male") return "homem";
  if (gender === "female") return "mulher";
  return "desconhecido";
}
