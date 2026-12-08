/** Catálogo MVP de planos (100+) — nomes, preços e tags de contexto. */
export type CatalogPlan = { id: string; label: string; price: number; tags: string[]; color: string };
export const PLAN_CATALOG: CatalogPlan[] = [
  { id: "foto_basico", label: 'Pack fotos básicas', price: 9.9, tags: ["pack_photo","vip"], color: "green" },
  { id: "foto_peitos", label: 'Pack fotos dos peitos', price: 14.9, tags: ["pack_photo","peito"], color: "green" },
  { id: "foto_bunda", label: 'Pack fotos da bunda', price: 14.9, tags: ["pack_photo","bunda"], color: "green" },
  { id: "foto_cuzinho", label: 'Pack fotos do cuzinho', price: 19.9, tags: ["pack_ass","cu"], color: "blue" },
  { id: "foto_buceta", label: 'Pack fotos da buceta', price: 19.9, tags: ["pack_pussy","buceta"], color: "blue" },
  { id: "foto_pelada", label: 'Pack nudes completos', price: 24.9, tags: ["pack_photo","nudes"], color: "blue" },
  { id: "foto_lingerie", label: 'Pack lingerie safada', price: 17.9, tags: ["pack_photo"], color: "green" },
  { id: "foto_banho", label: 'Pack no banho', price: 18.9, tags: ["pack_photo"], color: "green" },
  { id: "foto_cama", label: 'Pack na cama', price: 18.9, tags: ["pack_photo"], color: "green" },
  { id: "foto_close", label: 'Pack close-up íntimo', price: 22.9, tags: ["pack_pussy","pack_ass"], color: "blue" },
  { id: "vid_tocando", label: 'Vídeo se tocando', price: 24.9, tags: ["video"], color: "blue" },
  { id: "vid_gozando", label: 'Vídeo gozando', price: 29.9, tags: ["video","gozar"], color: "red" },
  { id: "vid_dedada", label: 'Vídeo dedada', price: 27.9, tags: ["video","buceta"], color: "blue" },
  { id: "vid_anal", label: 'Vídeo anal', price: 34.9, tags: ["video","anal","cu"], color: "red" },
  { id: "vid_boquete", label: 'Vídeo boquete', price: 29.9, tags: ["video","oral"], color: "blue" },
  { id: "vid_sentando", label: 'Vídeo sentando', price: 32.9, tags: ["video"], color: "red" },
  { id: "vid_combo3", label: 'Combo 3 vídeos sujos', price: 39.9, tags: ["video","pack_photo_video"], color: "red" },
  { id: "vid_premium", label: 'Pack vídeos premium', price: 49.9, tags: ["video","pack_photo_video"], color: "red" },
  { id: "combo_fv_1", label: 'Pack fotos + 1 vídeo', price: 29.9, tags: ["pack_photo_video"], color: "blue" },
  { id: "combo_fv_2", label: 'Pack fotos + 3 vídeos', price: 39.9, tags: ["pack_photo_video"], color: "blue" },
  { id: "combo_fv_full", label: 'Pack fotos e vídeos completo', price: 49.9, tags: ["pack_photo_video"], color: "red" },
  { id: "combo_cu_ppk", label: 'Pack cuzinho + buceta', price: 34.9, tags: ["pack_ass","pack_pussy"], color: "blue" },
  { id: "combo_corpo", label: 'Pack corpo completo', price: 37.9, tags: ["pack_photo","pack_photo_video"], color: "blue" },
  { id: "audio_gemidos", label: 'Pack áudios gemendo', price: 14.9, tags: ["audio"], color: "green" },
  { id: "audio_putaria", label: 'Áudios putaria guiada', price: 19.9, tags: ["audio"], color: "green" },
  { id: "audio_nome", label: 'Áudio gemendo seu nome', price: 24.9, tags: ["audio","custom"], color: "blue" },
  { id: "live_15", label: 'Ao vivo 15 min', price: 79.9, tags: ["live_whats"], color: "red" },
  { id: "live_20", label: 'Ao vivo 20 min', price: 89.9, tags: ["live_whats"], color: "red" },
  { id: "live_30", label: 'Ao vivo 30 min', price: 119.9, tags: ["live_whats"], color: "red" },
  { id: "live_zap", label: 'Ao vivo + WhatsApp', price: 99.9, tags: ["live_whats"], color: "red" },
  { id: "live_zap_30", label: 'Ao vivo 30 min + WhatsApp', price: 149.9, tags: ["live_whats"], color: "red" },
  { id: "zap_vip", label: 'WhatsApp VIP 7 dias', price: 59.9, tags: ["live_whats","vip_7"], color: "blue" },
  { id: "custom_foto", label: 'Foto personalizada', price: 29.9, tags: ["custom"], color: "blue" },
  { id: "custom_video", label: 'Vídeo personalizado', price: 49.9, tags: ["custom","video"], color: "red" },
  { id: "custom_audio", label: 'Áudio personalizado', price: 24.9, tags: ["custom","audio"], color: "blue" },
  { id: "custom_pedido", label: 'Pedido sob medida', price: 69.9, tags: ["custom"], color: "red" },
  { id: "vip_7", label: 'VIP 7 dias', price: 19.9, tags: ["vip_7","vip"], color: "green" },
  { id: "vip_7_plus", label: 'VIP 7 dias + bônus', price: 24.9, tags: ["vip_7","vip"], color: "green" },
  { id: "vip_15", label: 'VIP 15 dias', price: 29.9, tags: ["vip_15","vip"], color: "blue" },
  { id: "vip_15_plus", label: 'VIP 15 dias completo', price: 34.9, tags: ["vip_15","vip"], color: "blue" },
  { id: "vip_30", label: 'VIP 30 dias', price: 49.9, tags: ["vip_30","vip"], color: "blue" },
  { id: "vip_30_full", label: 'VIP 30 dias sem censura', price: 59.9, tags: ["vip_30","vip"], color: "red" },
  { id: "vip_60", label: 'VIP 60 dias', price: 89.9, tags: ["vip_60","vip"], color: "red" },
  { id: "vip_60_full", label: 'VIP 60 dias + atualizações', price: 99.9, tags: ["vip_60","vip"], color: "red" },
  { id: "entrada_9", label: 'Acesso rápido 48h', price: 9.9, tags: ["vip","vip_7"], color: "green" },
  { id: "entrada_12", label: 'Teste VIP 3 dias', price: 12.9, tags: ["vip_7","vip"], color: "green" },
  { id: "entrada_15", label: 'VIP iniciante 5 dias', price: 15.9, tags: ["vip_7","vip"], color: "green" },
  { id: "tema_anal", label: 'Pack especial anal', price: 39.9, tags: ["pack_ass","anal","video"], color: "red" },
  { id: "tema_oral", label: 'Pack oral / boquete', price: 34.9, tags: ["video","oral"], color: "blue" },
  { id: "tema_gozo", label: 'Pack gozando / orgasmo', price: 36.9, tags: ["video","gozar"], color: "red" },
  { id: "tema_dedos", label: 'Pack dedada / brinquedo', price: 32.9, tags: ["video","buceta"], color: "blue" },
  { id: "tema_lingerie", label: 'Pack tirando a roupa', price: 27.9, tags: ["pack_photo","video"], color: "blue" },
  { id: "tema_banheiro", label: 'Pack banheiro / banho', price: 28.9, tags: ["pack_photo","video"], color: "blue" },
  { id: "tema_publico", label: 'Pack risco / quase pegos', price: 44.9, tags: ["video","custom"], color: "red" },
  { id: "tema_roleplay", label: 'Pack roleplay safado', price: 42.9, tags: ["custom","video"], color: "red" },
  { id: "combo_start", label: 'Combo começo (fotos + áudio)', price: 22.9, tags: ["pack_photo","audio"], color: "green" },
  { id: "combo_quente", label: 'Combo quente (fotos + vídeo)', price: 34.9, tags: ["pack_photo_video"], color: "blue" },
  { id: "combo_fogo", label: 'Combo fogo (vídeos + áudio)', price: 44.9, tags: ["video","audio"], color: "red" },
  { id: "combo_tudo", label: 'Combo tudo liberado 15 dias', price: 54.9, tags: ["vip_15","pack_photo_video"], color: "red" },
  { id: "combo_mes", label: 'Mês completo sem freio', price: 69.9, tags: ["vip_30","pack_photo_video"], color: "red" },
  { id: "flex_0", label: 'Pack surpresa #1', price: 11.9, tags: ["vip","pack_photo"], color: "green" },
  { id: "flex_1", label: 'Acesso especial #2', price: 13.9, tags: ["vip","pack_photo"], color: "green" },
  { id: "flex_2", label: 'Conteúdo exclusivo #3', price: 16.9, tags: ["vip","pack_photo"], color: "green" },
  { id: "flex_3", label: 'VIP flash #4', price: 21.9, tags: ["vip","pack_photo"], color: "green" },
  { id: "flex_4", label: 'Oferta do dia #5', price: 26.9, tags: ["vip","pack_photo"], color: "blue" },
  { id: "flex_5", label: 'Pack surpresa #6', price: 31.9, tags: ["pack_photo_video","vip"], color: "blue" },
  { id: "flex_6", label: 'Acesso especial #7', price: 38.9, tags: ["pack_photo_video","vip"], color: "blue" },
  { id: "flex_7", label: 'Conteúdo exclusivo #8', price: 41.9, tags: ["pack_photo_video","vip"], color: "blue" },
  { id: "flex_8", label: 'VIP flash #9', price: 46.9, tags: ["pack_photo_video","vip"], color: "blue" },
  { id: "flex_9", label: 'Oferta do dia #10', price: 54.9, tags: ["pack_photo_video","vip"], color: "red" },
  { id: "flex_10", label: 'Pack surpresa #11', price: 64.9, tags: ["vip_30","live_whats","vip"], color: "red" },
  { id: "flex_11", label: 'Acesso especial #12', price: 74.9, tags: ["vip_30","live_whats","vip"], color: "red" },
  { id: "flex_12", label: 'Conteúdo exclusivo #13', price: 84.9, tags: ["vip_30","live_whats","vip"], color: "red" },
  { id: "flex_13", label: 'VIP flash #14', price: 94.9, tags: ["vip_30","live_whats","vip"], color: "red" },
  { id: "flex_14", label: 'Oferta do dia #15', price: 109.9, tags: ["vip_30","live_whats","vip"], color: "red" },
  { id: "flex_15", label: 'Pack surpresa #16', price: 27.9, tags: ["vip","pack_photo"], color: "blue" },
  { id: "flex_16", label: 'Acesso especial #17', price: 33.9, tags: ["pack_photo_video","vip"], color: "blue" },
  { id: "flex_17", label: 'Conteúdo exclusivo #18', price: 47.9, tags: ["pack_photo_video","vip"], color: "blue" },
  { id: "n1", label: 'Só peitos — pack focado', price: 15.9, tags: ["pack_photo","peito"], color: "green" },
  { id: "n2", label: 'Só bunda — pack focado', price: 15.9, tags: ["pack_photo","bunda"], color: "green" },
  { id: "n3", label: 'Cuzinho em close', price: 21.9, tags: ["pack_ass"], color: "blue" },
  { id: "n4", label: 'Buceta em close', price: 21.9, tags: ["pack_pussy"], color: "blue" },
  { id: "n5", label: 'Pelada da cabeça aos pés', price: 27.9, tags: ["pack_photo"], color: "blue" },
  { id: "n6", label: 'Vídeo 2 min se tocando', price: 25.9, tags: ["video"], color: "blue" },
  { id: "n7", label: 'Vídeo 5 min gozando', price: 39.9, tags: ["video"], color: "red" },
  { id: "n8", label: 'Áudio sujo 3 faixas', price: 16.9, tags: ["audio"], color: "green" },
  { id: "n9", label: 'VIP fim de semana', price: 22.9, tags: ["vip_7"], color: "green" },
  { id: "n10", label: 'VIP quinzena safada', price: 32.9, tags: ["vip_15"], color: "blue" },
  { id: "n11", label: 'VIP mensal sem censura', price: 54.9, tags: ["vip_30"], color: "red" },
  { id: "n12", label: 'VIP bimestral full', price: 94.9, tags: ["vip_60"], color: "red" },
  { id: "n13", label: 'Ao vivo 10 min express', price: 69.9, tags: ["live_whats"], color: "red" },
  { id: "n14", label: 'Ao vivo + pack do dia', price: 129.9, tags: ["live_whats","pack_photo_video"], color: "red" },
  { id: "n15", label: 'Pedido: nome no gemido', price: 29.9, tags: ["custom","audio"], color: "blue" },
  { id: "n16", label: 'Pedido: vídeo no estilo que você quiser', price: 59.9, tags: ["custom","video"], color: "red" },
  { id: "n17", label: 'Pack casal / ménage fantasia', price: 47.9, tags: ["video","custom"], color: "red" },
  { id: "n18", label: 'Pack dominadora', price: 44.9, tags: ["video","custom"], color: "red" },
  { id: "n19", label: 'Pack submissa', price: 44.9, tags: ["video","custom"], color: "red" },
  { id: "n20", label: 'Pack first timer (iniciante)', price: 18.9, tags: ["pack_photo","vip_7"], color: "green" },
  { id: "n21", label: 'Pack só de manhãs safadas', price: 23.9, tags: ["pack_photo","video"], color: "blue" },
  { id: "n22", label: 'Pack noite inteira', price: 36.9, tags: ["pack_photo_video"], color: "blue" },
  { id: "n23", label: 'Acesso vitalício conteúdo atual', price: 199.9, tags: ["vip_60","vip"], color: "red" },
  { id: "n24", label: 'Mini pack tesão rápido', price: 12.9, tags: ["pack_photo","vip"], color: "green" },
  { id: "n25", label: 'Mega pack 50 arquivos', price: 79.9, tags: ["pack_photo_video","vip_30"], color: "red" },
];

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export function scorePlan(plan: CatalogPlan, leadText: string): number {
  const t = norm(leadText || "");
  if (!t) return 0;
  let s = 0;
  for (const tag of plan.tags) {
    const g = tag.replace(/_/g, " ");
    if (t.includes(norm(tag)) || t.includes(norm(g))) s += 3;
  }
  for (const w of norm(plan.label).split(/\s+/)) {
    if (w.length >= 4 && t.includes(w)) s += 1;
  }
  if (/(barato|desconto|sem grana|mais barato)/.test(t) && plan.price <= 25) s += 2;
  if (/(ao vivo|videochamada|whats|zap)/.test(t) && plan.tags.includes("live_whats")) s += 4;
  if (/(cuzinho|\bcu\b)/.test(t) && plan.tags.some((x) => x.includes("ass") || x === "cu")) s += 4;
  if (/(buceta|xota|ppk)/.test(t) && plan.tags.some((x) => x.includes("pussy") || x === "buceta")) s += 4;
  return s;
}

/** Top N planos para o contexto da conversa (MVP). */
export function pickPlansForContext(leadTexts: string[], max = 6): CatalogPlan[] {
  const text = (leadTexts || []).slice(-12).join(" \n ");
  const ranked = [...PLAN_CATALOG]
    .map((p) => ({ p, s: scorePlan(p, text) }))
    .sort((a, b) => b.s - a.s || a.p.price - b.p.price);
  const top = ranked.filter((x) => x.s > 0).slice(0, max).map((x) => x.p);
  if (top.length >= 3) return top;
  const fbIds = ["entrada_9", "foto_cuzinho", "foto_buceta", "combo_fv_1", "vip_15", "live_zap", "vip_30"];
  const fb = PLAN_CATALOG.filter((p) => fbIds.includes(p.id));
  const seen = new Set(top.map((p) => p.id));
  for (const p of fb) {
    if (seen.has(p.id)) continue;
    top.push(p);
    if (top.length >= max) break;
  }
  return top.slice(0, max);
}
