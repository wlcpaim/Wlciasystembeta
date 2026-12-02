/**
 * SyncPay Client — autenticação + cash-in PIX + helpers
 * Docs: https://docs.syncpayments.com.br
 */

import { getSetting, setSetting } from "./db";

const BASE = "https://api.syncpayments.com.br/api/partner/v1";

interface TokenCache {
  token: string;
  expiresAt: number;
}

let tokenCache: TokenCache | null = null;

export async function getSyncPayCredentials() {
  const clientId = await getSetting("syncpay_client_id");
  const clientSecret = await getSetting("syncpay_client_secret");
  return { clientId, clientSecret };
}

export async function saveSyncPayCredentials(clientId: string, clientSecret: string) {
  await setSetting("syncpay_client_id", clientId);
  await setSetting("syncpay_client_secret", clientSecret);
  tokenCache = null;
}

async function getAccessToken(): Promise<string> {
  if (tokenCache && tokenCache.expiresAt > Date.now() + 60_000) {
    return tokenCache.token;
  }

  const { clientId, clientSecret } = await getSyncPayCredentials();
  if (!clientId || !clientSecret) {
    throw new Error("SyncPay não configurado (client_id / client_secret)");
  }

  const res = await fetch(`${BASE}/auth-token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`SyncPay auth falhou: ${res.status} ${err}`);
  }

  const data = await res.json();
  const token = data.access_token || data.token || data.accessToken;
  if (!token) throw new Error("Token não retornado pela SyncPay");

  const expiresIn = data.expires_in || 3600;
  tokenCache = {
    token,
    expiresAt: Date.now() + expiresIn * 1000,
  };

  return token;
}

export interface CashInParams {
  amount: number;
  description?: string;
  webhookUrl?: string;
  client: {
    name: string;
    document?: string; // CPF/CNPJ
    cpf?: string;
    email?: string;
    phone?: string;
  };
}

export interface CashInResult {
  ok: boolean;
  pixCode?: string;
  identifier?: string;
  message?: string;
  error?: string;
  raw?: any;
}

export async function createPixCharge(params: CashInParams): Promise<CashInResult> {
  try {
    const token = await getAccessToken();

    const body: any = {
      amount: Number(params.amount.toFixed(2)),
      description: params.description || "Pagamento",
      client: {
        name: params.client.name || "Cliente",
        email: params.client.email || "cliente@telegram.local",
        phone: params.client.phone || "11999999999",
      },
    };

    // document / cpf
    if (params.client.document) {
      body.client.document = params.client.document.replace(/\D/g, "");
    } else if (params.client.cpf) {
      body.client.cpf = params.client.cpf.replace(/\D/g, "");
    } else {
      // CPF placeholder válido de teste (alguns gateways exigem)
      body.client.document = "52998224725";
    }

    if (params.webhookUrl) {
      body.webhook_url = params.webhookUrl;
    }

    const res = await fetch(`${BASE}/cash-in`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(body),
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      return {
        ok: false,
        error: data.message || data.error || `HTTP ${res.status}`,
        raw: data,
      };
    }

    return {
      ok: true,
      pixCode: data.pix_code || data.pixCode,
      identifier: data.identifier,
      message: data.message,
      raw: data,
    };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || "Erro ao criar cobrança SyncPay",
    };
  }
}

export async function validateSyncPayCredentials(
  clientId: string,
  clientSecret: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`${BASE}/auth-token`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
      }),
    });

    if (!res.ok) {
      const t = await res.text();
      return { ok: false, error: t || `HTTP ${res.status}` };
    }

    const data = await res.json();
    if (!data.access_token && !data.token && !data.accessToken) {
      return { ok: false, error: "Token não retornado" };
    }

    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || "Falha de conexão" };
  }
}
