import { NextRequest, NextResponse } from "next/server";
import { listMedia, addMedia, deleteMedia, toggleMedia } from "@/lib/media";
import { randomUUID } from "crypto";
import { getMediaBucket, getSupabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const specialist = req.nextUrl.searchParams.get("specialist") || undefined;
    const items = await listMedia(specialist || undefined);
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
        specialistKey,
        type,
        localPath: publicUrl,
        mimeType: file.type,
        priority,
        caption,
        label,
      });

      return NextResponse.json({ ok: true, media: item });
    }

    // Fallback: JSON com fileId (legado)
    const body = await req.json();
    const { specialistKey, type, fileId, priority, caption, label } = body;

    if (!specialistKey || !type || (!fileId && !body.localPath) || priority === undefined) {
      return NextResponse.json(
        { ok: false, error: "specialistKey, type, fileId/localPath e priority são obrigatórios" },
        { status: 400 }
      );
    }

    const item = await addMedia({
      specialistKey,
      type,
      fileId,
      localPath: body.localPath,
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
    const { id } = body;
    if (!id) {
      return NextResponse.json({ ok: false, error: "id obrigatório" }, { status: 400 });
    }
    await deleteMedia(id);
    return NextResponse.json({ ok: true });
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
