import { prisma } from "./db";
import { getMediaBucket, getSupabaseAdmin } from "@/lib/supabase/admin";

export async function getBestMediaForHeat(specialistKey: string, heatLevel: number, excludeIds: string[] = []) {
  const min = Math.max(1, heatLevel - 1);
  const max = Math.min(10, heatLevel + 1);
  const medias = await prisma.media.findMany({
    where: { specialistKey, isActive: true, priority: { gte: min, lte: max }, ...(excludeIds.length ? { id: { notIn: excludeIds } } : {}) },
    orderBy: { priority: "desc" },
    take: 4,
  });
  if (medias.length === 0) {
    return prisma.media.findFirst({
      where: { specialistKey, isActive: true, ...(excludeIds.length ? { id: { notIn: excludeIds } } : {}) },
      orderBy: { priority: "asc" },
    });
  }
  return medias[Math.floor(Math.random() * medias.length)];
}

export async function listMedia(specialistKey?: string) {
  return prisma.media.findMany({
    where: specialistKey ? { specialistKey } : undefined,
    orderBy: [{ specialistKey: "asc" }, { priority: "asc" }],
  });
}

export async function addMedia(data: {
  specialistKey: string;
  type: "photo" | "video";
  fileId?: string;
  localPath?: string;
  mimeType?: string;
  priority: number;
  caption?: string;
  label?: string;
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
