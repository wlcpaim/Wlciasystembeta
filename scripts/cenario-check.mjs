#!/usr/bin/env node
// Confere se a landing (public/cenario2) está inteira e pronta para dados reais.
// Uso: npm run cenario:check
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pub = join(root, "public", "cenario2");
const results = [];
const check = (ok, label, detail = "", warn = false) => results.push({ ok, label, detail, warn });
const read = (p) => readFileSync(p, "utf8");

// 1) arquivos do pacote
const FILES = ["index.html", "styles.css", "landing.css", "viewer.js", "engine.js", "connector.js", "behavior.js", "landing.js", "scene-data.json", "scene-engine.json"];
const absent = FILES.filter((f) => !existsSync(join(pub, f)));
check(absent.length === 0, "arquivos do pacote em public/cenario2", absent.join(", "));

// 2) dados inline do index.html (é o que o viewer realmente lê)
let html = "";
try { html = read(join(pub, "index.html")); } catch {}
const inline = (name) => {
  const m = new RegExp(`window\\.${name}\\s*=\\s*(\\{.*?\\})\\s*;?\\s*(?:</script>|$)`, "m").exec(html);
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch { return null; }
};
const data = inline("__SCENE_DATA__"), engine = inline("__SCENE_ENGINE__"), conn = inline("__SCENE_CONNECTION__");
check(!!data && Array.isArray(data.layers) && data.layers.length > 0, "index.html: __SCENE_DATA__ com camadas", data ? `${data.layers?.length ?? 0} camadas` : "não encontrado");
check(!!engine && Array.isArray(engine.motors), "index.html: __SCENE_ENGINE__", engine ? `${engine.motors.length} motores` : "não encontrado");
check(!!conn, "index.html: __SCENE_CONNECTION__", conn?.endpoint ?? "não encontrado");
const order = ["viewer.js", "engine.js", "connector.js", "behavior.js", "landing.js"].map((f) => html.indexOf(`./${f}`));
check(order.every((n) => n >= 0) && order.every((n, i) => !i || n > order[i - 1]), "index.html: scripts na ordem viewer → engine → connector → behavior → landing");

// 3) imagens
if (data) {
  const missing = [...new Set(data.layers.map((l) => l.src))].filter((p) => !existsSync(join(pub, p)));
  check(missing.length === 0, "todos os PNGs referenciados existem", missing.slice(0, 3).join(", "));
}

// 4) mecânica: precisa de lead e agente
if (engine) {
  const by = (c) => engine.motors.filter((m) => m.category === c);
  check(by("lead").length > 0, "cenário tem lead");
  check(by("agent").length > 0, "cenário tem agente");
  const numbered = (c) => by(c).filter((m) => /\d+(?:_\d+)*\.png$/i.test(m.name || "")).length;
  check(numbered("lead") >= 8, "lead com 8 lados numerados (01-08)", `${numbered("lead")} de 8 — com menos o personagem repete o sprite ao virar`, true);
  check(numbered("agent") >= 3, "agente com 3 lados numerados (01, 02, 05)", `${numbered("agent")} de 3`, true);
}

// 5) conexão e contrato com a rota real
if (conn) {
  check(/^(\/|https?:\/\/)/.test(conn.endpoint ?? ""), "conexão: endpoint válido", conn.endpoint);
  check((conn.pollMs ?? 3000) >= 1000, "conexão: pollMs >= 1000", String(conn.pollMs ?? 3000));
}
const routeFile = join(root, "src/app/api/cenario/route.ts");
const route = existsSync(routeFile) ? read(routeFile) : "";
check(!!route, "rota de dados reais /api/cenario");
const landing = existsSync(join(pub, "landing.js")) ? read(join(pub, "landing.js")) : "";
const fieldsOk = ["today", "health", "series"].every((k) => route.includes(k) && landing.includes(k));
check(fieldsOk, "contrato: rota e landing.js falam today/health/series");

// 6) a home carrega o pacote
const page = existsSync(join(root, "src/app/page.tsx")) ? read(join(root, "src/app/page.tsx")) : "";
check(page.includes("/cenario2/index.html"), "page.tsx carrega /cenario2/index.html");
const headers = existsSync(join(root, "public/_headers")) ? read(join(root, "public/_headers")) : "";
check(headers.includes("/cenario2/"), "public/_headers: cache da /cenario2 (atualização aparece rápido)");

let failed = 0, warned = 0;
for (const r of results) {
  if (!r.ok && r.warn) warned++; else if (!r.ok) failed++;
  console.log(`${r.ok ? "✓" : r.warn ? "!" : "✗"} ${r.label}${r.detail ? ` — ${r.detail}` : ""}`);
}
console.log(failed ? `\n${failed} problema(s). Corrija antes do deploy.` : warned ? `\nPronto para dados reais (${warned} aviso(s) não bloqueiam).` : "\nTudo conectado e pronto para dados reais.");
process.exit(failed ? 1 : 0);
