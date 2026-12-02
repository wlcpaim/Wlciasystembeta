import { createClient } from "@supabase/supabase-js";

let adminClient: ReturnType<typeof createClient> | undefined;

export function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error(
      "Mídia: falta SUPABASE_SERVICE_ROLE_KEY no Worker. Rode: npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY (e crie o bucket público wlc-media no Supabase Storage)."
    );
  }
  adminClient ??= createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return adminClient;
}

export function getMediaBucket() {
  return process.env.SUPABASE_STORAGE_BUCKET || "wlc-media";
}
