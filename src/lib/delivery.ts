/**
 * Utilidades de entrega: pausas naturais e cache de file_id das mídias (envio único / sem re-upload).
 */
import { getSetting, setSetting, prisma } from "./db";

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const rand = (min: number, max: number) => min + Math.random() * (max - min);

const fidKey = (botId: string | null | undefined, mediaId: string) => `mediafid:${botId || "primary"}:${mediaId}`;

/** file_id do Telegram é por bot: guardamos por (bot, mídia) depois do 1º envio */
export async function getCachedFileId(botId: string | null | undefined, mediaId?: string | null) {
  if (!mediaId) return null;
  try { return await getSetting(fidKey(botId, mediaId)); } catch { return null; }
}
export async function cacheFileId(botId: string | null | undefined, mediaId: string | null | undefined, fileId?: string | null) {
  if (!mediaId || !fileId) return;
  try { await setSetting(fidKey(botId, mediaId), fileId); } catch {}
}

/** Extrai o file_id da resposta do sendPhoto/sendVideo */
export function extractFileId(res: any, type: string): string | null {
  const r = res?.result;
  if (!r) return null;
  if (type === "video") return r.video?.file_id || null;
  if (type === "animation") return r.animation?.file_id || r.document?.file_id || null;
  const photos = r.photo as { file_id: string }[] | undefined;
  return photos?.length ? photos[photos.length - 1].file_id : null;
}

/** IDs de mídia já enviadas (com sucesso) a este lead, em TODA a história da conversa */
export async function getSentMediaIds(conversationId: string): Promise<string[]> {
  const rows = await prisma.message.findMany({
    where: { conversationId, role: "system", content: { contains: "[MÍDIA ENVIADA" } },
    select: { content: true },
  });
  const ids: string[] = [];
  for (const r of rows) {
    if (!/· SENT\b/.test(r.content)) continue; // falhas podem tentar de novo
    const id = r.content.match(/· id: ([^ ·\]]+)/)?.[1];
    if (id) ids.push(id);
  }
  return ids;
}
