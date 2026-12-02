"use client";

import { useEffect, useState, useCallback } from "react";
import { Logo } from "@/components/Logo";
import Link from "next/link";

type Status = "idle" | "loading" | "success" | "error";
type SpecialistKey = "hot" | "mkt" | "linkhot" | "freefire";
type MainTab = "conexoes" | "agentes" | "oferta" | "planos" | "midia";

interface PersonaForm {
  name: string;
  personality: string;
  languageStyle: string;
  communicationStyle: string;
  attendanceBehavior: string;
  commercialInstructions: string;
  contextRules: string;
}

interface MediaItem {
  id: string;
  specialistKey: string;
  type: string;
  fileId?: string | null;
  localPath?: string | null;
  caption?: string | null;
  priority: number;
  label?: string | null;
  isActive: boolean;
}

interface OfferForm {
  title: string;
  price: string;
  link: string;
  description: string;
  scarcityText: string;
}

const emptyPersona: PersonaForm = {
  name: "",
  personality: "",
  languageStyle: "",
  communicationStyle: "",
  attendanceBehavior: "",
  commercialInstructions: "",
  contextRules: "",
};

const emptyOffer: OfferForm = {
  title: "",
  price: "",
  link: "",
  description: "",
  scarcityText: "",
};

const SPECIALIST_META: Record<SpecialistKey, { label: string; color: string; desc: string }> = {
  hot: { label: "HOT", color: "bg-rose-600", desc: "Venda sensual + VIP" },
  mkt: { label: "MKT", color: "bg-emerald-600", desc: "Closer comercial" },
  linkhot: { label: "LINK HOT", color: "bg-fuchsia-600", desc: "Evento de gols → conteúdo" },
  freefire: { label: "FREE FIRE", color: "bg-orange-600", desc: "Gift R$20/50/100" },
};

export default function ConfigurarPage() {
  const [mainTab, setMainTab] = useState<MainTab>("conexoes");
  const [telegramToken, setTelegramToken] = useState("");
  const [geminiKeysText, setGeminiKeysText] = useState("");
  const [geminiKeyCount, setGeminiKeyCount] = useState(0);
  const [tgStatus, setTgStatus] = useState<{ status: Status; message?: string }>({ status: "idle" });
  const [webhookStatus, setWebhookStatus] = useState<{ status: Status; message?: string }>({ status: "idle" });
  const [gmStatus, setGmStatus] = useState<{ status: Status; message?: string }>({ status: "idle" });

  const [activeSpecialist, setActiveSpecialist] = useState<SpecialistKey>("hot");
  const [selectedTab, setSelectedTab] = useState<SpecialistKey>("hot");
  const [personas, setPersonas] = useState<Record<SpecialistKey, PersonaForm>>({
    hot: { ...emptyPersona },
    mkt: { ...emptyPersona },
    linkhot: { ...emptyPersona },
    freefire: { ...emptyPersona },
  });
  const [personaStatus, setPersonaStatus] = useState<Status>("idle");
  const [loadingInitial, setLoadingInitial] = useState(true);

  const [mediaList, setMediaList] = useState<MediaItem[]>([]);
  const [mediaForm, setMediaForm] = useState({
    type: "photo" as "photo" | "video",
    fileId: "",
    priority: 5,
    caption: "",
    label: "",
  });
  const [mediaStatus, setMediaStatus] = useState<Status>("idle");
  const [mediaError, setMediaError] = useState("");
  const [mediaFile, setMediaFile] = useState<File | null>(null);

  const [offers, setOffers] = useState<Record<SpecialistKey, OfferForm>>({
    hot: { ...emptyOffer },
    mkt: { ...emptyOffer },
    linkhot: { ...emptyOffer },
    freefire: { ...emptyOffer },
  });
  const [offerStatus, setOfferStatus] = useState<Status>("idle");

  const [syncClientId, setSyncClientId] = useState("");
  const [syncClientSecret, setSyncClientSecret] = useState("");
  const [syncStatus, setSyncStatus] = useState<{ status: Status; message?: string }>({ status: "idle" });

  const [planForm, setPlanForm] = useState({
    minPrice: 9.9,
    maxPrice: 97,
    basePrice: 29.9,
    maxDiscountPct: 35,
    downsellPrice: 14.9,
    upsellPrice: 49.9,
    timeoutMinutes: 20,
    deliveryText: "Pagamento confirmado! Aqui está o seu acesso:",
    deliveryLink: "",
  });
  const [planStatus, setPlanStatus] = useState<Status>("idle");

  const loadMedia = useCallback(async (key: SpecialistKey) => {
    try {
      const res = await fetch(`/api/media?specialist=${key}`);
      if (res.ok) {
        const data = await res.json();
        setMediaList(data.media || []);
      }
    } catch {}
  }, []);

  const loadOffer = useCallback(async (key: SpecialistKey) => {
    try {
      const res = await fetch(`/api/offer?specialist=${key}`);
      if (res.ok) {
        const data = await res.json();
        if (data.offer) {
          setOffers((prev) => ({
            ...prev,
            [key]: {
              title: data.offer.title || "",
              price: data.offer.price || "",
              link: data.offer.link || "",
              description: data.offer.description || "",
              scarcityText: data.offer.scarcityText || "",
            },
          }));
        }
      }
    } catch {}
  }, []);

  async function loadPlan(key: SpecialistKey) {
    try {
      const res = await fetch(`/api/plan?specialist=${key}`);
      if (res.ok) {
        const data = await res.json();
        if (data.plan) {
          setPlanForm({
            minPrice: data.plan.minPrice ?? 9.9,
            maxPrice: data.plan.maxPrice ?? 97,
            basePrice: data.plan.basePrice ?? 29.9,
            maxDiscountPct: data.plan.maxDiscountPct ?? 35,
            downsellPrice: data.plan.downsellPrice ?? 14.9,
            upsellPrice: data.plan.upsellPrice ?? 49.9,
            timeoutMinutes: data.plan.timeoutMinutes ?? 20,
            deliveryText: data.plan.deliveryText || "Pagamento confirmado! Aqui está o seu acesso:",
            deliveryLink: data.plan.deliveryLink || "",
          });
        }
      }
    } catch {}
  }

  async function loadSyncPay() {
    try {
      const res = await fetch("/api/syncpay");
      if (res.ok) {
        const data = await res.json();
        if (data.clientId) setSyncClientId(data.clientId);
      }
    } catch {}
  }

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/config");
        if (res.ok) {
          const data = await res.json();
          if (data.telegramToken) setTelegramToken(data.telegramToken);
          if (Array.isArray(data.geminiKeys) && data.geminiKeys.length > 0) {
            setGeminiKeysText(data.geminiKeys.join("\n"));
            setGeminiKeyCount(data.geminiKeys.length);
          } else if (data.geminiKey) {
            setGeminiKeysText(data.geminiKey);
            setGeminiKeyCount(1);
          }
          if (data.activeSpecialist) setActiveSpecialist(data.activeSpecialist);
          if (data.personas) {
            setPersonas({
              hot: { ...emptyPersona, ...(data.personas?.hot || {}) },
              mkt: { ...emptyPersona, ...(data.personas?.mkt || {}) },
              linkhot: { ...emptyPersona, ...(data.personas?.linkhot || {}) },
              freefire: { ...emptyPersona, ...(data.personas?.freefire || {}) },
            });
          }
        }
        // load current gemini keys count
        const gk = await fetch("/api/gemini/validate");
        if (gk.ok) {
          const d = await gk.json();
          setGeminiKeyCount(d.count || 0);
        }
      } catch {} finally {
        setLoadingInitial(false);
      }
    }
    load();
  }, []);

  useEffect(() => {
    loadMedia(selectedTab);
    loadOffer(selectedTab);
    loadPlan(selectedTab);
    loadSyncPay();
  }, [selectedTab, loadMedia, loadOffer]);

  async function saveTelegram() {
    setTgStatus({ status: "loading" });
    try {
      const res = await fetch("/api/telegram/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: telegramToken }),
      });
      const data = await res.json();
      if (data.ok) {
        setTgStatus({ status: "success", message: `Conectado @${data.bot?.username || data.bot?.first_name}` });
      } else {
        setTgStatus({ status: "error", message: data.error || "Falha" });
      }
    } catch {
      setTgStatus({ status: "error", message: "Erro de rede" });
    }
  }

  async function activateWebhook() {
    setWebhookStatus({ status: "loading" });
    try {
      const res = await fetch("/api/telegram/set-webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (data.ok) {
        setWebhookStatus({
          status: "success",
          message: `Webhook ativo: ${data.webhookUrl || data.info?.url || "ok"}`,
        });
      } else {
        setWebhookStatus({ status: "error", message: data.error || "Falha ao ativar webhook" });
      }
    } catch {
      setWebhookStatus({ status: "error", message: "Erro de rede" });
    }
  }

  async function saveGemini() {
    setGmStatus({ status: "loading" });
    try {
      const res = await fetch("/api/gemini/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey: geminiKeysText }),
      });
      const data = await res.json();
      if (data.ok) {
        setGmStatus({ status: "success", message: data.message });
        setGeminiKeyCount(data.totalKeys || 0);
      } else {
        setGmStatus({ status: "error", message: data.error || "Falha" });
      }
    } catch {
      setGmStatus({ status: "error", message: "Erro de rede" });
    }
  }

  async function savePersona(setAsActive = false) {
    setPersonaStatus("loading");
    try {
      const res = await fetch("/api/config/persona", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          specialistKey: selectedTab,
          setActive: setAsActive,
          ...personas[selectedTab],
        }),
      });
      if (res.ok) {
        setPersonaStatus("success");
        if (setAsActive) setActiveSpecialist(selectedTab);
        setTimeout(() => setPersonaStatus("idle"), 2000);
      } else {
        setPersonaStatus("error");
      }
    } catch {
      setPersonaStatus("error");
    }
  }

  async function resetTraining() {
    if (!window.confirm("Isso substitui as 4 personas salvas no banco pelo treino que está no código. Continuar?")) return;
    setPersonaStatus("loading");
    try {
      const res = await fetch("/api/agents/reset", { method: "POST" });
      const data = await res.json();
      if (res.ok && data.ok) {
        setPersonas({
          hot: { ...emptyPersona, ...(data.personas?.hot || {}) },
          mkt: { ...emptyPersona, ...(data.personas?.mkt || {}) },
          linkhot: { ...emptyPersona, ...(data.personas?.linkhot || {}) },
          freefire: { ...emptyPersona, ...(data.personas?.freefire || {}) },
        });
        setPersonaStatus("success");
        setTimeout(() => setPersonaStatus("idle"), 2000);
      } else {
        setPersonaStatus("error");
      }
    } catch {
      setPersonaStatus("error");
    }
  }

  function updatePersonaField(field: keyof PersonaForm, value: string) {
    setPersonas((prev) => ({
      ...prev,
      [selectedTab]: { ...prev[selectedTab], [field]: value },
    }));
  }

  async function addMediaItem() {
    if (!mediaFile) return;
    setMediaStatus("loading");
    try {
      const fd = new FormData();
      fd.append("file", mediaFile);
      fd.append("specialistKey", selectedTab);
      fd.append("priority", String(mediaForm.priority));
      if (mediaForm.caption) fd.append("caption", mediaForm.caption);
      if (mediaForm.label) fd.append("label", mediaForm.label);
      setMediaError("");
      const res = await fetch("/api/media", { method: "POST", body: fd });
      if (res.ok) {
        setMediaStatus("success");
        setMediaFile(null);
        setMediaForm({ type: "photo", fileId: "", priority: 5, caption: "", label: "" });
        await loadMedia(selectedTab);
        setTimeout(() => setMediaStatus("idle"), 2000);
      } else {
        const data = await res.json().catch(() => null);
        setMediaError(data?.error || `Falha no upload (HTTP ${res.status})`);
        setMediaStatus("error");
      }
    } catch (e) {
      setMediaError(e instanceof Error ? e.message : "Falha de rede no upload");
      setMediaStatus("error");
    }
  }

  async function removeMedia(id: string) {
    try {
      await fetch("/api/media", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      await loadMedia(selectedTab);
    } catch {}
  }

  async function saveOffer() {
    setOfferStatus("loading");
    try {
      const res = await fetch("/api/offer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ specialistKey: selectedTab, ...offers[selectedTab] }),
      });
      if (res.ok) {
        setOfferStatus("success");
        setTimeout(() => setOfferStatus("idle"), 2000);
      } else setOfferStatus("error");
    } catch {
      setOfferStatus("error");
    }
  }

  function updateOfferField(field: keyof OfferForm, value: string) {
    setOffers((prev) => ({
      ...prev,
      [selectedTab]: { ...prev[selectedTab], [field]: value },
    }));
  }

  async function saveSyncPay() {
    setSyncStatus({ status: "loading" });
    try {
      const res = await fetch("/api/syncpay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId: syncClientId, clientSecret: syncClientSecret }),
      });
      const data = await res.json();
      if (data.ok) {
        setSyncStatus({ status: "success", message: "SyncPay conectado" });
      } else {
        setSyncStatus({ status: "error", message: data.error || "Falha" });
      }
    } catch {
      setSyncStatus({ status: "error", message: "Erro de rede" });
    }
  }

  async function savePlan() {
    setPlanStatus("loading");
    try {
      const res = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ specialistKey: selectedTab, ...planForm }),
      });
      if (res.ok) {
        setPlanStatus("success");
        setTimeout(() => setPlanStatus("idle"), 2000);
      } else setPlanStatus("error");
    } catch {
      setPlanStatus("error");
    }
  }

  if (loadingInitial) {
    return (
      <div className="flex h-full items-center justify-center bg-grok-bg">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-grok-accent border-t-transparent" />
      </div>
    );
  }

  const current = personas[selectedTab];
  const currentOffer = offers[selectedTab];
  const meta = SPECIALIST_META[selectedTab];

  const mainTabs: { id: MainTab; label: string }[] = [
    { id: "conexoes", label: "Conexões" },
    { id: "agentes", label: "Agentes" },
    { id: "oferta", label: "Oferta" },
    { id: "planos", label: "Planos" },
    { id: "midia", label: "Mídia" },
  ];

  return (
    <div className="configurar-shell flex h-full min-h-0 flex-col overflow-hidden bg-grok-bg">
      {/* Header sticky */}
      <header className="relative z-20 shrink-0 border-b border-grok-border bg-grok-bg/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2 px-3 py-2.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <Logo size={28} />
            <span className="text-sm font-medium text-grok-text">Configurar</span>
          </div>
          <nav className="flex min-w-0 items-center gap-2 overflow-hidden text-[11px] sm:gap-3 sm:text-xs">
            <Link href="/leads" className="text-grok-muted hover:text-grok-text">Leads</Link>
            <Link href="/log" className="text-grok-muted hover:text-grok-text">Logs</Link>
            <Link href="/n8n" className="text-grok-muted hover:text-grok-text">n8n</Link>
            <Link href="/check" className="text-grok-muted hover:text-grok-text">Check</Link>
            <Link href="/" className="text-grok-muted hover:text-grok-text">Início</Link>
          </nav>
        </div>

        {/* Main tabs — mobile first */}
        <div className="mx-auto grid w-full max-w-5xl grid-cols-5 gap-1.5 px-3 pb-2 sm:px-5">
          {mainTabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setMainTab(t.id)}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition sm:text-sm ${
                mainTab === t.id
                  ? "bg-grok-accent text-white"
                  : "bg-grok-surface text-grok-muted hover:text-grok-text"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      <main className="configurar-content mx-auto w-full max-w-5xl min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 py-3 sm:px-5 sm:py-4">
        {/* ========== CONEXÕES ========== */}
        {mainTab === "conexoes" && (
          <div className="space-y-4">
            {/* Telegram */}
            <section className="rounded-xl border border-grok-border bg-grok-surface p-3 sm:p-4">
              <h2 className="mb-1 text-sm font-medium text-grok-text">Telegram Bot</h2>
              <p className="mb-3 text-xs text-grok-muted">Token do BotFather</p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="password"
                  value={telegramToken}
                  onChange={(e) => setTelegramToken(e.target.value)}
                  placeholder="123456:ABC-DEF..."
                  className="flex-1 rounded-lg border border-grok-border bg-grok-bg px-3 py-2 text-sm text-grok-text focus:border-grok-accent focus:outline-none"
                />
                <button
                  onClick={saveTelegram}
                  disabled={tgStatus.status === "loading" || !telegramToken}
                  className="rounded-lg bg-grok-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                >
                  {tgStatus.status === "loading" ? "..." : "Conectar"}
                </button>
              </div>
              {tgStatus.message && (
                <p className={`mt-2 text-xs ${tgStatus.status === "success" ? "text-grok-accent" : "text-red-400"}`}>
                  {tgStatus.message}
                </p>
              )}

              <div className="mt-4 border-t border-grok-border pt-3">
                <p className="mb-2 text-xs text-grok-muted">
                  No Cloudflare o bot usa <strong>webhook</strong> (sem processo separado).
                  Depois de conectar o token, ative o webhook uma vez:
                </p>
                <button
                  onClick={activateWebhook}
                  disabled={webhookStatus.status === "loading"}
                  className="rounded-lg border border-grok-accent bg-transparent px-4 py-2 text-sm font-medium text-grok-accent hover:bg-grok-accent/10 disabled:opacity-50"
                >
                  {webhookStatus.status === "loading" ? "Ativando..." : "Ativar Webhook"}
                </button>
                {webhookStatus.message && (
                  <p
                    className={`mt-2 text-xs ${
                      webhookStatus.status === "success" ? "text-grok-accent" : "text-red-400"
                    }`}
                  >
                    {webhookStatus.message}
                  </p>
                )}
                <p className="mt-3 text-[11px] leading-relaxed text-grok-muted">
                  Para manter 24h: configure um cron a cada 1 min apontando para{" "}
                  <code className="mx-1 rounded bg-grok-bg px-1">/api/telegram/keepalive</code>
                  (ex: cron-job.org). Ele verifica se o bot está online e reconecta sozinho.
                </p>
              </div>
            </section>

            {/* Gemini Multi-Keys */}
            <section className="rounded-xl border border-grok-border bg-grok-surface p-3 sm:p-4">
              <div className="mb-1 flex items-center justify-between">
                <h2 className="text-sm font-medium text-grok-text">Google Gemini</h2>
                {geminiKeyCount > 0 && (
                  <span className="rounded-full bg-grok-accent/20 px-2 py-0.5 text-xs text-grok-accent">
                    {geminiKeyCount} key{geminiKeyCount > 1 ? "s" : ""} ativa{geminiKeyCount > 1 ? "s" : ""}
                  </span>
                )}
              </div>
              <p className="mb-3 text-xs text-grok-muted">
                Cole uma ou várias keys (uma por linha). O bot rotaciona automaticamente e faz failover se uma cair.
              </p>
              <textarea
                value={geminiKeysText}
                onChange={(e) => setGeminiKeysText(e.target.value)}
                placeholder={"AIza...key1\nAIza...key2\nAIza...key3"}
                rows={3}
                className="mb-2 w-full rounded-lg border border-grok-border bg-grok-bg px-3 py-2 text-sm text-grok-text focus:border-grok-accent focus:outline-none"
              />
              <button
                onClick={saveGemini}
                disabled={gmStatus.status === "loading" || !geminiKeysText.trim()}
                className="rounded-lg bg-grok-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                {gmStatus.status === "loading" ? "Validando..." : "Validar e salvar keys"}
              </button>
              {gmStatus.message && (
                <p className={`mt-2 text-xs ${gmStatus.status === "success" ? "text-grok-accent" : "text-red-400"}`}>
                  {gmStatus.message}
                </p>
              )}
            </section>

            {/* SyncPay */}
            <section className="rounded-xl border border-grok-border bg-grok-surface p-3 sm:p-4">
              <h2 className="mb-1 text-sm font-medium text-grok-text">SyncPay (PIX)</h2>
              <p className="mb-3 text-xs text-grok-muted">client_id + client_secret do painel SyncPay</p>
              <div className="space-y-2">
                <input
                  type="text"
                  value={syncClientId}
                  onChange={(e) => setSyncClientId(e.target.value)}
                  placeholder="client_id"
                  className="w-full rounded-lg border border-grok-border bg-grok-bg px-3 py-2 text-sm text-grok-text focus:border-grok-accent focus:outline-none"
                />
                <input
                  type="password"
                  value={syncClientSecret}
                  onChange={(e) => setSyncClientSecret(e.target.value)}
                  placeholder="client_secret"
                  className="w-full rounded-lg border border-grok-border bg-grok-bg px-3 py-2 text-sm text-grok-text focus:border-grok-accent focus:outline-none"
                />
                <button
                  onClick={saveSyncPay}
                  disabled={syncStatus.status === "loading" || !syncClientId || !syncClientSecret}
                  className="rounded-lg bg-grok-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                >
                  {syncStatus.status === "loading" ? "..." : "Conectar SyncPay"}
                </button>
                {syncStatus.message && (
                  <p className={`text-xs ${syncStatus.status === "success" ? "text-grok-accent" : "text-red-400"}`}>
                    {syncStatus.message}
                  </p>
                )}
              </div>
            </section>
          </div>
        )}

        {/* ========== AGENTES ========== */}
        {mainTab === "agentes" && (
          <div className="space-y-4">
            {/* Seletor de agente */}
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(SPECIALIST_META) as SpecialistKey[]).map((key) => (
                <button
                  key={key}
                  onClick={() => setSelectedTab(key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    selectedTab === key
                      ? `${SPECIALIST_META[key].color} text-white`
                      : "bg-grok-surface text-grok-muted hover:text-grok-text"
                  }`}
                >
                  {SPECIALIST_META[key].label}
                  {activeSpecialist === key && <span className="ml-1 opacity-80">●</span>}
                </button>
              ))}
            </div>

            <p className="text-xs text-grok-muted">
              Ativo: <span className="font-medium text-grok-text uppercase">{activeSpecialist}</span> · {meta.desc}
            </p>

            <section className="rounded-xl border border-grok-border bg-grok-surface p-3 sm:p-4">
              <div className="space-y-3">
                {[
                  ["name", "Nome do agente"],
                  ["personality", "Personalidade"],
                  ["languageStyle", "Linguagem"],
                  ["communicationStyle", "Estilo de comunicação"],
                  ["attendanceBehavior", "Comportamento"],
                  ["commercialInstructions", "Instruções comerciais"],
                  ["contextRules", "Regras de contexto"],
                ].map(([field, label]) => (
                  <div key={field}>
                    <label className="mb-1 block text-xs text-grok-muted">{label}</label>
                    {field === "name" ? (
                      <input
                        value={current[field as keyof PersonaForm]}
                        onChange={(e) => updatePersonaField(field as keyof PersonaForm, e.target.value)}
                        className="w-full rounded-lg border border-grok-border bg-grok-bg px-3 py-2 text-sm text-grok-text focus:border-grok-accent focus:outline-none"
                      />
                    ) : (
                      <textarea
                        value={current[field as keyof PersonaForm]}
                        onChange={(e) => updatePersonaField(field as keyof PersonaForm, e.target.value)}
                        rows={2}
                        className="w-full rounded-lg border border-grok-border bg-grok-bg px-3 py-2 text-sm text-grok-text focus:border-grok-accent focus:outline-none"
                      />
                    )}
                  </div>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  onClick={() => savePersona(false)}
                  disabled={personaStatus === "loading"}
                  className="rounded-lg bg-grok-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                >
                  {personaStatus === "loading" ? "..." : personaStatus === "success" ? "Salvo ✓" : "Salvar"}
                </button>
                {activeSpecialist !== selectedTab && (
                  <button
                    onClick={() => savePersona(true)}
                    disabled={personaStatus === "loading"}
                    className="rounded-lg border border-grok-border bg-grok-bg px-4 py-2 text-sm font-medium text-grok-text"
                  >
                    Salvar e ativar
                  </button>
                )}
                <button
                  onClick={resetTraining}
                  disabled={personaStatus === "loading"}
                  className="rounded-lg border border-grok-border bg-grok-bg px-4 py-2 text-sm font-medium text-grok-text disabled:opacity-50"
                >
                  Preencher treino do código
                </button>
              </div>
            </section>
          </div>
        )}

        {/* ========== OFERTA ========== */}
        {mainTab === "oferta" && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(SPECIALIST_META) as SpecialistKey[]).map((key) => (
                <button
                  key={key}
                  onClick={() => setSelectedTab(key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    selectedTab === key
                      ? `${SPECIALIST_META[key].color} text-white`
                      : "bg-grok-surface text-grok-muted hover:text-grok-text"
                  }`}
                >
                  {SPECIALIST_META[key].label}
                </button>
              ))}
            </div>

            <section className="rounded-xl border border-grok-border bg-grok-surface p-3 sm:p-4">
              <h2 className="mb-1 text-sm font-medium text-grok-text">
                Oferta — {meta.label}
              </h2>
              <p className="mb-3 text-xs text-grok-muted">
                {selectedTab === "linkhot" || selectedTab === "freefire"
                  ? "Só o LINK é obrigatório. O resto o agente usa de forma inteligente."
                  : "Título, preço, link e descrição da oferta."}
              </p>
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs text-grok-muted">Link *</label>
                  <input
                    value={currentOffer.link}
                    onChange={(e) => updateOfferField("link", e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-lg border border-grok-border bg-grok-bg px-3 py-2 text-sm text-grok-text focus:border-grok-accent focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-xs text-grok-muted">Título</label>
                    <input
                      value={currentOffer.title}
                      onChange={(e) => updateOfferField("title", e.target.value)}
                      className="w-full rounded-lg border border-grok-border bg-grok-bg px-3 py-2 text-sm text-grok-text focus:border-grok-accent focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-grok-muted">Preço</label>
                    <input
                      value={currentOffer.price}
                      onChange={(e) => updateOfferField("price", e.target.value)}
                      placeholder="29.90"
                      className="w-full rounded-lg border border-grok-border bg-grok-bg px-3 py-2 text-sm text-grok-text focus:border-grok-accent focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-grok-muted">Descrição / o que recebe</label>
                  <textarea
                    value={currentOffer.description}
                    onChange={(e) => updateOfferField("description", e.target.value)}
                    rows={2}
                    className="w-full rounded-lg border border-grok-border bg-grok-bg px-3 py-2 text-sm text-grok-text focus:border-grok-accent focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-grok-muted">Escassez (opcional)</label>
                  <input
                    value={currentOffer.scarcityText}
                    onChange={(e) => updateOfferField("scarcityText", e.target.value)}
                    placeholder="Só restam 3 vagas..."
                    className="w-full rounded-lg border border-grok-border bg-grok-bg px-3 py-2 text-sm text-grok-text focus:border-grok-accent focus:outline-none"
                  />
                </div>
              </div>
              <button
                onClick={saveOffer}
                disabled={offerStatus === "loading"}
                className="mt-4 rounded-lg bg-grok-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                {offerStatus === "loading" ? "..." : offerStatus === "success" ? "Salvo ✓" : "Salvar oferta"}
              </button>
            </section>
          </div>
        )}

        {/* ========== PLANOS ========== */}
        {mainTab === "planos" && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(SPECIALIST_META) as SpecialistKey[]).map((key) => (
                <button
                  key={key}
                  onClick={() => setSelectedTab(key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    selectedTab === key
                      ? `${SPECIALIST_META[key].color} text-white`
                      : "bg-grok-surface text-grok-muted hover:text-grok-text"
                  }`}
                >
                  {SPECIALIST_META[key].label}
                </button>
              ))}
            </div>

            <section className="rounded-xl border border-grok-border bg-grok-surface p-3 sm:p-4">
              <h2 className="mb-1 text-sm font-medium text-grok-text">
                Planos inteligentes — {meta.label}
              </h2>
              <p className="mb-3 text-xs text-grok-muted">
                O bot escolhe base / downsell / upsell conforme heat e intenção de compra.
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {[
                  ["basePrice", "Preço base"],
                  ["minPrice", "Mínimo"],
                  ["maxPrice", "Máximo"],
                  ["downsellPrice", "Downsell"],
                  ["upsellPrice", "Upsell"],
                  ["maxDiscountPct", "Desc. máx %"],
                  ["timeoutMinutes", "Timeout (min)"],
                ].map(([key, label]) => (
                  <div key={key}>
                    <label className="mb-1 block text-xs text-grok-muted">{label}</label>
                    <input
                      type="number"
                      step="0.01"
                      value={(planForm as any)[key]}
                      onChange={(e) =>
                        setPlanForm((p) => ({ ...p, [key]: parseFloat(e.target.value) || 0 }))
                      }
                      className="w-full rounded-lg border border-grok-border bg-grok-bg px-3 py-2 text-sm text-grok-text focus:border-grok-accent focus:outline-none"
                    />
                  </div>
                ))}
              </div>
              <div className="mt-3 space-y-2">
                <div>
                  <label className="mb-1 block text-xs text-grok-muted">Texto de entrega</label>
                  <input
                    value={planForm.deliveryText}
                    onChange={(e) => setPlanForm((p) => ({ ...p, deliveryText: e.target.value }))}
                    className="w-full rounded-lg border border-grok-border bg-grok-bg px-3 py-2 text-sm text-grok-text focus:border-grok-accent focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-grok-muted">Link de entrega</label>
                  <input
                    value={planForm.deliveryLink}
                    onChange={(e) => setPlanForm((p) => ({ ...p, deliveryLink: e.target.value }))}
                    placeholder="https://..."
                    className="w-full rounded-lg border border-grok-border bg-grok-bg px-3 py-2 text-sm text-grok-text focus:border-grok-accent focus:outline-none"
                  />
                </div>
              </div>
              <button
                onClick={savePlan}
                disabled={planStatus === "loading"}
                className="mt-4 rounded-lg bg-grok-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                {planStatus === "loading" ? "..." : planStatus === "success" ? "Salvo ✓" : "Salvar planos"}
              </button>
            </section>
          </div>
        )}

        {/* ========== MÍDIA ========== */}
        {mainTab === "midia" && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(SPECIALIST_META) as SpecialistKey[]).map((key) => (
                <button
                  key={key}
                  onClick={() => setSelectedTab(key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    selectedTab === key
                      ? `${SPECIALIST_META[key].color} text-white`
                      : "bg-grok-surface text-grok-muted hover:text-grok-text"
                  }`}
                >
                  {SPECIALIST_META[key].label}
                </button>
              ))}
            </div>

            <section className="rounded-xl border border-grok-border bg-grok-surface p-3 sm:p-4">
              <h2 className="mb-3 text-sm font-medium text-grok-text">Upload — {meta.label}</h2>
              <div className="space-y-2">
                <input
                  type="file"
                  accept="image/*,video/*"
                  onChange={(e) => setMediaFile(e.target.files?.[0] || null)}
                  className="w-full text-sm text-grok-muted file:mr-3 file:rounded-lg file:border-0 file:bg-grok-accent file:px-3 file:py-1.5 file:text-sm file:text-white"
                />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-xs text-grok-muted">Prioridade (1-10)</label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={mediaForm.priority}
                      onChange={(e) => setMediaForm((p) => ({ ...p, priority: Number(e.target.value) }))}
                      className="w-full rounded-lg border border-grok-border bg-grok-bg px-3 py-2 text-sm text-grok-text focus:border-grok-accent focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-grok-muted">Label</label>
                    <input
                      value={mediaForm.label}
                      onChange={(e) => setMediaForm((p) => ({ ...p, label: e.target.value }))}
                      className="w-full rounded-lg border border-grok-border bg-grok-bg px-3 py-2 text-sm text-grok-text focus:border-grok-accent focus:outline-none"
                    />
                  </div>
                </div>
                <input
                  value={mediaForm.caption}
                  onChange={(e) => setMediaForm((p) => ({ ...p, caption: e.target.value }))}
                  placeholder="Caption (opcional)"
                  className="w-full rounded-lg border border-grok-border bg-grok-bg px-3 py-2 text-sm text-grok-text focus:border-grok-accent focus:outline-none"
                />
                <button
                  onClick={addMediaItem}
                  disabled={mediaStatus === "loading" || !mediaFile}
                  className="rounded-lg bg-grok-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                >
                  {mediaStatus === "loading" ? "Enviando..." : mediaStatus === "success" ? "Enviado ✓" : "Upload"}
                </button>
                {mediaStatus === "error" && mediaError && (
                  <p className="text-xs text-red-400">{mediaError}</p>
                )}
              </div>

              <div className="mt-4 space-y-2">
                {mediaList.length === 0 && (
                  <p className="text-xs text-grok-muted">Nenhuma mídia neste agente.</p>
                )}
                {mediaList.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-grok-border bg-grok-bg px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-xs text-grok-text">
                        <span className="rounded bg-grok-border px-1.5 py-0.5">{m.type}</span>
                        <span className="rounded bg-rose-900/40 px-1.5 py-0.5 text-rose-300">P{m.priority}</span>
                        {m.label && <span className="truncate text-grok-muted">{m.label}</span>}
                      </div>
                    </div>
                    <button
                      onClick={() => removeMedia(m.id)}
                      className="shrink-0 text-xs text-red-400 hover:text-red-300"
                    >
                      Excluir
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
