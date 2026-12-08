import { prisma } from "./db";
import { getMediaBucket, getSupabaseAdmin } from "@/lib/supabase/admin";

export type MediaKind = "photo" | "video" | "any";

/**
 * Escolhe a mídia mais adequada ao calor do lead, que ele ainda NÃO recebeu.
 * Antes: janela fixa de ±1 de prioridade e, se vazia, pegava a de MENOR prioridade (sempre a mesma).
 * Agora: a prioridade mais próxima do calor, preferindo o tipo pedido (foto/vídeo), com sorteio entre empates.
 */
export async function pickMedia(
  specialistKey: string | string[],
  heatLevel: number,
  excludeIds: string[] = [],
  kind: MediaKind = "any",
  /** Último recurso: qualquer mídia ativa deste robô (qualquer categoria/fluxo) */
  anyOfBot?: string | null
) {
  const keys = Array.isArray(specialistKey) ? specialistKey : [specialistKey];
  const notIn = excludeIds.length ? { id: { notIn: excludeIds } } : {};
  let all = await prisma.media.findMany({ where: { specialistKey: { in: keys }, isActive: true, ...notIn } });
  if (all.length === 0 && anyOfBot) {
    all = await prisma.media.findMany({ where: { specialistKey: { contains: `@${anyOfBot}` }, isActive: true, ...notIn } });
  }
  const usable = all.filter((m) => m.fileId || m.localPath || (m.channelId && m.channelMsgId));
  if (usable.length === 0) return null;
  const scored = usable
    .map((m) => {
      let score = Math.abs((m.priority || 5) - heatLevel);
      if (kind !== "any" && m.type !== kind) score += 2.5;
      if (!m.fileId && !m.localPath) score += 1.2; // canal-only = mais frágil
      if (m.fileId) score -= 0.4; // pronto pra envio Telegram
      score += Math.random() * 0.5;
      return { m, score };
    })
    .sort((a, b) => a.score - b.score);
  return scored[0].m;
}

/** Compat: nome antigo */
/** Quantas mídias ativas existem nas chaves/robô (diagnóstico) */
export async function countMedia(keys: string[], anyOfBot?: string | null) {
  const inKeys = await prisma.media.count({ where: { specialistKey: { in: keys }, isActive: true } });
  const inBot = anyOfBot ? await prisma.media.count({ where: { specialistKey: { contains: `@${anyOfBot}` }, isActive: true } }) : 0;
  return { inKeys, inBot };
}

export async function getBestMediaForHeat(specialistKey: string, heatLevel: number, excludeIds: string[] = []) {
  return pickMedia(specialistKey, heatLevel, excludeIds, "any");
}

export async function listMedia(specialistKey?: string) {
  return prisma.media.findMany({
    where: specialistKey ? { specialistKey } : undefined,
    orderBy: [{ specialistKey: "asc" }, { priority: "asc" }],
  });
}

export async function addMedia(data: {
  specialistKey: string;
  type: "photo" | "video" | "animation";
  fileId?: string;
  localPath?: string;
  mimeType?: string;
  priority: number;
  caption?: string;
  label?: string;
  /** Mídia guardada no canal de registro (HD) */
  channelId?: string;
  channelMsgId?: number;
}) {
  return prisma.media.create({
    data: {
      specialistKey: data.specialistKey,
      type: data.type,
      fileId: data.fileId || null,
      localPath: data.localPath || null,
      mimeType: data.mimeType || null,
      priority: Math.min(10, Math.max(1, data.priority)),
      caption: data.caption,
      label: data.label,
      channelId: data.channelId || null,
      channelMsgId: data.channelMsgId ?? null,
    },
  });
}

function storageObjectPath(publicUrl: string): string | null {
  const marker = `/storage/v1/object/public/${getMediaBucket()}/`;
  const index = publicUrl.indexOf(marker);
  return index >= 0 ? decodeURIComponent(publicUrl.slice(index + marker.length)) : null;
}

/** Exclui mídias (registro + arquivo no Storage). Idempotente e em lote; falha no Storage não impede a exclusão. */
export async function deleteMediaMany(ids: string[]) {
  const items = await prisma.media.findMany({ where: { id: { in: ids } } });
  const paths = items
    .filter((i) => i.localPath?.startsWith("http"))
    .map((i) => storageObjectPath(i.localPath as string))
    .filter((p): p is string => Boolean(p));

  // Não apaga o arquivo se outro registro ainda aponta para ele
  const removable: string[] = [];
  for (const path of [...new Set(paths)]) {
    const stillUsed = await prisma.media.count({
      where: { id: { notIn: ids }, localPath: { endsWith: path } },
    });
    if (!stillUsed) removable.push(path);
  }

  const { count } = await prisma.media.deleteMany({ where: { id: { in: ids } } });
  if (removable.length) {
    try {
      const { error } = await getSupabaseAdmin().storage.from(getMediaBucket()).remove(removable);
      if (error) console.error("Falha ao remover mídia do Supabase Storage:", error.message);
    } catch (e) {
      console.error("Storage indisponível ao remover mídia:", e);
    }
  }
  return count;
}

export async function deleteMedia(id: string) {
  return deleteMediaMany([id]);
}

export async function toggleMedia(id: string, isActive: boolean) {
  return prisma.media.update({ where: { id }, data: { isActive } });
}
