export type OfficeEventType = "lead_message" | "agent_message" | "completed";

export type OfficeEvent = {
  id: string;
  type: OfficeEventType;
  at: string;
  botId: string;
  leadId: string;
  alias: string; // nome de exibição do lead (primeiro nome)
  text: string | null; // trecho saneado da mensagem real
  isNew: boolean;
};

export type OfficeRecent = {
  leadId: string;
  alias: string;
  stage: string;
  lastMessageAt: string;
};

export type OfficeBot = {
  id: string;
  name: string;
  username: string | null;
  persona: string;
  isActive: boolean;
  busyLeads: number;
  completed: number;
  leads: number;
  recent: OfficeRecent[];
};

export type OfficePayload = {
  serverTime: string;
  cursor: string;
  bots: OfficeBot[];
  events: OfficeEvent[];
};

export type AgentState =
  | "waiting"
  | "receiving"
  | "analyzing"
  | "attending"
  | "finishing"
  | "unavailable";

export const STATE_LABEL: Record<AgentState, string> = {
  waiting: "Aguardando",
  receiving: "Recebendo lead",
  analyzing: "Analisando",
  attending: "Atendendo",
  finishing: "Finalizando",
  unavailable: "Indisponível",
};

export type OfficeStats = {
  inService: number;
  available: number;
  total: number;
  completed: number;
};

export type AgentInfo = {
  id: string;
  name: string;
  username: string | null;
  persona: string;
  state: AgentState;
  completed: number;
  leads: number;
  recent: OfficeRecent[];
};
