import * as hot from "./hot";
import * as mkt from "./mkt";
import * as linkhot from "./linkhot";
import * as freefire from "./freefire";
import { getSetting, setSetting } from "../db";
import { runtimeKey } from "../scope";

export type SpecialistKey = "hot" | "mkt" | "linkhot" | "freefire";

export interface PersonaConfig {
  name: string;
  personality: string;
  languageStyle: string;
  communicationStyle: string;
  attendanceBehavior: string;
  commercialInstructions: string;
  contextRules: string;
  systemPrompt: string;
}

const SPECIALISTS = {
  hot,
  mkt,
  linkhot,
  freefire,
} as const;

export async function getActiveSpecialistKey(): Promise<SpecialistKey> {
  const value = await getSetting("active_specialist");
  if (value === "mkt" || value === "hot" || value === "linkhot" || value === "freefire") {
    return value;
  }
  return "hot"; // default
}

export async function setActiveSpecialistKey(key: SpecialistKey): Promise<void> {
  await setSetting("active_specialist", key);
}

export async function getPersona(key?: SpecialistKey, botId?: string | null): Promise<PersonaConfig> {
  const specialist = key ?? (await getActiveSpecialistKey());
  const k = await runtimeKey(specialist, botId);
  return SPECIALISTS[specialist].getOrCreatePersona(k === specialist ? undefined : k);
}

/** Persona de um escopo exato (edição no painel): "<bot>" ou "<bot>~<fluxo>"; null = base. */
export async function getPersonaScoped(key: SpecialistKey, scope?: string | null): Promise<PersonaConfig> {
  return SPECIALISTS[key].getOrCreatePersona(scope ? `${key}@${scope}` : undefined);
}

export async function updatePersona(
  key: SpecialistKey,
  data: Partial<Omit<PersonaConfig, "systemPrompt">>,
  botId?: string | null
): Promise<PersonaConfig> {
  return SPECIALISTS[key].updatePersona(data, botId ? `${key}@${botId}` : undefined);
}

export async function resetPersonas(
  keys: SpecialistKey[] = ["hot", "mkt", "linkhot", "freefire"],
  botId?: string | null
): Promise<Record<string, Omit<PersonaConfig, "systemPrompt">>> {
  const out: Record<string, Omit<PersonaConfig, "systemPrompt">> = {};
  for (const key of keys) {
    const { systemPrompt: _sp, ...persona } = await SPECIALISTS[key].resetPersonaToDefault(botId ? `${key}@${botId}` : undefined);
    out[key] = persona;
  }
  return out;
}

export function listSpecialists() {
  return [
    {
      key: "hot" as const,
      label: "HOT",
      description: "Especialista em atendimento e vendas (foco em relacionamento e conversão)",
      color: "rose",
      type: "venda",
    },
    {
      key: "mkt" as const,
      label: "MKT",
      description: "Especialista comercial generalista (psicologia de vendas, funil, objeções e fechamento)",
      color: "emerald",
      type: "venda",
    },
    {
      key: "linkhot" as const,
      label: "LINK HOT",
      description: "Conversa HOT + solta link do evento de gols → conteúdo + presente. Verifica participação.",
      color: "fuchsia",
      type: "link",
    },
    {
      key: "freefire" as const,
      label: "FREE FIRE",
      description: "Evento de gols + gift cards R$20 / R$50 / R$100 conforme engajamento. Verifica participação.",
      color: "orange",
      type: "link",
    },
  ];
}
