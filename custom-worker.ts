/**
 * Worker do Cloudflare = app Next (OpenNext) + Cron Trigger de 1 minuto.
 * O OpenNext só gera o handler "fetch"; sem este arquivo NADA roda sozinho no Worker,
 * então o remarketing (e a expiração de Pix) só funcionavam se um cron externo chamasse o keepalive.
 */
// @ts-ignore — gerado no build (.open-next/worker.js)
import { default as handler } from "./.open-next/worker.js";
// @ts-ignore — mantém os demais exports do OpenNext (Durable Objects etc.)
export * from "./.open-next/worker.js";

export default {
  fetch: (request: Request, env: unknown, ctx: unknown) => (handler as any).fetch(request, env, ctx),

  async scheduled(_event: unknown, env: unknown, ctx: { waitUntil(p: Promise<unknown>): void }) {
    const req = new Request("https://cron.internal/api/cron/tick", { method: "POST" });
    ctx.waitUntil(
      (handler as any)
        .fetch(req, env, ctx)
        .then((r: Response) => r.text())
        .then((t: string) => console.log("cron tick:", t.slice(0, 300)))
        .catch((e: unknown) => console.error("cron tick falhou:", e))
    );
  },
};
