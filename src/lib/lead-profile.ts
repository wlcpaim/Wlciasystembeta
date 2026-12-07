/**
 * Perfil persistente do lead — fatos que o agente lembra entre mensagens E entre /start.
 * Guardado em Setting (sem migration): "leadprofile:<bot>:<telegramUserId>".
 */
import { detectLeadPrice } from "./offer-engine";

export type LeadProfile = {
  interests: string[];
  statedPrice: number | null;
  objections: string[];
  mediaAsks: number;
  informal: boolean;
  messages: number;
  updatedAt: number;
};

export const emptyProfile = (): LeadProfile => ({ interests: [], statedPrice: null, objections: [], mediaAsks: 0, informal: false, messages: 0, updatedAt: 0 });

const key = (botId: string | null | undefined, uid: string) => `leadprofile:${botId || "primary"}:${uid}`;

const INTERESTS: [RegExp, string][] = [
  [/v[ií]deo/i, "vídeos"],
  [/foto|nude|pelad/i, "fotos"],
  [/[aá]udio|voz/i, "áudios"],
  [/pack|conte[uú]do/i, "conteúdo/pack"],
  [/peit\w*|tet\w*|seio\w*/i, "peitos"],
  [/bund\w*|rab\w*/i, "bunda"],
  [/bucet\w*|ppk\w*|xerec\w*|xot\w*/i, "buceta"],
];
const OBJ: Record<string, string> = { objection_money: "dinheiro", objection_later: "adiar", objection_trust: "confiança" };
const add = (arr: string[], v: string, max = 6) => (arr.includes(v) ? arr : [...arr, v].slice(-max));

/** Pura (testável): aplica a mensagem atual ao perfil. */
export function updateProfile(p: LeadProfile, text: string, opts?: { intent?: string; askedMedia?: boolean }): LeadProfile {
  const n: LeadProfile = { ...p, interests: [...p.interests], objections: [...p.objections] };
  for (const [re, name] of INTERESTS) if (re.test(text)) n.interests = add(n.interests, name);
  const price = detectLeadPrice(text);
  if (price != null) n.statedPrice = price;
  const obj = opts?.intent ? OBJ[opts.intent] : undefined;
  if (obj) n.objections = add(n.objections, obj);
  if (opts?.askedMedia) n.mediaAsks = Math.min(99, n.mediaAsks + 1);
  if (/\b(vc|pq|tb|kkk+|tô|né)\b/i.test(text)) n.informal = true;
  n.messages = Math.min(9999, n.messages + 1);
  n.updatedAt = Date.now();
  return n;
}

/** Linha de fatos para o prompt (curta e sem dados sensíveis). */
export function profileFacts(p: LeadProfile): string {
  if (!p.messages) return "";
  const f: string[] = [];
  if (p.interests.length) f.push(`interesses:${p.interests.join("|")}`);
  if (p.statedPrice != null) f.push(`valor_que_disse_pagar:${p.statedPrice}`);
  if (p.objections.length) f.push(`objecoes_ja_levantadas:${p.objections.join("|")}`);
  if (p.mediaAsks) f.push(`pedidos_de_midia:${p.mediaAsks}`);
  f.push(`tom:${p.informal ? "informal" : "neutro"}`, `msgs_totais:${p.messages}`);
  return f.join(",");
}

export async function getLeadProfile(botId: string | null | undefined, uid: string): Promise<LeadProfile> {
  try {
    const { getSetting } = await import("./db");
    const raw = await getSetting(key(botId, uid));
    return raw ? { ...emptyProfile(), ...JSON.parse(raw) } : emptyProfile();
  } catch {
    return emptyProfile();
  }
}

export async function saveLeadProfile(botId: string | null | undefined, uid: string, p: LeadProfile): Promise<void> {
  try {
    const { setSetting } = await import("./db");
    await setSetting(key(botId, uid), JSON.stringify(p));
  } catch {}
}
