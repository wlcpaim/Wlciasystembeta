import { NextRequest, NextResponse } from "next/server";
import { scopeFromReq, botFromReq, cfgKey, ensureBotConfig } from "@/lib/scope";
import { getRegistryCfg, postMediaToRegistry } from "@/lib/registry";
import { listMedia, addMedia, deleteMediaMany, toggleMedia } from "@/lib/media";
import { randomUUID } from "crypto";
import { getMediaBucket, getSupabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const specialist = req.nextUrl.searchParams.get("specialist") || undefined;
    const bot = scopeFromReq(req);
    await ensureBotConfig(bot);
    const items = await listMedia(specialist ? cfgKey(specialist, bot) : undefined);
    return NextResponse.json({ ok: true, media: items });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ ok: false, error: "Erro ao listar mídias" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "";

    // Upload de arquivo (multipart)
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file") as File | null;
      const specialistKey = String(form.get("specialistKey") || "");
      const priority = Number(form.get("priority") || 5);
      const caption = String(form.get("caption") || "") || undefined;
      const label = String(form.get("label") || "") || undefined;

      if (!file || !specialistKey) {
        return NextResponse.json(
          { ok: false, error: "file e specialistKey são obrigatórios" },
          { status: 400 }
        );
      }

      if (!["hot", "mkt", "linkhot", "freefire"].includes(specialistKey)) {
        return NextResponse.json({ ok: false, error: "specialistKey inválido" }, { status: 400 });
      }

      const bot = scopeFromReq(req);
      await ensureBotConfig(bot);

      // Com canal de registro conectado, o arquivo vai para o canal (HD): sem limite do Supabase e sem URL pública.
      // Se o canal falhar, cai no Supabase como antes.
      const botId = botFromReq(req);
      if (await getRegistryCfg(botId)) {
        try {
          const posted = await postMediaToRegistry(botId, file, { spec: specialistKey, priority, label, caption });
          const item = await addMedia({
            specialistKey: cfgKey(specialistKey, bot),
            type: posted.type,
            fileId: posted.fileId,
            mimeType: file.type,
            priority,
            caption,
            label,
            channelId: posted.channelId,
            channelMsgId: posted.channelMsgId,
          });
          return NextResponse.json({ ok: true, media: item, via: "canal" });
        } catch (e) {
          console.error("upload via canal falhou, usando Supabase:", e);
        }
      }

      const ext = file.name.includes(".") ? file.name.split(".").pop() : (file.type.startsWith("video") ? "mp4" : "jpg");
      const objectPath = `${specialistKey}/${randomUUID()}.${ext}`;
      const bucket = getMediaBucket();
      const supabase = getSupabaseAdmin();
      const { error: uploadError } = await supabase.storage
        .from(bucket)
        .upload(objectPath, file, { contentType: file.type || "application/octet-stream", upsert: false });

      if (uploadError) throw uploadError;
      const { data: publicData } = supabase.storage.from(bucket).getPublicUrl(objectPath);
      const publicUrl = publicData.publicUrl;

      const type = file.type.startsWith("video") ? "video" : "photo";

      const item = await addMedia({
        specialistKey: cfgKey(specialistKey, bot),
        type,
        localPath: publicUrl,
        mimeType: file.type,
        priority,
        caption,
        label,
      });

      return NextResponse.json({ ok: true, media: item });
    }

    // JSON: fileId Telegram OU URL pública (https) — sem precisar de upload se já tiver link
    const body = await req.json();
    const { specialistKey, type, fileId, priority, caption, label } = body;
    const localPath = body.localPath || body.url || null;

    if (!specialistKey || !type || priority === undefined) {
      return NextResponse.json(
        { ok: false, error: "specialistKey, type e priority são obrigatórios" },
        { status: 400 }
      );
    }
    if (!fileId && !localPath) {
      return NextResponse.json(
        { ok: false, error: "Informe fileId (Telegram) ou localPath/url (https pública)" },
        { status: 400 }
      );
    }
    if (localPath && typeof localPath === "string" && !localPath.startsWith("http") && !fileId) {
      return NextResponse.json(
        { ok: false, error: "URL de mídia precisa começar com https://" },
        { status: 400 }
      );
    }

    const bot = scopeFromReq(req);
    await ensureBotConfig(bot);
    const item = await addMedia({
      specialistKey: cfgKey(specialistKey, bot),
      type,
      fileId,
      localPath,
      priority: Number(priority),
      caption,
      label,
    });

    return NextResponse.json({ ok: true, media: item });
  } catch (err) {
    console.error(err);
    const detail = (err as { message?: string })?.message || "erro desconhecido";
    return NextResponse.json(
      { ok: false, error: "Erro ao adicionar mídia: " + String(detail).slice(0, 200) },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const body = await req.json();
    const ids: string[] = Array.isArray(body.ids) ? body.ids : body.id ? [body.id] : [];
    if (ids.length === 0) {
      return NextResponse.json({ ok: false, error: "id obrigatório" }, { status: 400 });
    }
    const deleted = await deleteMediaMany(ids.map(String));
    return NextResponse.json({ ok: true, deleted });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ ok: false, error: "Erro ao excluir mídia" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, isActive } = body;
    if (!id || typeof isActive !== "boolean") {
      return NextResponse.json({ ok: false, error: "id e isActive são obrigatórios" }, { status: 400 });
    }
    const item = await toggleMedia(id, isActive);
    return NextResponse.json({ ok: true, media: item });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ ok: false, error: "Erro ao atualizar mídia" }, { status: 500 });
  }
}
