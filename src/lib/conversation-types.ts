/**
 * Contratos públicos do motor de conversa.
 * Qualquer handler (webhook, polling, retry, cron) depende só destes tipos.
 */
import type { PlanView } from "./plan-buttons";

export type ConversationStage =
  | "opener"
  | "teasing"
  | "desire"
  | "objection"
  | "closing"
  | "won"
  | "cold";

export type IncomingMessageParams = {
  telegramUserId: string;
  chatId: string;
  text: string;
  username?: string;
  firstName?: string;
  lastName?: string;
  isStart?: boolean;
  /** reprocessamento da fila: a mensagem do lead já pode estar salva */
  retry?: boolean;
  /** quantas vezes a IA já falhou para esta mensagem */
  failedAttempts?: number;
  botId?: string | null;
  defaultSpecialist?: string;
  languageCode?: string;
  isPremium?: boolean;
  campaign?: string;
};

export type MediaOut = {
  type: string;
  fileId?: string | null;
  localPath?: string | null;
  caption?: string | null;
  mediaId?: string | null;
  channelId?: string | null;
  channelMsgId?: number | null;
} | null;

/** Resposta padronizada do motor — única forma de saída para envio. */
export type ReplyResult = {
  text: string;
  heatLevel: number;
  stage: string;
  purchaseIntent: number;
  media?: MediaOut;
  pixCode?: string | null;
  paymentId?: string | null;
  plans?: PlanView[] | null;
};

export type ConversationMeta = {
  username?: string;
  firstName?: string;
  lastName?: string;
  botId?: string | null;
  defaultSpecialist?: string;
  languageCode?: string;
  isPremium?: boolean;
  campaign?: string;
};
