import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { getCloudflareContext } from "@opennextjs/cloudflare";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

// Cache por requisição no Cloudflare (sockets não podem ser reaproveitados entre requisições)
const perRequest = new WeakMap<object, PrismaClient>();

function getHyperdrive(): { url: string; ctx: object } | null {
  try {
    const { env, ctx } = getCloudflareContext();
    const url = (env as unknown as { HYPERDRIVE?: { connectionString?: string } })?.HYPERDRIVE
      ?.connectionString;
    return url ? { url, ctx: ctx as object } : null;
  } catch {
    return null; // fora do Cloudflare (ex.: bot local)
  }
}

const logLevels = process.env.NODE_ENV === "development" ? (["error", "warn"] as const) : (["error"] as const);

function createDirectClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL não configurada. Defina a conexão PostgreSQL do Supabase.");
  }

  // Host/usuário vêm da DATABASE_URL; a senha vem de DB_PASSWORD
  // (se não existir, usa a senha que estiver dentro da própria URL).
  const u = new URL(connectionString);
  const password = process.env.DB_PASSWORD || decodeURIComponent(u.password);

  // Supabase exige SSL; sem isso dá "ESSLREQUIRED"
  const adapter = new PrismaPg({
    host: u.hostname,
    port: Number(u.port || 5432),
    user: decodeURIComponent(u.username),
    password,
    database: u.pathname.replace(/^\//, "") || "postgres",
    ssl: { rejectUnauthorized: false },
    max: 1,
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 5000,
  });
  return new PrismaClient({ adapter, log: [...logLevels] });
}

function createHyperdriveClient(url: string) {
  // Hyperdrive cuida do SSL e do pool até o Supabase
  const adapter = new PrismaPg({ connectionString: url, max: 1 });
  return new PrismaClient({ adapter, log: [...logLevels] });
}

function getPrisma(): PrismaClient {
  const hd = getHyperdrive();
  if (hd) {
    let client = perRequest.get(hd.ctx);
    if (!client) {
      client = createHyperdriveClient(hd.url);
      perRequest.set(hd.ctx, client);
    }
    return client;
  }
  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = createDirectClient();
  }
  return globalForPrisma.prisma;
}

// Lazy: o cliente só é criado na primeira query (não no build).
export const prisma = new Proxy({} as PrismaClient, {
  get(_t, prop) {
    const client = getPrisma() as any;
    const v = client[prop];
    return typeof v === "function" ? v.bind(client) : v;
  },
});

export async function getSetting(key: string): Promise<string | null> {
  const row = await prisma.setting.findUnique({ where: { key } });
  return row?.value ?? null;
}

export async function setSetting(key: string, value: string): Promise<void> {
  await prisma.setting.upsert({
    where: { key },
    update: { value },
    create: { key, value },
  });
}
